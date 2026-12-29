'use strict'
const {ipcRenderer,contextBridge}=require('electron')
if(process.isMainFrame&&location.protocol==='beecanvas:'&&location.host==='local'){
 ipcRenderer.on('beedesk:language',(_,code)=>window.beeI18n?.init(code))
 const openTool=(id,input)=>ipcRenderer.invoke('beedesk:studio-tool',id,input)
 contextBridge.exposeInMainWorld('beeDesktop',{openTool})
 try{
  if(!localStorage.getItem('infinite-canvas:theme_store')){
   localStorage.setItem('infinite-canvas:theme_store',JSON.stringify({state:{theme:'light'},version:0}))
  }
 }catch{}
 window.addEventListener('DOMContentLoaded',()=>{
  const top=document.createElement('div')
  top.id='beedesk-canvas-title'
  top.innerHTML='<button class="bcc-home" type="button" title="返回得悟工作台">‹　工作台</button><strong>无限画布</strong><span class="bcc-note">本机编辑</span><span role="status" class="bcc-status"></span><div class="bcc-chosen" hidden><span>选中图片</span><button type="button" data-tool="bibi-vector">哔哔矢量</button><button type="button" data-tool="image-cutout">哔哔抠图</button><button type="button" data-tool="image-upscale">哔哔高清</button></div>'
  document.body.prepend(top)
  const status=top.querySelector('.bcc-status'), actions=top.querySelector('.bcc-chosen')
  top.querySelector('.bcc-home').onclick=()=>openTool('workbench')
  let timer=0,queued=false
  const report=msg=>{
   status.textContent=msg
   clearTimeout(timer)
   timer=setTimeout(()=>{status.textContent=''},3600)
  }
  function selected(){
   const nodes=document.querySelectorAll('.node-element.z-50[data-node-id]')
   if(nodes.length!==1)return null
   const candidates=[...nodes[0].querySelectorAll('img')].filter(o=>o.currentSrc||o.src)
   return candidates.sort((a,b)=>b.naturalWidth*b.naturalHeight-a.naturalWidth*a.naturalHeight)[0]
  }
  function refresh(){
   if(queued)return
   queued=true
   requestAnimationFrame(()=>{queued=false;actions.hidden=!selected();refreshAgent()})
  }
  const root=document.querySelector('#root')
  const refreshAgent=mountCanvasAgent({root,report})
  if(root)new MutationObserver(refresh).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class','src']})
  refresh()
  async function exportNode(img,id){
   if(!img)return report('先选中一张图片')
   if(actions.hasAttribute('aria-busy'))return
   actions.setAttribute('aria-busy','true')
   try{
    const source=img.currentSrc||img.src
    if(!/^(blob:|data:image\/|beecanvas:\/\/local\/)/.test(source))throw Error()
    const blob=await (await fetch(source)).blob()
    if(blob.size>24*1024*1024)return report('图片超过 24 MB')
    const dataUrl=await new Promise((resolve,reject)=>{
     const reader=new FileReader()
     reader.onload=()=>resolve(reader.result)
     reader.onerror=reject
     reader.readAsDataURL(blob)
    })
    await openTool(id,{name:img.alt||'画布图片',dataUrl})
    report('图片已送入工具')
   }catch{report('暂时无法传入，请先导出图片')}
   finally{actions.removeAttribute('aria-busy')}
  }
  actions.addEventListener('click',e=>{
   const id=e.target.closest('button')?.dataset.tool
   if(id)exportNode(selected(),id)
  })
  document.addEventListener('click',ev=>{
   const b=ev.target.closest?.('button')
   if(!b||!b.closest('[data-node-toolbar]'))return
   if(!['AI 超分','超分'].includes((b.title||b.textContent).trim()))return
   const id=b.closest('[data-node-toolbar]').dataset.nodeToolbar
   const img=document.querySelector('[data-node-id="'+CSS.escape(id)+'"] img')
   if(!img)return
   ev.preventDefault();ev.stopImmediatePropagation()
   exportNode(img,'image-upscale')
  },true)
 })
}


