'use strict'
const nickBot=()=>db.prefs.assistant||'小哔'
const categories=['设计出图','跟单','联系客户','约见客户','自媒体运营','其他']
function categoryOf(s){
 return /约见|面谈|拜访|到访|见面|开会|会议/.test(s)?categories[3]:/联系|沟通|微信|电话|回复|回访/.test(s)?categories[2]:/自媒体|小红书|公众号|抖音|发帖|视频号/.test(s)?categories[4]:/跟单|下单|交付|发货|打样|进度|跟进|收款|报价/.test(s)?categories[1]:/设计|稿|提案|方案|出图|包装|[Ll][Oo][Gg][Oo]|品牌|画册|海报|色彩|排版/.test(s)?categories[0]:categories[5]
}
function money(n){return (n/100).toLocaleString('zh-CN',{maximumFractionDigits:2})}
function recordMoney(s,pid){
 // Only an explicit accounting entry or an unambiguous amount may affect the ledger.
 s=String(s).normalize('NFKC').trim()
 if(!s||s.length>160||/[?？\r\n]|怎么|多少|如果|预计|计划|是否|假设|比如|例如|分析|不要|明天|后天|应收|应付|需要|未收|未付|没有|没收|不收|不付|尚未|还没|打算|可能|准备|报价单|银行|支付|卡号|密码|转账|上周|上月|去年|明年|月底|上个|下周|前几天|\d+[年月日号]|(?:周|星期)[一二三四五六日天]|\d{1,4}[-/]\d{1,2}/.test(s))return
 const r=s.match(/^(.{0,45}?)(支出|付了|花了|收入|收款|收到|收了|进账|入账)(?:了|款|人民币|\s)*(¥)?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)\s*(万)?(元钱?|块钱?|人民币)?(.*)$/)
 if(!r)return
 const [,prefix,op,currency,number,wan,unit,tail]=r
 if(/^[\d,.]|^(?:美元|美金|欧元|港元)|(?:支出|付了|花了|收入|收款|收到|收了|进账|入账)\s*[\d¥]/.test(tail.trim())||/^(?:元素|元件|元数据|元组|块板)/.test((unit||'')+tail))return
 const explicit=/^(?:支出|收入|收款|进账|入账)$/.test(op)||/记一笔|记账|记录收支/.test(prefix)
 if(!unit&&!currency&&(!explicit||/^(?:[a-z]|\d|条|份|张|次|个|只|件|家|名|封|天|项|笔|本|幅|盒|套|箱|页|小时|分钟|秒|年|周|像素|米|厘米|公斤|斤|台|套|块|人|种|度)/i.test(tail.trim())))return
 if(/[,，;；。].{0,30}(?:做|写|请|帮|生成|分析|设计|到账|收到|支出|收入)|[;；]/.test(tail))return
 const val=Math.round(Number(number.replaceAll(',',''))*100*(wan?10000:1));if(!val||val>=1e11)return
 const date=/前天/.test(s)?relative(-2):/昨天|昨日|昨晚/.test(s)?relative(-1):today()
 const memo=(prefix+' '+tail).replace(/(?:今天|昨天|昨日|昨晚|前天)/g,'').replace(/^(?:帮我|请|记一笔|记录|记账|新增|给|[:：，, ])+|[，, 。]+$/g,'').trim()
 return {id:uid(),date,projectId:pid,memo:memo||project(pid)?.name||'工作室',category:categoryOf(memo+' '+(project(pid)?.name||'')),cents:val*(/支出|付了|花了/.test(op)?-1:1)}
}
function readDate(s,day=today()){
 const now=new Date(),n={一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10,十一:11,十二:12}
 let text=s.replace(/(十一|十二|[一二两三四五六七八九十])(?=点)/g,x=>n[x]).replace(/(明早|明晚|今晚|今早)/g,t=>({'明早':'明天早上','明晚':'明天晚上','今晚':'今天晚上','今早':'今天早上'})[t])
 let has=false
 text=text.replace(/(?:(\d{4})[-年/])?(\d{1,2})[月/-](\d{1,2})[日号]?|今天|明天|后天|大后天|(?:下|本|这)?(?:周|星期)[一二三四五六日天]/,(w,y,m,d)=>{
   has=true
   if(m){let yr=Number(y)||now.getFullYear();day=yr+'-'+pad(m)+'-'+pad(d);if(!y&&day<today()) day=(yr+1)+day.slice(4)}
   else if(w.includes('周')||w.includes('星期')){let delta=('一二三四五六日天'.indexOf(w.at(-1))===7?6:'一二三四五六日天'.indexOf(w.at(-1)))-(now.getDay()+6)%7;day=relative(delta+(w.startsWith('下')||delta<0&&!/本|这/.test(w)?7:0))}
   else day=relative(['今天','明天','后天','大后天'].indexOf(w));return ''
 })
 let remind,after
 text=text.replace(/提前(\d{1,4}|一|两|半)\s*(分钟|小时|天)(提醒我?)?/,(w,x,u)=>{remind=Math.round((x==='半'?0.5:n[x]||Number(x))*({分钟:1,小时:60,天:1440})[u]);return ''})
 text=text.replace(/(\d{1,4}|一|两|半)\s*(分钟|小时)后/,(w,x,u)=>{after=new Date(Date.now()+(x==='半'?.5:n[x]||Number(x))*(u==='分钟'?60000:3600000));return ''})
 const r=parseEvent(text.replace('早上','上午'),day)
 if(after){r.time=pad(after.getHours())+':'+pad(after.getMinutes());r.date=stamp(after)}
 r.remind=remind??(r.remind>=0?r.remind:r.time||/提醒/.test(s)?0:-1)
 r.important=/重要|必须|紧急|截止|交付|置顶/.test(s)
 r.title=r.title.replace(/加到日历|加入日历/g,'').replace(/^(?:请你?|帮我|给我|记得|设置|安排|添加|新建|新增|创建|一个|一条|任务|待办|日程|定时|提醒我?(?:一下)?|记下|要|[:：，,。\s])+/,'').replace(/[,，。\s]*(?:请)?(?:记得)?提醒我?[。！!]?$/,'').replace(/^[，, ]+|[，, 。]+$/g,'').trim()
 r.category=categoryOf(r.title)
 return {...r,hasDate:has||!!after}
}
function quickTask(pid='',date=today()){
 const c=addChat(pid);c.draft='安排：'+(date===today()?'今天':date)+' ';c.title='新建安排';save();go('chat',c.id);$('#query')?.focus()
}
// Only a direct command may write a calendar item. An earlier tap on the
// calendar, a project association or an unfinished prompt is not permission.
const scheduleQuestion=/[？?]|什么|如何|怎么|为啥|为什么|这是什么|能不能|可不可以|是否|不需要|不想|不要|不用|别提醒|别安排|不安排|不应该|没有让|没让|如果|假如|假设|比如|例如|请分析|请解释|请说明|意思是|[吗呢][。！!～~\s]*$/
const timeLead=/^(?:(?:今天|明天|大后天|后天|明早|今晚|明晚|今早|(?:下|本|这)?(?:周|星期)[一二三四五六日天]|(?:\d{4}[-年/])?\d{1,2}[月/-]\d{1,2}[日号]?)\s*)?(?:(?:早上|上午|下午|晚上|中午)?\s*(?:[0-2]?\d|十一|十二|[一二两三四五六七八九十])(?:点(?:半|整|一刻|三刻|(?:\d{1,2}|[零〇一二两三四五六七八九十]{1,3})分?)?|[:：]\d{2})|(?:\d{1,4}|一|两|半)\s*(?:分钟|小时)后)?[，,\s]*/
function justTime(s,plan){
 const text=s.replace(/^(?:就|定在|安排在|在)\s*/,'').replace(/[吧。！!\s]+$/,'')
 return !!(plan.hasDate||plan.time)&&!!text&&!text.replace(timeLead,'')
}
function scheduleWrite(s,plan){
 if(scheduleQuestion.test(s)||s.length>300||/[\r\n]/.test(s))return false
 const body=s.replace(/^(?:请你?|麻烦你?|帮我|给我|记得|定时|[，,\s])+/,'')
 const afterTime=body.replace(timeLead,'').replace(/^(?:请你?|帮我|给我|记得|[，,\s])+/,'')
 if(/^(?:提醒我|提醒一下|设置(?:一个)?提醒|(?:添加|新增|安排|新建|创建)(?:一个|一条)?(?:待办|任务|日程)|(?:提醒|安排|待办|日程|任务)[：: ]|加到日历|加入日历)/.test(afterTime))return true
 if(/^(?:把|将)?.{1,220}(?:加到|加入)日历[。！!]*$/.test(body))return true
 if(/^(?:请你?|麻烦你?)?(?:帮我|给我)?安排/.test(s)&&(plan.hasDate||plan.time||/^安排(?:一次|一个|一场)?(?:会议|开会|拜访|面谈|见面|约见|打样|交稿)/.test(body)))return true
 // Only compact standalone appointments qualify for natural-time shorthand.
 if(!plan.hasDate||!plan.time||body===afterTime||afterTime.length>42||/[，,。；;！!]/.test(afterTime.slice(0,-1)))return false
 return /^(?:开会|会议|联系客户|见客户|打样|看样|交稿|提案|交付|回访|面谈|打印|出发|打电话|(?:拜访|提交|交付|回访).{1,18}(?:总|老师|客户|稿|方案|文件|样品|样张)|(?:和|与|跟).{1,14}(?:开会|会面|见面|面谈|沟通))[。！!]*$/.test(afterTime)
}
async function assist(c,raw){
 const last=c.messages.at(-1)
 const pending=typeof c.pendingTask==='string'&&last?.role==='assistant'&&last.local&&last.ref?.awaitingTime&&Date.now()-last.time<15*60000?c.pendingTask:''
 delete c.scheduling;delete c.pendingTask
 if(c.attachments?.length)return false
 let s=raw.trim()
 if(s.startsWith(nickBot()))s=s.slice(nickBot().length).replace(/^[，,：:！! ]+/,'')
 if(globalThis.Casebook&&await Casebook.handle(c,s,raw))return true
 if(/^(?:撤销误建|撤销日程|撤销这条日程|撤销刚才的日程)[。！!]*$/.test(s)){
   const prior=c.messages.findLast(m=>createdHere(c,m))
   if(prior&&!projectTask(prior.ref.task)?.removed)undoSchedule(c,prior,true)
   else toast('当前对话里没有可撤销的日程')
   return true
 }
 const p=db.projects.filter(x=>!x.archived&&s.includes(x.name)&&x.name).sort((a,b)=>b.name.length-a.name.length)[0]||project(c.projectId)
 const pid=p?.id||'',pm=s.match(/^(?:请|帮我|给我)*(?:新建|创建|建立|开启)(?:一个)?项目[：: ]*(.{1,94})$/)
 const finance=scheduleQuestion.test(s)?null:recordMoney(s,pid), plan=readDate(s)
 if(await localIntent(c,s,p,raw))return true
 const queryDay=/今天|明天|后天|本周|这周|最近|待办|任务|工作|事项|日程|安排|提醒/.test(s)&&/^(?:帮我|看看|查看|列出|我|请|一下|今天|明天|后天|本周|这周|最近|的|有|什么|哪些|待办|任务|工作|事项|日程|安排|要做|要完成|提醒|？|\?|。|还|需要|\s)+$/.test(s)&&/有哪些|有什么|做什么|要完成|查看|列出|看看|哪些/.test(s)
 const organize=/^(?:请|帮我|把|一键|自动|继续)*(?:整理|检索|收录|建立|搜索)(?:一下|我的|本机|本地|电脑|和|与|里|的|素材库?|知识库|资源库|文件|资料|[！!。 ])+$/.test(s)
 const answerTime=!!pending&&justTime(s,plan)
 const writeTask=answerTime||scheduleWrite(s,plan)
 const action=pm?'project':organize?'organize':finance?'ledger':queryDay||writeTask?'schedule':''
 if(!action)return false
 const valid=await api('local',{action,text:raw,chat:c.id})
 if(!valid?.ok)throw Error(valid?.error||'本机操作未完成')
 let response='',ref={},now=Date.now()
 if(pm){
   const name=pm[1].trim().replace(/[。！]$/,'')
   let np=db.projects.find(x=>x.name===name&&!x.archived)
   const existed=!!np
   if(!np){np={id:uid(),name,client:'',stage:'进行中',note:'',decisions:[],updated:now,archived:false,color:'#f5b406'};db.projects.unshift(np)}
   if(c.projectId&&c.projectId!==np.id||c.messages.length){c.draft='';const n=addChat(np.id,'',c.provider);n.title=name;c=n}
   c.projectId=np.id;c.context=true;ref.project=np.id;response=(existed?'已关联':'已建立')+'项目「'+name+'」。接下来可以直接告诉我交付时间和要做的事。'
 }else if(organize){const out=await library.organize();response=out?.message||'整理已结束，结果保存在资源库。';ref.library=true}
 else if(finance){
   db.ledger??=[];db.ledger.push(finance);ref.ledger=finance.id
   response='已记录 '+finance.date+' '+(finance.cents>0?'收入':'支出')+' ¥'+money(Math.abs(finance.cents))+' · '+finance.memo+'。仅保存在本机。'
 }else if(queryDay){
   const week=/本周|这周/.test(s),range=week||/最近/.test(s)
   const start=week?relative(-((new Date().getDay()+6)%7)):today(),end=relative(6,start)
   const list=db.tasks.filter(t=>!t.done&&!t.archived&&!t.removed&&(!pid||pid===t.projectId)&&(range?t.date&&t.date<=end&&(t.endDate||t.date)>=start:onDay(t,plan.date))).sort((a,b)=>a.date.localeCompare(b.date)||order(a,b))
   response=list.length?(range?start+' 至 '+end+'，':'')+'有 '+list.length+' 项安排。'+(list.length>30?'以下为前 30 项。':'')+'\n\n'+list.slice(0,30).map(t=>'• '+t.date.slice(5)+' '+(t.time||'全天')+'  '+t.title).join('\n'):'这段时间还没有待办。';ref.calendar=plan.date
 }else{
   if(answerTime){plan.title=pending;plan.category=categoryOf(pending);if(plan.remind<0)plan.remind=0}
   if(plan.invalidTime||!plan.title||plan.title.length>220||stamp(new Date(plan.date+'T12:00:00'))!==plan.date||/(\d{2,})[:：]\d{2}/.test(plan.title))response='请补充要做的事和有效时间，例如“明天下午两点联系客户”。'
   else if(!plan.hasDate&&!plan.time&&/提醒我|提醒一下|设置(?:一个)?提醒/.test(s)){c.pendingTask=plan.title;ref.awaitingTime=true;response='什么时候提醒你「'+plan.title+'」？'}
   else{
     if(!plan.hasDate&&plan.time&&plan.time<new Date().toTimeString().slice(0,5))plan.date=relative(1)
     if(plan.date<today()||plan.date===today()&&plan.time&&plan.time<new Date().toTimeString().slice(0,5)){response='这个时间已经过去。请给我新的日期和时间。';c.pendingTask=plan.title;c.draft='';c.messages.push({role:'user',text:raw,time:now,local:true},{role:'assistant',text:response,time:now+1,local:true,ref:{awaitingTime:true}});save();go('chat',c.id);return true}
     delete plan.hasDate;delete plan.invalidTime
     const duplicate=db.tasks.find(x=>!x.done&&!x.removed&&!x.archived&&x.title===plan.title&&x.date===plan.date&&x.time===plan.time&&x.projectId===pid)
     let t=duplicate
     if(!t){
       t={...plan,id:uid(),created:now,chatId:c.id,projectId:pid,stage:p?.stage||'',updated:now,done:false,note:'',parentId:''}
       db.tasks.unshift(t);c.taskId||=t.id;c.projectId||=pid
     }
     ref.task=t.id;ref.taskCreated=!duplicate
     const clash=db.tasks.find(x=>x!==t&&!x.done&&!x.removed&&!x.archived&&x.date===t.date&&t.time&&t.time===x.time)
     response=(duplicate?'日历里已有':'已安排')+'「'+t.title+'」\n'+dateWord(t.date)+' '+(t.time||'全天')+(t.remind>=0?' · '+(t.remind?'提前 '+t.remind+' 分钟提醒':t.time?'准时提醒':'上午 9 点提醒'):'')+(clash?'\n同一时间还有「'+clash.title+'」，可以点下方改期。':'')
   }
 }
 if(!c.messages.length)c.title=ref.task?projectTask(ref.task)?.title:ref.ledger?'工作室收支':ref.project?project(ref.project)?.name:raw.slice(0,34)
 c.messages.push({role:'user',text:raw,time:now,local:true},{role:'assistant',text:response,time:now+1,local:true,ref})
 c.draft='';c.updated=now
 if(save()){go('chat',c.id);reminders()}
 return true
}
async function localIntent(c,s,p,raw){
 const req=s.replace(/^(?:请你?|帮我|麻烦你?|给我|把|小哔|[,，：: ])+/,'')
 const change=!scheduleQuestion.test(req)&&req.match(/^(.{0,220}?)(改到|改期到|调到|移到|推迟到|提前到|延到|标为完成|标记完成|标为已完成|已经完成|已完成了|取消提醒|关闭提醒|完成任务)(.{0,220})$/)
 let update=false,subject=''
 if(change){
  const [,before,op,after]=change
  const reschedule=op.endsWith('到')
  const tail=after.replace(/[。！!\s]+$/,'').trim()
  subject=(reschedule?before:before||tail).trim().replace(/^「(.+)」$/,'$1')
  const explicit=!subject||/^(?:(?:当前|这条|这个|该|这项)(?:的)?(?:任务|日程|安排)?|任务|日程)$/.test(subject)
  if(explicit)subject=''
  const named=subject&&db.tasks.some(t=>!t.removed&&!t.done&&!t.archived&&t.title===subject)
  // Avoid changing a linked task for ordinary requests such as “把字号改到 12 点”.
  update=(explicit||named)&&(reschedule?justTime(tail,readDate(tail)):!(before&&tail))
  if(/^(?:已经完成|已完成了)$/.test(op)&&!named&&!before)update=false
 }
 const lookup=globalThis.Casebook?null:req.match(/^(?:搜一下|搜索|找一找|找一下|查找|找)(?:一下)?(?:资源库|知识库|素材库|灵感库|案例库|本机资料|本地资料|本机素材|素材|资料|案例|笔记)(?:里|中|内)?[的：: ]*(.{1,60})$/)
 const createNote=req.match(/^(?:记一条笔记|新建笔记|保存到知识库|加入知识库|记笔记|写入知识库)[:：\s]+(.+)$/s)
 const memory=req.match(/^(?:项目决定|确认要求|记住项目要求|记住)[:：\s]+(.+)$/s)
 const cost=/^(?:看一下|查看|统计|汇总|本月|这个月|一下|我|公司|工作室|的|财务|收支|收入|支出|利润|情况|多少|如何|怎么样|是|[？?\s])+$/.test(req)&&/财务|收支|本月收入|本月利润/.test(req)
 const studioCmd=/^(?:打开|进入|启动)(?:原版|哔哔|设计工具箱|工具箱)?(?:无限画布|矢量|美图|格式|水印|压图|拼接|抠图|高清|换色|取色|裁剪|色彩转换|像素换算|尺寸指南)[吧！。]*$/.test(req)
 if(!update&&!lookup&&!createNote&&!memory&&!cost&&!studioCmd)return false
 const now=Date.now();let response='',ref={}
 if(update){
  const scope=db.tasks.filter(t=>!t.archived&&!t.removed&&!t.done&&(!p||t.projectId===p.id))
  const possible=scope.filter(t=>subject?t.title===subject:t.chatId===c.id||t.id===c.taskId||t.linkedChats?.includes(c.id))
  const t=possible.length===1?possible[0]:null
  if(!t)response=possible.length?'有多项安排符合，请指明名称或打开日程选择，尚未修改。\n'+possible.slice(0,8).map(v=>'• '+v.title+' · '+(v.date||'未排期')+' '+(v.time||'')).join('\n'):'请告诉我具体的事项名称，或从首页点开要调整的那一项。' 
  else{
   const ok=await api('local',{action:'schedule',text:s,chat:c.id});if(!ok.ok)throw Error(ok.error)
   ref.task=t.id
   if(/完成/.test(change[2])){t.done=true;t.doneAt=now;response='已完成「'+t.title+'」。'}
   else if(/取消提醒|关闭提醒/.test(change[2])){t.remind=-1;response='已关闭「'+t.title+'」的提醒，日历事项保留。'}
   else{
    const date=readDate(change[3],t.date||today()),when=date.time||t.time
    if(date.invalidTime||date.date<today()||date.date===today()&&when&&when<new Date().toTimeString().slice(0,5)){
     response='请选择有效且尚未过去的时间，原安排未更改。'
    }else if((date.hasDate||date.time)&&!t.endDate&&!t.endTime&&stamp(new Date(date.date+'T12:00:00'))===date.date){
     t.date=date.date;if(date.time)t.time=date.time
     t.ping='';response='已将「'+t.title+'」改到 '+dateWord(t.date)+' '+(t.time||'全天')+'。'
    }else response='这项安排需要核对起止时间，请点下方修改。'
   }
   if(response.startsWith('已'))t.updated=now
  }
 }else if(cost){
   const list=monthly(),inc=list.reduce((a,b)=>a+Math.max(0,b.cents),0),exp=list.reduce((a,b)=>a-Math.min(0,b.cents),0)
   response='工作室本月已记 '+list.length+' 笔。收款 ¥'+money(inc)+'，支出 ¥'+money(exp)+'，利润 ¥'+money(inc-exp)+'。';ref.ledger=true
 }else if(lookup){
   const key=lookup[1].replace(/[。！]$/,'').trim().toLowerCase(),all=db.assets.filter(a=>[a.name,a.tags,a.note].join(' ').toLowerCase().includes(key))
   response=all.length?'本机找到 '+all.length+' 条相关资料。\n'+all.slice(0,6).map(a=>'• '+a.name).join('\n'):'已收录的资料里没有找到「'+key+'」。可以先在资源库继续整理。'
   ref.files=all.slice(0,6).map(a=>a.id);ref.library=true
 }else if(createNote){
   const body=createNote[1].trim()
   db.assets.unshift({id:uid(),name:body.slice(0,48),note:body,kind:'note',category:'知识',tags:['对话'],projectId:p?.id||'',created:now,updated:now})
   response='已记入知识库。';ref.library=true
 }else if(memory){
   if(!p)response='请先关联一个项目，之后就能把这条要求带入该项目的对话。'
   else{p.decisions??=[];p.decisions.unshift({id:uid(),active:true,updated:now,text:memory[1]});p.updated=now;ref.project=p.id;response='已保存到「'+p.name+'」的项目决定。'}
 }else if(studioCmd){
   if(req.includes('无限画布'))await launchStudio()
   else await api('tool',toolIds[tools.findIndex(t=>req.includes(t))])
   response='已打开'+req.replace(/^(打开|进入|启动)/,'')+'。'
 }
 if(!c.messages.length)c.title=cost?'工作室收支':raw.slice(0,32)
 c.messages.push({role:'user',text:raw,time:now,local:true},{role:'assistant',text:response,time:now+1,local:true,ref});c.updated=now;c.draft=''
 if(save()){go('chat',c.id);reminders()}
 return true
}
// Legacy records have no taskCreated bit. Verify both the original creation
// acknowledgement and ownership. A mention, duplicate or reschedule isn't one.
function createdHere(c,m){
 if(!c||!m?.local||m.role!=='assistant'||!m.ref?.task)return false
 const t=projectTask(m.ref.task)
 if(!t||t.chatId!==c.id||c.removed||c.provider==='snapshot')return false
 return m.ref.taskCreated===true||(m.ref.taskCreated==null&&String(m.text).startsWith('已安排「'+t.title+'」'))
}
function undoSchedule(c,m,fromInput=false){
 const i=c?.messages.indexOf(m),q=c?.messages[i-1],t=projectTask(m?.ref?.task)
 if(!createdHere(c,m)||t.removed||i<1||q?.role!=='user'||!q.local)return toast('未找到当前对话创建的日程')
 if(running(c))return toast('请等当前回复结束后再撤销')
 if(db.tasks.some(x=>x.parentId===t.id&&!x.removed))return toast('此日程已有子任务，请先在日历中调整归属')
 const original=String(q.text||'')
 const changed=t.updated,sourceDraft=c.draft
 const ask=modal('撤销这条日程？','<div class="stack"><b style="overflow-wrap:anywhere">'+esc(t.title)+'</b><div class="muted">'+esc([t.date,t.time||'全天',project(t.projectId)?.name].filter(Boolean).join(' · '))+'</div><p>仅将这条日程移到首页的回收站，对话和其他日程会保留。</p><p class="muted">填回原问题会切换到「纯对话」，由你确认发送。</p></div><div class="foot"><button id="cancelUndo" class="btn">取消</button><button id="undoOnly" class="btn">只撤销日程</button><button id="undoDraft" class="btn primary">撤销并填回原问题</button></div>',510)
 $('#cancelUndo',ask).onclick=closeBox
 $('#undoOnly',ask).onclick=()=>apply(false)
 $('#undoDraft',ask).onclick=()=>apply(true)
 function apply(refill){
   if(page!=='chat'||focusId!==c.id||byChat(c.id)!==c||c.messages[i]!==m||projectTask(t.id)!==t||
      !createdHere(c,m)||t.removed||t.updated!==changed||running(c)||db.tasks.some(x=>x.parentId===t.id&&!x.removed))
     return toast('日程或对话已变化，请重新核对')
   if(refill&&c.attachments?.length)return toast('草稿中有附件，请先保留当前草稿或选择只撤销')
   if(refill&&c.draft?.trim()&&(!fromInput||c.draft!==sourceDraft)&&c.draft!==original&&!confirm('要用原问题替换当前草稿吗？'))return
   const oldTask={removed:t.removed,archived:t.archived,updated:t.updated}
   const oldChat={taskId:c.taskId,draft:c.draft,skipLocal:c.skipLocal,updated:c.updated,pendingTask:c.pendingTask,scheduling:c.scheduling}
   t.removed=true;t.archived=true;t.updated=Date.now()
   if(c.taskId===t.id)c.taskId=''
   delete c.pendingTask;delete c.scheduling
   if(refill){c.skipLocal=original;c.draft=original}
   else if(fromInput&&c.draft===sourceDraft)c.draft=''
   c.updated=t.updated
   if(!save()){Object.assign(t,oldTask);Object.assign(c,oldChat);return}
   closeBox();render()
   if(refill)$('#query')?.focus()
   toast(refill?'日程已撤销，原问题已填回，尚未发送':'日程已撤销，可在首页筛选「回收站」恢复')
 }
}
if(typeof document!=='undefined')document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-undo-schedule]')
 if(!b||page!=='chat')return
 const c=byChat(focusId)
 const m=c?.messages.find(m=>m.ref?.task===b.dataset.undoSchedule&&createdHere(c,m))
 if(m)undoSchedule(c,m)
})
function scheduleButtons(m){
 const t=m.ref?.task&&projectTask(m.ref.task)
 if(!t)return ''
 if(t.removed)return '<span class="tiny">日程已在回收站</span>'
 const id=esc(t.id)
 const undo=createdHere(byChat(focusId),m)?'<button class="minor" data-undo-schedule="'+id+'">撤销日程</button>':''
 return '<button class="btn" data-w="edit" data-id="'+id+'">查看或改期</button><button class="minor" data-w="tick" data-id="'+id+'">'+(t.done?'重新打开':'标记完成')+'</button>'+undo
}
function localActions(m){
 const r=m.ref||{}
 return (r.caseQuery?[]:r.files||[]).map(id=>'<button class="minor" data-place="library" data-id="'+esc(id)+'">'+esc((db.assets.find(a=>a.id===id)?.name||'查看').slice(0,12))+'</button>').join('')+scheduleButtons(m)+(r.project?'<button class="btn" data-place="project" data-id="'+esc(r.project)+'">项目详情</button>':'')+(r.library?'<button class="btn" data-place="library">查看资源库</button>':'')+(r.ledger?'<button class="btn" data-w="ledger">收支明细</button>':'')+(r.calendar?'<button class="btn" data-w="calendarDay" data-id="'+esc(r.calendar)+'">打开日历</button>':'')
}
function enterWork(kind,id){
 if(kind==='t')return sessionsUI.enterTask(projectTask(id))
 if(kind==='c')return go('chat',id)
 const t=kind==='t'?projectTask(id):null,pid=t?t.projectId:id
 const prior=t?(byChat(t.chatId)||db.chats.find(c=>c.taskId===id)):chatUpdated().find(c=>c.projectId===pid&&!c.archived&&!c.removed&&c.provider!=='snapshot')
 if(prior&&!prior.removed&&!prior.archived&&prior.provider!=='snapshot'){
    if(t){prior.taskId=t.id;prior.context=true;save()}
    return go('chat',prior.id)
 }
 newChat(pid,t?.id||'')
}
async function launchStudio(){closeBox();const r=await api('studio',{target:'canvas'});if(r?.error)toast(r.error)}




