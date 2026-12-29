'use strict'
// Only the isolated preload may call this handler. No Agent API is exported to
// the canvas web page. Never accept paths, session tokens or executable tools.
const fs=require('node:fs')
const path=require('node:path')
const {createHash,randomUUID}=require('node:crypto')
const media=require('./channels.cjs')
const ownerPattern=/^beecanvas:\/\/local\/canvas\/([A-Za-z0-9_-]{1,160})\/?(?:[?#]|$)/
const providers=['codex','workbuddy']
const clean=s=>require('./buddy.cjs').identifier(s)||media.cleanModel(s)||''
const maxBytes=32*1024*1024
function historyFile(root,canvas){
 const dir=path.join(root,'画布对话')
 const name=createHash('sha256').update(canvas).digest('hex')+'.json'
 if(!fs.existsSync(dir))return path.join(dir,name)
 if(!fs.lstatSync(dir).isDirectory()||fs.realpathSync(dir)!==path.join(fs.realpathSync(root),'画布对话'))throw Error('画布对话目录无效。')
 const file=path.join(dir,name)
 if(fs.existsSync(file)){
  const st=fs.lstatSync(file)
  if(!st.isFile()||st.size>maxBytes)throw Error('画布对话记录过大或无法打开。')
 }
 return file
}
function read(file){
 if(!fs.existsSync(file))return []
 const rows=JSON.parse(fs.readFileSync(file,'utf8'))
 if(!Array.isArray(rows))throw Error('对话格式无效')
 return rows
}
// Only the selected local canvas can request the rows attached to it. The old
// per-canvas files are immutable sources, never a destination for new turns.
function create({AI,mask,getDefaults,getProfile,files,testing,canvasTest,getWindow,bridge,showDesk}){
 const channel=testing?canvasTest:AI
 const picked=new Map(),staged=new Map(),busy=new Set()
 let handoff=null,signature='',watch=new Set()
 function current(){
  const w=getWindow()
  return w&&!w.isDestroyed()?ownerPattern.exec(w.webContents.getURL())?.[1]||'':''
 }
 function allowed(wc,canvas){return !!canvas&&current()===canvas&&getWindow().webContents===wc}
 function closed(){
  handoff?.end('画布已关闭。')
  picked.clear();staged.clear();signature='';watch.clear()
  // A shared turn survives the closing of the secondary window.
 }
 function sync(db){
  try{
   const canvas=current()
   if(!canvas)return
   const items=db.chats.filter(c=>c.canvasLinks?.some(l=>l.canvas===canvas))
   const ids=new Set(items.map(c=>c.id))
   const pending=db.runs.filter(r=>ids.has(r.chat)&&r.state==='运行中')
   watch=new Set(pending.map(r=>r.id))
   const sig=JSON.stringify([canvas,getDefaults(),items.map(c=>[c.id,c.updated,c.title,c.removed,c.archived,c.provider,c.codexModel,c.buddyModel,c.context,c.history,c.messages.length,c.taskId,c.projectId,c.canvasLinks]),
    pending.map(r=>r.id),db.tasks.map(t=>[t.id,t.updated,t.title,t.removed,t.chatId,t.linkedChats]),db.projects.map(p=>[p.id,p.name,p.updated])])
   if(sig===signature)return
   signature=sig
   getWindow().webContents.send('beedesk:sync',canvas)
  }catch{/* A renderer can disappear during a local commit. */}
 }
 function delta(m){
  if(current()&&watch.has(m.id))getWindow().webContents.send('beedesk:canvas-reply',{canvas:current(),id:m.id,kind:m.kind,text:m.text,step:m.step})
 }
 async function draft(wc,task){
  const canvas=current()
  if(!allowed(wc,canvas)||handoff)throw Error('画布正在切换，请稍候。')
  if(typeof task.text!=='string'||task.text.length>28000||!['chat','image','generate'].includes(task.mode))throw Error('草稿格式不正确。')
  const root=getProfile()
  const data=await bridge('bind',{canvas,chat:task.chat})
  if(!allowed(wc,canvas)||root!==getProfile()||handoff)throw Error('画布已切换。')
  const id=randomUUID(),key=canvas+'|'+data.topic
  const previous=staged.get(key),direct=task.mode==='generate'
  if(direct&&!/^[0-9a-z_-]{1,128}$/i.test(task.jobId||''))throw Error('未能关联生图任务。')
  if(!direct)staged.set(key,{stamp:data.stamp,refs:data.refs,id})
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>end('画布没有确认接收，未自动提交。'),8000)
   function end(error){
    clearTimeout(timer);handoff=null
    if(error){
     if(!direct){if(previous)staged.set(key,previous);else staged.delete(key)}
     reject(Error(error))
    }else resolve({ok:true,drafted:!direct,canvas,topic:data.topic})
   }
   handoff={canvas,id,end}
   wc.send('beedesk:canvas-task',{id,canvas,topic:data.topic,refs:direct?[]:data.refs,text:task.text,mode:task.mode,jobId:task.jobId,provider:task.provider,model:task.model,history:task.history,omitRef:task.omitRef})
  })
 }
 async function handle(event,action,x){
  const wc=event.sender,canvas=x?.canvas,root=getProfile()
  if(!allowed(wc,canvas)||!event.senderFrame||event.senderFrame!==wc.mainFrame||ownerPattern.exec(event.senderFrame.url)?.[1]!==canvas)
   throw Error('请在当前画布中操作。')
  const ensure=()=>{if(!allowed(wc,canvas)||root!==getProfile())throw Error('已切换画布或工作区。')}
  if(action==='drafted'){
   if(!handoff||x.id!==handoff.id||canvas!==handoff.canvas)throw Error('交接已失效。')
   handoff.end(x.ok?'':x.error||'草稿没有被替换。')
   return {ok:true}
  }
  if(action==='models'){
   if(x.provider==='workbuddy')return channel.buddyModels?.({refresh:x.refresh===true})||{ok:false,models:[],error:'请先在工作台连接 WorkBuddy。'}
   return channel.models({refresh:x.refresh===true})
  }
  const topic=x.topic||''
  if(topic&&!/^[0-9A-Za-z_-]{1,160}$/.test(topic))throw Error('话题无效。')
  const key=canvas+'|'+topic
  if(action==='pick'){
   const result=await files({action:'pick',remaining:x.remaining},getWindow())
   ensure()
   if(!picked.has(key))picked.set(key,new Map())
   for(const item of result)picked.get(key).set(item.id,item)
   return {ok:true,items:result}
  }
  if(action==='stop')return bridge('stop',{canvas,topic,id:x.id})
  if(action==='settings'){
   if(x.provider!==undefined&&!providers.includes(x.provider))throw Error('请选择有效渠道。')
   if(x.model!==undefined&&x.model&&!clean(x.model))throw Error('请重新选择模型。')
   return bridge('settings',{canvas,topic,provider:x.provider,model:x.model,history:x.history})
  }
  const {entries,hidden}=await bridge('snapshot',{canvas})
  ensure()
  const linked=entries.find(e=>e.topic===topic)
  let rows=[],warn=''
  if(action==='load'||(topic&&!linked)){
   try{
    const hide=new Set(hidden)
    rows=read(historyFile(root,canvas)).filter(m=>m&&m.topic&&!hide.has(m.topic)&&['user','assistant'].includes(m.role)&&typeof m.text==='string')
   }catch{warn='旧画布记录暂时无法读取，原文件已保留。'}
  }
  if(action==='load'){
   const prefs=getDefaults()
   return {ok:true,warning:warn,entries,rows,testing:!!testing,provider:providers.includes(prefs.provider)?prefs.provider:'codex',model:clean(prefs.model)}
  }
  const legacy=topic&&!linked?rows.filter(m=>m.topic===topic):[]
  if(topic&&!linked&&!legacy.length)throw Error('当前话题已移除或已切换。')
  if(action==='desk'||action==='choose'){
   if(!testing)showDesk?.()
   return bridge(action,{canvas,topic,legacy,provider:providers.includes(x.provider)?x.provider:'codex'})
  }
  if(action==='openResult'){
   if(!linked||!Number.isInteger(x.index)||x.index<0||!linked.rows.some(r=>r.run===x.run&&r.deliveries?.[x.index]))throw Error('未找到这份交付。')
   if(!testing)showDesk?.()
   return bridge(action,{canvas,topic,run:x.run,index:x.index})
  }
  if(action==='picture'){
   if(!(linked?.rows||legacy).some(m=>m.role==='assistant'&&m.kind==='done'&&[m.picture,...(m.otherPictures||[])].some(p=>p?.id&&p.id===x.id)))throw Error('找不到这条对话的图片。')
   const {image}=await files({action:'preview',id:x.id});ensure()
   if(!image)throw Error('图片无法读取。')
   return {ok:true,image}
  }
  if(action==='replyImage'){
   if(!linked||linked.pending||busy.has(key)||!Number.isInteger(x.index)||!['fromImage','fromImageB','fromImageC','regenerate'].includes(x.op))
    throw Error('请确认此对话已关联工作台且没有正在生成的图片。')
   const row=linked.rows[x.index]
   if(!row||row.run!==x.run||row.time!==x.time||!row.actions?.some(a=>a.op===x.op))throw Error('原回复已变化，未提交。')
   busy.add(key)
   try{
    return await bridge(action,{canvas,topic,op:x.op,index:x.index,time:x.time,run:x.run,provider:x.provider,model:x.model,history:x.history})
   }finally{busy.delete(key)}
  }
  if(!['start','returnDraft'].includes(action))throw Error('该操作不可用。')
  if(busy.has(key)||linked?.pending)throw Error('当前对话正在回复，未重复提交。')
  busy.add(key)
  try{
   const text=typeof x.text==='string'?x.text.trim():''
   if(action==='start'&&!text||text.length>28000)throw Error('请提供 28,000 字以内的要求。')
   require('./privacy.js').assert(text)
   if(!providers.includes(x.provider)||x.model&&!clean(x.model))throw Error('请核对渠道与模型。')
   const packet=staged.get(key),fromDesk=packet&&packet.id===x.draft?packet:null
   const approved=new Map(picked.get(key)||[])
   for(const row of linked?.rows||[]){
    if(row.provider&&row.provider!==x.provider)continue
    for(const item of row.refs||[])if(!item.error)approved.set(item.id,item)
    if(row.kind==='done'&&row.role==='assistant'&&row.provider===x.provider)
     for(const p of [row.picture,...(row.otherPictures||[])])if(p?.id)approved.set(p.id,p)
   }
   for(const item of fromDesk?.refs||[])approved.set(item.id,item)
   const ids=x.ids||[],urls=media.urls(media.images(x.images||[],x.generate===true?10:6))
   if(!Array.isArray(ids)||ids.length+urls.length>10||ids.some(id=>!approved.has(id)))throw Error('请重新添加本轮附件。')
   const attachments=ids.map(id=>approved.get(id))
   if(attachments.filter(a=>a.image).length+urls.length>(x.generate?10:6))throw Error('本轮图片过多，请分批引用，当前草稿已保留。')
   if(urls.length)attachments.push(...await files({action:'store',items:urls.map((dataUrl,i)=>({dataUrl,name:'画布引用-'+(i+1)+'.'+dataUrl.slice(11,dataUrl.indexOf(';'))}))}))
   ensure()
   if(x.nodeImage&&attachments.some(a=>!a.image||a.error||a.localOnly))throw Error('参考图未能完整读取，未发送。')
   if(action==='returnDraft'&&!testing)showDesk?.()
   const result=await bridge(action,{canvas,topic,legacy,attachments,stamp:fromDesk?.stamp,text:action==='returnDraft'?text:mask(text),
    omitRef:typeof x.omitRef==='string'&&x.omitRef.length<=160?x.omitRef:'',provider:x.provider,model:x.model||'',history:x.context===true,generate:x.generate===true})
   if(result.conflict)return result
   for(const id of ids)picked.get(key)?.delete(id)
   if(fromDesk)staged.delete(key)
   return result
  }finally{busy.delete(key)}
 }
 return {closed,current,draft,sync,delta,handle:async(...args)=>{
  try{return await handle(...args)}
  catch(e){return {ok:false,error:e.code||e instanceof SyntaxError?'无法读取画布记录或附件，已保留原件。':String(e.message||'操作未完成').slice(0,240)}}
 }}
}
module.exports={create}