// Runs in Electron's isolated preload, not in the page's JavaScript world.
// Reuse the existing Agent drawer, its resize handle and its open/close state.
function mountCanvasAgent({root,report}){
 const panel=document.createElement('section')
 panel.id='bcc-agent'
 panel.setAttribute('aria-label','画布 Agent')
 panel.setAttribute('data-canvas-shortcuts-ignore','')
 panel.setAttribute('data-canvas-no-zoom','')
 panel.innerHTML=`
  <div class="bcc-head">
   <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 3h3v4M2 13v3m20-3v3M9 13v2m6-2v2"/><rect x="5" y="7" width="14" height="13" rx="3"/></svg>
   <strong>Agent</strong>
   <button id="bcc-new" title="开启独立对话">＋ 新对话</button>
   <button id="bcc-close" title="收起 Agent">收起</button>
  </div>
  <div id="bcc-intro" hidden>打开一张画布，即可在这里开始对话。<button id="bcc-create">新建画布</button></div>
  <div id="bcc-live">
   <div class="bcc-topic"><select id="bcc-topic" aria-label="本画布的对话"></select></div>
   <div class="bcc-link"><span id="bcc-project"></span><button id="bcc-choose" title="从工作台选择关联对话">关联对话</button><button id="bcc-desk">回工作台</button></div>
   <div id="bcc-feed" role="log" aria-label="对话记录"></div>
   <div id="bcc-notice" role="status"></div>
   <div class="bcc-modes" role="group" aria-label="画布操作">
    <button id="bcc-image-mode" title="按当前要求直接生成一张图片"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m3 17 4-4 4 4 5-7 5 7"/></svg>生图</button>
    <button hidden id="bcc-version-A">A 版</button><button hidden id="bcc-version-B">B 版</button><button hidden id="bcc-version-C">C 版</button>
    <button id="bcc-omit" hidden>沿用上张图 ×</button><span id="bcc-image-info" role="status"></span>
   </div>
   <div class="bcc-compose">
    <div id="bcc-attachments"></div>
    <textarea id="bcc-input" rows="3" aria-label="画布对话" placeholder="描述你的想法，或引用选中的图片…" maxlength="28000"></textarea>
    <div class="bcc-row">
     <button id="bcc-files" title="添加附件" aria-label="添加附件"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M20 12 12 20a6 6 0 0 1-8-8L13 3a4 4 0 0 1 6 6l-9 9a2 2 0 0 1-3-3l8-8"/></svg></button>
     <button id="bcc-ref" title="引用选中的图片或文本">引用选区</button>
     <button id="bcc-reuse" hidden title="引用当前话题上次发送的附件">上次附件</button>
    <label title="同步原对话的历史引用开关。项目资料沿用工作台设置，旧附件须主动引用"><input type="checkbox" id="bcc-context" checked>上下文</label>
     <button id="bcc-send" class="bcc-primary">发送</button>
    </div>
   </div>
   <div class="bcc-choices">
    <select id="bcc-provider" aria-label="AI 渠道"><option value="codex">Codex</option><option value="workbuddy">WorkBuddy</option></select>
    <label for="bcc-model" id="bcc-model-label">模型</label>
    <select id="bcc-model" aria-label="Codex 对话模型"></select>
    <button id="bcc-reload" aria-label="刷新模型" title="刷新可用模型"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10a9 9 0 1 0-2 8M21 4v6h-6"/></svg></button>
    <span id="bcc-buddy" hidden>使用客户端模型</span>
   </div>
  </div>`
 const q=id=>panel.querySelector('#bcc-'+id)
 const feed=q('feed'), input=q('input'), topic=q('topic'), provider=q('provider'), model=q('model')
 const drafts=new Map(),pendingPictures=new Set()
 const catalogs=new Map()
 let canvas=null, session=null, quick='', catalog=null, pendingSelection=false
 const trusted=ev=>ev?.isTrusted||session?.testing===true
 const canvasId=()=>/^\/canvas\/([A-Za-z0-9_-]{1,160})\/?$/.exec(location.pathname)?.[1]||''
 const invoke=async(action,args={})=>{
  try{return await ipcRenderer.invoke('beedesk:canvas-agent',action,{...args,canvas})}
  catch{return {ok:false,error:'画布服务未响应，请核对当前对话。'}}
 }
 function note(text=''){q('notice').textContent=text}
 function element(tag,text,cls){
  const e=document.createElement(tag)
  if(cls)e.className=cls
  if(text)e.textContent=text
  return e
 }
 function resize(){
  input.style.height='auto'
  input.style.height=Math.max(78,Math.min(174,input.scrollHeight+2))+'px'
 }
 function remember(){
  if(!session)return
  const key=canvas+'|'+session.topic
  if(input.value||session.refs.length)drafts.set(key,{text:input.value,refs:session.refs,omitRef:session.omitRef,provider:provider.value,model:session.model,draft:session.draft})
  else drafts.delete(key)
 }
 function info(s,key=s.topic){return s.entries.find(e=>e.topic===key)}
 function applySettings(s){
  const linked=info(s)
  const last=s.rows.findLast(r=>r.topic===s.topic&&r.role==='user')
  if(linked){
   provider.value=linked.provider
   s.model=linked.model
   q('context').checked=linked.history
  }
  s.id=linked?.pending?.id||''
  s.partial=linked?.pending?.text||''
  s.generating=linked?.pending?.generate===true
  const hint=linked?[linked.archived?'已归档':'已同步',linked.project,linked.task!==linked.title&&linked.task].filter(Boolean).join(' · '):last?'旧画布记录':'新对话'
  q('project').textContent=hint
  q('project').title=hint+(linked?.project?(linked.context?' · 已引用项目要求':' · 项目要求未引用'):'')
  q('choose').textContent=!linked&&last?'关联旧对话':'关联对话'
  q('desk').textContent=!linked&&last?'存入工作台':'回工作台'
  drawModels()
 }
 function step(to){
  session.topic=to
  session.recalled=false
  const draft=drafts.get(canvas+'|'+to)
  session.draft=draft?.draft||''
  input.value=draft?.text||quick
  quick=''
  session.refs=draft?.refs||[]
  const last=session.rows.findLast(r=>r.topic===to&&r.role==='user')
  provider.value=draft?.provider||last?.provider||session.provider
  session.model=draft?.model??last?.requested??session.defaultModel
  q('context').checked=!last
  session.omitRef=draft?.omitRef||''
  note()
  applySettings(session)
  draw()
  resize()
 }
 function jobPreview(text=input.value){
  const s=session
  const plan=workIntent.decide(text,s.rows.filter(r=>r.topic===s.topic),provider.value,q('context').checked,s.refs.some(r=>r.image||r.imageURL))
  if(s.refs.some(r=>r.image||r.imageURL)||s.omitRef===plan.ref?.id)delete plan.ref
  return plan
 }
 function imageMode(){return !!jobPreview().draw}
 function modeButtons(){
  const p=jobPreview(),image=!!p.draw,buddy=provider.value==='workbuddy'
  q('image-mode').hidden=image||!!p.file
  q('omit').hidden=!p.ref
  if(p.ref){
   const name=p.ref.name||'参考图'
   q('omit').translate=false;q('omit').textContent='已引用 '+name+' ×';q('omit').title='移除「'+name+'」'
  }
  for(const [i,k] of ['A','B','C'].entries())q('version-'+k).hidden=!(p.count>1&&i<p.count)
  const label=window.beeI18n.t(image?(buddy?'每次 1 张 · 消耗积分':'每次 1 张 · 订阅额度'):p.file&&!buddy?'生成文件':'')
  if(q('image-info').textContent!==label)q('image-info').textContent=label
  input.placeholder='描述你的想法，或引用选中的图片…'
  return image
 }
 function buttons(){
  reflectNodeModel()
  if(!session)return
  const waiting=!!session.id, busy=waiting||session.sending||session.picking||session.binding
  q('reuse').hidden=!session.rows.some(r=>r.topic===session.topic&&r.role==='user'&&r.refs?.length)
  q('reuse').disabled=busy
  q('desk').disabled=session.sending||session.picking
  q('choose').disabled=busy
  for(const id of ['files','ref','new','topic','provider','model','context','reload','omit','image-mode','version-A','version-B','version-C'])q(id).disabled=busy
  const generate=modeButtons()
  input.readOnly=busy
  q('send').disabled=session.sending||session.picking||(!waiting&&!input.value.trim())
  q('send').textContent=waiting?'停止':generate?'生成':'发送'
  q('send').classList.toggle('stopping',waiting)
 }
 q('reuse').onclick=ev=>{
  if(!trusted(ev)||!session||session.id||session.picking||session.sending)return
  const last=session.rows.findLast(r=>r.topic===session.topic&&r.role==='user'&&r.refs?.length)
  if(!last)return
  const extra=last.refs.filter(a=>!session.refs.some(v=>v.id===a.id))
  if(session.refs.length+extra.length>10)return note('附件过多，请先移除部分附件。')
  session.refs.push(...extra);refs();remember();buttons()
 }
 function refs(){
  const area=q('attachments')
  area.replaceChildren()
  session.refs.forEach((r,i)=>{
   const block=element('div','','bcc-chip')
   if(r.thumb||r.imageURL){
    const img=element('img')
    img.src=r.thumb||r.imageURL
    img.alt=''
    block.append(img)
   }
   const body=element('div')
   body.append(element('strong',r.name))
   body.append(element('small',r.scope||r.reason||(r.imageURL?'画布选图':r.image?'图片':'附件')))
   body.title=[r.name,r.scope,r.reason].filter(Boolean).join(' · ')
   const rm=element('button','×')
   rm.setAttribute('aria-label','移除 '+r.name)
   rm.onclick=()=>{if(session.id||session.sending)return;session.refs.splice(i,1);session.omitRef=jobPreview().ref?.id;refs();remember();buttons()}
   block.append(body,rm)
   area.append(block)
  })
  area.scrollTop=area.scrollHeight
 }
 function imageActions(m){
  const group=element('div','','bcc-tools bcc-images')
  for(const {op,label,version} of m.actions||[]){
   const name=(label?window.beeI18n.t(label):'')+(version?(label?' · ':'')+version+' 版':'')
   const button=element('button',name)
   button.dataset.replyImage=op
   button.title=op==='regenerate'?'重新提交一次，可能再次消耗额度':'直接生成并插入画布'
   button.onclick=async ev=>{
    const s=session
    if(!trusted(ev)||ev.detail>1||!button.isConnected||!s||s.topic!==m.topic||s.id||s.binding||s.sending||s.picking)return
    s.sending=true;buttons();note()
    const response=await invoke('replyImage',{topic:s.topic,index:m.index,run:m.run,time:m.time,op,provider:provider.value,model:model.value,history:q('context').checked})
    if(s!==session)return
    if(!response.ok){release(s);note(response.error);return}
    s.auto=response.id
    await update(s)
    release(s)
   }
   group.append(button)
  }
  return group
 }
 function rowItem(m){
  const user=m.role==='user'
  const item=element('article','',user?'bcc-question':'bcc-reply')
  const desc=user?'你':(m.local?'工作台':m.provider==='workbuddy'?'WorkBuddy':'Codex')+(m.model?' · '+m.model:m.requested?' · 已选 '+m.requested:'')
  const head=element('div',desc,'bcc-label')
  if(m.time)head.append(element('time',new Date(m.time).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})))
  const content=element('div',m.text||'正在等待回复…',user?'bcc-request':'bcc-answer')
  if(['error','stopped'].includes(m.kind))content.classList.add('bcc-alert')
  item.append(head)
  if(!user&&m.steps?.length){
   const flow=element('details','','bcc-flow')
   flow.append(element('summary','执行过程 · '+m.steps.length+' 步'))
   for(const step of m.steps)flow.append(element('div',[step.name,step.note||({done:'已结束',error:'需核对',stopped:'已停止',running:'处理中'})[step.state]].filter(Boolean).join(' · ')))
   item.append(flow)
  }
  item.append(content)
  if(!user&&m.deliveries?.length){
   const group=element('div','','bcc-deliveries')
   group.append(element('b','交付结果 · '+m.deliveries.length+' 份文件'))
   m.deliveries.forEach((f,index)=>{
    const b=element('button',(f.ext||'文件').toUpperCase()+'  '+f.name+' · '+(f.status||'已生成'))
    b.title='在工作台预览 '+f.name
    b.onclick=async ev=>{
     if(!trusted(ev)||!b.isConnected||!session||m.topic!==session.topic)return
     const result=await invoke('openResult',{topic:m.topic,run:m.run,index})
     if(!result.ok)note(result.error)
    }
    group.append(b)
   })
   item.append(group)
  }
  if(m.picture){
   const img=element('img','','bcc-created')
   img.src=m.picture.thumb
   img.alt='画布生成图'
   item.append(img)
  }
  if(user&&(m.files||m.photos))item.append(element('small',[m.photos?m.photos+' 张选图':'',m.files?m.files+' 份附件':''].filter(Boolean).join(' · ')))
  if(!user&&m.actions?.length)item.append(imageActions(m))
  if(!user&&m.generate&&m.kind==='error'){
   const restore=element('button','恢复生图草稿','bcc-recover')
   restore.dataset.restore=m.run||''
   restore.onclick=ev=>{
    if(!trusted(ev)||session.id||session.sending)return
    const rows=session.rows.filter(r=>r.topic===session.topic),question=rows[rows.indexOf(m)-1]
    if(!question||question.role!=='user')return
    if((input.value.trim()||session.refs.length)&&!confirm('用原问题和附件替换当前画布草稿？'))return
    session.refs=[...(question.refs||[])];session.draft='';session.omitRef=question.omitRef||''
    input.value=question.text
    if(!imageMode()&&!workIntent.blocked(workIntent.prepare(input.value)))input.value=window.beeI18n.t('生成一张图，')+input.value
    resize();refs();remember();buttons();input.focus()
    note('已恢复，尚未发送。请先核对原渠道，避免重复生成。')
   }
   item.append(restore)
  }
  if(!user&&m.kind==='done'){
   const tools=element('div','','bcc-tools')
   if(m.picture){
    const insert=element('button','插入画布'),use=element('button','引用此图')
    insert.setAttribute('data-bcc-image-insert',m.picture.id)
    insert.disabled=pendingPictures.has(m.picture.id)
    insert.onclick=ev=>{if(trusted(ev))void placePicture(m)}
    use.onclick=ev=>{if(trusted(ev))void attach(async()=>{
     const data=await invoke('picture',{id:m.picture.id,topic:m.topic})
     return data.ok?{ok:true,items:[{name:m.picture.name,scope:'生成图',imageURL:data.image}]}:data
    })}
    tools.append(insert,use)
    item.append(tools)
    return item
   }
   const add=element('button','插入画布'),copy=element('button','复制')
   add.setAttribute('data-bcc-insert','')
   add.title='创建可编辑的文字节点'
   add.onclick=async()=>{
    if(add.disabled)return
    add.disabled=true
    try{await insertText(m.text);report('已添加可编辑的文本节点')}
    catch{report('未确认文本节点，请先检查画布，再决定是否复制。')}
    finally{add.disabled=false}
   }
   copy.onclick=()=>{
    const area=element('textarea')
    area.value=m.text
    area.className='bcc-copy'
    panel.append(area)
    area.select()
    let done=false
    try{done=document.execCommand('copy')}finally{area.remove()}
    report(done?'已复制':'请选中文字后按 ⌘ C 复制')
   }
   tools.append(add,copy)
   item.append(tools)
  }
  return item
 }
 function draw(){
  const s=session, topics=new Map()
  for(const row of s.rows)if(row.role==='user'){
   const label=topics.get(row.topic)||row.text.slice(0,48)
   topics.delete(row.topic)
   topics.set(row.topic,label)
  }
  for(const [key,draft] of drafts){
   if(key.startsWith(canvas+'|draft-'))topics.set(key.slice(canvas.length+1),'草稿 · '+(draft.text.trim().slice(0,42)||'生图'))
  }
  for(const e of s.entries)topics.set(e.topic,(e.archived?'已归档 · ':'')+e.title)
  const list=[...topics].reverse()
  topic.replaceChildren(new Option('新对话',''),...list.map(([id,title])=>new Option(title,id)))
  topic.value=s.topic
  const selected=s.rows.filter(row=>row.topic===s.topic)
  feed.replaceChildren()
  if(!selected.length){
   const empty=element('div','','bcc-empty')
   empty.append(element('strong','从这张画布开始'),element('p','选中图片或文本，点击「引用选区」后再发送。未引用的画布内容不会传给 AI。'))
   for(const [name,value] of [['评审画面','请从信息层级、构图和可读性评审附图，并给出三条具体修改建议。'],['整理文案','把以下内容整理成适合放入画布的标题、副标题和正文。\n']]){
    const b=element('button',name)
    b.onclick=()=>{if(!s.sending){input.value+=value;input.focus();resize();buttons()}}
    empty.append(b)
   }
   feed.append(empty)
  }
  const show=n=>{
   const old=feed.scrollHeight
   feed.replaceChildren()
   if(selected.length>n){
    const more=element('button','查看更早的消息')
    more.onclick=()=>{show(n+40);feed.scrollTop=feed.scrollHeight-old}
    feed.append(more)
   }
   for(const row of selected.slice(-n))feed.append(rowItem(row))
  }
  if(selected.length)show(40)
  const recover=feed.querySelectorAll('[data-restore]')
  if(recover.length)recover[recover.length-1].id='bcc-restore'
  if(s.id)feed.append(rowItem({role:'assistant',text:s.partial||(s.generating?'正在生成图片，完成后会插入画布…':''),provider:provider.value,requested:s.model||''}))
  feed.scrollTop=feed.scrollHeight
  refs()
  buttons()
 }
 function drawModels(){
  const codex=provider.value==='codex'
  model.hidden=q('model-label').hidden=q('reload').hidden=false
  q('buddy').hidden=true
  if(!session)return
  catalog=catalogs.get(provider.value)
  model.setAttribute('aria-label',codex?'Codex 对话模型':'WorkBuddy 对话模型')
  const rows=catalog?.models||[], fallback=catalog?.defaultModel||rows.find(r=>r.isDefault)?.id
  model.replaceChildren(new Option(fallback?'默认 · '+fallback:'客户端默认',''))
  for(const item of rows)model.add(new Option(item.name||item.id,item.id))
  if(session.model&&!rows.some(r=>r.id===session.model))model.add(new Option(session.model+' · 待核对',session.model))
  model.value=session.model||''
  model.title=catalog?.error||(codex?'选择 Codex 对话模型':'选择 WorkBuddy 对话模型。刷新将连接当前账户查询列表。')
 }
 async function models(refresh=false){
  const s=session
  q('reload').disabled=true
  if(refresh)note('正在更新模型…')
  const key=provider.value
  const data=await invoke('models',{provider:key,refresh})
  if(s!==session||!s||key!==provider.value)return
  if(data.ok||!catalog){catalog=data;catalogs.set(key,data)}
  drawModels()
  buttons()
  if(refresh)note(data.error||'')
 }
 let version=0,changeTimer
 function populate(s,data){
  const follow=!s.topic&&!s.localChoice&&!drafts.has(canvas+'|')&&!s.sending
  if(follow){provider.value=data.provider;s.model=data.model}
  s.provider=data.provider;s.defaultModel=data.model
  s.entries=data.entries
  s.rows=[...data.rows,...data.entries.flatMap(e=>e.rows)]
 }
 async function load(id){
  if(nodeJob)endNode(nodeJob,{error:'画布已切换，请到原工作台对话查看结果。'})
  remember();version++
  canvas=id;session=null
  q('intro').hidden=!!id;q('live').hidden=!id;q('new').disabled=true
  feed.replaceChildren();q('attachments').replaceChildren()
  input.value='';input.disabled=true;q('send').disabled=true;topic.replaceChildren()
  if(!id)return
  note('正在打开画布对话…')
  const data=await invoke('load')
  if(canvas!==id)return
  if(!data.ok)return note(data.error)
  input.disabled=false
  session={testing:data.testing,model:data.model,defaultModel:data.model,provider:data.provider,refs:[],sending:false,picking:false,topic:'',auto:''}
  populate(session,data)
  step(data.entries.at(-1)?.topic||data.rows.at(-1)?.topic||'')
  if(data.warning)note(data.warning)
  if(!catalogs.has(provider.value))void models()
  if(pendingSelection){pendingSelection=false;void reference()}
 }
 async function update(s,forceTopic){
  if(!s||s!==session)return false
  const ticket=++version
  const data=await invoke('load')
  if(ticket!==version||s!==session||canvas!==canvasId())return false
  if(!data.ok){if(nodeJob)endNode(nodeJob,{error:data.error});note(data.error);return false}
  const oldLength=s.rows.filter(r=>r.topic===s.topic).length
  populate(s,data)
  if(forceTopic===undefined&&s.draft&&!s.sending){
   const sent=s.rows.filter(r=>r.topic===s.topic).slice(oldLength).find(r=>r.role==='user')
   if(sent&&sent.text===input.value.trim()&&JSON.stringify(sent.refs?.map(r=>r.id)||[])===JSON.stringify(s.refs.map(r=>r.id))){
    input.value='';s.refs=[];s.draft='';s.omitRef='';remember();resize()
   }
  }
  if(forceTopic!==undefined){
   if(!info(s,forceTopic))return false
   step(forceTopic)
  }else if(s.topic&&!info(s)&&!s.rows.some(r=>r.topic===s.topic)){
   remember();step('');note('原对话已移除或切换渠道，可在工作台核对。')
  }else{
   const distance=feed.scrollHeight-feed.clientHeight-feed.scrollTop
   applySettings(s);draw()
   if(distance>80)feed.scrollTop=feed.scrollHeight-feed.clientHeight-distance
  }
  if(nodeJob?.id)void receiveNode(s,nodeJob)
  if(s.auto&&!s.id){
   const answer=s.rows.find(r=>r.run===s.auto&&r.topic===s.topic)
   if(answer){
    s.auto=''
    if(answer.picture&&answer.kind==='done')void placePicture(answer)
   }
  }
  return true
 }
 function changed(id){
  if(!session||id!==canvas)return
  clearTimeout(changeTimer)
  const s=session
  if(s.sending||s.picking||s.binding){s.needsUpdate=true;return}
  changeTimer=setTimeout(()=>{if(s===session){if(s.sending||s.picking||s.binding)s.needsUpdate=true;else void update(s)}},45)
 }
 ipcRenderer.on('beedesk:sync',(_,id)=>changed(id))
 ipcRenderer.on('beedesk:canvas-reply',(_,m)=>{
  const s=session
  if(!s||m.canvas!==canvas||s.id!==m.id)return
  const view=feed.lastElementChild?.querySelector('.bcc-answer')
  const follow=feed.scrollHeight-feed.clientHeight-feed.scrollTop<90
  if(m.kind==='progress'){
   if(view&&!s.partial)view.textContent=m.step.name+'…'
   return
  }
  if(m.kind==='reset')s.partial=''
  else if(m.kind==='delta')s.partial+=m.text
  else return
  if(view)view.textContent=s.partial
  if(follow)feed.scrollTop=feed.scrollHeight
 })
 function release(s){
   if(s!==session)return
   s.sending=s.picking=s.binding=false;buttons()
   if(s.needsUpdate){s.needsUpdate=false;changed(canvas)}
 }
 async function placePicture(row){
  const s=session,id=row.picture.id
  if(!s||s.topic!==row.topic||pendingPictures.has(id))return
  const stillHere=()=>session===s&&canvasId()===canvas&&s.topic===row.topic
  const button=()=>[...feed.querySelectorAll('[data-bcc-image-insert]')].find(b=>b.dataset.bccImageInsert===id)
  pendingPictures.add(id)
  if(button())button().disabled=true
  try{
   const result=await invoke('picture',{id,topic:row.topic})
   if(!stillHere())return
   if(!result.ok)throw Error(result.error)
   const target=root.querySelector('div.relative.h-full.w-full.select-none.overflow-hidden:has(> .origin-top-left)')
   if(!target?.clientWidth||!target.clientHeight)throw Error()
   const blob=await (await fetch(result.image)).blob()
   if(!target.isConnected||!stillHere())return
   const dt=new DataTransfer()
   dt.items.add(new File([blob],row.picture.name,{type:blob.type}))
   const nodeIds=()=>[...target.querySelectorAll('.node-element[data-node-id]')].map(e=>e.dataset.nodeId)
   const old=new Set(nodeIds())
   const rect=target.getBoundingClientRect()
   const x=rect.left+rect.width*(.30+old.size%3*.19)
   const y=rect.top+rect.height*(.36+Math.floor(old.size/3)%2*.28)
   const drop=new DragEvent('drop',{bubbles:true,cancelable:true,clientX:x,clientY:y,dataTransfer:dt})
   target.dispatchEvent(drop)
   if(!drop.defaultPrevented)throw Error()
   for(let n=0;n<90&&stillHere();n++){
    if(nodeIds().some(k=>!old.has(k))){
     report('生成图已插入画布')
     if(button())button().textContent='再次插入'
     return
    }
    await new Promise(r=>setTimeout(r,65))
   }
   if(stillHere())note('生成图已保存，暂未确认新增节点，请先检查画布，避免重复插入。')
  }catch{
   if(stillHere())note('未能插入生成图。可在这条消息下点击「插入画布」，无需重新生图。')
  }finally{
   pendingPictures.delete(id)
   if(button())button().disabled=false
  }
 }
 async function send(ev,force=false){
  if(!trusted(ev)||ev.detail>1)return
  return submit(force)
 }
 async function submit(force=false,versionText=''){
  const s=session
  if(!s||s.sending||s.picking||s.binding||q('send').disabled)return
  if(s.id){
   if(versionText)return
   const out=await invoke('stop',{id:s.id,topic:s.topic})
   if(s===session&&s.id&&!out.ok)note(out.error)
   return
  }
  const text=versionText||input.value
  if(!text.trim())return
  if(Privacy.reason(text))return note('检测到可能的敏感信息，未发送。请移除后再试。')
  if(force&&workIntent.blocked(workIntent.prepare(text)))return note('请明确描述要生成的图片。')
  const plan=jobPreview(text),generate=force||!!plan.draw,tail=s.rows.filter(r=>r.topic===s.topic).slice(-2)
  if(generate&&plan.count>1)return note('请选择本次要生成的版本，每次只提交一张。')
  if(generate&&!versionText&&(plan.uncertain||tail[1]?.generate&&tail[1].kind==='error')&&!confirm('上次未确认成图。请先核对用量，仍要重新提交吗？'))return
  if(generate&&provider.value==='codex'&&model.value&&catalog?.models?.length&&!catalog.models.some(r=>r.id===model.value))return note('请选择当前可用的 Codex 模型。')
  note();s.sending=true;buttons()
  const response=await invoke('start',{provider:provider.value,model:model.value,generate,context:q('context').checked,topic:s.topic,text,draft:s.draft,omitRef:s.omitRef,
   ids:s.refs.filter(r=>r.id).map(r=>r.id).concat(plan.ref?[plan.ref.id]:[]),images:s.refs.filter(r=>r.imageURL).map(r=>r.imageURL)})
  if(s!==session)return
  if(!response.ok){release(s);note(response.error);return}
  drafts.delete(canvas+'|'+s.topic)
  s.topic=response.topic;s.draft='';s.auto=generate?response.id:''
  s.omitRef='';s.refs=[];input.value='';resize()
  await update(s,s.topic)
  release(s)
 }
 async function attach(fn){
  const s=session
  if(!s||s.picking||s.sending||s.id)return
  if(s.refs.length>=10)return note('一次最多添加 10 份附件。')
  s.picking=true
  buttons()
  note()
  try{
   const result=await fn(10-s.refs.length)
   if(session!==s)return
   if(!result.ok)return note(result.error)
   s.refs.push(...result.items)
   refs()
   remember()
   input.focus()
  }catch{note('未能添加选区，请检查是否为当前画布上的图片。')}
  finally{release(s)}
 }
 function reference(){
  return attach(async remaining=>{
   const items=[], texts=[]
   for(const node of root.querySelectorAll('.node-element.z-50[data-node-id]')){
    const img=[...node.querySelectorAll('img')].sort((a,b)=>b.naturalWidth*b.naturalHeight-a.naturalWidth*a.naturalHeight)[0]
    if(img&&/^(blob:|data:image\/|beecanvas:\/\/local\/)/.test(img.currentSrc||img.src)){
     if(items.length>=remaining||items.length>=6)return {error:'选图数量超出限制，请分批添加。'}
     if(!img.naturalWidth)throw Error()
     const visual=document.createElement('canvas')
     const scale=Math.min(1,2048/Math.max(img.naturalWidth,img.naturalHeight))
     visual.width=Math.max(1,Math.round(img.naturalWidth*scale))
     visual.height=Math.max(1,Math.round(img.naturalHeight*scale))
     visual.getContext('2d').drawImage(img,0,0,visual.width,visual.height)
     items.push({imageURL:visual.toDataURL('image/png'),name:img.alt||'画布选图',scope:'画布预览 · '+visual.width+' × '+visual.height})
    }else{
     const text=node.querySelector('textarea')?.value||node.querySelector('.font-mono.whitespace-pre-wrap')?.textContent
     if(text?.trim())texts.push(text.trim())
    }
   }
   if(!items.length&&!texts.length)return {error:'请先在画布中选中图片或文本节点。'}
   if(texts.length){
    const value=(input.value.trimEnd()+'\n\n【选区文字】\n'+texts.join('\n\n')).trimStart()
    if(value.length>28000)return {error:'选区文字过长，请减少选区。'}
    input.value=value
    resize()
   }
   return {ok:true,items}
  })
 }
 function createCanvas(ev){
  const b=root.querySelector('header button.ant-btn-primary')
  if(!b||b.disabled)return
  ev?.preventDefault()
  ev?.stopImmediatePropagation()
  quick=root.querySelector('#canvas-design-request')?.value.trim()||''
  b.click()
 }
 root.addEventListener('submit',ev=>{if(ev.target.querySelector?.('#canvas-design-request'))createCanvas(ev)},true)
 root.addEventListener('keydown',ev=>{if(ev.target.id==='canvas-design-request'&&ev.key==='Enter'&&!ev.shiftKey&&!ev.isComposing)createCanvas(ev)},true)
 q('create').onclick=()=>createCanvas()
 q('close').onclick=()=>[...panel.parentNode.querySelectorAll('button')].find(b=>!panel.contains(b)&&b.textContent.trim()==='收起')?.click()
 q('files').onclick=ev=>trusted(ev)&&attach(remaining=>invoke('pick',{remaining,topic:session.topic}))
 for(const k of ['A','B','C'])q('version-'+k).onclick=ev=>{
  if(!trusted(ev)||!session||session.id||session.sending||!jobPreview().count)return
  const text='按此生图，单独生成 '+k+' 版，输出一张独立成图。\n'+input.value
  if(text.length>28000)return note('要求过长，请精简后再选择版本。')
  void submit(true,text)
 }
 q('omit').onclick=ev=>{
  if(!trusted(ev)||!session)return
  session.omitRef=jobPreview().ref?.id
  remember();buttons()
 }
 q('image-mode').onclick=ev=>{
  if(!trusted(ev)||!session||session.id||session.sending||session.picking)return
  if(!input.value.trim()){input.value=window.beeI18n.t('生成一张图，');input.focus();resize();buttons();return}
  void send(ev,true)
 }
 async function settings(patch){
  const s=session
  if(!s)return
  if(!info(s)){if(patch.provider)s.provider=patch.provider;s.localChoice=true;reflectNodeModel();return}
  s.picking=true;buttons()
  const result=await invoke('settings',{topic:s.topic,...patch})
  if(s!==session)return
  await update(s)
  release(s)
  if(!result.ok)note(result.error)
 }
 q('context').onchange=()=>{void settings({history:q('context').checked})}
 q('ref').onclick=reference
 q('send').onclick=send
 q('new').onclick=()=>{if(!session)return;remember();step('');input.focus()}
 q('reload').onclick=ev=>trusted(ev)&&models(true)
 topic.onchange=()=>{if(!session)return;remember();step(topic.value)}
 model.onchange=()=>{if(session)session.model=model.value||(provider.value==='codex'?catalog?.defaultModel:'')||'';drawModels();note();void settings({model:session.model})}
 provider.onchange=()=>{
  if(!session)return
  const linked=info(session)
  if((linked?.provider||session.provider)!==provider.value&&!confirm('更换这条对话的渠道？工作台也会同步切换。若开启上下文，下一次提交会带入对话历史。')){provider.value=linked?.provider||session.provider;return}
  session.refs=session.refs.filter(r=>!r.reused)
  session.recalled=false
  session.model=''
  refs();buttons();drawModels()
  if(!catalogs.has(provider.value))void models()
  void settings({provider:provider.value})
  note('渠道变更会同步到工作台。')
 }
 async function toDesk(choose=false){
  const s=session
  if(!s||!s.topic&&!choose)return ipcRenderer.invoke('beedesk:studio-tool','workbench')
  if(s.sending||s.picking)return
  remember()
  const move=!choose&&info(s)&&!s.id&&(input.value.trim()||s.refs.length)
  s.picking=true;buttons()
  const data=move?await invoke('returnDraft',{topic:s.topic,provider:provider.value,model:model.value,draft:s.draft,text:input.value,
   generate:imageMode(),context:q('context').checked,omitRef:s.omitRef,ids:s.refs.filter(r=>r.id).map(r=>r.id),images:s.refs.filter(r=>r.imageURL).map(r=>r.imageURL)}):
   await invoke(choose?'choose':'desk',{topic:s.topic,provider:provider.value})
  if(s!==session)return
  if(!data.ok)note(data.error)
  else if(data.conflict)note('工作台有另一份草稿，两份内容均已保留。')
  else if(move){s.refs=[];s.draft='';s.omitRef='';input.value='';remember();refs();resize();note('草稿已带回工作台，尚未发送。')}
  release(s)
  if(data.topic)changed(canvas)
 }
 q('desk').onclick=ev=>trusted(ev)&&toDesk()
 q('choose').onclick=ev=>trusted(ev)&&toDesk(true)
 document.querySelector('#beedesk-canvas-title .bcc-home').onclick=ev=>{
  if(!trusted(ev))return
  if(session&&info(session))return toDesk()
  ipcRenderer.invoke('beedesk:studio-tool','workbench')
 }
 input.oninput=()=>{if(!input.value.trim())session.omitRef='';resize();buttons()}
 input.onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229&&!e.shiftKey&&!e.repeat){
   e.preventDefault()
   if(!session?.id)void send(e)
  }
 }
 // The native image panel owns node placement. Only a user gesture in that panel
 // can request one delivery; the page never gets the Agent IPC or conversation.
 let gesture=null,nodeJob=null
 function reflectNodeModel(){
  const label=!session?'工作台':provider.value==='workbuddy'?'WorkBuddy · '+(model.value||catalog?.defaultModel||'默认'):'Codex · '+(model.value||catalog?.defaultModel||'默认')
  for(const el of root.querySelectorAll('[data-bee-image-model]')){
   if(el.textContent!==label)el.textContent=label
   const title=label+' · 在画布 Agent 中切换，和工作台同步'
   if(el.title!==title)el.title=title
  }
 }
 function markNode(ev){
  if(!trusted(ev)||ev.isComposing||ev.repeat)return
  const el=ev.target
  if(ev.type==='click'&&el.closest?.('[data-bee-image-model]')){
   const host=agentHost()
   if(!host||host.inert){
    const fab=root.querySelector('[data-agent-fab]')||[...root.querySelectorAll('button')].find(b=>b.textContent.trim()==='Agent'&&b.querySelector('svg.lucide-bot')&&!b.closest('aside'))
    fab?.click()
   }
   requestAnimationFrame(()=>{model.focus()})
   return
  }
  if(ev.type==='keydown'&&(ev.key!=='Enter'||ev.shiftKey||ev.metaKey||ev.ctrlKey||ev.altKey||!el.closest?.('[contenteditable=true]')))return
  const origin=el.closest?.(ev.type==='click'?'[data-bee-image-submit],[data-bee-image-retry]':'[data-bee-image-panel]')
  if(ev.detail>1&&ev.type==='click'&&(origin||el.closest?.('[data-bee-image-panel] button:has(.lucide-square)'))){
   ev.preventDefault();ev.stopImmediatePropagation();return
  }
  if(!origin||!root.contains(origin)||!session)return
  const permit={id:origin.dataset.beeImageSubmit||origin.dataset.beeImagePanel||'',session}
  gesture=permit
  setTimeout(()=>{if(gesture===permit)gesture=null},0)
 }
 window.addEventListener('click',markNode,true)
 window.addEventListener('keydown',markNode,true)
 function endNode(job,result){
  if(nodeJob!==job)return
  nodeJob=null
  job.finish(result)
 }
 async function receiveNode(s,job){
  if(job.s!==s||job.reading||!job.id)return
  const linked=info(s,job.topic)
  if(linked?.pending?.id===job.id)return
  const answer=linked?.rows.find(r=>r.run===job.id&&r.role==='assistant')
  if(!answer?.picture||answer.kind!=='done'){
   endNode(job,{error:answer?.text||'对话已变化，请在工作台检查生成记录。'})
   return
  }
  job.reading=true
  const res=await invoke('picture',{topic:job.topic,id:answer.picture.id})
  if(nodeJob===job)endNode(job,res.ok&&session===s&&canvasId()===canvas?{image:res.image}:{error:res.error||'图片已保存在原对话，请回工作台查看。'})
 }
 function claimNode(id){
  const permit=gesture,s=session
  gesture=null
  if(!permit||!s||s!==permit.session||permit.id&&permit.id!==id||canvasId()!==canvas)return {error:'请在当前画布点击生图。'}
  const topic=s.topic, channel=provider.value, selected=model.value, history=q('context').checked
  const busy=()=>nodeJob||s.id||s.sending||s.picking||s.binding
  if(busy())return {error:'当前对话正在处理，请等待完成。'}
  if(channel==='codex'&&selected&&catalog?.models?.length&&!catalog.models.some(r=>r.id===selected))return {error:'请在画布 Agent 中选择可用的 Codex 模型。'}
  let used=false,stopped=false
  const job={s,topic,id:'',created:Date.now()}
  function stop(){
   if(stopped)return
   stopped=true
   if(nodeJob===job&&job.id)void invoke('stop',{id:job.id,topic:job.topic})
  }
  async function send(text,images){
   if(used||stopped||busy()||session!==s||canvasId()!==canvas||Date.now()-job.created>60000||
      topic!==s.topic||channel!==provider.value||selected!==model.value||history!==q('context').checked)
    return {error:'画布、任务或模型已变化，未提交生图。'}
   used=true
   if(typeof text!=='string'||!text.trim()||!Array.isArray(images))return {error:'请输入画面要求。'}
   const result=new Promise(resolve=>{job.finish=resolve})
   nodeJob=job
   s.sending=true;buttons()
   try{
    const response=await invoke('start',{topic,provider:channel,model:selected,context:history,generate:true,nodeImage:true,text,ids:[],images})
    if(!response.ok){endNode(job,{error:response.error});return result}
    if(session!==s||canvas!==canvasId()||nodeJob!==job){
     endNode(job,{error:'已切换画布，请在原对话查看结果。'});return result
    }
    job.id=response.id;job.topic=response.topic
    if(stopped)void invoke('stop',{id:job.id,topic:job.topic})
    // Keep both the independent Agent draft and workbench draft intact.
    if(s.topic!==job.topic){
     drafts.delete(canvas+'|'+s.topic)
     s.topic=job.topic;remember()
    }
    if(!await update(s)&&nodeJob===job)endNode(job,{error:'工作台已收到请求，请在原对话查看结果。'})
   }catch{
    endNode(job,{error:'未确认本轮结果，请查看工作台记录，未自动重发。'})
   }finally{release(s)}
   return result
  }
  return {model:channel==='codex'?selected||'Codex':'WorkBuddy',send,stop}
 }
 contextBridge.exposeInMainWorld('beeNode',{claim:claimNode})
 const agentHost=()=>root.querySelector('aside[data-canvas-shortcuts-ignore]:has([aria-label="切换对话来源"])')
 ipcRenderer.on('beedesk:canvas-task',async(_,task)=>{
  if(!task||task.canvas!==canvasId())return
  let opened=false
  const start=performance.now()
  while(task.canvas===canvasId()&&performance.now()-start<6000){
   const host=agentHost()
   if((!host||host.inert)&&!opened){
    const fab=root.querySelector('[data-agent-fab]')||[...root.querySelectorAll('button')].find(b=>b.textContent.trim()==='Agent'&&b.querySelector('svg.lucide-bot')&&!b.closest('aside'))
    if(fab){opened=true;fab.click()}
   }
   if(canvas===task.canvas&&session&&host&&!host.inert&&panel.isConnected&&panel.offsetWidth>180){
    if(session.picking||session.sending)break
    const s=session
    remember()
    const key=canvas+'|'+task.topic,previous=drafts.get(key)
    const direct=task.mode==='generate'
    if(!direct){
     if(previous&&(task.text||task.refs.length)&&(previous.text!==task.text||previous.refs.map(r=>r.id).join()!==task.refs.map(r=>r.id).join())){
      note('画布中有未发送的草稿，请先处理。工作台的草稿仍保留。')
      await invoke('drafted',{id:task.id,ok:false,error:'画布草稿已保留，请先处理原草稿。'})
      return
     }
     if(!previous||task.text||task.refs.length)drafts.set(key,{text:task.text,omitRef:task.omitRef||'',draft:task.id,refs:task.refs})
    }
    s.binding=true;clearTimeout(changeTimer)
    const ok=await update(s,task.topic)
    if(!ok){release(s);break}
    if(!catalogs.has(provider.value))void models()
    if(direct){
     // The workbench dispatches once after our acknowledgement. A separate
     // canvas draft is never part of the request and remains editable later.
     const ready=!!task.jobId&&s===session&&canvasId()===task.canvas&&s.topic===task.topic&&!s.id&&!s.sending&&
       task.provider===provider.value&&task.model===model.value&&q('context').checked===task.history
     if(ready)s.auto=task.jobId
     const ack=await invoke('drafted',{id:task.id,ok:ready,error:'画布或对话已变化，未提交生图。'})
     if(!ready||!ack.ok){
      if(s.auto===task.jobId)s.auto=''
      note(ack.error||'画布或对话已变化，未提交生图。')
     }
    }else{
     input.focus();input.setSelectionRange(0,0);input.scrollTop=0
     await invoke('drafted',{id:task.id,ok:true})
    }
    release(s)
    return
   }
   await new Promise(r=>setTimeout(r,45))
  }
  if(task.canvas===canvas)await invoke('drafted',{id:task.id,ok:false})
 })
 document.addEventListener('click',ev=>{
  const button=ev.target.closest?.('button')
  if(!button||button.textContent.trim()!=='交给 Agent')return
  ev.preventDefault()
  ev.stopImmediatePropagation()
  if(!agentHost()||agentHost().inert)root.querySelector('[data-agent-fab]')?.click()
  if(session)void reference()
  else pendingSelection=true
 },true)
 return ()=>{
  const host=agentHost()
  const id=canvasId()
  if(id!==canvas)void load(id)
  reflectNodeModel()
  if(host&&panel.parentNode!==host){
   host.append(panel)
   resize()
   feed.scrollTop=feed.scrollHeight
  }
  const status=root.querySelector('[data-canvas-no-zoom] button:has(svg.lucide-bot)')
  if(status&&status.textContent.trim()==='Agent'){
   status.title=session?.id?'画布 Agent · 正在回复':'画布 Agent · 使用工作台渠道'
   status.setAttribute('aria-label',status.title)
   const dot=status.querySelector('span[aria-hidden].rounded-full')
   if(dot)dot.style.background=session?.id?'#ffbd00':'transparent'
  }
  if(!host||host.inert||!session)return
  const count=root.querySelectorAll('.node-element.z-50[data-node-id]').length
  const label=window.beeI18n.t('引用选区')+(count?' · '+count:'')
  if(q('ref').textContent!==label)q('ref').textContent=label
 }
}

