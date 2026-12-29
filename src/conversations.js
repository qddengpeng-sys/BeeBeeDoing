'use strict'
const sessionsUI=(()=>{
 const status=c=>c.removed?'bin':c.archived?'archive':'live'
 const locked=c=>!!(running(c)||c._submitting||viewer.pending(c))
 const available=r=>!byChat(r.chat)?.removed
 // Index the two legacy directions plus historical local replies. Displaying a
 // relationship never rewrites a title, task, message or project association.
 const ids=v=>Array.isArray(v)?v:[]
 const sameProject=(a,b)=>(a.projectId||'')===(b.projectId||'')
 const refs=c=>new Set(c.messages.flatMap(m=>m.role==='assistant'&&m.ref?.task&&m.ref?.taskCreated!==false?[m.ref.task]:[]))
 function related(t,c,history){
   if(!sameProject(t,c)||ids(t.detachedChats).includes(c.id))return false
   return c.taskId===t.id||t.chatId===c.id||ids(t.linkedChats).includes(c.id)||(history||refs(c)).has(t.id)
 }
 const orderedTasks=(arr,c)=>arr.sort((a,b)=>Number(b.id===c.taskId)-Number(a.id===c.taskId)||Number(!!a.archived)-Number(!!b.archived)||recent(a,b))
 const orderedChats=(arr,t)=>arr.sort((a,b)=>Number(!!a.archived)-Number(!!b.archived)||Number(b.id===t.chatId)-Number(a.id===t.chatId)||recent(a,b))
 function tasksFor(c){
   if(!c)return []
   const r=refs(c)
   return orderedTasks(db.tasks.filter(t=>!t.removed&&related(t,c,r)),c)
 }
 function chatsFor(t){
   if(!t||t.removed)return []
   return orderedChats(db.chats.filter(c=>!c.removed&&related(t,c)),t)
 }
 function index(){
   const byChat=new Map(),byTask=new Map(),tasks=new Map(db.tasks.filter(t=>!t.removed).map(t=>[t.id,t]))
   const direct=new Map()
   for(const t of tasks.values())for(const key of [t.chatId,...ids(t.linkedChats)])if(key){
     if(!direct.has(key))direct.set(key,[])
     direct.get(key).push(t.id)
   }
   for(const c of db.chats){
     const r=refs(c),list=[]
     for(const id of new Set([c.taskId,...(direct.get(c.id)||[]),...r])){
       const t=tasks.get(id)
       if(!t||!related(t,c,r))continue
       list.push(t)
       if(!c.removed){
         if(!byTask.has(t.id))byTask.set(t.id,[])
         byTask.get(t.id).push(c)
       }
     }
     byChat.set(c.id,orderedTasks(list,c))
   }
   for(const [id,list] of byTask)orderedChats(list,tasks.get(id))
   return {byChat,byTask}
 }
 const generic=c=>!c.title||/^(新建安排|新对话|新建日程|新建任务)$/.test(c.title.trim())
 const firstLine=c=>String(c.messages.find(m=>m.role==='user'&&!m.local&&m.text?.trim())?.text||c.draft||'').replace(/\s+/g,' ').slice(0,55)
 const title=(c,linked)=>!generic(c)?c.title:(linked||tasksFor(c))[0]?.title||firstLine(c)||c.title||'新对话'
 const stateLabel=x=>x.removed?'回收站':x.archived?'已归档':x.done?'已完成':''
 function bind(t,c,primary=false){
   if(t.removed||c.removed||!sameProject(t,c))return false
   const all=new Set([...ids(t.linkedChats),t.chatId,c.id].filter(Boolean))
   t.linkedChats=[...all]
   t.detachedChats=ids(t.detachedChats).filter(id=>id!==c.id)
   if(primary||!t.chatId||byChat(t.chatId)?.removed)t.chatId=c.id
   if(!c.taskId||!projectTask(c.taskId)||projectTask(c.taskId).removed)c.taskId=t.id
   return true
 }
 function unbind(t,c){
   t.linkedChats=ids(t.linkedChats).filter(id=>id!==c.id)
   // A detached link must not return on reload because an immutable message
   // still mentions the old task. Re-linking removes this exception.
   if(refs(c).has(t.id))t.detachedChats=[...new Set([...ids(t.detachedChats),c.id])]
   if(c.taskId===t.id)c.taskId=''
   if(t.chatId===c.id)t.chatId=''
 }
 function detach(c){
   const r=refs(c)
   for(const t of db.tasks)if(related(t,c,r)||t.chatId===c.id||ids(t.linkedChats).includes(c.id))unbind(t,c)
   c.taskId=''
 }
 function detachTask(t){
   for(const c of db.chats)if(related(t,c)||c.taskId===t.id)unbind(t,c)
   t.chatId='';t.linkedChats=[]
 }
 function setPrimary(t,cid){
   if(!cid){detachTask(t);return}
   const c=byChat(cid)
   if(c)bind(t,c,true)
 }
 function resume(t,c){
   // A legacy chat may use taskId as its only link. Preserve it before
   // changing focus. Never opt back into sharing if context is switched off.
   if(c.taskId!==t.id&&related(t,c)&&!c.archived&&c.provider!=='snapshot'&&!locked(c)){
     const old=projectTask(c.taskId),before=old?.linkedChats,key=c.taskId
     if(old&&related(old,c)&&old.chatId!==c.id&&!ids(before).includes(c.id))
       old.linkedChats=[...ids(before),c.id]
     c.taskId=t.id
     if(!save()){c.taskId=key;if(old)old.linkedChats=before;return}
   }
   go('chat',c.id)
 }
 // The task menu and the chat menu use the same links. Adding a second
 // conversation never replaces an existing conversation or sends its content.
 function manage(kind,source){
   const fromChat=kind==='task'
   const box=modal(fromChat?'关联任务':'任务对话','<div class="link-owner"></div><input type="search" id="linkQuery" placeholder="'+(fromChat?'搜索同项目的任务':'搜索同项目的对话')+'"><div id="linkRows"></div><div class="foot"><button id="linkNew" class="btn">'+ic('plus',15)+(fromChat?'新建关联任务':'新建任务对话')+'</button><span class="spacer"></span><button id="linkDone" class="btn primary">完成</button></div>',550)
   const q=$('#linkQuery',box),list=$('#linkRows',box)
   const pair=x=>fromChat?[x,source]:[source,x]
   const member=id=>fromChat?projectTask(id):byChat(id)
   const paintLinks=()=>{
     $('.link-owner',box).textContent=[projectLabel(project(source.projectId))||'独立事项',fromChat?title(source):source.title].join(' · ')
     const match=q.value.trim().toLowerCase(),linked=fromChat?tasksFor(source):chatsFor(source)
     const relatedIds=new Set(linked.map(x=>x.id))
     const matches=x=>!match||[x.title,fromChat?x.date:title(x)].join(' ').toLowerCase().includes(match)
     const found=(fromChat?db.tasks:db.chats).filter(x=>!x.removed&&!x.archived&&sameProject(source,x)&&!relatedIds.has(x.id)&&(fromChat||x.provider!=='snapshot')&&matches(x)).sort(recent)
     const row=(x,linked)=>{
       const [t,c]=pair(x),label=fromChat?t.title:title(c)
       const sub=[stateLabel(x),...(fromChat?[t.date||'未排期',t.time,t.stage]:[channel(c.provider),c.messages.length+' 条消息',pretty(c.updated)])].filter(Boolean).join(' · ')
       return '<div class="link-choice"><button class="pick" data-open-'+kind+'="'+esc(x.id)+'">'+ic(fromChat?'tasks':'chat',16)+'<span class="grow"><span class="cut">'+esc(label)+'</span><span class="tiny cut">'+esc(sub)+'</span></span></button>'+
         '<button class="minor" data-'+(linked?'drop':'add')+'-'+kind+'="'+esc(x.id)+'" '+(locked(c)?'disabled title="请先等待对话结束"':'')+'>'+(linked?'解除关联':'关联')+'</button></div>'
     }
     const section=(name,arr,on)=>'<h3>'+name+' <small>'+arr.length+'</small></h3>'+arr.map(x=>row(x,on)).join('')
     list.innerHTML=section('已关联',linked.filter(matches),true)+section('可关联',found,false)+(!found.length?'<div class="link-tip">'+(match?'没有其他匹配项':'暂无其他'+(source.projectId?'同项目':'独立')+(fromChat?'任务':'对话'))+'</div>':'')
   }
   list.onclick=e=>{
     const button=e.target.closest('button');if(!button||button.disabled)return
     const op=['open','add','drop'].find(k=>button.hasAttribute('data-'+k+'-'+kind))
     if(!op)return
     const target=member(button.getAttribute('data-'+op+'-'+kind))
     if(!target||target.removed||!sameProject(source,target)||source.removed)return
     const [t,c]=pair(target)
     if(op==='open')return fromChat?planner.task(t.id):resume(t,c)
     if(locked(c))return toast('请先等待对话结束')
     const previous={linkedChats:t.linkedChats,detachedChats:t.detachedChats,chatId:t.chatId},oldTask=c.taskId
     if(op==='drop')unbind(t,c)
     else if(!bind(t,c))return
     if(!save()){Object.assign(t,previous);c.taskId=oldTask;return}
     render();paintLinks()
   }
   q.oninput=paintLinks
   $('#linkNew',box).onclick=()=>fromChat?planner.task('',{projectId:source.projectId||'',chatId:source.id}):newChat(source.projectId,source.id)
   $('#linkDone',box).onclick=closeBox
   paintLinks()
 }
 function enterTask(t,choose=false){
   if(!t||t.removed)return toast('请先恢复任务')
   const linked=chatsFor(t)
   if(choose||linked.length>1||linked[0]?.archived||linked[0]?.provider==='snapshot')return manage('chat',t)
   if(!linked.length)return newChat(t.projectId,t.id)
   resume(t,linked[0])
 }
 const titles={live:'当前对话',tasks:'任务对话',archive:'已归档',bin:'回收站'}
 let group='live',query='',shown=60
 const vacant=c=>status(c)==='live'&&!locked(c)&&!c.messages.length&&!c.draft?.trim()&&!c.attachments?.length&&!c.canvasLinks?.length&&!c.projectId&&!c.taskId&&!tasksFor(c).length&&!c.pinned&&c.title==='新对话'&&!db.runs.some(r=>r.chat===c.id)&&!db.tasks.some(t=>t.chatId===c.id)
 const button=(op,label,icon,busy=false,full=false)=>'<button type="button" class="'+(full?'minor':'iconbtn')+' act-'+op+'" data-session="'+op+'" aria-label="'+label+'" title="'+(busy?'请等当前任务结束':label)+'" '+(busy?'disabled':'')+'>'+ic(icon,16)+(full?'<span>'+label+'</span>':'')+'</button>'
 function actions(c,thread=false,linked){
  const busy=locked(c)
  if(c.removed)return button('restore','恢复','undo',false,true)+button('purge','彻底删除','trash')
  const count=(linked||tasksFor(c)).length
  const taskButton=c.provider==='snapshot'?'':button('tasks',count?'任务 · '+count:'关联任务','tasks',false,true)
  return taskButton+(thread?'':button('pin',c.pinned?'取消置顶':'置顶','pin')+button('rename','编辑','pencil',busy))+
   button('archive',c.archived?'取消归档':'归档',c.archived?'undo':'archive',busy,!thread)+button('remove','删除','trash',busy,!thread)
 }
 function ask(title,text,label,fn){
  const d=modal(title,'<p class="session-confirm">'+esc(text)+'</p><div class="foot"><button class="btn" id="cancelSession">取消</button><button class="btn danger" id="confirmSession">'+label+'</button></div>',440)
  $('#cancelSession',d).onclick=closeBox
  $('#confirmSession',d).onclick=fn
  $('#cancelSession',d).focus()
 }
 function emptyBin(){
  const chats=db.chats.filter(c=>c.removed),tasks=db.tasks.filter(t=>t.removed)
  if(!chats.length&&!tasks.length)return
  const t=beeI18n.t,counts=t('已删除对话')+' · '+chats.length+'　'+t('已删除任务')+' · '+tasks.length
  const alert=t('将永久删除回收站中的所有对话、对应执行记录和任务，包括搜索未显示的内容。此操作无法撤销。')+' '+t('保留原始文件、画布作品、备份和外部平台记录。')
  ask(t('清空回收站？'),counts+'\n'+alert,t('确认清空'),()=>{
   // Recheck the exact snapshot after the dialog, independent of filters and paging.
   const match=(all,items)=>all.filter(o=>o.removed).length===items.length&&items.every(o=>o.removed&&all.includes(o))
   if(page!=='chats'||group!=='bin'||!match(db.chats,chats)||!match(db.tasks,tasks)){
    closeBox();render();return toast(t('回收站内容有变，请重新确认。'))
   }
   change(chats,'purge',tasks)
  })
 }
 function change(list,op,removedTasks=null){
  if(list.some(c=>!db.chats.includes(c)||op!=='pin'&&locked(c)))return toast('请等对话或附件处理结束。')
  const chats=db.chats,runs=db.runs,tasks=db.tasks,from=page,hidden=db.hiddenCanvasTopics
  const ids=new Set(list.map(x=>x.id))
  const taskIds=new Set((removedTasks||[]).map(t=>t.id))
  const survivors=taskIds.size?chats.filter(c=>!ids.has(c.id)&&taskIds.has(c.taskId)):[]
  if(survivors.some(locked))return toast('请等对话或附件处理结束。')
  const linked=survivors.map(c=>[c,c.taskId])
  const before=list.map(c=>({c,state:{pinned:c.pinned,archived:c.archived,removed:c.removed,removedAt:c.removedAt}}))
  let note
  if(op==='purge'){
   if(!list.every(c=>c.removed))return
   db.hiddenCanvasTopics=[...(hidden||[]),...list.flatMap(c=>(c.canvasLinks||[]).filter(l=>l.legacy))]
   db.chats=chats.filter(c=>!ids.has(c.id));db.runs=runs.filter(r=>!ids.has(r.chat))
   for(const [c] of linked)c.taskId=''
   db.tasks=tasks.filter(t=>!taskIds.has(t.id)).map(t=>{
     if(taskIds.has(t.parentId))t={...t,parentId:''}
     if(!ids.has(t.chatId)&&![...(t.linkedChats||[]),...(t.detachedChats||[])].some(k=>ids.has(k)))return t
     return {...t,chatId:ids.has(t.chatId)?'':t.chatId,linkedChats:(t.linkedChats||[]).filter(k=>!ids.has(k)),detachedChats:(t.detachedChats||[]).filter(k=>!ids.has(k))}
   })
   note=removedTasks?'已清空回收站':'已从本机对话列表彻底删除'
  }else for(const c of list){
   if(op==='pin'){c.pinned=!c.pinned;note=c.pinned?'已置顶':'已取消置顶'}
   if(op==='archive'){c.archived=!c.archived;note=c.archived?'已移入「已归档」':'已恢复到当前对话'}
   if(op==='remove'){c.removed=true;c.removedAt=Date.now();note='已将 '+list.length+' 条对话移至回收站'}
   if(op==='restore'){c.removed=false;c.removedAt=0;c.archived=false;note='已恢复到当前对话'}
  }
  if(!save()){
   db.chats=chats;db.runs=runs;db.tasks=tasks;db.hiddenCanvasTopics=hidden
   for(const [c,tid] of linked)c.taskId=tid
   for(const {c,state} of before)Object.assign(c,state)
   return
  }
  if(removedTasks){query='';shown=60;const search=$('#chatq');if(search)search.value=''}
  closeBox()
  if(from==='chat'&&op==='remove'){group='live';query='';go('chats')}
  else if(from==='chats')paint()
  else render()
  if(from==='chats')side()
  toast(note)
 }
 function act(c,op){
  if(!c||!db.chats.includes(c))return
  if(op==='tasks'&&!c.removed)return manage('task',c)
  if(op==='rename')return editChat(c)
  if(op==='remove')return ask('移到回收站？','「'+c.title+'」可以从 AI 对话的回收站恢复。关联任务、附件和原平台记录都会保留。','移到回收站',()=>change([c],op))
  if(op==='purge'&&c.removed)return ask('彻底删除这条对话？','这会从当前工作区删除「'+c.title+'」和对应的执行记录，无法从回收站找回。已有备份、成果、附件及外部平台记录不受影响。','确认彻底删除',()=>change([c],op))
  if(['pin','archive','restore'].includes(op))change([c],op)
 }
 function paint(){
  const box=$('#sessions')
  if(!box)return
  const links=index().byChat
  const show=(c,g)=>g==='tasks'?!c.removed&&links.get(c.id).length>0:status(c)===g
  const ordered=[...db.chats].sort((a,b)=>group==='bin'?(b.removedAt||b.updated)-(a.removedAt||a.updated):Number(!!b.pinned)-Number(!!a.pinned)||recent(a,b))
  const q=query.trim().toLowerCase()
  const rows=ordered.filter(c=>show(c,group)&&(!q||[c.title,projectLabel(project(c.projectId)),c.draft,...links.get(c.id).map(t=>t.title)].join(' ').toLowerCase().includes(q)||c.messages.some(m=>(m.text||'').toLowerCase().includes(q))))
  $('#sessionTabs').innerHTML=Object.entries(titles).map(([k,v])=>'<button data-group="'+k+'" aria-pressed="'+(group===k)+'">'+v+' <small>'+db.chats.filter(c=>show(c,k)).length+'</small></button>').join('')+'<span class="spacer"></span>'+(group==='live'&&rows.some(vacant)?'<button id="vacant" title="仅清理当前列表中无内容、无草稿且未关联项目或任务的空对话">'+ic('trash',14)+'清理空对话</button>':'')
  if(group==='bin'){
   const b=document.createElement('button');b.id='removedTasks';b.type='button'
   b.textContent='已删除任务 · '+db.tasks.filter(t=>t.removed).length
   b.onclick=e=>{e.stopPropagation();planner.taskBin()}
   const empty=document.createElement('button');empty.id='emptyBin';empty.type='button'
   empty.innerHTML=ic('trash',15)+'<span>清空回收站</span>'
   empty.disabled=!db.chats.some(c=>c.removed)&&!db.tasks.some(t=>t.removed)
   empty.onclick=e=>{e.stopPropagation();emptyBin()}
   $('#sessionTabs').append(b,empty)
  }
  box.innerHTML=rows.slice(0,shown).map(c=>{
   const last=c.messages.at(-1),label=last?.role==='assistant'&&!last.local&&last.provider===c.provider?last.model||last.requestedModel:''
   const linked=links.get(c.id),name=title(c,linked)
   const detail=linked.map(t=>t.title+(stateLabel(t)?'（'+stateLabel(t)+'）':'')).join(' · ')
   const hint=generic(c)&&linked.length?firstLine(c):''
   const task=linked.length?'<span class="task-memo cut" title="'+esc(detail)+'">'+ic('tasks',13)+' '+esc(name===linked[0].title&&linked.length===1?['任务对话',stateLabel(linked[0]),hint].filter(Boolean).join(' · '):detail)+'</span>':''
   return '<div class="session-row'+(c.pinned?' pinned':'')+'" data-sid="'+c.id+'"><button type="button" class="pick session-open" '+(c.removed?'data-session="inspect"':'data-place="chat" data-id="'+c.id+'"')+'>'+ic(c.pinned?'pin':c.archived?'archive':'chat',17)+'<span class="grow"><span class="cut session-name">'+esc(name)+'</span>'+task+'<span class="tiny cut">'+esc([c.archived&&'已归档',channel(c.provider),label||c.provider==='codex'&&c.codexModel,projectLabel(project(c.projectId)),c.messages.length+' 条消息',running(c)?'运行中':c.draft?'有草稿':''].filter(Boolean).join(' · '))+'</span></span></button><time class="tiny">'+pretty(c.removedAt||c.updated)+'</time><div class="row session-actions">'+actions(c,false,linked)+'</div></div>'
  }).join('')+(rows.length>shown?'<button class="btn" data-more>继续加载 · 还有 '+(rows.length-shown)+' 条</button>':'')||'<div class="empty">'+(q?'没有匹配的对话':group==='bin'?(db.tasks.some(t=>t.removed)?'暂无已删除的对话':'回收站是空的'):group==='archive'?'暂无已归档对话':'还没有对话')+'</div>'
 }
 function mount(){
  if(focusId in titles)group=focusId
  const q=$('#chatq'),box=$('#sessions')
  q.placeholder='搜索任务、项目、对话标题或正文'
  box.insertAdjacentHTML('beforebegin','<div class="cats" id="sessionTabs"></div>')
  q.value=query
  q.oninput=()=>{query=q.value;shown=60;paint()}
  $('#sessionTabs').onclick=e=>{
   const b=e.target.closest('button');if(!b)return
   if(b.id==='vacant'){
    const list=db.chats.filter(vacant).filter(c=>!query.trim()||c.title.toLowerCase().includes(query.trim().toLowerCase()))
    if(list.length)ask('清理 '+list.length+' 条空对话？','只处理没有消息、草稿、附件、项目和任务的「新对话」，清理后可以恢复。','移到回收站',()=>change(list.filter(vacant),'remove'))
   }else {focusId=group=b.dataset.group;query=q.value='';shown=60;paint();side()}
  }
  box.onclick=e=>{
   if(e.target.closest('[data-more]')){shown+=60;paint();return}
   const op=e.target.closest('[data-session]')?.dataset.session
   if(!op)return
   const c=byChat(e.target.closest('[data-sid]').dataset.sid)
   if(op==='inspect'){
    const d=modal(c.title,'<p class="tiny">回收站 · 恢复后可继续对话</p><div class="session-review">'+esc(c.messages.slice(-6).map(m=>(m.role==='user'?'我':'助理')+'　'+m.text.slice(0,500)).join('\n\n')||c.draft||'暂无消息')+'</div><div class="foot">'+actions(c)+'</div>')
    d.onclick=e=>{const op=e.target.closest('[data-session]')?.dataset.session;if(op)act(c,op)}
   }else act(c,op)
  }
  paint()
 }
 return {mount,actions,act,resume,available,tasksFor,chatsFor,index,title,detach,detachTask,setPrimary,enterTask,reset(){group='live';query='';shown=60}}
})()
