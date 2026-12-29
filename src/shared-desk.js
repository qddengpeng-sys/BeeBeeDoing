'use strict'
// The workbench renderer is the sole owner of the profile. A canvas references
// a chat through an opaque topic; it never writes a second copy of its messages.
const sharedDesk=(()=>{
 const supports=c=>!!c&&!c.removed&&imageAgent.support(c)
 const links=c=>Array.isArray(c.canvasLinks)?c.canvasLinks:[]
 const lookup=(canvas,topic)=>db.chats.find(c=>links(c).some(l=>l.canvas===canvas&&l.topic===topic))
 const visible=c=>page==='chat'&&focusId===c.id
 const idList=refs=>(refs||[]).map(a=>a.id)
 const draftStamp=c=>JSON.stringify([c.draft||'',idList(c.attachments)])
 const metadata=a=>({id:a.id,name:a.name,thumb:a.thumb,image:!!a.image,error:!!a.error,scope:a.scope||'',localOnly:!!a.localOnly,ext:a.ext,preview:a.preview,size:a.size,chars:a.chars,videoFrame:!!a.videoFrame})
 const requireSave=undo=>{if(!save()){undo();throw Error('工作台保存失败，未提交请求。')}}
 function row(m,topic,index,final){
  const pictures=(m.images||[]).filter(a=>a?.id).map(a=>({...metadata(a),final:final?.id===a.id}))
  return {topic,index,actions:imageAgent.actions(m),role:m.role,time:m.time,text:m.text||'',provider:m.provider,model:m.model,requested:m.requestedModel,
    kind:m.error?'error':'done',generate:!!m.generate,files:m.attachments?.length||0,local:!!m.local,
    steps:(m.steps||[]).slice(-90).map(({name,note,state})=>({name,note,state})),
    deliveries:(m.deliveries||[]).map(({name,ext,status})=>({name,ext,status})),
    run:m.run,omitRef:m.omitRef||'',refs:(m.attachments||[]).filter(a=>a.id).map(metadata),picture:pictures[0],otherPictures:pictures.slice(1)}
 }
 function snapshot(canvas){
  const entries=[],hidden=[]
  for(const c of db.chats){
   const link=links(c).find(l=>l.canvas===canvas)
   if(!link)continue
   const topic=link.topic
   hidden.push(topic)
   if(!supports(c))continue
   const tasks=sessionsUI.tasksFor(c),r=running(c),name=projectLabel(project(c.projectId))
   entries.push({topic,title:sessionsUI.title(c),project:name,task:tasks[0]?.title||'',updated:c.updated,archived:!!c.archived,
    provider:c.provider,model:codexPicker.selected(c),history:c.history!==false,context:!!c.context,
    pending:r?{id:r.id,text:c.messages.find(m=>m.run===r.id)?.text||'',generate:r.mode==='生成图片'}:null,
    rows:c.messages.filter(m=>!r||m.run!==r.id).map((m,i)=>row(m,topic,i,c.finalImage))})
  }
  for(const l of db.hiddenCanvasTopics||[])if(l.canvas===canvas)hidden.push(l.topic)
  entries.sort((a,b)=>a.updated-b.updated)
  return {entries,hidden}
 }
 function track(c,canvas,topic=uid()){
  const link=links(c).find(l=>l.canvas===canvas)
  if(link)return link
  const old=c.canvasLinks
  const next={canvas,topic}
  c.canvasLinks=[next,...links(c)]
  requireSave(()=>{c.canvasLinks=old})
  return next
 }
 function adopt(c,canvas,topic,legacy){
  if(!legacy?.length||lookup(canvas,topic)||db.hiddenCanvasTopics?.some(x=>x.canvas===canvas&&x.topic===topic))throw Error('画布旧对话已关联或被移除，请重新查看。')
  const other=links(c).find(l=>l.canvas===canvas)
  if(other)throw Error('这条对话已在当前画布，请选择另一条对话。')
  const rows=legacy.map((m,i)=>({role:m.role,provider:m.provider,requestedModel:m.requested,model:m.model,text:m.text,time:m.time,
    error:m.kind==='error'||m.kind==='stopped',generate:!!m.generate||m.role==='assistant'&&!!legacy[i-1]?.generate,fromCanvas:true,
    ...(m.picture?.id?{images:[{...m.picture,image:true}]}:{})}))
  const copy=c.messages,prev=c.canvasLinks,when=c.updated
  c.messages=[...copy,...rows].sort((a,b)=>(a.time||0)-(b.time||0))
  c.canvasLinks=[{canvas,topic,legacy:true},...links(c)]
  c.updated=Date.now()
  requireSave(()=>{c.canvasLinks=prev;c.messages=copy;c.updated=when})
 }
 function current(x,allowNew=false){
  const {canvas,topic,legacy}=x
  let c=topic&&lookup(canvas,topic)
  if(c&&!supports(c))throw Error('这条对话已移除或渠道已改变，请回工作台核对。')
  if(!c&&allowNew){
    if(topic&&!legacy?.length)throw Error('原对话已移除，未建立副本。')
    c=addChat('','',x.provider||legacy?.at(-1)?.provider||'codex')
    try{
     if(legacy?.length){
      c.title=legacy.find(m=>m.role==='user')?.text?.split('\n')[0]?.slice(0,36)||'画布对话'
      c.history=false
      adopt(c,canvas,topic,legacy)
     }else track(c,canvas)
    }catch(e){db.chats=db.chats.filter(o=>o!==c);throw e}
  }
  if(!c)throw Error('未找到当前对话。')
  return c
 }
 const refresh=c=>{
  if(visible(c)||page==='chats'||page==='runs')render()
  else side()
 }
 function picker(x){
  if($('#modal').open)throw Error('请先完成工作台里正在编辑的内容。')
  const importing=!!x.legacy?.length
  const available=chatUpdated().filter(c=>supports(c)&&!running(c)&&!c._submitting&&!c.archived&&(!importing||!links(c).some(l=>l.canvas===x.canvas)))
  const body=modal(importing?'关联旧画布对话':'选择工作台对话',
   '<p class="status-note">'+(importing?'将本话题的 '+x.legacy.length+' 条历史记录并入你选定的对话。保留画布原记录，不会调用模型。':'选择后在这张画布继续原对话，项目、任务和已发送消息同步更新。')+'</p>'+
   '<input id="linkQuery" placeholder="搜索项目、任务或对话"><div class="basiclist" id="linkChoices"></div><div class="foot"><button class="btn" id="linkCancel">取消</button></div>',560)
  const input=$('#linkQuery',body),list=$('#linkChoices',body)
  function paint(){
    list.replaceChildren()
    for(const c of available){
     const title=sessionsUI.title(c),detail=[projectLabel(project(c.projectId)),sessionsUI.tasksFor(c)[0]?.title,channel(c.provider),c.messages.length+' 条消息'].filter(Boolean).join(' · ')
     if(!(title+' '+detail).toLowerCase().includes(input.value.trim().toLowerCase()))continue
     const btn=document.createElement('button')
     btn.className='pick'
     btn.innerHTML=ic('chat',16)+'<span class="grow cut">'+esc(title)+'<span class="tiny cut">'+esc(detail)+'</span></span>'+ic('chevron-right',15)
     btn.onclick=async()=>{
      if(!supports(c)||byChat(c.id)!==c||running(c)||c._submitting)return toast('对话已变化，请重新选择。')
      if(importing&&!confirm('将本话题的历史记录并入「'+title+'」？请确认属于同一项目。'))return
      try{
       if(!await api('atCanvas',x.canvas))throw Error('画布已切换，请在目标画布重新选择。')
       if(importing)adopt(c,x.canvas,x.topic,x.legacy)
       closeBox();go('chat',c.id)
       await open(c,'chat',c.draft||'',x.canvas)
      }catch(e){toast(e.message)}
     }
     list.append(btn)
    }
    if(!list.children.length)list.textContent='暂无可关联的对话。可在工作台新建对话，再点「去画布」。'
  }
  input.oninput=paint;$('#linkCancel',body).onclick=closeBox;paint();input.focus()
 }
 const opening=new Set()
 async function open(c,mode='chat',text=c?.draft||'',target='',op={}){
  if(!c){
   const d=db.prefs
   if(viewer.pending(null))return toast('请等待附件就绪。')
   c=addChat(d.homePid||'','',d.provider,d.homeDraft||'')
   c.attachments=d.attachments||[]
   const prev={homeDraft:d.homeDraft,attachments:d.attachments,drawOnce:d.drawOnce}
   d.homeDraft='';d.attachments=[];delete d.drawOnce
   if(!save()){db.chats.shift();Object.assign(d,prev);return}
   viewer.transfer?.(d,c)
   go('chat',c.id)
  }
  if(!supports(c)||viewer.pending(c))return toast('请等待附件就绪并选择 Codex 或 WorkBuddy。')
  if(opening.has(c.id)||mode==='generate'&&(running(c)||c._submitting))return
  if(mode==='image'&&!text.trim())text='请沿用已确认的要求生成一张图片。'
  if(text.length>28000)return toast('草稿过长，请精简后再继续。')
  opening.add(c.id)
  try{
    if(dirty&&!save())return
    // A live generation stays in the workbench. Only tell the canvas which
    // conversation and run to watch. Never copy the action into either editor.
    const direct=mode==='generate',jobId=direct?uid():''
    const stamp=draftStamp(c),last=c.messages.at(-1),attachments=[...(op.attachments||c.attachments||[])]
    const model=codexPicker.selected(c),history=c.history!==false,provider=c.provider
    const omitRef=op.omitRef??c.omitRef??''
    const result=await api('studio',{target:'canvas',shared:{chat:c.id,mode,text:direct?'':text,provider,model,history,jobId,omitRef,canvas:target||links(c)[0]?.canvas||''}})
    if(!result?.ok)return toast(result?.error||'未确认画布状态，请先查看画布。')
    if(!direct)return
    if(!result.canvas||!await api('atCanvas',result.canvas)||lookup(result.canvas,result.topic)!==c||
       !supports(c)||viewer.pending(c)||running(c)||c._submitting||c.messages.at(-1)!==last||
       c.provider!==provider||codexPicker.selected(c)!==model||(c.history!==false)!==history||
       !op.keepDraft&&(stamp!==draftStamp(c)||(c.omitRef||'')!==omitRef))
      return toast('画布、草稿或对话已变化，未提交生图。')
    await deliver(c,text,{...op,draw:true,direct:true},{canvas:result.canvas,jobId,provider,model,history,omitRef,attachments,clearDraft:!op.keepDraft})
  }catch(e){toast(e.message.replace(/^Error invoking remote method.*?Error: /,''))}
  finally{opening.delete(c.id)}
 }
 async function handle(action,x){
  if(!db||x.epoch!==ctx.epoch)throw Error('工作区已切换。')
  const {canvas,topic}=x
  if(action==='snapshot')return snapshot(canvas)
  if(action==='bind'){
    const c=byChat(x.chat)
    if(!supports(c)||viewer.pending(c))throw Error('请核对原对话和附件。')
    const link=track(c,canvas)
    return {topic:link.topic,stamp:draftStamp(c),refs:(c.attachments||[]).map(metadata)}
  }
  if(action==='choose'){picker(x);return {}}
  if((action==='desk'||action==='returnDraft'||action==='openResult')&&$('#modal').open)throw Error('请先完成工作台里正在编辑的内容。')
  const c=current(x,action==='start'||action==='desk')
  const link=links(c).find(l=>l.canvas===canvas)
  if(action==='openResult'){
   const msg=c.messages.find(m=>m.run===x.run&&m.role==='assistant')
   const file=msg?.deliveries?.[x.index]
   if(!file?.rel)throw Error('这份成果已不在对话中。')
   go('chat',c.id)
   if(!visible(c))throw Error('请先保存工作台中的内容。')
   await viewer.showCase(c.id,file.rel)
   return {}
  }
  if(action==='desk'){go('chat',c.id);return {topic:link.topic}}
  if(action==='returnDraft'){
    if(running(c)||c._submitting||viewer.pending(c))throw Error('对话正在处理，草稿留在画布。')
    if((c.draft||c.attachments?.length)&&x.stamp!==draftStamp(c)){
     go('chat',c.id)
     return {conflict:true,topic:link.topic}
    }
    const prev={draft:c.draft,attachments:c.attachments,mode:c.mode,omitRef:c.omitRef}
    c.draft=x.text;c.attachments=x.attachments;c.omitRef=x.omitRef||'';if(x.generate&&!imageAgent.decision(c,c.draft).draw)c.draft='生图，'+c.draft
    requireSave(()=>Object.assign(c,prev));go('chat',c.id);return {topic:link.topic}
  }
  if(action==='stop'){
   if(running(c)?.id!==x.id)throw Error('此请求已结束。')
   await api('stop',x.id);return {}
  }
  if(running(c)||c._submitting||viewer.pending(c))throw Error('此对话正在处理，未重复提交。')
  if(action==='replyImage'){
   const m=c.messages[x.index]
   if(!m||m.time!==x.time||m.run!==x.run||!imageAgent.actions(m).some(a=>a.op===x.op)||
       c.provider!==x.provider||(c.history!==false)!==x.history||codexPicker.selected(c)!==x.model)
     throw Error('对话或渠道已改变，未提交生图。')
   const id=await imageAgent.use(c,x.index,x.op,canvas)
   if(!id)throw Error('未提交生图，请核对原对话和附件。')
   return {id}
  }
  if(action==='settings'){
   const before={provider:c.provider,codexModel:c.codexModel,buddyModel:c.buddyModel,history:c.history,mode:c.mode}
   if(x.provider&&x.provider!==c.provider){c.provider=x.provider;delete c.omitRef}
   if(x.model!==undefined)c[c.provider==='workbuddy'?'buddyModel':'codexModel']=x.model
   if(x.history!==undefined)c.history=x.history
   requireSave(()=>Object.assign(c,before));refresh(c);return {}
  }
  if(action!=='start')throw Error('操作无效。')
  if(x.topic&&!x.legacy?.length&&(c.provider!==x.provider||codexPicker.selected(c)!==x.model||x.history!==(c.history!==false)))throw Error('工作台已更改渠道、模型或上下文，请核对后再发送。')
  if(!supports(c))throw Error('请先选择可用渠道。')
  const same=x.stamp&&draftStamp(c)===x.stamp
  const id=await deliver(c,x.text,{draw:x.generate,file:!x.generate&&workIntent.decide(x.text).file},{...x,clearDraft:!!same})
  if(!id)throw Error('工作台未接收请求，草稿已保留。')
  return {id,topic:link.topic}
 }
 async function request({id,action,payload}){
   let result
   try{result={ok:true,...await handle(action,payload)}}
   catch(e){result={ok:false,error:String(e.message||'未完成操作').slice(0,240)}}
   await api('bridgeResult',{id,result})
 }
 return {open,request,opening:c=>opening.has(c?.id)}
})()