// Add an editable node via the canvas's own toolbar and editor. Only a newly
// created node is eligible. No existing artwork or system clipboard is touched.
async function insertText(text){
 const project=location.pathname
 const nodes=()=>[...document.querySelectorAll('.node-element[data-node-id]')]
 const old=new Set(nodes().map(e=>e.dataset.nodeId))
 const button=[...document.querySelectorAll('[data-canvas-bottom-toolbar] button')].find(b=>/^(文本|文字|Text)$/i.test(b.getAttribute('aria-label')||'')||b.querySelector('.lucide-type'))
 if(!button||button.disabled)throw Error()
 const ready=async find=>{
  for(let i=0;i<35;i++){
   if(project!==location.pathname)throw Error()
   const value=find()
   if(value)return value
   await new Promise(r=>setTimeout(r,30))
  }
  throw Error()
 }
 button.click()
 const node=await ready(()=>nodes().find(n=>n.dataset.nodeId.startsWith('text-')&&!old.has(n.dataset.nodeId)&&n.classList.contains('z-50')&&n.querySelector('.font-mono')))
 const body=node.querySelector('.rounded-3xl.border-2')
 if(!body)throw Error()
 body.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true}))
 const area=await ready(()=>node.querySelector('textarea.font-mono'))
 if(area.value)throw Error()
 Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(area,text)
 area.dispatchEvent(new Event('input',{bubbles:true}))
 await new Promise(r=>requestAnimationFrame(r))
 area.blur()
 const normalized=s=>s.replace(/\r\n?/g,'\n').trim()
 const expected=normalized(text),id=node.dataset.nodeId
 // The canvas may replace its editor element when committing the text.
 await ready(()=>{
   const current=nodes().find(n=>n.dataset.nodeId===id)
   if(!current||!expected)return false
   const editor=current.querySelector('textarea')
   if(editor&&normalized(editor.value)===expected)return true
   return [...current.querySelectorAll('.font-mono,[contenteditable],.whitespace-pre-wrap')]
     .some(el=>normalized(el.textContent||'')===expected)||normalized(current.innerText||'').includes(expected)
 })
}
