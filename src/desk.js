'use strict'
let filters={state:'全部状态',since:0,cat:'全部',all:false}
const activeFilter=()=>filters.state!=='全部状态'||filters.since||filters.cat!=='全部'
function workItems(){
 const all=[],seen=new Set(),projectSet=new Set(),links=sessionsUI.index()
 function add(kind,v,chat,p,title,info){
  const t=kind==='t'?v:null
  const a=chat?.messages?.flatMap(m=>[...(m.images||[]),...(m.attachments||[])]).reverse().find(a=>a?.image&&a.id)
  const last=chat&&db.runs.find(r=>r.chat===chat.id)
  const state=v.removed?'回收站':v.archived?'已归档':v.done?'已完成':running(chat)?'进行中':last?.state==='需核对'?'失败':last?.state==='待验收'?'待验收':t?.date&&(t.endDate||t.date)<today()?'已逾期':t?'待处理':'进行中'
  const cat=v.category||categoryOf([title,p?.name,p?.stage].join(' '))
  all.push({kind,v,p,t,chat,title,info,state,cat,a,chatCount:t?links.byTask.get(t.id)?.length||0:0})
 }
 for(const t of db.tasks){
   const matches=links.byTask.get(t.id)||[],c=matches.find(c=>!c.archived),p=project(t.projectId)
   if(!t.done&&!t.removed&&!t.archived)for(const match of matches)if(!match.archived)seen.add(match.id)
   if(p&&!t.done&&!t.removed&&!t.archived)projectSet.add(p.id)
   add('t',t,c,p,t.title,[p?.name,t.stage||t.type].filter(Boolean).join(' · '))
 }
 for(const c of db.chats){
  if(seen.has(c.id)||c.provider==='snapshot'||(!c.draft&&!c.messages.length))continue
  const p=project(c.projectId)
  if(p&&!c.archived&&!c.removed)projectSet.add(p.id)
  add('c',c,c,p,sessionsUI.title(c,links.byChat.get(c.id)),[p?.name,c.expertName||channel(c.provider)].filter(Boolean).join(' · '))
 }
 for(const p of db.projects)if(!projectSet.has(p.id)||p.archived||p.removed)add('p',p,null,p,p.name,projectLabel(p).includes(' · ')?p.client:p.stage||'进行中的项目')
 const rank=x=>x.v.pinned?0:x.state==='已逾期'?1:x.t&&onDay(x.t,today())?2:x.v.important?3:x.t?.date?4:5
 return all.sort((a,b)=>rank(a)-rank(b)||(a.t?.date||'9999').localeCompare(b.t?.date||'9999')||order(a.v,b.v)||recent(a.v,b.v))
}
function filterPanel(){
 const m=modal('筛选当前事项','<div class="stack"><label class="field">工作状态<select id="fst">'+['全部状态','进行中','待处理','已完成','已逾期','计划中','待验收','失败','已归档','回收站'].map(k=>'<option>'+k+'</option>').join('')+'</select></label><label class="field">更新时间<select id="fdt"><option value="0">全部时间</option><option value="1">今天</option><option value="7">最近 7 天</option><option value="30">最近 30 天</option></select></label></div><div class="foot"><button class="btn" id="frst">重置筛选</button><button class="btn primary" id="fok">查看事项</button></div>',380)
 const st=$('#fst'),dt=$('#fdt');st.value=filters.state;dt.value=filters.since
 $('#frst').onclick=()=>{filters={state:'全部状态',since:0,cat:'全部',all:false};go('home')}
 $('#fok').onclick=()=>{filters={...filters,state:st.value,since:+dt.value,all:true};go('home')}
}
function ledgerSummary(list=db.ledger||[]){
 const pos=list.reduce((a,l)=>a+Math.max(0,l.cents),0),neg=list.reduce((a,l)=>a-Math.min(0,l.cents),0)
 return '<div class="financeRow">'+[['收款',pos],['支出',neg],['利润',pos-neg]].map(([t,c])=>'<div><span class="tiny">'+t+'</span><b>¥'+money(c)+'</b></div>').join('')+'</div>'
}
const monthly=()=> (db.ledger||[]).filter(x=>x.date.startsWith(today().slice(0,7)))
function ledgerDetail(){
 const m=modal('工作室收支','<div class="stack"><div class="row"><select id="period" style="width:auto"><option value="month">本月</option><option value="all">全部时间</option></select><span class="muted">只统计你主动记录的收支</span></div><div id="ledgerList"></div><form class="row" id="addMoney"><input placeholder="例如「包装设计收到 8000 元」" maxlength="120" required><button class="btn primary">记一笔</button></form></div>',625)
 const draw=()=>{
  const list=$('#period',m).value==='month'?monthly():db.ledger||[]
  $('#ledgerList',m).innerHTML=ledgerSummary(list)+'<div class="section">'+categories.map(k=>{const sub=list.filter(x=>x.category===k);return sub.length?'<div class="row ledgerline"><b class="grow">'+k+'</b><span>收款 ¥'+money(sub.reduce((v,x)=>v+Math.max(0,x.cents),0))+'</span><span>支出 ¥'+money(sub.reduce((v,x)=>v-Math.min(0,x.cents),0))+'</span></div>':''}).join('')+'</div><div class="section"><h3>明细</h3>'+([...list].reverse().map(x=>'<div class="row ledgerline"><span class="tiny">'+esc(x.date)+'</span><span class="grow cut">'+esc(x.memo)+'</span><b>'+money(x.cents)+'</b><button class="minor" data-void="'+x.id+'">撤销</button></div>').join('')||'<p class="muted">暂无记录</p>')+'</div>'
 }
 $('#period',m).onchange=draw
 m.onclick=e=>{const b=e.target.closest('[data-void]');if(b&&confirm('撤销这笔本机记录？')){const was=db.ledger;db.ledger=db.ledger.filter(a=>a.id!==b.dataset.void);if(!save()){db.ledger=was;return}render();draw()}}
 $('#addMoney',m).onsubmit=e=>{e.preventDefault();const inp=$('input',m),x=recordMoney(inp.value,'');if(!x)return toast('请写明收入或支出和金额');db.ledger??=[];db.ledger.push(x);if(!save()){db.ledger.pop();return}inp.value='';render();draw()}
 draw()
}
function workMenu(x){
 const {v,kind,t}=x
 const ops=v.removed?[['restore','undo','恢复到当前事项']]:[
 [v.done?'reopen':'finish','check',v.done?'重新打开':'标为已完成'],['pin','pin',v.pinned?'取消置顶':'置顶'],['rename','pencil','重命名与分类'],['archive','archive',v.archived?'取消归档':'归档'],[kind==='t'?'edit':'detail',kind==='t'?'calendar':'folder',kind==='t'?'修改日程和提醒':kind==='c'?'会话设置':'项目详情'],['remove','trash','移到回收站']]
 const m=modal(x.title.slice(0,35),'<div class="basiclist">'+ops.map(([a,i,n])=>'<button data-menu="'+a+'" class="pick">'+ic(i,16)+n+'</button>').join('')+'</div>',345)
 m.onclick=e=>{
  const a=e.target.closest('[data-menu]')?.dataset.menu;if(!a)return
  if(kind==='c'&&['archive','restore','remove','pin'].includes(a))return sessionsUI.act(v,a)
  if(a==='edit')return planner.task(v.id)
  if(a==='detail')return kind==='c'?editChat(v):go('project',v.id)
  if(a==='rename'){
   const z=modal('重命名与分类','<form class="stack"><input value="'+esc(x.title)+'" maxlength="180" required><select>'+categories.map(k=>'<option>'+k+'</option>').join('')+'</select><button class="btn primary">保存</button></form>',420)
   $('select',z).value=x.cat;$('form',z).onsubmit=e=>{e.preventDefault();const n=$('input',z).value.trim();if(!n)return;v[kind==='p'?'name':'title']=n;v.category=$('select',z).value;v.updated=Date.now();save();closeBox();render()};return
  }
  if(a==='remove'||a==='restore'){v.removed=a==='remove';v.archived=v.removed}
  if(a==='pin')v.pinned=!v.pinned
  if(a==='archive')v.archived=!v.archived
  if(a==='finish'||a==='reopen'){v.done=!v.done;v.doneAt=v.done?Date.now():0}
  v.updated=Date.now();save();closeBox();render()
 }
}
function dashboard(root){
 const h=new Date().getHours(),greet=h<6?'夜深了':h<11?'早上好':h<14?'中午好':h<18?'下午好':'晚上好'
 const jobs=workItems(),target=jobs.filter(x=>(filters.state!=='全部状态'?x.state===filters.state:!x.v.archived&&!x.v.removed&&(filters.all||!x.v.done))&&(filters.cat==='全部'||x.cat===filters.cat)&&(!filters.since||stamp(new Date(x.v.updated))>=relative(1-filters.since)))
 const list=target.slice(0,filters.all?180:14),td=db.tasks.filter(x=>!x.done&&!x.archived&&!x.removed),late=td.filter(t=>t.date&&(t.endDate||t.date)<today()),up=td.filter(t=>onDay(t,today())),urgent=late[0]||up.sort(order)[0],missed=td.filter(t=>!t.date),todo=db.runs.filter(r=>sessionsUI.available(r)&&r.state==='待验收')
 const note=urgent?(late.length?'已逾期 '+late.length+' 项，优先跟进':'今天有 '+up.length+' 项，先处理')+'「'+urgent.title+'」':todo.length?'有 '+todo.length+' 份成果等你验收。':missed.length?'有 '+missed.length+' 项工作还没有安排日期。':'今天没有到期事项。可以从最近的工作继续。'
 const totals=db.runs.filter(r=>r.usage?.total).reduce((a,r)=>a+r.usage.total,0)
 const yes=db.runs.filter(r=>r.end&&!['需核对','已停止'].includes(r.state)).length
 const menu=(n,i)=>'<button class="minor" data-cat="'+n+'" aria-pressed="'+(n===filters.cat)+'">'+n+'</button>'
 root.innerHTML='<div class="frame homegrid dash"><div class="mainlane"><section class="hero"><img src="media/bee-mark-256.png" alt=""><div class="hero-copy"><h1>'+greet+'，'+esc(db.prefs.nickname||ctx.user?.name||'得悟')+'</h1><p>'+esc(dateWord(today()))+'　'+(late.length?'逾期 '+late.length+' 项　':'')+'今日 '+up.length+' 项待办</p></div><div id="ask"></div></section>'+
 '<section class="section current"><div class="section-title"><h2>当前事项</h2><span class="tiny">'+target.length+'</span><div class="spacer"></div><button data-w="filter" class="minor">'+ic('filter',15)+(activeFilter()?esc(filters.state):'筛选')+'</button><button id="workAll" class="minor">'+(filters.all?'返回当前事项':'查看全部工作')+ic('chevron-right',14)+'</button></div><div class="cats">'+['全部',...categories].map(menu).join('')+'</div><div id="workRows">'+
 (list.map((x,i)=>{
  const {v,title,info,cat,state,a,t,p,kind}=x
  const when=t?.date?(t.date===today()?'今天':t.date.slice(5).replace('-','月')+'日')+' '+(t.time||'全天'):pretty(v.updated||Date.now())
  const ico=['image','tasks','chat','calendar','spark','folder'][categories.indexOf(cat)]
  return '<div class="workline"><button class="gojob" data-enter="'+i+'"><span class="jobpic art'+categories.indexOf(cat)+'" '+(a?'data-cover="'+esc(a.id)+'"':'')+'>'+(a?.thumb&&/^data:image\/(?:png|jpeg|webp);base64,/.test(a.thumb)?'<img src="'+esc(a.thumb)+'">':ic(ico,26))+'</span><span class="grow cut"><span class="jobtitle cut">'+(v.pinned?'置顶 · ':'')+esc(title)+'</span><span class="metadata"><span class="'+(state==='已逾期'?'over':'')+'">'+esc(when)+'</span><span>'+esc(cat)+'</span><span class="statusP">'+state+'</span><span class="cut">'+esc(info)+'</span></span></span></button>'+(t&&!t.removed?'<button class="minor task-chats" data-task-chats="'+esc(t.id)+'" title="查看或关联任务对话">'+ic('chat',15)+' 对话'+(x.chatCount?' · '+x.chatCount:'')+'</button>':'')+'<button data-pin="'+i+'" class="iconbtn pin '+(v.pinned?'voted':'')+'" title="置顶">'+ic('pin',16)+'</button><button data-opt="'+i+'" class="iconbtn" title="管理事项">'+ic('more')+'</button></div>'
 }).join('')||'<div class="empty">没有符合条件的工作。<br><button class="minor" id="resetWork">查看所有当前事项</button></div>')+'</div></section></div>'+
 '<div class="rail"><section class="rightpanel">'+miniCal()+'</section><section class="rightpanel"><div class="row"><h3 class="grow">本月财务</h3><button class="minor" data-w="ledger">明细 '+ic('chevron-right',14)+'</button></div>'+ledgerSummary(monthly())+'</section>'+
 '<section class="rightpanel"><div class="row"><h3 class="grow">'+esc(nickBot())+'的建议</h3><button class="minor" data-place="daily">工作回顾</button></div><button class="advice" '+(urgent?'data-w="enter" data-id="'+urgent.id+'"':todo.length?'data-place="runs"':'data-place="daily"')+'>'+esc(note)+'</button></section>'+
 '<section class="rightpanel"><div class="row"><h3 class="grow">上下文洞察</h3><button class="minor" data-place="settings">连接与用量</button></div><div class="financeRow">'+[['对话',db.chats.filter(c=>!c.removed).length],['已完成',yes],['Token',totals?totals.toLocaleString():'—']].map(([k,v])=>'<div><span class="tiny">'+k+'</span><b>'+v+'</b></div>').join('')+'</div></section>'+
 '<div class="railtools"><button class="minor" data-w="studio">'+ic('image',16)+'无限画布</button><button class="minor" data-place="tools">'+ic('grid',15)+'设计工具</button></div></div></div>'
 composer($('#ask'),null)
 root.onclick=e=>{
  const b=e.target.closest('button');if(!b)return
  const f=b.dataset
  if(f.taskChats)return sessionsUI.enterTask(projectTask(f.taskChats),true)
  if(f.enter!==undefined){const x=list[f.enter];if(x.v.removed)return workMenu(x);return enterWork(x.kind,x.v.id)}
  if(f.opt!==undefined)return workMenu(list[f.opt])
  if(f.pin!==undefined){const v=list[f.pin].v;v.pinned=!v.pinned;save();render()}
  if(f.cat){filters.cat=f.cat;render()}
  if(b.id==='workAll'){filters.all=!filters.all;filters.state='全部状态';render()}
  if(b.id==='resetWork'){filters={state:'全部状态',cat:'全部',since:0,all:false};render()}
  if(f.date){selected=f.date;planner.showDay(selected)}
  if(f.mo){const d=new Date(selected+'T12:00:00');d.setDate(1);d.setMonth(d.getMonth()+Number(f.mo));selected=stamp(d);render()}
 }
}


