'use strict'
function find(){
 const m=modal('全局搜索','<input type="search" id="glob" placeholder="搜索客户、项目、任务、对话与资源"><div class="basiclist" style="margin-top:10px"></div>',640)
 const input=$('#glob',m)
 let tab='全部'
 const scope=document.createElement('div');scope.className='cats';scope.innerHTML=['全部','任务','对话','项目','产物','资源库'].map(t=>'<button data-tab="'+t+'" class="minor" aria-pressed="'+(t===tab)+'">'+t+'</button>').join('')
 input.after(scope);scope.onclick=e=>{if(!e.target.matches('button'))return;tab=e.target.dataset.tab;for(const b of scope.children)b.setAttribute('aria-pressed',b.dataset.tab===tab);input.oninput()}
 input.oninput=()=>{
  let q=input.value.trim().toLowerCase().split(/\s+/),arr=[]
  const item=(type,ico,label,txt,action)=>{const cat=({calendar:'任务',folder:'项目',chat:'对话',file:'产物',layers:'资源库'})[ico];if((tab==='全部'||tab===cat)&&arr.length<80&&q.every(k=>[label,txt].join(' ').toLowerCase().includes(k)))arr.push('<button '+action+' class="pick">'+ic(ico)+'<span class="grow">'+esc(label)+'<span class="tiny">'+esc(type)+' · '+esc(String(txt).slice(0,110))+'</span></span>'+ic('chevron-right',15)+'</button>')}
  for(const p of db.projects)item('项目','folder',projectLabel(p),[p.stage,p.contact,p.note,...(p.decisions||[]).filter(d=>d.active).map(d=>d.text)].join(' '),'data-place="project" data-id="'+p.id+'"')
  for(const t of db.tasks.filter(t=>!t.removed))item('安排','calendar',t.title,[t.date,t.time,project(t.projectId)?.name,t.note].join(' '),'data-w="enter" data-id="'+t.id+'"')
  for(const c of chatUpdated())item((c.archived?'已归档 · ':'')+channel(c.provider),'chat',sessionsUI.title(c),[...sessionsUI.tasksFor(c).map(t=>t.title),c.title,...c.messages.map(x=>x.text)].join(' '),'data-place="chat" data-id="'+c.id+'"')
  for(const r of db.runs.filter(r=>sessionsUI.available(r)&&(r.file||r.mode==='生成图片')))item('产物','file',r.title,r.state,'data-place="chat" data-id="'+r.chat+'"')
  for(const a of db.assets)item(a.category,'layers',a.name,[a.tags,a.note,a.path,a.url,a.client,a.excerpt].join(' '),'data-place="library" data-id="'+a.id+'"')
  tools.forEach((t,i)=>item('设计工具','grid',t,'工具箱','data-w="tool" data-id="'+i+'"'))
  $('.basiclist',m).innerHTML=arr.join('')||'<div class="empty">没有匹配内容</div>'
 }
 input.focus();input.oninput();input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('.pick',m)?.click()}
}
async function switchAccount(action,input){
 if(dirty&&!save())return
 const r=await api('auth',{action,input})
 if(r.error&&action!=='logout')throw Error(r.error)
 location.reload()
}
function importChats(){return window.oneClickHistory()}
function settings(r){
 const slab=(title,desc,actions)=>'<section class="slab"><div class="row"><div class="grow"><h3>'+title+'</h3><p class="status-note">'+desc+'</p></div><div class="options">'+actions+'</div></div></section>'
 const button=(key,name)=>'<button class="btn" data-setting="'+key+'">'+name+'</button>'
 r.innerHTML='<div class="frame settingsbox"><h1>账户与设置</h1>'+
 slab(ctx.user?esc(ctx.user.account):'本机空间',ctx.user?'个人账户 · '+esc(ctx.user.member==='free'?'免费用户':ctx.user.member||'已登录')+'。资料仅在这台电脑 保存。':'可免登录使用。按当前保护规则，工作台不提交账号密码。',ctx.user?button('profile','个人资料')+button('logout','退出账户'):(ctx.canResume?button('resume','恢复会话'):''))+
 window.beeI18n.settingsHTML()+
 slab('内测与支持','本机检查，不自动上传反馈或安装更新。',button('quick','连接向导')+button('feedback','反馈问题')+button('release','核对新版'))+
 '<section class="slab"><div class="row"><h3 class="grow">首页称呼</h3><input style="width:180px" maxlength="14" id="nick" value="'+esc(db.prefs.nickname)+'" placeholder="得悟"></div><div class="row"><h3 class="grow">助理称呼</h3><input style="width:180px" maxlength="14" id="petName" value="'+esc(nickBot())+'" placeholder="小哔"><button class="btn" data-setting="nick">保存称呼</button></div><div class="row"><div class="grow">提醒与日结<p class="status-note">菜单栏运行时提醒，每天 01:00 整理本机任务和执行记录，错过后补做。</p></div><label class="row"><input type="checkbox" id="notice" '+(db.prefs.reminders?'checked':'')+'>到期提醒</label></div></section>'+
 '<section class="slab"><h3>操作权限</h3><p class="status-note">可直接查看本机工作目录、读取普通文件、新建文件和执行范围明确的本地命令。覆盖原件、删除、移动原件和额外外发会单独询问。下列目录用于工作台资料和默认工作区。</p><ul class="permission-roots" translate="no">'+(ctx.permissionRoots||[]).map(row=>'<li><code>'+esc(row.path)+'</code>'+(row.active?'':' · 当前不可用')+'</li>').join('')+'</ul><p class="status-note">Codex 在本对话下另存新版本。无法核实影响范围的脚本会要求确认或暂停。敏感资料会被拦截，切换渠道需确认。</p></section>'+
 '<section class="slab"><div class="row"><div class="grow"><h3>AI 渠道</h3><p class="status-note">切换渠道总会经过确认，登录方式和可用额度以原客户端为准。</p></div><button class="btn" id="defaultAI">默认 · '+channel(db.prefs.provider)+ic('down',14)+'</button></div>'+
 ['codex','workbuddy'].map(k=>'<div class="row"><div class="grow"><b>'+channel(k)+'</b><p class="status-note">'+(ctx.available[k]?'已找到本机组件':'本机未找到组件')+' · '+(k==='codex'?'使用 ChatGPT 订阅':'使用原账户积分')+'</p></div>'+button(k,k==='codex'?'检查登录方式':'连接 WorkBuddy')+'</div>').join('')+'</section>'+
 '<div id="channelPanel"></div>'+slab('数据与备份','自动保留最近一周的本机快照。手动导出为明文 JSON，含对话、画板和索引，不含源文件、凭据与成果文件。迁移备份还会带上可核对的附件、交付历史和手动保存的画布版本。导入后在画布 Agent 的「版本」中恢复副本。请妥善保管。',button('directory','打开目录')+button('restore','还原')+button('export','导出索引')+button('migrate','迁移备份')+button('recover','导入迁移包'))+
 slab('聊天记录','自动查找下载和桌面上的 ChatGPT 导出 ZIP 或 JSON，仅导入对话文字，跳过相同编号。',button('chooseHistory','另选文件')+button('import','一键导入'))+
 slab('得悟·BeeBeeDoing','个人工作台 '+esc(ctx.version)+' · '+(ctx.platform==='win32'?'Windows 64 位。可在托盘菜单退出。':(ctx.arch==='arm64'?'Apple 芯片':'Intel')+'。按 ⌘ Q 完全退出。'),button('license','第三方许可'))+'</div>'
 if(ctx.user)r.querySelector('.slab h3').setAttribute('translate','no')
 window.beeI18n.bindSettings(r,api)
 window.channelPanel.mount($('#channelPanel',r))
 $('#defaultAI').onclick=()=>chooseChannel(null)
 $('#notice').onchange=e=>{db.prefs.reminders=e.target.checked;save()}
 r.onclick=async e=>{
 const b=e.target.closest('[data-setting]');if(!b)return
 const k=b.dataset.setting
 if(k==='nick'){db.prefs.nickname=$('#nick').value.trim();db.prefs.assistant=$('#petName').value.trim()||'小哔';if(save()){side();toast('已保存')}}
 if(k==='login'||k==='register')return window.beeSign(k==='register')
 if(k==='profile')return window.beeProfile()
 if(k==='logout'&&confirm('退出账户并返回本机空间？'))return switchAccount('logout')
 if(k==='resume')return switchAccount('me')
 if(k==='quick')return window.channelPanel.quickStart()
 if(k==='feedback')return workspaceHub.feedback()
 if(['release','migrate','recover'].includes(k)){
  if(k!=='release'&&!save()){if(k==='migrate')await backupIndex();return}
  b.disabled=true
  try{const info=await api('portable',k);if(info?.reload)location.reload();else if(info?.message)modal('本机检查','<p>'+esc(info.message)+'</p>')}catch(e){toast(e.message)}finally{b.disabled=false}
  return
 }
 if(k==='directory')return api('openFolder')
 if(k==='restore'){
  if(dirty&&!save())return
  const restored=await api('restore')
  if(restored?.volume){
   const seen=new Set(db.chats.map(c=>c.id)),next=restored.volume.filter(c=>{if(seen.has(c.id))return false;seen.add(c.id);return true})
   if(!next.length)return toast('此分卷已导入，无需重复追加')
   if(!confirm('追加 '+next.length+' 条历史对话？只导入可信备份，不替换已有记录。'))return
   for(const row of next)db.chats.push(row)
   if(!save()){db.chats.splice(-next.length);return}
   side();toast('已追加 '+next.length+' 条对话')
  }else if(restored===true)location.reload()
 }
 if(k==='export')return backupIndex()
 if(k==='chooseHistory')return window.oneClickHistory(true)
 if(k==='import')return importChats()
 if(k==='license')return api('license')
 if(k==='codex'||k==='workbuddy'){
 if(k==='workbuddy')return window.channelPanel.setupBuddy()
 b.disabled=true;try{const result=await api('login',k);modal(channel(k),'<p class="light">'+esc(result.message||result.error||'已结束')+'</p>')}finally{b.disabled=false}
 }
 }
}
function summary(date){
 const done=db.tasks.filter(t=>t.done&&stamp(new Date(t.doneAt||t.updated))===date)
 const runs=db.runs.filter(r=>stamp(new Date(r.time))===date)
 const left=db.tasks.filter(t=>!t.removed&&!t.archived&&!t.done&&t.date&&t.date<=date)
 return {id:'summary-'+date,date,items:done.map(x=>x.title),runs:runs.length,passed:runs.filter(r=>r.state==='已验收').length,late:left.map(t=>t.title),updated:Date.now()}
}
function daily(r){
 const list=db.tasks.filter(t=>!t.removed&&!t.archived&&!t.done).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||order(a,b))
 const x=summary(today())
 function report(s){return '<div class="slab"><h3>'+esc(s.date)+'　工作回顾</h3><p class="status-note">完成 '+s.items.length+' 项安排　·　AI 请求 '+s.runs+' 次　·　已验收 '+s.passed+' 项</p>'+s.items.map(t=>'<p translate="no">'+esc(t)+'</p>').join('')+(s.late.length?'<div class="tiny" style="margin-top:8px">待跟进　'+esc(s.late.join('、'))+'</div>':'')+'</div>'}
 r.innerHTML='<div class="frame settingsbox"><div class="row"><h1>个人助理</h1><div class="spacer"></div><button class="btn" id="review">起草工作计划 '+ic('arrow-right',15)+'</button></div><p class="muted">根据当前空间的任务与 AI 请求整理。日结在本机生成，不额外消耗积分。</p>'+report(x)+'<div><div class="row"><h2>接下来要做的事</h2><div class="spacer"></div><button class="minor" data-w="task">'+ic('plus',15)+'添加</button></div>'+(list.map(t=>habit(t,(t.date?t.date.slice(5):'未排期')+' ')).join('')||'<div class="blank">暂无待办</div>')+'</div>'+db.summaries.slice(0,30).map(report).join('')+'</div>'
 $('#review').onclick=()=>{const c=addChat('','',db.prefs.provider,'请结合时间与重要程度，为下列工作拟一个执行计划。不要修改日程。\n'+list.slice(0,40).map(t=>[t.date,t.time,t.important?'重要':'',t.title].filter(Boolean).join(' ')).join('\n'));save();go('chat',c.id)}
}
function reminders(){
 if(!db)return
 const now=new Date(),day=today()
 let touched=false
 if(day!==prevDay){if(selected===prevDay)selected=day;prevDay=day;if(page==='home'&&!$('#modal').open)render()}
 if(daybook.rollover(now))touched=true
 if(db.prefs.reminders){
 const alerts=[]
 for(const t of db.tasks){
 if(t.removed||t.archived||t.done||!t.date||!(Number(t.remind)>=0))continue
 let key=[t.date,t.time,t.remind].join('-')
 let due=new Date(t.date+'T'+(t.time||'09:00')+':00').getTime()-Number(t.remind)*60000
 if(!isNaN(due)&&now.getTime()>=due&&t.ping!==key){t.ping=key;touched=true;alerts.push(t)}
 }
 if(alerts.length){const n=alerts.length>1?'有 '+alerts.length+' 项日程待关注':(alerts[0].time||'全天')+' '+alerts[0].title
 toast(n);api('alert',{text:n,task:alerts.length===1?alerts[0].id:''})}
 }
 if(touched)save()
}
function notifications(){
 const upcoming=db.tasks.filter(t=>!t.removed&&!t.archived&&!t.done&&t.date).sort((a,b)=>a.date.localeCompare(b.date)||order(a,b))
 modal('消息与提醒','<div class="basiclist">'+db.runs.filter(r=>sessionsUI.available(r)&&['待验收','需核对'].includes(r.state)).map(r=>'<button data-place="runs" class="pick">'+ic('run')+'<span>'+esc(r.state+' · '+r.title)+'</span></button>').join('')+upcoming.map(t=>'<button class="pick" data-w="enter" data-id="'+t.id+'">'+ic(t.important?'star':'calendar')+'<span>'+esc(t.title)+'<span class="tiny">'+esc([t.date,t.time,t.remind>=0?t.remind===0?'准时提醒':'提前 '+t.remind+' 分钟':'未开启提醒'].join(' '))+'</span></span></button>').join('')+'</div><div class="foot"><button class="btn" data-place="calendar">查看日历</button></div>')
 if(!$('#modal .basiclist').children.length)$('#modal .basiclist').innerHTML='<p class="empty">暂无待确认事项</p>'
}
function createMenu(){
 const m=modal('新建工作','<div class="basiclist">'+[['task','calendar','任务或日程'],['project','folder','项目'],['newchat','chat','AI 对话'],['board','grid','打开画布'],['resource','layers','打开资源库']].map(([k,i,n])=>'<button class="pick" data-w="'+k+'">'+ic(i)+n+'<span class="spacer"></span>'+ic('chevron-right',14)+'</button>').join('')+'</div>',405)
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-place],[data-w]');if(!b)return
 const a=b.dataset,id=a.id||''
 if(a.place==='chats')sessionsUI.reset()
 if(a.place)return go(a.place,id)
 switch(a.w){
 case 'fold':sidebarFolded=!sidebarFolded;db.prefs.fold=sidebarFolded;side();save();break
 case 'task':quickTask(page==='project'?focusId:'',page==='home'?selected:today());break
 case 'enter':enterWork('t',id);break
 case 'ledger':ledgerDetail();break
 case 'filter':filterPanel();break
 case 'calendarDay':planner.showDay(id);break
 case 'studio':return launchStudio()
 case 'edit':planner.task(id);break
 case 'showday':planner.showDay(selected);break
 case 'newchat':newChat(page==='project'?focusId:page==='chat'?byChat(focusId)?.projectId||'':'');break
 case 'project':planner.project();break
 case 'resource':go('library');break
 case 'board':return launchStudio()
 case 'tool':closeBox();await api('tool',toolIds[Number(id)]);break
 case 'plan':case 'client':case 'out':{const msg=await api(a.w==='out'?'output':a.w,id);if(msg)toast(msg);break}
 case 'import':await importChats();break
 case 'tick':{
 const t=projectTask(id);if(!t)return
 if(!t.done&&db.tasks.some(x=>x.parentId===id&&!x.done)&&!confirm('仍有子任务未完成，单独完成当前任务？'))return
 t.done=!t.done;t.doneAt=t.done?Date.now():0;t.updated=Date.now();save();render();break
 }
 case 'find':find();break
 case 'notifications':notifications();break
 case 'create':createMenu();break
 }
})
document.addEventListener('keydown',e=>{
 if(!db||!(ctx.platform==='win32'?e.ctrlKey:e.metaKey)||e.isComposing||$('#modal').open)return
 if(e.key==='k'){e.preventDefault();find()}
 if(e.key==='n'){e.preventDefault();newChat(page==='project'?focusId:'')}
})
window.addEventListener('beforeunload',e=>{if(dirty&&!save()){e.preventDefault();e.returnValue=false}})
window.addEventListener('error',e=>toast(e.message))
window.addEventListener('unhandledrejection',e=>toast(e.reason?.message||'操作没有完成'))
native.listen((ev,x)=>{if(!db)return;if(ev==='shared')return sharedDesk.request(x);if(ev==='buddyModels'){ctx.buddyCatalog=x;codexPicker.display()}if(ev==='models'){ctx.catalog=x;codexPicker.display()}if(ev==='ai')receive(x);if(ev==='new')quickTask();if(ev==='notice')x&&projectTask(x)?planner.task(x):notifications();if(ev==='settings')go('settings')})
async function boot(){
 ctx=await api('load');window.beeI18n.init(ctx.lang);db=ctx.db||fresh()
 if(ctx.startChats){page='chats';focusId='live'}
 for(const c of db.chats)if(!c.provider)c.provider='codex'
 db.boards??=[];db.prefs.started??=today();sidebarFolded=!!db.prefs.fold
 for(const r of db.runs)if(r.state==='运行中'){r.state='需核对';const msg=byChat(r.chat)?.messages.find(m=>m.run===r.id);if(msg){msg.error=true;msg.text='上次请求中断，结果待核对。请先查看原渠道，避免重复扣费。'}}
 if((!ctx.startChats||!ctx.db)&&!save())throw Error('工作台无法保存，请检查可用空间和权限')
 render();if(!ctx.startChats)reminders();setInterval(reminders,30000)
 if(ctx.firstUse)chooseFirstLanguage()

}
boot().catch(err=>{$('#view').innerHTML='<div class="empty"><h2>没有覆盖现有数据</h2><p>'+esc(err.message)+'</p><br><button class="btn" id="recoverDir">打开工作区目录</button></div>';$('#recoverDir').onclick=()=>api('openFolder')})



