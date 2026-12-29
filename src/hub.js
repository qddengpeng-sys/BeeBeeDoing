'use strict'
;(()=>{
 const shown=new Map()
 function memory(c,scope){
  if(!c||scope.plainReply||c.history===false)return ''
  const p=scope.project&&c.projectId?project(c.projectId):null
  return [[c,'对话笔记'],[p,'项目笔记']].map(([o,label])=>{
   const note=o?.workspaceNote
   if(!note?.share||!note.text||note.provider!==c.provider)return ''
   return '【'+label+'，仅供参考，不自动执行】\n'+note.text.slice(0,4000)
  }).filter(Boolean).join('\n')
 }
 function note(c,extra=''){
  const p=project(c.projectId)
  let target=c
  const renderForm=()=>{
   const orig=target.workspaceNote||{}
   const ui=modal('工作笔记','<div class="stack hub-editor">'+(p?'<div class="options"><button class="btn '+(target===c?'primary':'')+'" id="own">本对话</button><button class="btn '+(target===p?'primary':'')+'" id="common">同项目共享</button></div>':'')+'<p class="light">记录确认的要求、交付标准或下一步。仅在你勾选后，才会随启用历史的对话发送。项目笔记还需要启用项目上下文。</p><textarea maxlength="4000" rows="9" placeholder="写下需要保留的信息"></textarea><label><input type="checkbox"> 允许随消息发给 '+esc(channel(c.provider))+'，问候、独立生图除外</label><div class="row"><span class="tiny grow"></span><button class="btn primary" id="remember">保存笔记</button></div></div>',560)
   const input=$('textarea',ui),toggle=$('input',ui)
   input.value=[orig.text,extra].filter(Boolean).join('\n')
   toggle.checked=!!orig.share&&orig.provider===c.provider
   const count=()=>$('.tiny',ui).textContent=input.value.length+' / 4000'
   input.oninput=count;count()
   const init=input.value
   const change=t=>{if(target!==t&&(init===input.value||confirm('放弃未保存的修改并切换笔记？'))){target=t;renderForm()}}
   if(p){$('#own',ui).onclick=()=>change(c);$('#common',ui).onclick=()=>change(p)}
   $('#remember',ui).onclick=()=>{
    const text=input.value.trim()
    if(text.length>4000||Privacy.reason(text))return toast('请精简到 4000 字以内并移除敏感信息。')
    if(orig.text&&!text&&!confirm('确认清空这份工作笔记？'))return
    target.workspaceNote={text,share:!!text&&toggle.checked,provider:c.provider,updated:Date.now()}
    if(!save()){target.workspaceNote=orig;return}
    closeBox();$('#query')?.dispatchEvent(new Event('input'));toast('已保存到本机')
   }
  }
  renderForm()
 }
 function fork(c,i){
  if(c.provider==='snapshot')return handoff(c)
  const n=addChat(c.projectId,'',c.provider)
  n.title='分支 · '+c.title.slice(0,70)
  Object.assign(n,{history:c.history,historyCount:historyCount(c),context:c.context,codexModel:c.codexModel,buddyModel:c.buddyModel,branchOf:c.id})
  n.messages=c.messages.slice(0,i+1).filter(m=>!m.local&&m.text).map(({text,role,time,provider,model,error,attachments,images})=>({text,role,time,provider,model,error,attachments,images}))
  if(!save()){db.chats.shift();return}
  go('chat',n.id);toast('已保留原对话。新分支沿用所选位置之前的内容。')
 }
 function queue(c){
  const input=$('#query'),text=input?.value.trim()
  if(!text||Privacy.reason(text))return toast('请先填写不含敏感信息的草稿。')
  if(viewer.pending(c)||running(c))return toast('请等待本轮处理结束。')
  if(c.drawOnce||c.mode||imageAgent.decision(c,text).draw)return toast('生图请从当前对话直接发起，以便核对参考图和用量。')
  if(!Array.isArray(c.outbox))c.outbox=[]
  if(c.outbox.length>=30)return toast('请先在执行与成果中处理待发送草稿。')
  const entry={id:uid(),text,attachments:c.attachments||[],time:Date.now(),provider:c.provider,model:codexPicker.selected(c)}
  c.outbox.push(entry);c.draft='';c.attachments=[]
  if(!save()){c.outbox.pop();c.draft=text;c.attachments=entry.attachments;return}
  render();toast('已加入「执行与成果」待发送，不会自动提交。')
 }
 function restore(c,item,index=-1){
  if(running(c))return toast('该对话正在执行。')
  if(c.provider!==item.provider||item.model&&codexPicker.selected(c)!==item.model)return toast('请先在原对话切回 '+channel(item.provider)+' '+(item.model||'')+'。')
  if((c.draft||c.attachments?.length)&&!confirm('用所选内容替换当前草稿？'))return
  const prev={draft:c.draft,attachments:c.attachments,outbox:c.outbox,drawOnce:c.drawOnce,omitRef:c.omitRef,mode:c.mode}
  if(index>=0)c.outbox=c.outbox.filter((_,i)=>i!==index)
  Object.assign(c,{draft:item.text,attachments:item.attachments||[],drawOnce:!!item.generate,omitRef:item.omitRef||'',mode:undefined})
  if(!save()){Object.assign(c,prev);return}
  go('chat',c.id);$('#query')?.focus();toast('已恢复，请核对现有成果及用量后发送。')
 }
 function checkpoint(c,r){
  const i=c.messages.findIndex(m=>m.run===r.id),q=c.messages[i-1],m=c.messages[i]
  if(q?.role!=='user')return toast('找不到原问题。')
  const names=(m.deliveries||[]).map(f=>f.rel||f.name).filter(Boolean).slice(0,12)
  const text=q.generate?q.text:'请接着完成下列未完成的要求，先核对已有成果，保留已完成部分。不要重复调用付费工具。'+(names.length?'\n上轮返回的文件名（请核对）\n'+names.join('\n'):'')+'\n原要求\n'+q.text
  restore(c,{...q,provider:r.provider,model:r.requestedModel,text})
 }
 function messages(c){
  const start=Math.max(0,c.messages.length-(shown.get(c.id)||60))
  return (start?'<button class="btn hub-earlier" id="earlier">查看更早的消息 · 还有 '+start+' 条</button>':'')+c.messages.slice(start).map((m,i)=>drawMessage(c,m,i+start)).join('')
 }
 function earlier(c){
  const box=$('.messages'),offset=box.scrollHeight-box.scrollTop
  shown.set(c.id,(shown.get(c.id)||60)+60)
  render();const next=$('.messages');next.scrollTop=next.scrollHeight-offset
 }
 let filter={state:'全部',provider:'',pid:'',q:'',take:60}
 function view(root,id){
  if(id&&id!==filter.pid)filter={...filter,pid:id,state:'全部',q:'',provider:''}
  const states=['全部','运行中','待发送','需核对','待验收','已完成','成果']
  const select=(k,opts)=>'<select aria-label="'+opts[0][1]+'" data-select="'+k+'">'+opts.map(([v,label])=>'<option value="'+esc(v)+'" '+(filter[k]===v?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select>'
  root.innerHTML='<section class="frame hub-view"><div class="row"><h1>执行与成果</h1><span class="spacer"></span><button class="btn" data-place="runs">执行记录</button><button class="btn" id="hub-feedback">反馈</button></div><div class="row hub-search"><input class="grow" type="search" placeholder="搜索要求、对话或文件名" value="'+esc(filter.q)+'">'+select('pid',[['','全部项目'],...db.projects.filter(p=>!p.removed).map(p=>[p.id,projectLabel(p)])])+select('provider',[['','全部渠道'],...['codex','workbuddy','api'].map(k=>[k,channel(k)])])+'</div><div class="options hub-tabs"></div><div class="hub-list"></div></section>'
  const rows=[],chats=new Map(),answers=new Map()
  for(const c of db.chats){
   if(c.removed)continue
   chats.set(c.id,c)
   for(const m of c.messages)if(m.run)answers.set(m.run,m)
   if(Array.isArray(c.outbox))c.outbox.forEach((o,index)=>rows.push({c,r:{...o,title:o.text,state:'待发送'},index,files:[]}))
  }
  for(const r of db.runs){
   const c=chats.get(r.chat)
   if(!c||!sessionsUI.available(r))continue
   const m=answers.get(r.id),files=[...(m?.deliveries||[]).map(f=>({rel:f.rel||f.name})),...(m?.images||[]).map(image=>({image}))]
   rows.push({c,r,files})
  }
  rows.sort((a,b)=>b.r.time-a.r.time)
  const button=(i,a,label)=>'<button class="btn" data-row="'+i+'" data-action="'+a+'">'+esc(label)+'</button>'
  function refresh(){
   const match=rows.filter(({c,r,files})=>(!filter.pid||c.projectId===filter.pid)&&(!filter.provider||r.provider===filter.provider)&&[c.title,r.title,...files.map(f=>f.rel||f.image?.name)].join(' ').toLowerCase().includes(filter.q.trim().toLowerCase()))
   const by=(k,{r,files})=>k==='全部'||(k==='成果'?files.length:k==='需核对'?['需核对','已停止'].includes(r.state):k==='已完成'?['已完成','已验收'].includes(r.state):k===r.state)
   $('.hub-tabs',root).innerHTML=states.map(k=>'<button class="btn '+(k===filter.state?'primary':'')+'" data-state="'+k+'">'+k+' '+match.filter(v=>by(k,v)).length+'</button>').join('')
   const current=match.filter(v=>by(filter.state,v))
   $('.hub-list',root).innerHTML=current.slice(0,filter.take).map(({c,r,files,index},i)=>{
    const status=r.state
    const a=button.bind(null,i)
    return '<article><div class="row"><div class="grow"><span class="tiny">'+esc([pretty(r.time),projectLabel(project(c.projectId)),channel(r.provider),r.requestedModel||r.model,status].filter(Boolean).join(' · '))+'</span><h3>'+esc((r.title||c.title).slice(0,135))+'</h3></div>'+a('open','查看对话')+(index!==undefined?a('draft','取回草稿')+a('remove','移除'):status==='运行中'?a('stop','停止'):['需核对','已停止'].includes(status)?a('resume','准备续做'):status==='待验收'?a('accept','验收通过'):'')+'</div><div class="options">'+files.map((f,j)=>a(j, f.rel||f.image?.name||'查看图片')).join('')+'</div></article>'
   }).join('')+(current.length>filter.take?'<button class="btn" data-more>显示更多</button>':'')||'<div class="empty">暂无符合条件的记录</div>'
   $('.hub-list',root).onclick=e=>{
    const b=e.target.closest('button');if(!b)return
    if(b.hasAttribute('data-more')){filter.take+=60;refresh();return}
    const row=current[+b.dataset.row];if(!row)return
    const {c,r,index,files}=row,a=b.dataset.action
    if(a==='draft')return restore(c,r,index)
    if(a==='remove'){if(confirm('移除这份待发送草稿？')){c.outbox.splice(index,1);save();render()}return}
    if(a==='stop'){if(confirm('停止当前请求？'))api('stop',r.id);return}
    if(a==='resume')return checkpoint(c,r)
    if(a==='accept'){r.state='已验收';save();render();return}
    if(a==='open'&&r.chat)shown.set(c.id,Math.max(60,c.messages.length-c.messages.findIndex(m=>m.run===r.id)+1))
    go('chat',c.id)
    if(a==='open')document.getElementById('reply-'+r.id)?.scrollIntoView({block:'center'})
    else {const f=files[+a];if(f)viewer.showCase(c.id,f.rel,f.image)}
   }
  }
  $('#hub-feedback',root).onclick=feedback
  $('.hub-tabs',root).onclick=e=>{if(e.target.dataset.state){filter.state=e.target.dataset.state;filter.take=60;refresh()}}
  $('.hub-search',root).oninput=e=>{const k=e.target.dataset.select||'q';filter[k]=e.target.value;if(k==='pid')focusId='';filter.take=60;refresh()}
  refresh()
 }
 function feedback(){
  const el=modal('导出测试反馈','<div class="stack hub-editor"><p class="light">'+esc([ctx.version,ctx.platform,ctx.arch].join(' · '))+'　只导出版本、平台和你填写的内容。不读取聊天、账号、日志或路径，不自动上传。</p><select><option>安装与启动</option><option>渠道连接</option><option>对话与工具</option><option>附件与交付</option><option>画布</option><option>其他</option></select><textarea rows="7" maxlength="3000" placeholder="操作步骤、预期结果、实际现象。请勿填写客户资料或账号信息。"></textarea><button class="btn primary">另存反馈文件</button></div>')
  $('button',el).onclick=async()=>{
   const description=$('textarea',el).value.trim()
   if(!description||Privacy.reason(description))return toast('请填写问题并移除敏感信息')
   try{if(await api('betaFeedback',{description,category:$('select',el).value})){closeBox();toast('已保存，请检查后自行分享。')}}catch(e){toast(e.message)}
  }
 }
 function bind(c){
  if($('#earlier'))$('#earlier').onclick=()=>earlier(c)
  if($('#notesBtn'))$('#notesBtn').onclick=()=>note(c)
  if($('#queueBtn'))$('#queueBtn').onclick=()=>queue(c)
 }
 async function saveReply(c,m,block,b){
  b.disabled=true
  try{
   if(running(c)||!save())return
   const item=await api('saveReply',{chat:c.id,run:m.run,block})
   if(!item?.rel||byChat(c.id)!==c)return
   m.deliveries=[item,...(m.deliveries||[])]
   const run=db.runs.find(r=>r.id===m.run);if(run)run.file=true
   if(!save())return
   if(page==='chat'&&focusId===c.id){
    const pos=$('.messages').scrollTop
    closeBox();render();$('.messages').scrollTop=pos
    toast('已存入成果 · '+item.name)
   }
  }catch(e){toast(e.message)}finally{b.disabled=false}
 }
 function tools(el,c,i){
  const m=c.messages[i]
  if(m.role==='assistant'&&m.run&&!m.error&&!running(c)){
   const b=document.createElement('button')
   b.className='pick';b.textContent='将完整回复保存为 Markdown'
   b.onclick=()=>saveReply(c,m,null,b)
   $('.stack',el).append(b)
  }
  $('#fork',el).onclick=()=>fork(c,i)
  $('#keepNote',el).onclick=()=>note(c,c.messages[i].text)
 }
 window.workspaceHub={memory,view,bind,tools,feedback,messages,saveReply}
})()
