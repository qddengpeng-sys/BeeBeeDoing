(() => {
  'use strict'
  // All-day dates stay in the local calendar. Never round-trip them through UTC.
  const by = (xs, id) => xs.find(x => x.id === id)
  const esc = s => B.esc(String(s ?? '')).replaceAll('"', '&quot;').replaceAll("'", '&#39;')
  const ic = (s, n=16) => B.icon(s,n)
  const pad = n => String(n).padStart(2,'0')
  const stamp = d => [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
  const date = s => new Date(s+'T12:00:00')
  const plus = (s,n) => {let d=date(s);d.setDate(d.getDate()+n);return stamp(d)}
  const week = '日一二三四五六'
  const locale=()=>window.beeI18n?.code||'zh-CN'
  const zh=()=>locale().startsWith('zh')
  const dayText=s=>!s?'未排期':zh()?Number(s.slice(5,7))+'月'+Number(s.slice(-2))+'日':date(s).toLocaleDateString(locale(),{month:'short',day:'numeric'})
  const fullDay=s=>zh()?dayText(s)+' · 周'+week[date(s).getDay()]:date(s).toLocaleDateString(locale(),{month:'short',day:'numeric',weekday:'short'})
  const countText=n=>zh()?n+(locale()==='zh-CN'?' 项':' 項'):String(n)
  const monthName=d=>zh()?d.getFullYear()+' 年 '+(d.getMonth()+1)+' 月':d.toLocaleDateString(locale(),{year:'numeric',month:'long'})
  const types = ['任务','会议','交付','跟进','里程碑','个人安排','计划执行','历史成果']
  const colors = ['#e09c08','#3f72cd','#348976','#c46748','#875faa','#527b92','#687047','#57565c']
  const color = c => /^#[a-fA-F0-9]{6}$/.test(c) ? c : colors[0]
  const getProject = id => by(B.db.projects,id)
  const getTask = id => by(B.db.tasks,id)
  // A deleted parent stays linked for restoration, but no longer hides its children.
  const parentOf = t => {
    const p=t.parentId&&getTask(t.parentId)
    return p&&!p.removed&&p.projectId===t.projectId?p.id:''
  }
  const newest = (a,b) => (b.updated||0)-(a.updated||0)
  const projectsByDate = () => [...B.db.projects].sort(newest)
  const projectName = p => p ? (p.client ? p.client+' · ' : '') + p.name : '独立安排'
  const taskColor = t => color(getProject(t.projectId)?.color || ({会议:colors[1],交付:colors[0],跟进:colors[2],里程碑:colors[3],个人安排:colors[4]})[t.type])
  const dot = c => '<i class="pl-dot" style="--pc:'+color(c)+'"></i>'
  const iconBtn = (act,name,label,id='') => `<button type="button" class="iconbtn" data-pl="${act}" data-val="${esc(id)}" title="${esc(label)}" aria-label="${esc(label)}">${ic(name)}</button>`
  const btn = (act,label,name='',val='',cls='') => `<button type="button" class="btn ${cls}" data-pl="${act}" data-val="${esc(val)}">${name?ic(name):''}${label}</button>`
  const option = (val,label,current) => `<option value="${esc(val)}" ${String(current)===String(val)?'selected':''}>${esc(label)}</option>`
  const projectOptions = (id,all=false) => option('',all?'全部项目':'不关联项目',id) + projectsByDate().filter(p=>all||!p.archived||id===p.id).map(p=>option(p.id,projectName(p)+(p.archived?' · 已归档':''),id)).join('')
  function handle(root,actions){
    root.addEventListener('click', ev=>{
      const b=ev.target.closest('[data-pl]')
      if(!b || !root.contains(b))return
      if(b.dataset.pl==='taskChats')return sessionsUI.enterTask(getTask(b.dataset.val),true)
      const fn=actions[b.dataset.pl]
      if(typeof fn==='function')fn(b.dataset.val,b,ev)
    })
  }
  const blank = (icon,title,msg,action='') => `<div class="pl-blank">${ic(icon,26)}<strong>${title}</strong>${msg?'<span>'+msg+'</span>':''}${action}</div>`
  const start = t => t.date + 'T' + (t.time||'00:00')
  const end = t => (t.endDate||t.date)+'T'+(t.endTime||'23:59')
  const covers = (t,d) => t.date && t.date<=d && (t.endDate||t.date)>=d
  const overdue = t => !t.done && t.date && end(t) < B.today()+'T'+pad(new Date().getHours())+':'+pad(new Date().getMinutes())
  const rank = t => t.done?10:t.important?0:t.type==='交付'?1:t.type==='会议'?2:overdue(t)?3:4
  const compare = (a,b) => rank(a)-rank(b)||start(a).localeCompare(start(b))||newest(a,b)
  const when = t => !t.date?'未排期':dayText(t.date)+' '+(t.time||'全天')+(t.endDate||t.endTime?' – '+(t.endDate&&t.endDate!==t.date?dayText(t.endDate)+' ':'')+(t.endTime||''):'')
  const slot = (t,d) => (d&&d>t.date&&covers(t,d))?(d===t.endDate&&t.endTime?t.endTime+'止':'跨日'):(t.time||'全天')
  const update = () => { const saved=B.save();B.render();return saved!==false }
  function setDone(id) {
    const t=getTask(id)
    if(!t||t.removed)return
    if(!t.done && B.db.tasks.some(x=>!x.removed&&x.parentId===id&&!x.done) && !confirm('尚有未完成的子任务，仍要单独完成此任务吗？'))return
    t.done=!t.done;t.updated=Date.now();t.doneAt=t.done?t.updated:null
    update()
  }
  function taskRow(t,day='',small=false){
    const p=getProject(t.projectId), isLate=overdue(t)
    const detail = [!day||!t.date?when(t):slot(t,day),t.type||'任务',day&&p?p.name:'',t.stage,parentOf(t)?'子任务':''].filter(Boolean)
    return `<div class="pl-tr ${t.done?'pl-done':''}" style="--pc:${taskColor(t)}">
      <button type="button" class="pl-checkbox" data-pl="toggle" data-val="${esc(t.id)}" aria-label="${t.done?'标为未完成':'完成任务'}">${t.done?ic('check',12):''}</button>
      <button type="button" class="pl-tr-main" data-pl="edit" data-val="${esc(t.id)}">
        <span class="pl-tr-title">${t.important?'<i class="pl-star">★</i> ':''}${esc(t.title)}</span>
        <span class="pl-caption">${isLate?'<b class="pl-late">已逾期</b> ':''}${detail.map(esc).join(' · ')}${Number(t.remind)>=0&&t.date&&!t.done?' '+ic('bell',12):''}</span>
      </button>${iconBtn('taskChats','chat','关联对话',t.id)}${!small?iconBtn('edit','pencil','查看或编辑',t.id):''}</div>`
  }
  // Calendar state is scoped to this renderer, with separate project and importance filters.
  let selected='', calFilter='', view='month',importantOnly=false
  function showDay(s){selected=s||B.today();view='month';calFilter='';importantOnly=false;B.go('calendar')}
  function shiftMonth(n){
    const d=date(selected),day=d.getDate()
    d.setDate(1);d.setMonth(d.getMonth()+n)
    d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))
    selected=stamp(d)
  }
  function calendar(root) {
    const now=B.today()
    if(!selected)selected=now
    if(calFilter&&!getProject(calFilter))calFilter=''
    const filter=B.db.tasks.filter(x=>!x.removed&&!x.archived&&(!calFilter||x.projectId===calFilter)&&(!importantOnly||x.important))
    const ym=selected.slice(0,7),first=ym+'-01', d=date(first),days=new Date(d.getFullYear(),d.getMonth()+1,0).getDate()
    const offset=(d.getDay()+6)%7, weeks=Math.ceil((days+offset)/7)
    const dayItems=day=>filter.filter(t=>covers(t,day)).sort(compare)
    const events=dayItems(selected), todo=filter.filter(t=>!t.date&&!t.done).sort(compare)
    const last=plus(first,days-1)
    const inMonth=filter.filter(t=>t.date&&t.date<=last&&(t.endDate||t.date)>=first)
    let grid=''
    for(let i=0;i<weeks*7;i++) {
      const key=plus(first,i-offset), list=dayItems(key),num=Number(key.slice(-2))
      const chips=list.slice(0,3).map(t=>{
        const text=slot(t,key)+' '+t.title
        return `<button class="pl-chip ${t.done?'pl-done':''}" style="--pc:${taskColor(t)}" data-pl="edit" data-val="${esc(t.id)}" draggable="true" title="${esc(text+' · '+projectName(getProject(t.projectId)))}">${t.done?'✓ ':t.important?'★ ':''}<b>${esc(slot(t,key))}</b> ${esc(t.title)}</button>`
      }).join('')
      grid+=`<div data-date="${key}" class="pl-cell ${key===now?'pl-today':''} ${key===selected?'pl-selected':''} ${key.slice(0,7)!==ym?'pl-outside':''}" data-pl="date" data-val="${key}">
        <div class="pl-cell-top"><button class="pl-date" data-pl="date" data-val="${key}" aria-label="${key}，${countText(list.length)}">${num===1?dayText(key):num}</button>${iconBtn('newOn','plus','在 '+key+' 添加安排',key)}</div>
        ${chips}${list.length>3?`<button class="pl-more" data-pl="expand" data-val="${key}">+${countText(list.length-3)}</button>`:''}
      </div>`
    }
    const agenda=`<div class="pl-agenda" id="plAgenda"><div class="pl-bar"><strong>${fullDay(selected)}</strong><span class="pl-caption">${countText(events.length)}</span><span class="spacer"></span>${iconBtn('newOn','plus','新建安排',selected)}</div>
      ${events.map(t=>taskRow(t,selected,true)).join('')||blank('calendar','当天暂无安排','',btn('newOn','添加安排','plus',selected))}
      ${todo.length?`<div class="pl-bar pl-subhead"><strong>未排期</strong><span class="pl-caption">${countText(todo.length)}</span></div>${todo.map(t=>taskRow(t,'',true)).join('')}`:''}</div>`
    let body
    if(view==='month')body=`<div class="pl-cal-wrap"><div class="pl-days"><div class="pl-week">${'一二三四五六日'.split('').map((c,i)=>'<span>'+(zh()?'周'+c:new Date(2024,0,1+i).toLocaleDateString(locale(),{weekday:'short'}))+'</span>').join('')}</div><div class="pl-grid">${grid}</div></div>${agenda}</div>`
    else{
      const byDay=new Map()
      for(const t of inMonth.sort(compare)){
        const day=t.date<first?first:t.date
        if(!byDay.has(day))byDay.set(day,[])
        byDay.get(day).push(t)
      }
      body=`<div class="pl-list">${[...byDay.keys()].sort().map(day=>`<div class="pl-header"><button data-pl="openDay" data-val="${day}">${fullDay(day)}</button></div>${byDay.get(day).map(t=>taskRow(t,t.date)).join('')}`).join('')||blank('list','本月暂无安排','',btn('newOn','新建安排','plus',selected))}${todo.length?'<div class="pl-header">未排期</div>'+todo.map(t=>taskRow(t)).join(''):''}</div>`
    }
    root.innerHTML=`<section class="pl-page"><div class="pl-bar pl-top">
      <h2>${monthName(d)}</h2>
      <div class="pl-pair">${iconBtn('prev','chevron-left','上个月')}${iconBtn('next','chevron-right','下个月')}</div>
      ${btn('today','今天')}<span class="spacer"></span>
      <select class="pl-filter" aria-label="筛选项目">${projectOptions(calFilter,true)}</select>
      <button type="button" class="btn pl-imp ${importantOnly?'pl-on':''}" data-pl="important" aria-pressed="${importantOnly}">${ic('star',14)}重要</button>
      <div class="pl-tabs"><button data-pl="month" class="${view==='month'?'pl-active':''}">月历</button><button data-pl="list" class="${view==='list'?'pl-active':''}">列表</button></div>
      ${btn('newOn','新建安排','plus',selected,'primary')}
    </div>${body}</section>`
    const page=root.firstElementChild
    const rerender=()=>calendar(root)
    const show=(k,scroll=false)=>{
      selected=k;rerender()
      if(scroll)root.querySelector('#plAgenda')?.scrollIntoView({block:'nearest'})
    }
    page.querySelector('.pl-filter').onchange=e=>{calFilter=e.target.value;rerender()}
    handle(page,{
      next:()=>{shiftMonth(1);rerender()},prev:()=>{shiftMonth(-1);rerender()},
      today:()=>show(now,true), date:k=>show(k,true), expand:k=>show(k,true), openDay:k=>{view='month';show(k,true)},
      list:()=>{view='list';rerender()},month:()=>{view='month';rerender()},
      important:()=>{importantOnly=!importantOnly;rerender()},
      newOn:k=>window.quickTask(calFilter,k),edit:id=>task(id),toggle:setDone
    })
    let drag=''
    page.ondragstart=e=>{const chip=e.target.closest('.pl-chip');if(!chip)return;drag=chip.dataset.val;e.dataTransfer.setData('text/plain',drag);e.dataTransfer.effectAllowed='move'}
    page.ondragover=e=>{let cell=e.target.closest('.pl-cell');if(!cell||!drag)return;e.preventDefault();cell.classList.add('pl-drop')}
    page.ondragleave=e=>e.target.closest('.pl-cell')?.classList.remove('pl-drop')
    page.ondragend=()=>{drag='';page.querySelectorAll('.pl-drop').forEach(c=>c.classList.remove('pl-drop'))}
    page.ondrop=e=>{
      const day=e.target.closest('.pl-cell')?.dataset.date, old=drag&&getTask(drag)
      if(!old||!day||day===old.date)return
      e.preventDefault()
      const shift=Math.round((date(day)-date(old.date))/86400000)
      task(old.id,{date:day,endDate:old.endDate?plus(old.endDate,shift):''})
      drag=''
    }
  }
  // A task with only a start time is a point, not an all-day reservation.
  function conflicts(t) {
    if(!t.date||!t.time||t.done)return []
    const right=x=>x.endDate||x.endTime?end(x):start(x)
    return B.db.tasks.filter(x=>{
      if(x.id===t.id||x.removed||x.archived||x.done||!x.date||!x.time)return false
      return start(x)===start(t)||(start(t)<right(x)&&start(x)<right(t))
    })
  }
  function taskBin(){
    const deleted=B.db.tasks.filter(t=>t.removed).sort(newest)
    const m=B.modal('已删除任务',`<div class="pl-form pl-bin">
      ${deleted.map(t=>`<div class="pl-bar"><div class="grow"><strong>${esc(t.title)}</strong>
        <div class="pl-caption">${esc(projectName(getProject(t.projectId)))} · ${esc(when(t))}</div></div>
        ${btn('restoreTask','恢复','undo',t.id)}</div>`).join('')||'<p class="empty">暂无已删除的任务</p>'}
      <div class="foot">${btn('close','关闭')}</div></div>`,505)
    handle(m,{close:B.close,restoreTask:id=>{
      const t=getTask(id)
      if(!t?.removed)return
      const before={removed:t.removed,archived:t.archived,updated:t.updated}
      Object.assign(t,{removed:false,archived:false,updated:Date.now()})
      if(!B.save()){Object.assign(t,before);return}
      B.close();B.render();B.toast('任务已恢复')
    }})
  }
  // Enter the current default directly. The separate “关联对话” button manages alternatives.
  function enterAgent(t){
    const active=sessionsUI.chatsFor(t).filter(c=>!c.archived&&c.provider!=='snapshot')
    const c=by(active,t.chatId)||active[0]
    if(!c)return B.newChat(t.projectId,t.id)
    sessionsUI.resume(t,c)
  }
  function task(id='',defaults={}) {
    const old=id&&getTask(id)
    if(id&&!old){B.toast('找不到该安排');return}
    if(old?.removed)return taskBin()
    const t={title:'',date:B.today(),time:'',type:'任务',important:false,done:false,projectId:'',stage:'',parentId:'',note:'',remind:-1,...old,...defaults}
    const reminders=[[-1,'不提醒'],[0,'准时提醒'],[5,'提前 5 分钟'],[10,'提前 10 分钟'],[15,'提前 15 分钟'],[30,'提前 30 分钟'],[60,'提前 1 小时'],[120,'提前 2 小时'],[1440,'提前 1 天'],[2880,'提前 2 天']]
    if(Number.isSafeInteger(Number(t.remind))&&Number(t.remind)>=0&&!reminders.some(([n])=>n===Number(t.remind)))reminders.push([Number(t.remind),'提前 '+Number(t.remind)+' 分钟'])
    reminders.push(['custom','自定义分钟数'])
    const kids=id?B.db.tasks.filter(x=>!x.removed&&x.parentId===id):[]
    const related=old?sessionsUI.chatsFor(old):[]
    const previous=by(B.db.chats,t.chatId)
    const main=previous&&!previous.removed&&!previous.archived&&previous.provider!=='snapshot'&&(previous.projectId||'')===(t.projectId||'')?previous.id:related.find(c=>!c.archived&&c.provider!=='snapshot')?.id||''
    const modal=B.modal(id?'安排详情':'新建安排',`
      <form class="pl-form" id="plTask">
        <input class="pl-titlein" aria-label="安排名称" name="title" autofocus required maxlength="160" placeholder="需要做什么？" value="${esc(t.title)}">
        <div class="pl-parts">
          <label class="field">开始日期<input type="date" name="date" min="1900-01-01" max="9998-12-31" value="${esc(t.date)}"></label>
          <label class="field">时间 · 留空为全天<input type="time" name="time" value="${esc(t.time)}"></label>
          <label class="field">结束日期 · 可选<input type="date" name="endDate" min="1900-01-01" max="9998-12-31" value="${esc(t.endDate)}"></label>
          <label class="field">结束时间 · 可选<input type="time" name="endTime" value="${esc(t.endTime)}"></label>
        </div>
        <div class="pl-parts">
          <label class="field">类型<select name="type">${[...new Set([...types,t.type])].map(x=>option(x,x,t.type)).join('')}</select></label>
          <label class="field">提醒<select name="remind">${reminders.map(([n,s])=>option(n,s,t.remind)).join('')}</select></label>
          <label class="field" data-lead hidden>提前分钟数<input aria-label="提前分钟数" name="lead" type="number" min="1" max="525600" value="45" required disabled></label>
        </div>
        <div class="pl-parts">
          <label class="field">所属项目<select name="projectId">${projectOptions(t.projectId)}</select></label>
          <label class="field">阶段<input name="stage" placeholder="如 提案、定稿、交付" maxlength="60" value="${esc(t.stage||getProject(t.projectId)?.stage)}"></label>
        </div>
        <div class="pl-parts">
          <label class="field">上级任务<select name="parentId"></select></label>
          <label class="field">默认 AI 对话<select name="chatId"></select></label>
        </div>
        <label class="field">备注与下一步<textarea name="note" rows="2" maxlength="16000" placeholder="交付版本、联系人、会议地点…">${esc(t.note)}</textarea></label>
        <div class="pl-bar">
          <label class="pl-tick"><input type="checkbox" name="important" ${t.important?'checked':''}>标为重要</label>
          ${old?`<span class="pl-state ${t.done?'pl-completed':''}">${t.done?ic('check',13)+'已完成':'未完成'}</span>`:`<label class="pl-tick"><input type="checkbox" name="done" ${t.done?'checked':''}>已完成</label>`}
          <span class="spacer"></span><span class="pl-caption" id="plTiming"></span>
        </div>
        <div class="pl-warning" hidden></div>
        ${id?`<div class="pl-related">
          ${t.projectId?btn('project','查看项目','folder',t.projectId):''}
          ${btn('related','关联对话 · '+related.length,'tasks')}
          ${!t.parentId?btn('child','添加子任务','plus'):''}
          ${kids.length?'<div class="pl-children">'+kids.map(x=>`<button type="button" data-pl="childEdit" data-val="${esc(x.id)}">${x.done?'✓ ':'○ '}${esc(x.title)}</button>`).join('')+'</div>':''}
        </div>`:''}
        <div class="foot pl-task-actions">
          <div class="pl-task-row">
            ${old?btn('delete','删除任务','trash',id,'danger'):''}<span class="spacer"></span>
            ${btn('talk','进入任务','chat')}
            ${old?btn('completion',old.done?'取消完成':'标为完成',old.done?'undo':'check'):''}
            ${btn('close','取消')}<button type="submit" class="btn primary">${id?'保存修改':'保存安排'}</button>
          </div>
          ${old?`<div class="pl-remove" hidden>
            <p role="alert">确定删除这项任务？将保存当前修改并停止提醒，保留${kids.length?'子任务和':''}关联对话。可从回收站的「已删除任务」恢复。</p>
            <div class="pl-task-row">${btn('keep','取消')}${btn('confirmDelete','确认删除','','','danger')}</div>
          </div>`:''}
        </div>
      </form>`,566)
    const f=modal.querySelector('#plTask'), q=n=>f.elements.namedItem(n)
    const relations=()=>{
      const pid=q('projectId').value
      const parents=kids.length?[]:B.db.tasks.filter(x=>!x.removed&&!x.parentId&&x.id!==id&&(x.projectId||'')===pid)
      q('parentId').innerHTML=option('','无上级任务',t.parentId)+parents.map(x=>option(x.id,x.title,t.parentId)).join('')
      const current=pid===(t.projectId||'')?main:''
      const options=B.db.chats.filter(c=>(c.projectId||'')===pid&&(c.id===current||!c.removed&&!c.archived&&c.provider!=='snapshot'))
      q('chatId').innerHTML=option('',current&&old?'解除全部关联':'未关联',current)+options.map(x=>option(x.id,sessionsUI.title(x)+(x.removed?' · 回收站':x.archived?' · 已归档':''),current)).join('')
    }
    relations()
    q('projectId').onchange=()=>{relations();q('stage').value=getProject(q('projectId').value)?.stage||''}
    const read=()=>{
      const r={...t,...Object.fromEntries(new FormData(f)),title:q('title').value.trim(),important:q('important').checked,done:q('done')?.checked??!!t.done,remind:Number(q('remind').value==='custom'?q('lead').value:q('remind').value)}
      delete r.lead
      if(!r.date)Object.assign(r,{time:'',endDate:'',endTime:'',remind:-1})
      if(!r.time)r.endTime=''
      if(r.endDate===r.date)r.endDate=''
      return r
    }
    function advise(){
      const r=read(), missing=!r.date
      for(const name of ['time','endDate','endTime','remind'])q(name).disabled=missing||name==='endTime'&&!r.time||name==='remind'&&r.done
      const lead=q('remind').value==='custom'
      f.querySelector('[data-lead]').hidden=!lead
      f.querySelector('[data-lead]').style.display=lead?'':'none'
      q('lead').disabled=!lead||q('remind').disabled
      f.querySelector('#plTiming').textContent=missing?'未排期':!r.time&&r.remind>=0&&!r.done?'全天按 09:00 计算提醒':''
      const hit=conflicts(r),warning=f.querySelector('.pl-warning')
      warning.hidden=!hit.length
      warning.textContent='与 '+hit.length+' 项安排重叠，包括「'+(hit[0]?.title||'')+'」'
    }
    f.addEventListener('change',advise);advise()
    const original=JSON.stringify(read())
    function commit(next=''){
      if(old&&(old.removed||old!==getTask(id)))return B.toast('任务已变更，请重新打开')
      if(!f.reportValidity())return
      const r=read()
      if(next==='completion')r.done=!old.done
      if(!r.title){B.toast('请填写安排名称');q('title').focus();return}
      if(r.date&&(r.endDate||r.endTime)&&end(r)<=start(r)){B.toast('结束时间应晚于开始时间');return}
      const moved=old&&(start(old)!==start(r)||end(old)!==end(r))
      const hit=conflicts(r)
      const warn=[]
      if(next!=='delete'&&moved)warn.push('将「'+r.title+'」从 '+when(old)+' 调整为 '+when(r)+'。原提醒将撤销。'+(r.remind>=0&&!r.done?'新提醒为'+(q('remind').value==='custom'?'提前 '+r.remind+' 分钟':q('remind').selectedOptions[0].textContent)+'。':'')+(kids.length?'子任务日期保持不变。':''))
      if(next!=='delete'&&hit.length&&(moved||!old||old.done))warn.push('时间与「'+hit[0].title+'」'+(hit.length>1?'等 '+hit.length+' 项':'')+'重叠。')
      const transferred=old&&(old.projectId||'')!==r.projectId
      if(transferred&&(kids.length||related.length))warn.push('任务与子任务将移至新项目，原对话保留在原项目中。')
      if(old&&!transferred&&main&&!r.chatId)warn.push('将解除本任务的全部对话关联，对话和任务内容均会保留。')
      if(r.done&&!old?.done&&kids.some(x=>!x.done))warn.push('此任务还有未完成的子任务。')
      if(warn.length&&!confirm(warn.join('\n')+'\n确认保存吗？'))return
      r.id=id||B.uid();r.updated=Date.now();if(!old)r.created=r.updated;r.doneAt=r.done?(old?.doneAt||r.updated):null
      const chosen=r.chatId,affected=old?[old,...kids]:[]
      const backup=affected.map(x=>[x,{...x}]),prior=B.db.chats.map(c=>[c,c.taskId])
      const p=getProject(r.projectId),modified=p?.updated
      // Time and title edits must not silently remove secondary or archived chats.
      if(old){
        if(transferred){
          sessionsUI.detachTask(old)
          for(const x of kids){sessionsUI.detachTask(x);x.projectId=r.projectId;x.updated=r.updated}
        }
        delete r.chatId;delete r.linkedChats;delete r.detachedChats
        Object.assign(old,r)
        if(transferred||chosen!==main)sessionsUI.setPrimary(old,chosen)
        if(next==='delete'){old.removed=true;old.archived=true}
      }else{
        B.db.tasks.unshift(r)
        if(chosen)sessionsUI.setPrimary(r,chosen)
      }
      if(p)p.updated=r.updated
      if(!B.save()){
        if(!old)B.db.tasks.shift()
        for(const [x,props] of backup){
          for(const k of Object.keys(x))if(!(k in props))delete x[k]
          Object.assign(x,props)
        }
        for(const [c,tid] of prior)c.taskId=tid
        if(p)p.updated=modified
        return
      }
      if(r.date)selected=r.date
      B.close();B.render()
      if(next==='talk')enterAgent(old||r)
      else if(next==='related')sessionsUI.enterTask(old||r,true)
      else if(next==='completion')B.toast(r.done?'任务已完成':'任务已重新打开')
      else if(next==='delete')B.toast('任务已移到回收站，可在「已删除任务」中恢复')
      else if(next==='child')task('',{date:r.date,parentId:r.id,projectId:r.projectId,stage:r.stage})
      else if(next==='project'&&p)B.go('project',p.id)
      else if(next.startsWith('child/'))task(next.slice(6))
      else B.toast(r.done?'已保存 · 工作完成':r.date?'已保存安排':'已存入未排期')
    }
    const removal=f.querySelector('.pl-remove')
    function confirmRemoval(open){
      f.querySelector('.pl-task-row').hidden=open
      removal.hidden=!open
      f.querySelector(open?'[data-pl="keep"]':'[data-pl="delete"]').focus({preventScroll:true})
    }
    f.onsubmit=e=>{e.preventDefault();if(!removal||removal.hidden)commit()}
    const navigate=target=>{
      const changed=original!==JSON.stringify(read())
      if(!changed&&old&&(target==='talk'||target==='related')){
        B.close();return target==='talk'?enterAgent(old):sessionsUI.enterTask(old,true)
      }
      if(target!=='talk'&&changed&&!confirm('保存当前修改后继续吗？'))return
      commit(target)
    }
    f.querySelector('[data-pl="talk"]').title='保存并进入默认 Agent 对话，无关联时新建对话'
    handle(f,{delete:()=>confirmRemoval(true),keep:()=>confirmRemoval(false),confirmDelete:()=>{confirmRemoval(false);commit('delete')},
      completion:()=>commit('completion'),close:()=>B.close(),child:()=>navigate('child'),childEdit:x=>navigate('child/'+x),talk:()=>navigate('talk'),related:()=>navigate('related'),project:()=>navigate('project')})
    if(!id)q('title').focus()
  }
  let archived=false, detailId='', activeTab='all'
  const tasksOf=id=>B.db.tasks.filter(x=>x.projectId===id)
  const chatsOf=id=>B.db.chats.filter(x=>x.projectId===id).sort(newest)
  function project(id='') {
    const old=id&&getProject(id)
    if(id&&!old){B.toast('项目不存在');return}
    const p=old||{color:colors[B.db.projects.length%colors.length]}
    const modal=B.modal(old?'编辑项目':'新建项目',`
      <form id="plProject" class="pl-form">
        <label class="field">项目名称<input name="name" placeholder="例如 春季包装设计" maxlength="90" required value="${esc(p.name)}"></label>
        <div class="pl-parts">
          <label class="field">客户 · 可选<input name="client" list="plClients" maxlength="100" placeholder="留空即为独立项目" value="${esc(p.client)}"></label>
          <datalist id="plClients">${[...new Set(B.db.projects.map(x=>x.client).filter(Boolean))].map(x=>'<option value="'+esc(x)+'"></option>').join('')}</datalist>
          <label class="field">当前阶段<input name="stage" maxlength="60" placeholder="例如 需求梳理" value="${esc(p.stage)}"></label>
        </div>
        <label class="field">联系人<input name="contact" maxlength="240" placeholder="姓名和联系方式" value="${esc(p.contact)}"></label>
        <label class="field">项目说明<textarea name="note" rows="3" maxlength="16000" placeholder="目标、交付内容及工作要求">${esc(p.note)}</textarea></label>
        ${old?'':'<label class="field">已确认的决定 · 可选<input name="decision" maxlength="800" placeholder="例如 文案以 v3 为准"></label>'}
        <div class="pl-bar"><span>标记颜色</span>${[...new Set([...colors,color(p.color)])].map((c,i)=>`<label class="pl-color" style="--pc:${c}"><input type="radio" aria-label="颜色 ${i+1}" name="color" value="${c}" ${c===color(p.color)?'checked':''}><span>${ic('check',11)}</span></label>`).join('')}</div>
        <div class="foot">${old?btn('archive',p.archived?'恢复项目':'归档项目')+iconBtn('delete','trash','删除空项目'):''}<span class="spacer"></span>${btn('close','取消')}<button type="submit" class="btn primary">${old?'保存修改':'创建项目'}</button></div>
      </form>`,518)
    const f=modal.querySelector('#plProject')
    f.onsubmit=e=>{
      e.preventDefault()
      const data=Object.fromEntries(new FormData(f))
      for(const k of Object.keys(data))data[k]=data[k].trim()
      if(!data.name){B.toast('请填写项目名称');return}
      const initial=data.decision
      delete data.decision
      const record=Object.assign(old||{id:B.uid(),archived:false,decisions:initial?[{id:B.uid(),text:initial,active:true,updated:Date.now()}]:[]},data,{updated:Date.now()})
      if(!old)B.db.projects.unshift(record)
      archived=!!record.archived
      B.close();if(B.save()!==false)B.go('project',record.id)
    }
    handle(f,{
      close:()=>B.close(),
      archive:()=>{
        if(!old||!confirm(old.archived?'将项目恢复至进行中列表？':'归档「'+p.name+'」？任务、提醒和对话将保留。'))return
        old.archived=!old.archived;old.updated=Date.now();archived=!!old.archived
        B.close();if(B.save()!==false)B.go('projects')
      },
      delete:()=>{
        if(!old)return
        if(tasksOf(id).length||chatsOf(id).length||p.decisions?.length||B.db.assets?.some?.(x=>x.projectId===id)||B.db.boards?.some?.(x=>x.projectId===id)){
          B.toast('此项目仍有记录，请使用归档保留关联内容');return
        }
        if(!confirm('删除空项目「'+p.name+'」？此操作无法撤销。'))return
        B.db.projects.splice(B.db.projects.indexOf(p),1)
        B.close();if(B.save()!==false)B.go('projects')
      }
    })
    f.elements.namedItem('name').focus()
  }
  function decision(p,id=''){
    if(!Array.isArray(p.decisions))p.decisions=[]
    const old=by(p.decisions,id)
    const modal=B.modal(old?'修订决定':'记录决定',`<form class="pl-form">
      <label class="field">已确认内容<textarea name="text" rows="4" required maxlength="4000" placeholder="输入已确认的要求、版本或交付标准">${esc(old?.text)}</textarea></label>
      <p class="pl-caption">${old?'保存后原内容将标记为已失效，仍可在项目中查看。':'仅记录本项目已确认的信息，可随时修订或停用。'}</p>
      <div class="foot">${btn('close','取消')}<button class="btn primary" type="submit">确认保存</button></div></form>`,500)
    const f=modal.querySelector('.pl-form')
    handle(f,{close:()=>B.close()})
    f.onsubmit=e=>{
      e.preventDefault()
      const text=f.elements.namedItem('text').value.trim()
      if(!text){B.toast('内容不能为空');return}
      if(old){if(old.text===text){B.close();return}old.active=false}
      p.updated=Date.now()
      p.decisions.unshift({id:B.uid(),text,active:true,updated:p.updated,previous:old?.id||''})
      B.close();update()
    }
    f.elements.namedItem('text').focus()
  }
  function stats(tasks){
    const n=tasks.length,done=tasks.filter(x=>x.done).length, percent=n?Math.round(done*100/n):0
    return `<div class="pl-progress"><span class="pl-track"><i style="width:${percent}%"></i></span><span>${done} / ${n} 完成</span></div>`
  }
  function projects(root,id=''){
    if(!id||!getProject(id))return projectList(root)
    if(detailId!==id){activeTab='all';detailId=id}
    const p=getProject(id),all=tasksOf(id).filter(t=>!t.removed),chats=chatsOf(id).filter(c=>!c.removed&&!c.archived),decisions=p.decisions||[]
    const display=all.filter(t=>activeTab==='all'||(activeTab==='open'?!t.done:activeTab==='done'?t.done:!t.date&&!t.done))
      .sort((a,b)=>Number(a.done)-Number(b.done)||Number(!a.date)-Number(!b.date)||start(a).localeCompare(start(b))||newest(a,b))
    const ids=new Set(display.map(t=>t.id))
    const body=display.filter(t=>!t.parentId||!ids.has(t.parentId)).map(t=>
      taskRow(t)+display.filter(x=>x.parentId===t.id).map(x=>'<div class="pl-childrow">'+taskRow(x)+'</div>').join('')
    ).join('')
    root.innerHTML=`<section class="pl-page">
      <div class="pl-bar pl-top">${btn('back','所有项目','chevron-left')}<span class="spacer"></span>
        ${btn('editProject','编辑项目','pencil')}${window.library?.newCase?btn('case','收录为案例','layers'):''}${window.board?.openProject?btn('board','项目画板','grid'):''}${btn('talk','新建对话','chat')}${btn('add','新建任务','plus','','primary')}</div>
      <div class="pl-summary" style="--pc:${color(p.color)}"><div><div class="pl-caption">${esc(p.client||'独立项目')}${p.archived?' · 已归档':''}</div>
      <h2>${dot(p.color)}${esc(p.name)}</h2>
      <p class="pl-caption">${esc([p.stage||'未指定阶段',p.contact].filter(Boolean).join(' · '))}</p></div>${stats(all)}</div>
      ${p.note?'<p class="pl-notes">'+esc(p.note)+'</p>':''}
      <div class="pl-project-grid">
        <div class="pl-project-left">
          <div class="pl-bar pl-stack-title"><strong>任务</strong><span class="spacer"></span><div class="pl-tabs">${[['all','全部'],['open','未完成'],['undated','未排期'],['done','已完成']].map(([k,n])=>`<button data-pl="tab" data-val="${k}" class="${activeTab===k?'pl-active':''}">${n}</button>`).join('')}</div></div>
          ${body||blank('list',all.length?'此分类暂无任务':'还没有任务',all.length?'':'为当前项目安排下一步',btn('add','新建任务','plus'))}
        </div>
        <div class="pl-project-right">
          <div class="pl-bar pl-stack-title"><strong>项目决定</strong><span class="spacer"></span>${iconBtn('decision','plus','记录决定')}</div>
          ${decisions.length?decisions.map(m=>`<div class="pl-decision ${m.active?'':'pl-retired'}">
            <div class="pl-bar"><span class="pl-caption">${m.active?'当前有效':'已失效'}${m.updated?' · '+esc(stamp(new Date(m.updated))):''}</span><span class="spacer"></span>
              ${m.active?iconBtn('revise','pencil','修订决定',m.id):''}
              <button class="pl-textbtn" data-pl="activate" data-val="${esc(m.id)}">${m.active?'停用':'恢复'}</button>
            </div><p>${esc(m.text)}</p></div>`).join(''):`<button class="pl-emptyline" data-pl="decision">${ic('plus')} 记录已确认的要求或版本</button>`}
          <div class="pl-bar pl-stack-title"><strong>关联对话</strong><span class="spacer"></span>${iconBtn('talk','plus','新建关联对话')}</div>
          ${chats.length?chats.map(c=>`<button class="pl-link" data-pl="openChat" data-val="${esc(c.id)}">${ic('chat')}<span>${esc(sessionsUI.title(c))}</span>${ic('chevron-right',14)}</button>`).join(''):`<button class="pl-emptyline" data-pl="talk">${ic('plus')} 在当前项目中发起对话</button>`}
        </div>
      </div>
    </section>`
    handle(root.firstElementChild,{
      back:()=>{archived=!!p.archived;B.go('projects')},
      tab:k=>{activeTab=k;projects(root,id)},
      editProject:()=>project(id),talk:()=>B.newChat(id,''),openChat:x=>B.go('chat',x),
      case:()=>window.library.newCase(id),board:()=>window.launchStudio(),
      edit:x=>window.enterWork('t',x),toggle:setDone,add:()=>window.quickTask(id),
      decision:()=>decision(p),revise:x=>decision(p,x),activate:x=>{
        const m=by(decisions,x)
        if(!m||!confirm(m.active?'将该决定标记为已失效？':'把该决定恢复为有效？请注意与当前版本是否冲突。'))return
        m.active=!m.active;p.updated=Date.now();update()
      }
    })
  }
  function projectList(root) {
    const all=projectsByDate(), ongoing=all.filter(x=>!x.archived).length
    let filter=''
    root.innerHTML=`<section class="pl-page">
      <div class="pl-bar pl-top">
        <div class="pl-tabs"><button data-pl="open" class="${!archived?'pl-active':''}">进行中 ${ongoing}</button><button data-pl="archive" class="${archived?'pl-active':''}">已归档 ${all.length-ongoing}</button></div>
        <span class="spacer"></span>
        <label class="pl-search">${ic('search')}<input aria-label="搜索项目或客户" type="search" placeholder="搜索项目或客户"></label>
        ${btn('create','新建项目','plus','','primary')}
      </div>
      <div id="plResults"></div>
    </section>`
    const page=root.firstElementChild
    function fill(){
      const result=all.filter(p=>!!p.archived===archived&&[p.name,p.note,p.client,p.contact,p.stage].join(' ').toLowerCase().includes(filter))
      page.querySelector('#plResults').innerHTML=result.length?
        `<div class="pl-project-row pl-project-header"><span>项目 / 客户</span><span>当前阶段</span><span>任务进度</span><span>下一项任务</span><span></span></div>`+result.map(p=>{
          const todos=tasksOf(p.id).filter(t=>!t.removed)
          const next=todos.filter(x=>!x.done).sort((a,b)=>Number(!a.date)-Number(!b.date)||start(a).localeCompare(start(b))||compare(a,b))[0]
          return `<button class="pl-project-row" data-pl="go" data-val="${esc(p.id)}" style="--pc:${color(p.color)}">
            <span class="pl-project-name"><i>${ic('folder',20)}</i><span><strong>${esc(p.name)}</strong><small>${esc(p.client||'独立项目')}</small></span></span>
            <span>${esc(p.stage||'—')}</span>${stats(todos)}
            <span>${next?esc(next.title)+'<small class="'+(overdue(next)?'pl-late':'')+'">'+esc(when(next))+'</small>':'—'}</span>${ic('chevron-right',15)}
          </button>`
        }).join(''):blank('folder',filter?'没有匹配的项目':archived?'没有已归档项目':'建立第一个项目',filter?'换个关键词试试':archived?'归档后仍可查看历史记录':'把客户、工作安排、对话和关键决定放在一起',!filter&&!archived?btn('create','新建项目','plus','','primary'):'')
    }
    fill()
    page.querySelector('input').oninput=e=>{filter=e.target.value.toLowerCase().trim();fill()}
    handle(page,{create:()=>project(),go:id=>B.go('project',id),open:()=>{archived=false;projectList(root)},archive:()=>{archived=true;projectList(root)}})
  }
  window.planner={calendar,projects,task,project,showDay,taskBin}
})()


