'use strict'
// Daily summaries contain local references and counts only. Resolve labels at display
// time so moving a conversation to trash also hides it from the activity feed.
const daybook=(()=>{
 const defaults={home:true,priority:true,week:false,conversations:true,deliveries:true,projects:true,files:true,operations:true,followups:true,notes:false}
 const fileScope='文件按资源库上次收录或刷新的最近修改时间归类，可能来自他人。重新收录或移除文件会改变回顾。操作只统计工作台保留的对话中已完成的本机步骤。'
 function settings(){
  const p=db.prefs?.daybook
  const flags=Object.fromEntries(Object.entries(defaults).map(([k,v])=>[k,typeof p?.[k]==='boolean'?p[k]:v]))
  return {...flags,contactDays:[3,7,14,30].includes(p?.contactDays)?p.contactDays:7,lookahead:[0,1,3,7,14].includes(p?.lookahead)?p.lookahead:3,
   criteria:typeof p?.criteria==='string'?safe(p.criteria).slice(0,500):''}
 }
 const visible=x=>!!x&&!x.removed&&!x.archived
 const valid=id=>typeof id==='string'&&/^[\w-]{1,90}$/.test(id)
 const when=n=>n?stamp(new Date(n)):''
 const safe=v=>{
  const s=String(v||'').replace(/\s+/g,' ').trim()
  return globalThis.Privacy?.reason?.(s)||/验证码|密码|口令|银行卡|支付凭据|密钥|\b(?:api[_ -]?key|password|secret|otp|bearer)\b|(?:\d[ -]?){13,19}|\b(?:sk-|ghp_)[\w-]{12,}/i.test(s)?'敏感内容已隐藏':s
 }
 const ordered=(p)=>(a,b)=>(p.priority?Number(!!b.important)-Number(!!a.important):0)||
   (a.date||'9999').localeCompare(b.date||'9999')||(a.time||'99:99').localeCompare(b.time||'99:99')||
   Number(!!b.important)-Number(!!a.important)||Number(b.updated||0)-Number(a.updated||0)
 const isContact=t=>['跟进','会议'].includes(t.type)||['联系客户','约见客户'].includes(t.category)||/联系|约见|回访|跟进|拜访|面谈/.test(t.title)
 const isDelivery=t=>['交付','里程碑'].includes(t.type)||/交稿|交付|定稿|提交|截止|到期/.test(t.title)
 function agenda(date=today(),p=settings()){
  const projects=db.projects.filter(visible).sort(recent),lookup=new Map(projects.map(o=>[o.id,o]))
  const end=p.week?relative(6,date):date
  const tasks=db.tasks.filter(t=>visible(t)&&!t.done).sort(ordered(p))
  const due=[],later=[],next=new Map(),contacts=[],deadlines=[]
  const until=relative(p.lookahead??3,date)
  for(const t of tasks){
   if(lookup.has(t.projectId)&&!next.has(t.projectId))next.set(t.projectId,t)
   if(t.date?t.date<=end:t.important)due.push(t)
   else later.push(t)
   if(t.date&&p.followups!==false){
    if(isContact(t)&&t.date<=until)contacts.push(t)
    if(isDelivery(t)&&(t.endDate||t.date)<=until)deadlines.push(t)
   }
  }
  contacts.sort(ordered({priority:false}))
  deadlines.sort((a,b)=>(a.endDate||a.date).localeCompare(b.endDate||b.date)||ordered({priority:false})(a,b))
  const meeting=contacts.find(t=>t.type==='会议'&&t.date===date)
  const contact=contacts.find(t=>t!==meeting&&t.date===date)||contacts[0]
  const delayed=new Map(),lastContact=new Map(),planned=new Set()
  if(p.projects){
   for(const t of db.tasks){
    if(t.removed||!lookup.has(t.projectId))continue
    if(!t.done&&visible(t)&&t.date&&(t.endDate||t.date)<date)delayed.set(t.projectId,(delayed.get(t.projectId)||0)+1)
    if(!isContact(t))continue
    if(!t.done&&visible(t)&&t.date)planned.add(t.projectId)
    if(t.done&&(t.doneAt||t.updated)){
     const stamp=when(t.doneAt||t.updated)
     if(stamp&&stamp>(lastContact.get(t.projectId)||''))lastContact.set(t.projectId,stamp)
    }
   }
  }
  const cutoff=relative(-(p.contactDays||7),date)
  const stale=p.projects&&p.followups?projects.filter(pr=>(pr.contact||pr.client)&&!planned.has(pr.id)&&(lastContact.get(pr.id)||when(pr.created||pr.updated)||date)<=cutoff):[]
  return {due,later,projects,next,lookup,meeting,contact,contacts,deadlines,until,delayed,stale,lastContact}
 }
 function snapshots(dates,p=settings()){
  const all=new Map(dates.map(date=>[date,{id:'summary-'+date,date,version:2,updated:Date.now(),doneIds:[],lateIds:[],projects:[],chats:[],messages:0,deliveryIds:[],runs:0,passed:0}]))
  const pick=ms=>all.get(when(ms))
  const chats=new Set()
  for(const t of db.tasks){
   if(t.removed||!valid(t.id))continue
   const finished=t.done?when(t.doneAt||t.updated):''
   if(finished)all.get(finished)?.doneIds.push(t.id)
   if(t.archived||!t.date)continue
   const due=t.endDate||t.date,born=when(t.created)
   for(const [date,s] of all)if(due<=date&&(!finished||finished>date)&&(!born||born<=date))s.lateIds.push(t.id)
  }
  if(p.projects)for(const project of db.projects)if(visible(project)&&valid(project.id))pick(project.updated)?.projects.push(project.id)
  for(const c of db.chats){
   if(c.removed||!valid(c.id))continue
   chats.add(c.id)
   if(!p.conversations)continue
   const touched=new Set()
   for(const m of c.messages||[]){
    if(m.local||m.error||!['user','assistant'].includes(m.role))continue
    const s=pick(m.time)
    if(!s)continue
    s.messages++
    if(!touched.has(s.date)){touched.add(s.date);s.chats.push(c.id)}
   }
  }
  for(const r of db.runs){
   if(!chats.has(r.chat)||!valid(r.id))continue
   const s=pick(r.time)
   if(s&&p.conversations){s.runs++;if(r.state==='已验收')s.passed++}
   if(p.deliveries&&r.end&&['已完成','已验收','待验收'].includes(r.state)&&(r.file||r.mode==='生成图片'||r.files?.length||r.artifacts?.length||r.state==='待验收'))pick(r.end)?.deliveryIds.push(r.id)
  }
  return [...all.values()]
 }
 // The library only knows a file's last indexed mtime. Resolve it in memory at
 // display time, without creating a second index of names or paths in summaries.
 function localActivity(dates,runs,p=settings()){
  const byDate=new Map(dates.map(date=>[date,{files:[],actions:new Map(),count:0}]))
  const minimum=Math.min(...dates.map(d=>new Date(d+'T00:00:00').getTime()).filter(Number.isFinite))
  const at=ms=>Number.isFinite(ms)&&ms>=minimum&&byDate.get(when(ms))
  const seen=new Set()
  if(p.files)for(const a of db.assets||[]){
   if(a?.kind!=='file'||a.dir||a.removed||a.deleted||a.trashed||!valid(a.id))continue
   const day=at(a.mtime)
   if(!day||seen.has(a.key||a.id))continue
   const label=a.name||a.sourceName
   if(typeof label!=='string'||!label.trim()||/[\\/]/.test(label))continue
   if([a.path,a.sourceName,label,a.id].some(v=>v&&(globalThis.Privacy?.blockedPath?.(v)||safe(v)==='敏感内容已隐藏')))continue
   seen.add(a.key||a.id)
   day.files.push({id:a.id,label,at:a.mtime})
  }
  const operations=new Map([['修改文件','编辑'],['编辑文件','编辑'],['读取资料','读取'],['搜索文件','搜索'],['运行命令','运行命令'],['移动文件','移动'],['移除文件','移除']])
  if(p.operations)for(const c of db.chats){
   if(c.removed||!valid(c.id)||globalThis.Privacy?.reason?.(c.id))continue
   for(const m of c.messages||[]){
    if(m.role!=='assistant'||m.removed||!Array.isArray(m.steps))continue
    const run=runs.get(m.run)
    if(!run||run.chat!==c.id||!['codex','workbuddy'].includes(run.provider))continue
    for(const step of m.steps){
     const label=operations.get(step?.name)
     if(!label||step.state!=='done')continue
     const day=at(step.at)
     if(!day)continue
     const item=day.actions.get(c.id)||{id:c.id,at:0,totals:new Map()}
     item.at=Math.max(item.at,step.at)
     item.totals.set(label,(item.totals.get(label)||0)+1)
     day.actions.set(c.id,item)
     day.count++
    }
   }
  }
  for(const day of byDate.values()){
   day.files.sort((a,b)=>b.at-a.at)
   day.actions=[...day.actions.values()].sort((a,b)=>b.at-a.at).map(o=>({
    id:o.id,at:o.at,label:[...o.totals].map(([k,v])=>k+' '+v+' 次').join(' · ')
   }))
  }
  return byDate
 }
 const timeOf=ms=>{const d=new Date(ms);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}
 function entries(rows,kind){
  const file=kind==='files'
  return rows.map(o=>'<button class="db-chip db-file" data-place="'+(file?'library':'chat')+'" data-id="'+esc(o.id)+'" title="'+(file?'定位到资源库':'查看原对话')+'"><time>'+timeOf(o.at)+'</time>'+esc(o.label)+'</button>').join('')
 }
 function browse(date,kind,rows){
  const file=kind==='files',limit=40
  const el=modal(date+' · '+(file?'文件修改':'本机操作'),(file?'<input class="db-search" type="search" placeholder="按文件名查找" aria-label="按文件名查找">':'')+
   '<div class="db-items"></div><div class="row"><span class="tiny grow" role="status"></span><button class="btn" data-prev>上一页</button><button class="btn" data-next>下一页</button></div>',550)
  let filtered=rows,offset=0
  const prev=$('[data-prev]',el),next=$('[data-next]',el)
  function draw(){
   $('.db-items',el).innerHTML=entries(filtered.slice(offset,offset+limit),kind)
   $('[role=status]',el).textContent=filtered.length?(offset+1)+'–'+Math.min(offset+limit,filtered.length)+' / '+filtered.length:'没有匹配项'
   prev.disabled=offset===0;next.disabled=offset+limit>=filtered.length
   $('.db-items',el).scrollTop=0
  }
  prev.onclick=()=>{offset-=limit;draw()}
  next.onclick=()=>{offset+=limit;draw()}
  if(file)$('.db-search',el).oninput=e=>{
   const q=e.target.value.trim().toLowerCase()
   offset=0;filtered=q?rows.filter(o=>o.label.toLowerCase().includes(q)):rows;draw()
  }
  draw()
 }
 let checked,through
 function rollover(now=new Date()){
  const day=stamp(now),cutoff=relative(now.getHours()>=1?-1:-2,day)
  if(checked===db&&through===cutoff)return false
  const existing=new Set((db.summaries||[]).map(s=>s.date))
  const dates=[]
  const first=db.prefs.started||day
  // Backfill one missing day per date, including gaps in older summaries.
  for(let i=0;i<180;i++){
   const date=relative(-i,cutoff)
   if(date<first)break
   if(!existing.has(date))dates.push(date)
  }
  checked=db;through=cutoff
  if(!dates.length)return false
  db.summaries=[...snapshots(dates),...(db.summaries||[])].sort((a,b)=>String(b.date).localeCompare(String(a.date)))
  if(page==='daily'&&!$('#modal').open)render($('#view'))
  return true
 }
 function taskLine(t,projects,date=today()){
  const project=settings().projects?projects.get(t.projectId):null
  const overdue=t.date&&(t.endDate||t.date)<date
  const label=overdue?'逾期':!t.date?'未排期':t.date>date?t.date.slice(5):t.date<date?'进行中':t.time||'全天'
  const note=[t.important?'重要':'',t.type==='任务'?'':t.type,project?.name,t.stage||project?.stage,t.contact||project?.contact,t.time&&t.date!==date?t.time:'',t.endDate?'截至 '+t.endDate.slice(5):'',t.note?.slice?.(0,260)].filter(Boolean).map(safe).join(' · ')
  return '<button class="db-line" data-w="enter" data-id="'+esc(t.id)+'"><span class="db-when'+(overdue?' late':'')+'">'+esc(label)+'</span><span class="grow cut"><b class="cut">'+esc(safe(t.title))+'</b>'+(note?'<small class="cut" title="'+esc(note)+'">'+esc(note)+'</small>':'')+'</span>'+ic('chevron-right',14)+'</button>'
 }
 function home(root){
  const pane=$('.mainlane .current',root),p=settings()
  if(!pane||!p.home)return
  const a=agenda(),td=today()
  const focus=a.due.find(t=>!t.date||t.date<=td)||a.due[0]
  const rows=[...new Set([focus,a.meeting,a.contact,a.deadlines[0]].filter(Boolean))]
  const risk=a.delayed.size||a.stale.length?'<button type="button" class="minor" data-place="daily">'+[a.delayed.size&&a.delayed.size+' 个项目有逾期事项',a.stale.length&&a.stale.length+' 个项目待联系'].filter(Boolean).join(' · ')+'</button>':''
  const title=(rows.length?'<span class="tiny">'+[a.due.length?'待办 '+a.due.length+' 项':'',rows.some(t=>t.date>td)?'含近期安排':''].filter(Boolean).join(' · ')+'</span>':'')
  const list=rows.map(t=>taskLine(t,a.lookup)).join('')
  const rest=p.projects&&a.projects.find(x=>a.next.has(x.id))
  const next=rest&&a.next.get(rest.id)
  const empty=next?'<span class="tiny">下一项工作</span>'+taskLine(next,a.lookup):'<p class="tiny">今日暂无到期安排</p>'
  pane.insertAdjacentHTML('beforebegin','<section class="db-home"><div class="row"><h3>今日提醒</h3>'+title+'<span class="spacer"></span><button class="minor" data-place="daily">个人助理 '+ic('chevron-right',14)+'</button></div>'+(list||empty)+risk+'</section>')
 }
 function prefs(){
  const p=settings()
  const options={home:'在工作台首页显示今日提醒',priority:'重要事项优先，关闭后按时间排列',week:'同时展示未来六天安排',projects:'显示项目阶段和下一步',followups:'单独列出交付、会面和待联系事项',conversations:'统计对话活动与请求次数',deliveries:'汇总已产出的文件及图片',files:'资源库文件修改记录',operations:'工作台内的本机操作',notes:'知识库中标有「工作记录」的笔记（含手动整理的其他软件记录）'}
  const el=modal('安排与复盘偏好','<p class="status-note">本机时间每天 01:00 整理前一天，关闭期间错过的记录下次打开时补做，最多回溯 180 天。只使用工作台内的活动，不监控其他应用。</p><form class="db-prefs">'+
   Object.entries(options).map(([k,name])=>'<label class="row"><input type="checkbox" name="'+k+'" '+(p[k]?'checked':'')+'>'+name+'</label>').join('')+
   '<label class="field">联系与交付提前多久列出<select name="lookahead">'+[0,1,3,7,14].map(n=>'<option value="'+n+'" '+(n===p.lookahead?'selected':'')+'>'+(n?'提前 '+n+' 天':'仅当天及逾期')+'</option>').join('')+'</select></label>'+
   '<label class="field">项目多久没有联系记录时提醒<select name="contactDays">'+[3,7,14,30].map(n=>'<option value="'+n+'" '+(n===p.contactDays?'selected':'')+'>'+n+' 天</option>').join('')+'</select></label>'+
   '<label class="field">起草工作计划时的整理要求<textarea name="criteria" rows="3" maxlength="500" placeholder="例如，上午先交稿，下午集中跟进客户。">'+esc(p.criteria)+'</textarea></label>'+
   '<p class="status-note">整理要求只加入你主动起草的计划，发送前可修改。系统通知时间由每条日程设置。</p>'+
   '<p class="status-note">'+fileScope+' 不扫描硬盘，不加入工作计划草稿。</p>'+
   '<div class="foot"><button class="btn" type="button">取消</button><button class="btn primary">保存偏好</button></div></form>',480)
  const f=$('form',el)
  $('button[type=button]',f).onclick=closeBox
  f.onsubmit=e=>{
   e.preventDefault()
   const was=db.prefs.daybook
   const criteria=f.elements.namedItem('criteria').value.trim()
   if(criteria&&safe(criteria)==='敏感内容已隐藏')return toast('请先移除敏感资料。')
   db.prefs.daybook={...was,...Object.fromEntries(Object.keys(options).map(k=>[k,f.elements.namedItem(k).checked])),criteria,contactDays:Number(f.elements.namedItem('contactDays').value),lookahead:Number(f.elements.namedItem('lookahead').value)}
   if(!save()){db.prefs.daybook=was;return}
   closeBox();go('daily')
  }
 }
 function workNotes(start,end){
  return (db.assets||[]).filter(n=>n.kind==='note'&&visible(n)&&n.tags?.includes('工作记录')&&when(n.created||n.updated)>=start&&when(n.created||n.updated)<=end)
 }
 function weekData(offset=0,date=today(),p=settings()){
  const monday=relative(-((new Date(date+'T12:00:00').getDay()+6)%7)+offset*7,date)
  const sunday=relative(6,monday),cut=sunday<date?sunday:date
  const dates=Array.from({length:7},(_,i)=>relative(i,monday)).filter(day=>day<=cut)
  const rows=snapshots(dates,p),days=p.files||p.operations?localActivity(dates,new Map(db.runs.map(r=>[r.id,r])),p):new Map()
  const doneIds=new Set(rows.flatMap(s=>s.doneIds))
  const finished=db.tasks.filter(t=>doneIds.has(t.id))
  const open=db.tasks.filter(t=>visible(t)&&!t.done&&t.date)
  const late=open.filter(t=>(t.endDate||t.date)<date)
  const follow=open.filter(t=>isContact(t)&&t.date<=relative(p.lookahead,date))
  const due=open.filter(t=>isDelivery(t)&&(t.endDate||t.date)<=sunday&&(t.endDate||t.date)>=monday)
  const next=open.filter(t=>t.date<=relative(7,sunday)&&(t.endDate||t.date)>sunday)
  const delivered=rows.flatMap(s=>s.deliveryIds).map(id=>db.runs.find(r=>r.id===id)).filter(Boolean)
  return {monday,sunday,cut,finished,late,follow,due,next,delivered,notes:p.notes?workNotes(monday,cut):[],
   requests:rows.reduce((n,s)=>n+s.runs,0),files:[...days.values()].reduce((n,s)=>n+s.files.length,0),
   operations:[...days.values()].reduce((n,s)=>n+s.count,0)}
 }
 function weekView(offset=0){
  const p=settings(),w=weekData(offset,today(),p),a=agenda()
  const summary=['完成 '+w.finished.length+' 项',p.deliveries&&'交付 '+w.delivered.length+' 次',p.conversations&&'AI 请求 '+w.requests+' 次',p.files&&'文件修改 '+w.files+' 项',p.operations&&'本机操作 '+w.operations+' 步'].filter(Boolean).join(' · ')
  const link=(label,place,id)=>'<button type="button" class="db-chip" data-place="'+place+'" data-id="'+esc(id)+'">'+esc(safe(label))+'</button>'
  const tasks=rows=>rows.sort(ordered(p)).map(t=>taskLine(t,a.lookup)).join('')
  const group=(label,body)=>body?'<section class="slab"><h3>'+label+'</h3>'+body+'</section>':''
  const body='<div class="db-page"><div class="row"><strong>'+w.monday+' 至 '+w.cut+'</strong><span class="spacer"></span><button class="minor" type="button" data-week-toggle>'+(offset?'回到本周':'查看上周')+'</button></div><p>'+summary+'</p>'+
   group('完成事项',tasks(w.finished))+
   group('交付记录',w.delivered.map(r=>link((db.chats.find(c=>c.id===r.chat)?.title||r.title||'交付')+' · '+r.state,'chat',r.chat)).join(''))+
   group('工作记录',w.notes.map(n=>link(n.name,'library',n.id)).join(''))+
   group('本周到期且仍未完成',tasks(w.due))+
   group('截至今天仍逾期',tasks(w.late))+
   (p.followups?group('需要联系',tasks(w.follow)+a.stale.map(pr=>link(pr.name+' · '+p.contactDays+' 天未见联系记录','project',pr.id)).join('')):'')+
   group('下一周的安排',tasks(w.next))+
   '<p class="status-note">按周一至周日汇总。已完成和交付按当时记录统计，待办、联系和逾期按当前状态显示。点击事项查看详情。</p></div>'
  const el=modal(offset?'上周复盘':'本周复盘',body,650)
  $('[data-week-toggle]',el).onclick=()=>weekView(offset?0:-1)
 }
 function render(root){
  const p=settings(),a=agenda(),todayReport=snapshots([today()],p)[0]
  const index=list=>new Map(list.filter(x=>!x.removed).map(x=>[x.id,x]))
  const tasks=index(db.tasks),runs=index(db.runs),chats=index(db.chats)
  const history=(db.summaries||[]).slice(0,30)
  const days=p.files||p.operations?localActivity([todayReport.date,...history.map(s=>s.date)],runs,p):new Map()
  const list=ts=>ts.map(t=>'<div class="db-trace">'+taskLine(t,a.lookup)+'<button class="minor" data-w="edit" data-id="'+esc(t.id)+'">日程</button></div>').join('')
  const highlights=[...new Set([...a.contacts,...a.deadlines])]
  const flagged=new Set(highlights)
  const rest=a.due.filter(t=>!flagged.has(t)),later=a.later.filter(t=>!flagged.has(t))
  const ahead=highlights.length?'<section class="slab"><div class="row"><h3>联系与交付</h3><span class="tiny">截至 '+esc(a.until.slice(5))+' · 含逾期</span></div>'+
   list(highlights.slice(0,6))+(highlights.length>6?'<details><summary>其余 '+(highlights.length-6)+' 项</summary>'+list(highlights.slice(6))+'</details>':'')+'</section>':''
  const projects=a.projects.map(project=>{
   const next=a.next.get(project.id)
   const heading=[project.name,project.stage,a.delayed.has(project.id)&&a.delayed.get(project.id)+' 项逾期',a.stale.includes(project)&&p.contactDays+' 天未见联系记录'].filter(Boolean).map(safe).join(' · ')
   const detail=[project.contact,next?'下一步 · '+safe(next.title):project.note||'待安排下一步',next?.date,next?.time].filter(Boolean).map(safe).join(' · ')
   return '<div class="db-trace"><button class="db-line" data-place="project" data-id="'+esc(project.id)+'">'+ic('folder',16)+'<span class="grow cut"><b class="cut">'+esc(heading)+'</b><small class="cut" title="'+esc(detail)+'">'+esc(detail)+'</small></span>'+ic('chevron-right',14)+'</button>'+
    (next?'<button class="minor" data-w="edit" data-id="'+esc(next.id)+'">下一步</button>':'<button class="minor" data-db-add="'+esc(project.id)+'">安排下一步</button>')+
    (p.followups&&(project.contact||project.client)?'<button class="minor" data-db-follow="'+esc(project.id)+'">安排联系</button>':'')+'</div>'
  }).join('')
  const chip=(text,target,id)=>'<button class="db-chip" '+target+' data-id="'+esc(id)+'">'+esc(safe(text))+'</button>'
  const group=(name,body)=>body?'<div class="db-entry"><span class="tiny">'+name+'</span><div>'+body+'</div></div>':''
  function report(s,open=false){
   const legacy=s.version!==2
   const done=(s.doneIds||[]).map(id=>tasks.get(id)).filter(Boolean)
   const late=(s.lateIds||[]).map(id=>tasks.get(id)).filter(Boolean)
   const touches=(s.chats||[]).map(id=>chats.get(id)).filter(Boolean)
   const finished=(s.deliveryIds||[]).map(id=>runs.get(id)).filter(r=>r&&chats.has(r.chat))
   const local=days.get(s.date)
   const counts=['完成 '+(legacy?s.items?.length||0:done.length)+' 项',p.conversations&&'AI 请求 '+(s.runs||0)+' 次',p.deliveries&&'交付 '+finished.length+' 次',local?.files.length&&'文件修改 '+local.files.length+' 项',local?.count&&'本机操作 '+local.count+' 步'].filter(Boolean).join('　·　')
   function localGroup(name,kind){
    const rows=local?.[kind]
    if(!rows?.length)return ''
    return group(name,entries(rows.slice(0,4),kind)+(rows.length>4?'<button class="minor" data-db-kind="'+kind+'" data-db-day="'+esc(s.date)+'">查看全部 '+rows.length+(kind==='files'?' 项':' 个对话')+'</button>':''))
   }
   const words=labels=>esc((labels||[]).map(safe).join('、'))
   const task=t=>chip(t.title,'data-w="edit"',t.id)
   const content=group('完成',legacy?words(s.items):done.map(task).join(''))+
    group('待跟进',legacy?words(s.late):late.map(task).join(''))+
    group('项目更新',p.projects&&(s.projects||[]).map(id=>a.lookup.get(id)).filter(Boolean).map(pr=>chip(pr.name,'data-place="project"',pr.id)).join(''))+
    group('工作记录',p.notes&&workNotes(s.date,s.date).map(n=>chip(n.name,'data-place="library"',n.id)).join(''))+
    group('对话',p.conversations&&touches.map(c=>chip(c.title,'data-place="chat"',c.id)).join(''))+
    group('交付',p.deliveries&&finished.map(r=>chip((chats.get(r.chat)?.title||'工作成果')+' · '+r.state,'data-place="chat"',r.chat)).join(''))+
    localGroup('文件修改','files')+localGroup('本机操作','actions')
   return '<details class="db-review"'+(open?' open':'')+'><summary>'+esc(s.date)+'<span class="tiny">'+counts+'</span></summary>'+(content||'<p class="tiny">当天暂无可展示的工作记录。</p>')+'</details>'
  }
  root.innerHTML='<div class="frame settingsbox db-page"><div class="row"><h1>个人助理</h1><span class="spacer"></span><button type="button" class="btn" id="weekReview">每周复盘</button><button class="btn" id="dailyPrefs">复盘偏好</button><button class="btn primary" id="review">起草工作计划</button></div>'+
   '<p class="status-note">每天 01:00 在本机汇总工作台内的活动。不会读取其他应用记录或自动调用 AI。</p>'+
   ahead+'<section class="slab"><div class="row"><h3>'+(p.week?'七天内安排':'今日提醒')+'</h3><span class="tiny">含逾期及未排期的重要任务</span><span class="spacer"></span><button class="minor" data-w="task">'+ic('plus',14)+' 添加</button></div>'+
   (list(rest)||'<p class="tiny">'+(highlights.length?'暂无其他待办。':'暂无待办事项。')+'</p>')+(later.length?'<details><summary>其他安排 · '+later.length+'</summary>'+list(later)+'</details>':'')+'</section>'+
   (p.projects?'<section class="slab"><h3>在手项目与下一步</h3>'+(projects||'<button class="minor" data-w="project">创建项目</button>')+'</section>':'')+
   '<section class="slab"><h3>工作回顾</h3>'+(p.files||p.operations?'<p class="status-note">本机文件活动 · '+fileScope+' 点击文件定位到资源库，点击操作查看原对话。</p>':'')+report(todayReport,true)+history.map(s=>report(s)).join('')+'</section></div>'
  for(const b of root.querySelectorAll('[data-db-kind]'))b.onclick=()=>{
   const {dbDay,dbKind}=b.dataset
   browse(dbDay,dbKind,days.get(dbDay)[dbKind])
  }
  $('#dailyPrefs',root).onclick=prefs
  $('#weekReview',root).onclick=()=>weekView(0)
  for(const el of root.querySelectorAll('[data-db-follow],[data-db-add]'))el.onclick=()=>{
   const pr=a.lookup.get(el.dataset.dbFollow||el.dataset.dbAdd)
   if(pr&&visible(pr))planner.task('',{projectId:pr.id,stage:pr.stage||'',...(el.dataset.dbFollow?{title:'联系客户 · '+safe(pr.name),type:'跟进'}:{})})
  }
  $('#review',root).onclick=()=>{
   const lines=[...new Set([...a.due,...highlights,...(p.projects?[...a.next.values()]:[]),...a.later])].slice(0,80).map(t=>[t.date||'未排期',t.time,t.endDate?'截至 '+t.endDate:'',t.important?'重要':'',t.title,p.projects&&a.lookup.get(t.projectId)?.name,p.projects&&a.next.get(t.projectId)===t?'项目下一步':'',t.stage].filter(Boolean).map(safe).join(' · '))
   if(!lines.length)return toast('请先添加要安排的工作。')
   const c=addChat('','',db.prefs.provider,'请按'+(p.priority?'重要程度和时间':'时间')+'为以下工作拟一个执行计划。只起草，不修改日程。'+(p.criteria?'\n整理要求 · '+p.criteria:'')+'\n'+lines.join('\n'))
   if(save())go('chat',c.id)
  }
 }
 return {render,home,rollover,snapshots,agenda,weekData}
})()
