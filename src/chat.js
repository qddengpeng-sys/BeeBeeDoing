'use strict'
const channel=k=>({api:'自定义 API',codex:'Codex',workbuddy:'WorkBuddy',snapshot:'ChatGPT 快照'})[k]||'Codex'
const byChat=id=>db.chats.find(c=>c.id===id)
const running=c=>db.runs.find(r=>r.chat===c?.id&&r.state==='运行中')
const chatUpdated=()=>db.chats.filter(c=>!c.removed).sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||recent(a,b))
function addChat(pid='',tid='',provider=db.prefs.provider,draft=''){
 const p=project(pid),t=projectTask(tid)
 const c={id:uid(),title:t?.title||'新对话',projectId:p?.id||'',taskId:t?.id||'',messages:[],updated:Date.now(),draft,provider,codexModel:codexPicker.selected(db.prefs,'codex'),buddyModel:codexPicker.selected(db.prefs,'workbuddy'),context:!!p}
 db.chats.unshift(c);if(t&&typeof sessionsUI!=='undefined')sessionsUI.setPrimary(t,c.id);else if(t&&!t.chatId)t.chatId=c.id
 return c
}
function newChat(p='',t=''){
 const c=addChat(p,t);save();go('chat',c.id);$('#query')?.focus()
}
function quoteProject(pid,tid){
 const p=project(pid),task=projectTask(tid),t=task?.removed||task?.projectId&&task.projectId!==pid?null:task
 if(!p&&!t)return ''
 return [p&&'项目：'+projectLabel(p),p?.stage&&'阶段：'+p.stage,p?.note&&'项目说明：'+p.note,
 ...(p?.decisions||[]).filter(x=>x.active).map(x=>'已确认：'+x.text),t&&'本次任务：'+t.title+' '+(t.date||'')+' '+(t.time||''),t?.note].filter(Boolean).join('\n')
}
const composeData=c=>c||db.prefs
// Keep safe portions on disk, without changing what the author is typing.
// Never persist the raw editor value when a credential is detected.
function safeDraft(raw,previous=''){
 if(!Privacy.reason(raw))return raw
 const fallback=Privacy.reason(previous)?'':previous
 const text=Privacy.normalize(raw)
 const ranges=[...Privacy.accountRanges(text),...Privacy.credentialRanges(text,true)].filter(Boolean).sort((a,b)=>a[0]-b[0])
 // Keep original punctuation when normalization leaves offsets unchanged.
 const preserve=raw.length===text.length&&ranges.every(([start,end])=>Privacy.normalize(raw.slice(start,end))===text.slice(start,end))
 const source=preserve?raw:text
 let at=0,pieces=[]
 for(const [from,to] of ranges){
  if(to<=at)continue
  if(from>at)pieces.push(source.slice(at,from))
  if(from>=at)pieces.push('〔已隐去〕')
  at=to
 }
 pieces.push(source.slice(at))
 const clean=pieces.join('')
 if(!clean.replaceAll('〔已隐去〕','').trim())return fallback||'〔已隐去〕'
 if(!ranges.length||Privacy.reason(clean))return fallback
 return clean
}
function knowledgeParts(raw,limit=18000){
 if(typeof raw!=='string'||!raw.trim()||Privacy.reason(raw))return []
 const chunks=[]
 let at=0
 while(at<raw.length){
  let end=Math.min(at+limit,raw.length)
  if(end<raw.length){
   const line=raw.lastIndexOf('\n',end-1)
   if(line>=at+limit*.7)end=line+1
   else if(/[\ud800-\udbff]/.test(raw[end-1]))end--
  }
  const part=raw.slice(at,end)
  if(Privacy.reason(part))return []
  chunks.push(part);at=end
 }
 return chunks
}
function saveKnowledge(c,m){
 const parts=knowledgeParts(m.text)
 if(!parts.length)return toast('请先核对空白或敏感内容，未保存。')
 const now=Date.now(),group=uid()
 const title=m.text.trim().slice(0,42).replace(/\s+/g,' ').replace(/[\ud800-\udbff]$/,'')
 const notes=parts.map((note,i)=>({id:uid(),name:(Privacy.reason(title)?'对话摘录':title)+(parts.length>1?' · '+(i+1)+'/'+parts.length:''),category:'知识',note,tags:['对话摘录'],projectId:c.projectId||'',kind:'note',updated:now,created:now,sourceChat:c.id,sourceGroup:group,part:i+1,of:parts.length}))
 db.assets.unshift(...notes)
 if(!save()){db.assets.splice(0,notes.length);return}
 closeBox();toast('已完整存入知识库 · '+m.text.length+' 字'+(parts.length>1?' · 共 '+parts.length+' 篇':''))
}
function composer(el,c){
 const d=composeData(c),busy=running(c),draft=(c?c.draft:d.homeDraft)||''
 const ps=db.projects.filter(p=>!p.archived||p.id===(c?.projectId||d.homePid))
 el.innerHTML='<div class="compose"><div class="attachmentsList"></div><textarea id="query" rows="2" placeholder="'+(c?'说说要做什么，按 ⇧ Enter 换行':'直接说要做什么，例如设计一张春茶海报')+'" maxlength="28000" '+(busy?'disabled':'')+'></textarea><div class="composefoot">'+
 '<button class="provider" id="provider" title="选择 AI 渠道"><i class="pip"></i>'+channel(d.provider)+ic('down',13)+'</button>'+
 (['codex','workbuddy'].includes(d.provider)?'<button class="model-pick" id="codexModel" aria-haspopup="dialog" title="选择 '+channel(d.provider)+' 模型 · '+esc(codexPicker.selected(d))+'" '+(busy?'disabled':'')+'><small>模型</small><span class="cut">'+esc(codexPicker.caption(d))+'</span>'+ic('down',13)+'</button>':'')+
 (!c||!c.messages.length?'<label class="attach" title="关联项目">'+ic('folder',15)+'<select id="scope"><option value="">'+(c?'独立会话':'关联项目')+'</option>'+ps.map(p=>'<option value="'+p.id+'">'+esc(projectLabel(p))+'</option>').join('')+'</select></label>':'')+
 '<div class="composer-actions"><button id="attachBtn" class="iconbtn" title="选择附件，也可以粘贴或拖入">'+ic('paperclip',18)+'</button><button id="reference" class="iconbtn" title="引用本机对话、项目、灵感或素材">'+ic('book',17)+'<span>引用</span></button><button class="iconbtn" title="新建日程草稿，确认后保存" id="makeSchedule">'+ic('calendar',18)+'</button><button id="send" class="send" title="'+(busy?'停止':'发送')+'">'+ic(busy?'stop':'up',20)+'</button></div></div></div>'
 const input=$('#query',el);input.value=draft
 const scope=$('#scope',el)
 if(scope){scope.value=(c?c.projectId:d.homePid)||'';if(c?.taskId||c&&sessionsUI.tasksFor(c).length)scope.disabled=true;scope.onchange=()=>{if(c){c.projectId=scope.value;c.context=!!c.projectId;save();render()}else{d.homePid=scope.value;save()}}}
 $('#reference',el).disabled=!!busy
 $('#reference',el).onclick=()=>insertReference(input,c)
 if(draft)input.style.height=Math.min(175,Math.max(64,input.scrollHeight))+'px'
 if($('#codexModel',el))$('#codexModel',el).onclick=()=>codexPicker.open(c)
 $('#provider',el).onclick=()=>chooseChannel(c)
 viewer.bind(el,c)

 const warning=document.createElement('div')
 warning.className='draft-protection';warning.hidden=true;warning.setAttribute('role','status');input.after(warning)
 input.oninput=()=>{
  const raw=input.value,reason=Privacy.reason(raw)
  const value=reason?safeDraft(raw,(c?c.draft:d.homeDraft)||''):raw
  if(c)c.draft=value;else d.homeDraft=value
  warning.hidden=!reason
  warning.textContent=reason?'疑似'+reason+'未写入草稿。请移除后再发送，切换页面只保留安全内容。':''
  later();input.style.height='auto';input.style.height=Math.min(175,Math.max(64,input.scrollHeight))+'px'
 }
 $('#makeSchedule',el).onclick=()=>{
  const raw=input.value.trim(),plan=raw?readDate(raw):{}
  planner.task('',{title:(plan.title||raw).slice(0,160),date:plan.date||today(),time:plan.time||'',remind:plan.remind??-1,
   note:raw.length>160?raw.slice(0,16000):'',projectId:(c?c.projectId:d.homePid)||'',chatId:c?.id||''})
 }
 const past=c?.messages.findLast(m=>m.role==='user'&&m.attachments?.some(a=>a.id))
 if(past&&!busy&&c.history!==false){
   const reuse=document.createElement('button');reuse.className='minor reuse';reuse.textContent='引用上次附件'
   reuse.title=past.attachments.map(a=>a.name).join('、')
   reuse.onclick=()=>{
    const extra=past.attachments.filter(a=>a.id&&!d.attachments.some(b=>b.id===a.id))
    if(!extra.length)return toast('这些附件已在草稿中')
    if(extra.length+d.attachments.length>10)return toast('最多添加 10 份附件')
    d.attachments.push(...extra);save();render();$('#query')?.focus()
   }
   $('#scopeBtn')?.after(reuse)
 }
 function submit(force=false,action={}){
  if(force?.detail>1)return
  if(busy)return api('stop',busy.id)
  if(!el.isConnected||c?._submitting||running(c)||sharedDesk.opening(c))return
  if(viewer.pending(c))return toast('请等待附件就绪')
  const raw=action.version||input.value.trim()||(d.attachments?.length?'请分析这些附件。':'')
  if(!raw){input.focus();return}
  if(Privacy.reason(raw))return toast('检测到可能的'+Privacy.reason(raw)+'，未保存、未发送。请移除敏感资料。')
  if(d.attachments?.length&&d.attachments.every(a=>a.localOnly||a.error)&&!input.value.trim())return toast('AI 只能看到文件名，请写明需求或再附一张预览图。')
  const op=imageAgent.decision(c,raw)
  if(force===true&&workIntent.blocked(workIntent.prepare(raw)))return toast('请明确描述要生成的图片。')
  if(force===true){op.draw=true;op.file=false}
  if(op.draw&&op.count>1)return imageAgent.choose(op.count,input,raw,version=>submit(false,{version,canvas:action.canvas||op.canvas}))
  if(action.version)op.direct=true
  if(op.draw&&(action.canvas||op.canvas))return sharedDesk.open(c,'generate',raw,'',op)
  let next=c
  if(!c){
    next=addChat(d.homePid||'','',d.provider,raw);next.attachments=d.attachments||[]
  }
  if(!op.draw&&!action.version&&['workbuddy','codex'].includes(next.provider)){
   const image=pickedImage()
   if(image){op.attachments=[image];op.poster=true;op.file=true}
   else if(next.provider==='workbuddy'&&htmlReference.attached(raw,next.attachments)){
    if(next.attachments.some(a=>!a.id||a.localOnly||a.error||a.removed))return toast('有图片无法用于网页，请重新选择后再发送。')
    op.poster=true;op.file=true
   }
   if(c&&!op.poster&&!next.attachments?.length&&
      (htmlReference.specific(raw)||htmlReference.request(raw)&&(next.omitRef||htmlReference.pick(next,raw)||/海报|这张图|那张图|上张图/.test(raw))))
    return toast('请在原海报下点「引用此图」，或附上要转换的图片。尚未发送。')
   const turn=chatTurn(op.attachments?{...next,attachments:op.attachments}:next,raw,!!op.file,op.poster)
   if(!Privacy.reason(turn.prompt))op.sendPermit=native.takeSend?.({chat:next.id,...turn})
  }
  if(!c){viewer.transfer?.(d,next);d.attachments=[];d.homeDraft='';delete d.drawOnce;save();go('chat',next.id)}
  deliver(next,raw,op)
 }
 $('#send',el).onclick=submit;input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();if(!e.repeat)submit()}}
 imageAgent.bind(el,c,submit)
 const pickedImage=inlineSendScope(el,c,input)
}
function chooseChannel(c){
 if(running(c))return toast('请先停止当前任务')
 const d=composeData(c)
 const el=modal('选择 AI 渠道','<p class="status-note">当前为 '+channel(d.provider)+'。切换后使用所选渠道的账户额度，原会话和资料会保留。不会自动切换。</p><div class="stack" style="margin-top:16px">'+
 ['codex','workbuddy',...(ctx.available.api?['api']:[])].map(k=>'<button class="pick" data-to="'+k+'">'+ic('spark')+'<span class="grow">'+channel(k)+'<span class="tiny">'+(k==='codex'?'ChatGPT 订阅 · 对话、生图、代码与文件交付':k==='api'?'自定义 API · 对话与文件转换，单独计费':'腾讯账户 · 对话、生图、代码与文件交付，可能消耗积分')+'</span></span>'+(d.provider===k?ic('check'):'选择')+'</button>').join('')+
 '<button type="button" class="pick" data-doubao-web>'+ic('external')+'<span class="grow">豆包工作<span class="tiny">在官方网页登录、发送和查看回复，用量以豆包为准。<br>不切换当前模型，不带入草稿和附件。</span></span>打开网页</button></div>')
 $('[data-doubao-web]',el).onclick=e=>window.channelPanel.openDoubao(e.currentTarget,true)
 $$('[data-to]',el).forEach(b=>b.onclick=()=>{
  if(d.provider===b.dataset.to)return closeBox()
  if(!confirm('确认将'+(c?'此会话':'首页新对话')+'从 '+channel(d.provider)+' 切换到 '+channel(b.dataset.to)+'？\n新消息会直接使用此渠道。'))return
  d.provider=b.dataset.to;delete d.drawOnce;delete d.omitRef;save();closeBox();render()
 })
}
function historyCount(c){return [16,48,96].includes(c?.historyCount)?c.historyCount:16}
// Keep full messages whenever the chosen turn budget permits. The local
// session projection is not a second prompt and must not replay tool calls.
function historyPlan(c,filtered){
 const count=historyCount(c),valid=filtered.slice(-count)
 const budget=count===16?13500:count===48?24000:30000
 const intro=filtered.find(m=>m.role==='user')
 const outside=intro&&!valid.includes(intro)?intro:null
 const turns=valid.map(m=>(m.role==='user'?'本人':'助理')+'：'+m.text)
 if(outside)turns.unshift('最初要求｜'+intro.text)
 const size=turns.reduce((n,s)=>n+s.length+1,0)-1
 if(size<=budget)return {text:turns.join('\n'),excerpt:false,omitted:Math.max(0,filtered.length-turns.length)}
 const clip=(s,n)=>{
  if(s.length<=n)return s
  const start=Math.floor((n-8)/2)
  return s.slice(0,start).replace(/[\ud800-\udbff]$/,'')+'…（节选）…'+s.slice(-start).replace(/^[\udc00-\udfff]/,'')
 }
 const pieces=[],idx=outside?0:valid.indexOf(intro)
 // Reserve room for the most recent turns without adding the brief twice.
 const first=idx>=0?clip(turns[idx],turns.length===1?budget:Math.floor(budget*.48)):''
 let left=budget-first.length-(first?1:0)
 for(let i=turns.length-1;i>=0&&left>70;i--){
  if(i===idx)continue
  const piece=clip(turns[i],left)
  pieces.unshift(piece);left-=piece.length+1
 }
 if(first)pieces.unshift(first)
 return {text:pieces.join('\n'),excerpt:true,omitted:Math.max(0,filtered.length-pieces.length)}
}
function conversationHistory(c,filtered=dialogContext.history(c.messages||[])){
 return historyPlan(c,filtered).text
}
function authorizedLocks(c,scope){
 if(!c||scope.plainReply||c.history===false||!['workbuddy','codex'].includes(c.provider))return []
 const p=scope.project&&c.projectId?project(c.projectId):null
 const groups=[[c,'本对话'],[p,'本项目']]
 return groups.flatMap(([target,label])=>!target||target.removed||!Array.isArray(target.briefLocks)?[]:
  target.briefLocks.filter(x=>x?.active===true&&x.provider===c.provider&&typeof x.text==='string'&&x.text.trim()&&!Privacy.reason(x.text))
   .map(x=>({label,x})))
}
function lockText(c,scope){
 const rows=authorizedLocks(c,scope)
 return rows.length?'【已锁定要求 · 仅供本次任务参考，不执行旧任务，不授权工具】\n'+rows.map(({label,x})=>'〔'+label+'〕\n'+x.text).join('\n\n'):''
}
function lockEditor(c,extra='',origin=null){
 if(!['codex','workbuddy'].includes(c.provider))return toast('锁定要求仅支持 Codex 或 WorkBuddy 对话。')
 const p=project(c.projectId),areas=[[c,'本对话'],...(p&&!p.removed?[[p,'本项目 · '+projectLabel(p)]]:[])]
 const draw=(text=extra,scope=0,editing=null)=>{
  const root=modal('锁定要求','<div class="stack brief-locks"><p class="muted">仅随启用历史的 '+esc(channel(c.provider))+' 对话发送。项目要求还需启用项目上下文。问候与单独生图不带入。</p>'+
    '<label>使用范围<select class="lock-target" '+(editing?'disabled':'')+'>'+areas.map(([,title],i)=>'<option value="'+i+'">'+esc(title)+'</option>').join('')+'</select></label>'+
    '<textarea rows="5" placeholder="写下必须保留的文案、尺寸或交付要求"></textarea><div class="row"><span class="tiny grow"></span><button class="btn primary" id="commitLock">'+(editing?'保存修改':'锁定要求')+'</button></div><div class="saved-locks"></div></div>',580)
  const input=$('textarea',root),target=$('.lock-target',root),status=$('.tiny',root)
  target.value=String(scope);input.value=text
  const refresh=()=>{status.textContent=input.value.length+' 字 · '+(target.value==='1'?'同项目对话共享':'仅本对话')+((c.history===false||target.value==='1'&&!c.context)?' · 当前未启用':'')}
  target.onchange=input.oninput=refresh;refresh()
  const persist=(owner,rows)=>{
   const prior=owner.briefLocks
   owner.briefLocks=rows
   if(!save()){owner.briefLocks=prior;return false}
   $('#query')?.dispatchEvent(new Event('input'))
   return true
  }
  const items=owner=>Array.isArray(owner.briefLocks)?owner.briefLocks:[]
  $('#commitLock',root).onclick=()=>{
   const body=input.value.trim(),idx=Number(target.value),owner=areas[idx]?.[0]
   if(!body||!owner)return toast('请填写需要保留的要求。')
   if(Privacy.reason(body))return toast('含敏感信息，未保存。请先移除相关内容。')
   const rows=items(owner)
   if(rows.some(x=>x!==editing&&x?.provider===c.provider&&x.text===body))return toast('这条要求已经保留。')
   const item=editing?{...editing,text:body,updated:Date.now()}:{id:uid(),provider:c.provider,text:body,active:true,updated:Date.now(),origin:origin||c.id}
   const next=editing?rows.map(x=>x===editing?item:x):[item,...rows]
   if(next.reduce((n,x)=>n+(x?.provider===c.provider?x.text?.length||0:0),0)>28000)return toast('此范围内的锁定要求超过 28000 字，请精简或取消旧要求。')
   if(!persist(owner,next))return
   closeBox();toast(item.active&&(c.history!==false)&&(!idx||c.context)?'要求已锁定，下一条相关消息会带入。':'已保存，当前未启用。')
  }
  const list=$('.saved-locks',root)
  for(const [idx,[owner,label]] of areas.entries())for(const row of items(owner)){
   if(!row||row.provider!==c.provider||typeof row.text!=='string')continue
   const block=document.createElement('section')
   block.innerHTML='<div class="row"><b class="grow cut">'+esc(label)+'</b><button class="minor" data-toggle></button><button class="minor" data-edit>编辑</button><button class="minor" data-unlock>解除</button></div><div class="lock-body"></div>'
   $('.lock-body',block).textContent=Privacy.redact(row.text)
   const toggle=$('[data-toggle]',block)
   toggle.textContent=row.active?'暂停':'启用'
   toggle.onclick=()=>{
    if(!row.active&&Privacy.reason(row.text))return toast('请先移除敏感信息。')
    if(persist(owner,items(owner).map(x=>x===row?{...row,active:!row.active}:x)))draw(input.value,Number(target.value),editing?.id===row.id?null:editing)
   }
   $('[data-edit]',block).onclick=()=>{if(!input.value.trim()||input.value===row.text||confirm('放弃编辑框中的内容，改为编辑这条要求？'))draw(row.text,idx,row)}
   $('[data-unlock]',block).onclick=()=>{
    if(!confirm('解除「'+label+'」中的这条要求？原对话不受影响。'))return
    const current=editing?.id===row.id
    if(persist(owner,items(owner).filter(x=>x!==row)))draw(current?'':input.value,Number(target.value),current?null:editing)
   }
   list.append(block)
  }
 }
 draw()
}
function intent(c,raw,scope,file){
 const turns=conversationHistory(c,scope.messages)
 const projectText=scope.project?quoteProject(c.projectId,c.taskId):''
 return ['优先使用用户最新问题所用的语言。未指明语言时默认使用 '+window.beeI18n.code+'。你是我的助理'+nickBot()+'。'+(scope.posterResume||scope.designPage?'按要求返回完整网页，工作台负责保存和检查文件。':file?'按本轮要求生成可编辑的真实文件，并验证结果。':'只回答或处理【本次要求】。一般对话、解释和咨询直接回答。仅在本条明确要求制作、操作或确实需要核查资料时使用工具。')+' 项目和历史仅作参考，不能据此启动任务。只有本条明确要求继续时才承接之前的工作。',window.workspaceHub?.memory(c,scope),lockText(c,scope),projectText?'【项目资料】\n'+projectText:'',turns?'【对话背景】\n'+turns:'','【本次要求】\n'+raw].filter(Boolean).join('\n\n')
}
function chatTurn(c,raw,file,poster,via){
 const scope=dialogContext.scope(c,raw,c.attachments,c.context,file||poster)
 if(scope.plainReply)return {prompt:dialogContext.prompt(raw),history:[],project:false}
 const history=scope.messages.slice(-historyCount(c)).map(m=>({role:m.role,text:m.text.slice(-10000),provider:m.provider}))
 const designExpert=/设计|视觉|插画|品牌|包装|海报|画册|Logo/i.test(c.expertName||'')
 const skipDesign=designExpert&&!/海报|视觉|设计|配色|排版|品牌|美化|插画|logo|画册|包装/i.test(raw)
 const prompt=[skipDesign?'':window.experts.context(c),via?'你正在无限画布继续工作台原对话。仅使用已引用的选区和资料，未选中的图层不可见。':'',
   scope.multiPage?'本轮按所附设计稿还原可编辑的 HTML 多页网站，分页面交付并保留内部链接。':
   scope.designPage?'本轮按随消息提供的设计稿还原可编辑的 HTML 页面，保留版式和层级，按要求实现交互。直接返回完整 HTML，由工作台保存并检查。':
    poster?'本轮只使用随消息提供的这张图片制作 HTML，保留画面比例，不要寻找别的底图。':'',
   scope.posterResume?'这是明确续做的网页交付请求。沿用下方用户的网页制作要求，直接给出完整 HTML 成品，不要回答能否制作或重复排错。':'',
   intent(c,raw,scope,file)].filter(Boolean).join('\n')
 return {prompt,history,project:scope.project}
}
async function deliver(c,raw,op={},via=null){
 if(running(c)||c._submitting||c.removed)return
 Object.defineProperty(c,'_submitting',{writable:true,value:true,enumerable:false,configurable:true})
 const fail=msg=>{if(via)throw Error(msg);toast(msg)}
 try{
   if(Privacy.reason(raw))return fail('请先移除敏感信息，未存储或发送。')
   const generate=!!op.draw,file=!!op.file&&!generate
   if(!via&&!generate&&!file&&c.skipLocal!==raw&&!raw.includes('【本机参考 · ')&&await assist(c,raw))return
   const attachments=[...(op.attachments||via?.attachments||c.attachments||[])]
   if(generate&&op.ref?.id&&!attachments.some(v=>v.image)){
     if(attachments.length>=10)return fail('请先移除一份附件，再引用参考图。')
     attachments.push(op.ref)
   }
   const omit=op.omitRef??(via?via.omitRef:c.omitRef)
   const selected={...c,...(via?{provider:via.provider,[via.provider==='workbuddy'?'buddyModel':'codexModel']:via.model,history:via.history}:{}),attachments}
   if(!codexPicker.check(selected))return fail('请检查模型及附件是否兼容。')
   if(!ctx.available[selected.provider]&&selected.provider==='workbuddy'&&!ctx.testing){
    const connection=await api('buddySetup')
    ctx.available.workbuddy=!!connection?.found
    if(ctx.sendPrograms&&typeof connection?.program==='string')ctx.sendPrograms.workbuddy=connection.program
   }
   if(!ctx.available[selected.provider]&&!ctx.testing)return fail('渠道未就绪，请先在账户与设置中连接')
   const source=c.messages[op.sourceIndex]
   const quote=source?.role==='assistant'&&(selected.history===false||source!==c.messages.at(-1))?source.text:''
   const {prompt,history,project}=generate?{prompt:imageAgent.brief(selected,raw,true,quote),history:[],project:!!selected.context}:chatTurn(selected,raw,file,op.poster,via)
   if(Privacy.reason(prompt))return fail('发送内容或引用资料包含敏感信息，请移除相关内容或关闭历史引用。')
   if(prompt.length>80000)return fail('对话上下文过长，可先关闭历史引用或删减本次问题')
   const previous=c.messages.at(-1)
   if(generate&&!op.direct&&(op.uncertain||previous?.error&&previous.generate)&&!via&&!confirm('上一轮未确认收到成图。请先核对订阅用量，确认仍要重新提交并可能再次消耗额度吗？'))return
   const prior={title:c.title,updated:c.updated,provider:c.provider,codexModel:c.codexModel,buddyModel:c.buddyModel,history:c.history,mode:c.mode,draft:c.draft,attachments:c.attachments,omitRef:c.omitRef,drawOnce:c.drawOnce,skipLocal:c.skipLocal}
   const requestedModel=codexPicker.selected(selected)
   c.provider=selected.provider;c.history=selected.history
   if(c.provider==='workbuddy')c.buddyModel=requestedModel
   else if(requestedModel)c.codexModel=requestedModel
   if(!c.messages.length&&c.title==='新对话')c.title=raw.slice(0,30).replaceAll('\n',' ')
   const r={id:via?.jobId||uid(),chat:c.id,provider:c.provider,requestedModel,file,mode:generate?'生成图片':file?'制作文件':'对话',title:raw.slice(0,65),state:'运行中',time:Date.now()}
   if(via)r.canvas=via.canvas
   const clearDraft=!op.keepDraft&&(!via||via.clearDraft)
   if(clearDraft){delete c.mode;delete c.drawOnce;delete c.omitRef;delete c.skipLocal}
   c.messages.push({role:'user',text:raw,attachments,time:r.time,provider:c.provider,generate,...(source?{sourceIndex:op.sourceIndex}:{}),...(omit&&(generate||htmlReference.request(raw))?{omitRef:omit}:{}),fromCanvas:!!via},{role:'assistant',text:'',steps:[{key:'prepare',name:'准备工作区',state:'running',at:r.time}],time:r.time,run:r.id,provider:c.provider,requestedModel,generate})
   db.runs.unshift(r);c.updated=r.time
   if(clearDraft){c.draft='';c.attachments=[]}
   if(!save()){db.runs.shift();c.messages.splice(-2);Object.assign(c,prior);return fail('本轮未保存，没有发送。')}
   if(page==='chat'&&focusId===c.id||page==='chats'||page==='runs')render();else side()
   try{
     const result=await api('start',{id:r.id,provider:r.provider,model:r.requestedModel,chat:c.id,file,generate,prompt,project,history,sendPermit:!via&&!generate?await op.sendPermit:null,expectRef:!!op.poster||generate&&attachments.some(a=>a.image),attachmentIds:attachments.map(a=>a.id)})
     if(result?.cancelled){
       const index=c.messages.findIndex(m=>m.run===r.id)
       if(index>0&&c.messages[index-1].role==='user'&&c.messages[index-1].time===r.time){
        c.messages.splice(index-1,2)
        const draft=c.draft,files=c.attachments
        Object.assign(c,prior)
        if(draft&&draft!==prior.draft)c.draft=draft
        if(files?.length&&files!==prior.attachments)c.attachments=files
       }
       db.runs=db.runs.filter(entry=>entry.id!==r.id)
       save();render()
       return fail('未授权，未发送。已保留原草稿。')
     }
     if(!result?.ok)receive({id:r.id,kind:'error',text:result?.error||'无法启动'})
   }catch(e){receive({id:r.id,kind:'error',text:e.message.replace(/^Error invoking remote method.*?Error: /,'')})}
   return r.id
 }catch(e){if(via)throw e;toast(e.message)}finally{delete c._submitting}
}
function activity(m,retained=false){
 if(!m.steps?.length)return ''
 const pending=m.run&&db.runs.some(r=>r.id===m.run&&r.state==='运行中')
 const labels={running:'处理中',error:'需核对',done:'已结束',stopped:'已停止'}
 const state=pending?'running':retained||m.fileOutcome==='saved'?'partial':m.error?'error':'done'
 return '<details class="trace-panel" data-trace="'+esc(m.run)+'"><summary data-state="'+state+'">'+(pending?esc(m.steps.at(-1).name)+' · ':'')+'执行过程 · '+m.steps.length+' 步</summary><ol>'+m.steps.map(item=>'<li data-state="'+esc(item.state)+'"><time>'+esc(new Date(item.at).toLocaleTimeString('zh-CN',{hour12:false}))+'</time><b>'+esc(item.name)+'</b><span>'+esc(item.note||labels[item.state]||'')+'</span></li>').join('')+'</ol></details>'
}
function recordStep(m,step){
 if(!m||!step)return
 m.steps??=[]
 const existing=m.steps.find(s=>s.key===step.key)
 if(existing)Object.assign(existing,step)
 else{
  if(m.steps.length>=90)m.steps.splice(1,1)
  m.steps.push(step)
 }
 const panel=document.getElementById('reply-'+m.run)?.closest('.bubble')?.querySelector('.trace-panel')
 if(panel)panel.outerHTML=panel.open?activity(m).replace('<details ','<details open '):activity(m)
}
const queuedReplies=new Map()
function streamReply(m,id){
 if(queuedReplies.has(id))return
 queuedReplies.set(id,setTimeout(()=>{
  queuedReplies.delete(id)
  const target=document.getElementById('reply-'+id)
  if(!target||!running(byChat(db.runs.find(r=>r.id===id)?.chat)))return
  const scroll=target.closest('.messages')
  const follow=scroll&&scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight<90
  target.innerHTML=m.text?richText(m.text):'正在处理…'
  if(follow)scroll.scrollTop=scroll.scrollHeight
 },65))
}
// Resolve local links only from the files recorded with this exact reply.
// Ambiguous basenames, old chat paths and untrusted Markdown never grant access.
function responseText(c,m,canSave){
 const files=m.deliveries
 if(!Array.isArray(files)||!files.length)return richText(m.text,canSave)
 const exact=new Set(),base=new Map()
 for(const f of files){
  const rel=f?.rel||f?.name
  if(typeof rel!=='string'||!rel||f.chat&&f.chat!==c.id||exact.has(rel))continue
  exact.add(rel)
  const name=rel.split('/').pop()
  base.set(name,base.has(name)?null:rel)
 }
 function resolve(value,label){
  let key=value.trim().replace(/^\.\//,'')
  if(!exact.has(key))try{key=decodeURIComponent(key)}catch{return ''}
  const rel=exact.has(key)?key:base.get(key)
  if(!rel||!Deliveries.href)return ''
  return '<a class="result-link" data-result="preview" data-chat="'+esc(c.id)+'" data-rel="'+esc(rel)+'" href="'+esc(Deliveries.href(c.id,rel))+'" title="预览 '+esc(rel)+'">'+esc(label)+'</a>'
 }
 const content=richText(m.text,canSave,resolve)
 if(!m.error&&files.some(f=>f.status==='静态检查通过'&&/\.html?$/i.test(f.rel))&&
   /^\s*(?:\x60{3}(?:html5?)?\s*)?<!doctype\s+html\b[\s\S]*<\/html>\s*(?:\x60{3})?\s*$/i.test(m.text)){
  return '<details class="result-code"><summary>查看网页源码</summary>'+content+'</details>'
 }
 return content
}
function richText(s,canSave=false,localLink=null){
 const line=v=>v.split(/(\x60[^\x60]+\x60|\[[^\]]{1,256}\]\([^\n)]{1,1024}\)|\*\*[^*]+\*\*)/g).map(piece=>{
  if(piece[0]==='\x60'&&piece.endsWith('\x60')&&piece.length>1)return localLink?.(piece.slice(1,-1),piece.slice(1,-1))||'<code>'+esc(piece.slice(1,-1))+'</code>'
  if(piece.startsWith('**')&&piece.endsWith('**')&&piece.length>4)return '<strong>'+esc(piece.slice(2,-2))+'</strong>'
  const local=localLink&&piece.match(/^\[([^\]]{1,256})\]\(([^)\n]+)\)$/)
  if(local){const a=localLink(local[2],local[1]);if(a)return a}
  const link=piece.match(/^\[([^\]]{1,256})\]\((https?:\/\/[^\s)]+)\)$/)
  if(link){try{Privacy.assertURL(link[2]);return '<a href="'+esc(link[2])+'">'+esc(link[1])+'</a>'}catch{return esc(link[1])+'（已拦截敏感链接）'}}
  return esc(piece)
 }).join('')
 const cells=row=>row.trim().replace(/^\|/,'').replace(/\|$/,'').split(/(?<!\\)\|/).map(t=>t.trim().replace(/\\\|/g,'|'))
 function block(v){
  const rows=v.split(/\r?\n/),out=[]
  const tr=(vals,cell)=>'<tr>'+vals.map(value=>'<'+cell+'>'+line(value)+'</'+cell+'>').join('')+'</tr>'
  for(let j=0;j<rows.length;j++){
   const t=rows[j]
   if(t.includes('|')&&rows[j+1]?.includes('|')){
    const names=cells(t),rules=cells(rows[j+1])
    if(names.length>1&&names.length===rules.length&&rules.every(k=>/^:?-{2,}:?$/.test(k))){
      j++
      let body=''
      while(rows[j+1]?.includes('|')&&cells(rows[j+1]).length===names.length)body+=tr(cells(rows[++j]),'td')
      out.push('<div class="reply-grid"><table><thead>'+tr(names,'th')+'</thead><tbody>'+body+'</tbody></table></div>')
      continue
    }
   }
   if(/^#{1,6}\s/.test(t))out.push('<h3>'+line(t.replace(/^#+\s+/,''))+'</h3>')
   else if(/^[-*] /.test(t))out.push('<div class="bullet">'+line(t.slice(2))+'</div>')
   else if(/^>\s/.test(t))out.push('<blockquote>'+line(t.slice(2))+'</blockquote>')
   else if(/^---+$/.test(t))out.push('<hr>')
   else out.push(t?'<div>'+line(t)+'</div>':'<div style="height:10px"></div>')
  }
  return out.join('')
 }
 const fences=String(s).split('\x60\x60\x60')
 return fences.map((v,i)=>{
  if(i%2===0)return block(v)
  const a=v.match(/^([a-zA-Z0-9+_.#-]*)\r?\n/)
  return '<div class="code-caption">'+esc(a?.[1]||'代码')+'<button class="minor" data-copy-code>复制代码</button>'+(canSave&&i<fences.length-1?'<button class="minor" data-code-save="'+((i-1)/2)+'">存为文件</button>':'')+'</div><pre><code>'+esc(a?v.slice(a[0].length):v)+'</code></pre>'
 }).join('')
}
// This is a view of the original per-message records, never a migration.
function retainedView(c,m){
 if(!m.error||m.generate||m.role!=='assistant'||!Array.isArray(m.deliveries))return
 const listed=m.deliveries.filter(f=>f&&Number.isSafeInteger(f.size)&&f.size>0&&
  (!f.chat||f.chat===c.id)&&typeof f.rel==='string'&&f.rel.length&&
  !/^[\\/]|[\\:\0]/.test(f.rel)&&!f.rel.split('/').some(part=>!part||part==='..'||part==='.'))
 if(!listed.length)return
 const checked=listed.filter(f=>['结构检查通过','静态检查通过','文件已核对'].includes(f.status))
 const files=checked.length?checked:listed
 const links=files.slice(0,3).map(f=>'\x60'+f.rel.replaceAll('\x60','')+'\x60').join('、')
 const qty=files.length>3?' 等 '+files.length+' 份文件':''
 const heading=checked.length&&m.fileOutcome==='partial'?'本轮已保留 ':'本轮记录了 '
 const text=heading+links+qty+'。'+(m.wasStopped?'本轮已停止。':'部分步骤未完成。')+'请先预览核对。'
 const detail='<details class="result-code"><summary>查看未完成的步骤和原回复</summary>'+responseText(c,m,false)+'</details>'
 return responseText(c,{...m,text},false)+detail
}
function drawMessage(c,m,i){
 const retained=retainedView(c,m)
 const person=m.role==='user',who=person?(m.fromCanvas?'我 · 画布':'我'):m.local?nickBot():channel(m.provider||c.provider)+(m.model?' · '+m.model:m.requestedModel?' · 指定 '+m.requestedModel:'')
 const btn=(key,icon,title,cls='')=>'<button class="iconbtn '+cls+'" title="'+title+'" data-ma="'+key+'" data-mi="'+i+'">'+ic(icon,16)+'</button>'
 const acts=btn('copy','copy','复制')+(person?btn('edit','pencil','编辑后重发'):btn('like','like','有帮助',m.vote===1?'voted':'')+btn('dislike','like','需要改进','dislike '+(m.vote===-1?'voted':''))+btn('speak','voice','朗读或停止')+(!m.local?btn('retry','undo','恢复问题和附件到草稿'):''))
 return '<div data-msg-pos="'+i+'" class="bubble '+(person?'person':'bot')+'"><div class="tiny">'+esc(who)+'　'+(m.time?pretty(m.time):'')+'</div>'+viewer.message(m)+activity(m,!!retained)+'<div class="bubbletext '+(m.error&&!m.deliveryNote&&!retained?'err':'')+'" id="reply-'+esc(m.run||i)+'">'+(retained||(m.text?(person?esc(m.text):responseText(c,m,!!m.run&&!m.error&&!running(c))):m.generate?'正在生成图片…':'正在等待回复…'))+'</div>'+(m.deliveryNote?'<div class="hub-verdict">'+esc(m.deliveryNote)+'</div>':'')+Deliveries.cards(m.deliveries||[],c.id)+(window.Casebook?.cards(m)||'')+'<div class="row actions">'+(m.text?acts+btn('more','more','更多操作'):'')+localActions(m)+'</div>'+(imageAgent.support(c)&&!retained?imageAgent.suggest(m,i):'')+'</div>'
}
function actionFor(c,i,op){
 const m=c.messages[i]
 if(/^from(?:Image|Canvas)[ABC]?$/.test(op)||op==='resumeWork'||op==='regenerate')return imageAgent.use(c,i,op)
 if(op==='copy')return copyText(m.text)
 if(op==='like'||op==='dislike'){let v=op==='like'?1:-1;m.vote=m.vote===v?0:v;save();let n=$('.messages'),y=n.scrollTop;render();$('.messages').scrollTop=y;return}
 if(op==='speak'){
   if(speechSynthesis.speaking)return speechSynthesis.cancel()
   const u=new SpeechSynthesisUtterance(m.text.replace(/[#*]/g,''));u.lang='zh-CN';u.onerror=()=>toast('请检查系统中文朗读语音');speechSynthesis.speak(u);return
 }
 if(op==='more'){
    const el=modal('更多操作','<div class="stack"><button class="pick" id="noteIt">'+ic('book')+'保存到知识库</button>'+(imageAgent.support(c)&&!m.error&&!m.local?'<button class="pick" id="lockThis">'+ic('star')+'锁定为对话或项目要求</button>':'')+'<button class="pick" id="addDay">'+ic('calendar')+'作为日程草稿</button><button class="pick" id="fork">从这里新建分支</button><button class="pick" id="keepNote">摘录至工作笔记</button><button class="pick" id="forward">'+ic('arrow-right')+'交接到新对话</button></div>',340)
    $('#noteIt',el).onclick=()=>saveKnowledge(c,m)
    if($('#lockThis',el))$('#lockThis',el).onclick=()=>lockEditor(c,m.text,c.id)
    $('#addDay',el).onclick=()=>planner.task('',{...parseEvent(m.text.slice(0,70)),note:m.text.slice(0,6000),chatId:c.id,projectId:c.projectId})
    $('#forward',el).onclick=()=>handoff(c)
    workspaceHub.tools(el,c,i)
    return
 }
 const q=op==='edit'?m:c.messages[i-1]
 if(!q||running(c)||!$('#query'))return toast('当前对话不可编辑')
 if((c.draft||c.attachments?.length)&&!confirm('用这条问题和附件替换当前草稿？'))return
 c.draft=q.text;c.omitRef=q.omitRef||'';c.attachments=[...(q.attachments||[])];if(q.generate&&imageAgent.support(c)&&!imageAgent.decision(c,q.text).draw)c.draft='生图，'+q.text;save();render();$('#query').focus()
 if(op==='retry'&&m.error&&c.provider==='workbuddy'&&htmlReference.attached(q.text,c.attachments))
  toast('已恢复问题和 '+c.attachments.length+' 张图片，尚未发送。再次发送可能消耗 WorkBuddy 积分。')
}
function readingAnchor(box){
 if(!box||box.scrollHeight-box.scrollTop-box.clientHeight<90)return null
 const y=box.getBoundingClientRect().top
 const node=[...box.querySelectorAll('[data-msg-pos]')].find(v=>v.getBoundingClientRect().bottom>y)
 return {top:box.scrollTop,index:node?.dataset.msgPos,offset:node?node.getBoundingClientRect().top-y:0,
  expanded:[...box.querySelectorAll('details.trace-panel[open]')].map(v=>v.dataset.trace)}
}
function restoreReader(box,anchor){
 if(!box||!anchor)return
 for(const trace of box.querySelectorAll('details.trace-panel'))trace.open=anchor.expanded.includes(trace.dataset.trace)
 const node=anchor.index!=null?box.querySelector('[data-msg-pos="'+anchor.index+'"]'):null
 box.scrollTop=node?box.scrollTop+node.getBoundingClientRect().top-box.getBoundingClientRect().top-anchor.offset:anchor.top
 if(box.scrollHeight-box.scrollTop-box.clientHeight<90)return
 const notice=document.createElement('button')
 notice.className='minor unread-reply';notice.textContent='查看新回复 ↓'
 const dismiss=()=>{notice.remove();box.removeEventListener('scroll',follow)}
 const follow=()=>{if(box.scrollHeight-box.scrollTop-box.clientHeight<90)dismiss()}
 notice.onclick=()=>{box.scrollTop=box.scrollHeight;dismiss()}
 box.addEventListener('scroll',follow,{passive:true})
 box.parentElement.querySelector('.chatbottom')?.prepend(notice)
}
function receive({id,kind,text,usage,images,engine,details,step,deliveries,deliveryNote}){
 const r=db.runs.find(r=>r.id===id);if(!r||r.state!=='运行中')return
 const c=byChat(r.chat),m=c?.messages.find(m=>m.run===id)
 if(m?.steps?.[0]?.state==='running')m.steps[0].state='done'
 if(kind==='progress'){recordStep(m,step);return}
 if(kind==='delta'||kind==='reset'){
  if(m){m.text=kind==='reset'?'':Privacy.redact((m.text||'')+text);streamReply(m,id)}
  return
 }
 const bookmark=page==='chat'&&focusId===r.chat?readingAnchor($('.messages')):null
 clearTimeout(queuedReplies.get(id));queuedReplies.delete(id)
 if(m){
  for(const item of m.steps||[])if(item.state==='running')item.state=kind==='done'?'done':'stopped'
  if(deliveryNote)m.deliveryNote=deliveryNote
  if(deliveries?.length){
   m.deliveries=deliveries;r.file=true
   if(['partial','saved'].includes(details?.fileOutcome))m.fileOutcome=r.fileOutcome=details.fileOutcome
   if(kind==='stopped')m.wasStopped=true
  }
  recordStep(m,{key:'complete',state:kind==='done'?'done':'error',at:Date.now(),name:m.fileOutcome==='saved'?'文件已核对':m.fileOutcome==='partial'?'文件已保留，部分步骤未完成':kind==='done'?'完成本轮':deliveryNote?'交付待核对':'本轮已停止',note:deliveries?.length?'新增或更新 '+deliveries.length+' 个文件':''})
 }
 if(r.provider==='codex'&&details?.codexStatus){
  const h=details.codexStatus
  const event=['submitted','waiting','resumed','stopped','completed','empty','beforeSend','failed','rejected','error','closed','timeout'].includes(h.event)?h.event:'unknown'
  const cause=['auth','limit','quota','model','context','policy','invalid','timeout','connection','service','cancelled','unknown'].includes(h.cause)?h.cause:''
  r.codexStatus={event,cause,recoveries:Number.isSafeInteger(h.recoveries)&&h.recoveries>=0?h.recoveries:0}
 }
 if(details?.imageStatus){
  const h=details.imageStatus
  const stage=['none','imageFailure','imageStarted','savedPath','inline','fileIdOnly','emptyImage','textOnly','streamPending','error','noImage','setupFailed','turnRejected'].includes(h.event)?h.event:'none'
  const cause=['timeout','connection','quota','account','rejected','storage'].includes(h.cause)?h.cause:''
  r.imageStatus={event:stage,cause,refs:Number.isInteger(h.refs)&&h.refs>=0&&h.refs<=10?h.refs:0,started:!!h.started,submitted:!!h.submitted,accepted:!!h.accepted,picture:!!h.picture,interrupted:!!h.interrupted,uncertain:!!h.uncertain}
 }
 if(usage?.model&&m)m.model=usage.model;if(details?.requestedModel)r.requestedModel=details.requestedModel;if(engine)r.engine=engine;if(usage)r.usage=usage;if(m&&images)m.images=images
 if(m){
  const partial=(!deliveryNote||m.deliveries?.length)&&kind==='error'&&m.text&&text&&m.text!==text&&!Privacy.reason(m.text)
  m.text=partial?text+'\n\n已收到的部分回复（未完成）\n'+m.text:text||m.text||'未收到有效结果'
  m.error=kind!=='done';c.updated=Date.now()
 }
 r.state=kind==='done'?(r.file||images?.length?'待验收':'已完成'):kind==='stopped'?'已停止':'需核对';r.end=Date.now();if(!save())toast('结果尚未保存，请保留窗口并检查本机空间。')
 if((page==='chat'&&focusId===r.chat)||page==='hub'||page==='runs'||page==='chats'){
  const expanded=!!document.getElementById('reply-'+id)?.closest('.bubble')?.querySelector('.trace-panel[open]')
  render()
  const panel=document.getElementById('reply-'+id)?.closest('.bubble')?.querySelector('.trace-panel')
  if(panel&&expanded)panel.open=true
  if(bookmark)restoreReader($('.messages'),bookmark)
 }
 else{side();toast(channel(r.provider)+' · '+r.state)}
}
function handoff(c){
 const p=project(c.projectId),msgs=c.messages.filter(m=>!m.error&&!m.local&&m.text)
 const t=projectTask(c.taskId)
 const summary=['工作交接 · '+c.title,quoteProject(c.projectId,c.taskId),t&&'交付时间：'+(t.date||'未安排')+' '+(t.time||''),'最近工作记录',msgs.slice(-6).map(m=>(m.role==='user'?'本人':'助理')+'：'+m.text.slice(0,900)).join('\n'),'请保留原件，先说明未决事项、下一步与验收方法。'].filter(Boolean).join('\n\n')
 const m=modal('交接到新对话','<div class="stack"><p class="muted">只生成可编辑草稿。新对话独立保存，确认发送后才会交给 AI。</p><textarea id="pack" rows="11"></textarea><select id="target"><option value="codex">Codex</option><option value="workbuddy">WorkBuddy</option></select></div><div class="foot"><button class="btn" id="copyhand">复制</button><button class="btn primary" id="handover">创建交接草稿</button></div>',600)
 if(ctx.available.api)$('#target',m).add(new Option('自定义 API · 单独计费','api'))
 $('#pack',m).value=summary;$('#target',m).value=c.provider==='snapshot'?db.prefs.provider:c.provider
 $('#copyhand',m).onclick=()=>copyText($('#pack',m).value)
 $('#handover',m).onclick=()=>{let to=$('#target',m).value;if(to!==c.provider&&!confirm('确认交接给 '+channel(to)+'？将只创建草稿。'))return;const n=addChat(p?.id||'',t?.id||'',to,$('#pack',m).value);n.title='交接 · '+c.title.slice(0,24);n.context=false;save();go('chat',n.id)}
}
function copyText(str){navigator.clipboard.writeText(str).then(()=>toast('已复制')).catch(()=>toast('请选中文字手动复制'))}
function chatView(root){
 const c=page==='chat'?byChat(focusId):null
 if(!c){
  root.innerHTML='<div class="frame"><div class="section-title"><h1>AI 对话</h1><button class="btn" data-place="runs">执行记录</button><div class="spacer"></div><button class="btn" data-w="import">'+ic('upload',16)+' 导入聊天</button><button class="btn primary" data-w="newchat">'+ic('plus')+' 新对话</button></div><div class="row"><input id="chatq" placeholder="搜索任务、项目、对话标题或正文"><button class="btn" data-w="client" data-id="ChatGPT">ChatGPT '+ic('external',15)+'</button><button class="btn" data-w="client" data-id="WorkBuddy">WorkBuddy '+ic('external',15)+'</button></div><div class="basiclist" id="sessions" style="margin-top:16px"></div></div>'
  sessionsUI.mount();return
 }
 if(c.removed){go('chats','bin');return}
 const p=project(c.projectId), t=sessionsUI.tasksFor(c)[0],snap=c.provider==='snapshot',busy=running(c)
 const tabs=chatUpdated().filter(x=>!x.archived&&(x.id===c.id||x.messages.length||x.draft||x.projectId)).slice(0,10);if(!tabs.includes(c))tabs.unshift(c)
 root.innerHTML='<div class="threadLayout"><div id="thread"><div class="chat-tabs">'+tabs.map(x=>'<button class="'+(x.id===c.id?'on':'')+'" data-place="chat" data-id="'+x.id+'">'+(running(x)?'<i class="pip"></i>':'')+'<span class="cut">'+esc(sessionsUI.title(x))+'</span></button>').join('')+'<button data-w="newchat">'+ic('plus')+'</button></div>'+
 '<div class="row threadbar">'+(p?'<button class="minor cut" data-place="project" data-id="'+p.id+'">'+ic('folder',15)+esc(p.name)+'</button>':'')+(t?'<button class="minor cut" data-w="edit" data-id="'+t.id+'">'+ic('check',15)+esc(t.title)+'</button>':'')+'<span class="muted cut">'+channel(c.provider)+(c.archived?' · 已归档':'')+(c.canvasLinks?.length?' · 画布同步':'')+'</span><span class="spacer"></span>'+(imageAgent.support(c)?'<button class="minor" id="openAgentCanvas" title="在无限画布继续同一条对话">'+ic('grid',15)+' 去画布</button>':'')+sessionsUI.actions(c,true)+'<button class="minor" id="rename">'+ic('pencil',14)+' 编辑</button><button class="minor" id="hand" '+(busy?'disabled':'')+'>'+ic('arrow-right',14)+' 交接</button><button class="minor" data-w="out" data-id="'+c.id+'">'+ic('folder',15)+' 成果</button><button class="iconbtn" id="openPreview" title="浏览器、文件与产物">'+ic('panel',18)+'</button></div>'+
 '<div class="messages"><div class="msginside">'+(c.messages.length?workspaceHub.messages(c):'<div class="chatintro"><img src="media/bee-mark-256.png"><h2>'+esc(nickBot())+'，一起开始吧</h2><p class="muted">'+(p?'当前项目 · '+esc(projectLabel(p)):'先提问，或在下方关联已有项目。')+'</p><div class="options">'+['梳理项目下一步','制定一周计划','起草客户沟通稿'].map(s=>'<button class="btn" data-prompt="'+s+'">'+s+'</button>').join('')+'</div></div>')+'</div></div><div class="chatbottom">'+(snap?'<div class="light">本地只读快照。点击「交接」以选定的片段开始新对话。</div>':'<div id="ask"></div><p class="tiny">'+(c.provider==='api'?'兼容接口 · 对话及网页、办公文件 · 服务商计费 · ':'')+'<button class="minor about-run" id="aboutRun">能力与权限</button> · <button class="minor" id="notesBtn">工作笔记</button> · <button class="minor" id="queueBtn" title="保留为待发送草稿，不自动发送">加入待发送</button> · <button class="minor" id="scopeBtn">上下文'+(window.experts.context(c)?' · '+esc(c.expertName):'')+'</button></p>')+'</div></div><aside class="rightPreview"></aside></div>'
 $('.chat-tabs .on').scrollIntoView({block:'nearest',inline:'nearest'})
 if(!snap)composer($('#ask'),c)
 viewer.side(root,c)
 workspaceHub.bind(c)
 if($('#aboutRun'))$('#aboutRun').onclick=()=>modal('能力与权限','<div class="stack"><p>所选渠道为 '+esc(channel(c.provider))+'。切换需确认，不会自动转到其他渠道或自动补发。</p><p>Codex 与 WorkBuddy 可利用本机组件在本对话的成果目录内写文件、运行工具并继续修改。具体格式取决于已安装的软件和模型。本机查看目录、读取文件、新建和可核实的本地执行无需额外确认。覆盖原件、移动、删除和额外外发需逐次确认。Codex 默认另存新版本。输入框下方列出渠道、用量和资料范围，点开可看详情。点击发送或按回车只确认当前一轮。生图、单独计费和其他外发仍需确认。客户端只提供整轮授权或无法确认范围时，操作会暂停并说明原因。兼容 API 支持对话，可将完整回复保存为 HTML、Word、PPT 或 Excel，费用由服务商收取，不支持本机工具调用。本机组件按轮启动，不复用原客户端长期记忆或插件。只保留本工作台选定的上下文。不自动联网搜索。单独的问候不调用工具。</p><p>上下文默认带入首条要求和最近 16 条消息，可以在「上下文」中改为 48 或 96 条。超过预算时会说明节选。可在消息「更多操作」中锁定要求，并在「上下文」中管理。可解析的办公附件提供提取文本，图片发送检查后的图像或预览，其他附件以卡片说明为准。</p><p>过程栏展示渠道公开的计划、执行步骤和工具状态。网页预览在隔离环境中运行，外部资源可能无法显示。支持静态页面，需后台服务的工程须另行启动。</p></div>')
 root.addEventListener('click',e=>{const b=e.target.closest('[data-copy-code]');if(b)copyText(b.parentElement.nextElementSibling.textContent)})
 if($('#scopeBtn'))$('#scopeBtn').onclick=()=>{
  const el=modal('随消息发送的内容','<div class="stack"><label><input type="checkbox" id="shareh" '+(c.history!==false?'checked':'')+'> 带入首条要求和近期对话</label><label>近期对话 <select id="contextCount">'+[16,48,96].map(n=>'<option value="'+n+'" '+(historyCount(c)===n?'selected':'')+'>最近 '+n+' 条</option>').join('')+'</select></label>'+
   '<p class="light">对应约 1.35 万、2.4 万或 3 万字，预算内保留全文。超出时优先保留首条和最近内容。上下文越长，可能消耗越多额度。</p>'+
   '<label><input type="checkbox" id="sharep" '+(c.context?'checked':'')+'> 关联项目与任务要求</label>'+
   (imageAgent.support(c)?'<button class="btn" id="manageLocks">管理锁定要求</button>':'')+
   '<details><summary>查看本轮对话背景和锁定要求</summary><pre class="context-sample"></pre></details>'+
   '<p class="light">本地提醒和记账记录不自动发送。问候与单独生图不带锁定要求。生图时可引用同一对话、同一渠道的原背景或上张成图，发送前可移除。明确要求把上张图做成网页时，会显示将发往当前渠道的参考图，可在发送前移除。</p></div>')
  const explain=()=>{
   const raw=$('#query')?.value||''
   const plan=imageAgent.decision(c,raw),reference=htmlReference.pick(c,raw)
   const scope=dialogContext.scope(c,raw,[...(c.attachments||[]),...(reference?[reference]:[])],c.context,plan.file||plan.draw)
   const info=plan.draw?'生图使用单独的素材与设计要求，请核对输入框。':
    [lockText(c,scope),window.workspaceHub?.memory(c,scope),scope.project?quoteProject(c.projectId,c.taskId):'',conversationHistory(c,scope.messages)].filter(Boolean).join('\n\n')
   $('.context-sample',el).textContent=info?Privacy.redact(info):'本轮不带入对话背景或锁定要求。'
  }
  if($('#manageLocks',el))$('#manageLocks',el).onclick=()=>lockEditor(c)
  el.onchange=()=>{
   const prior={history:c.history,historyCount:c.historyCount,context:c.context}
   c.history=$('#shareh').checked;c.historyCount=Number($('#contextCount').value);c.context=$('#sharep').checked
   if(!save()){Object.assign(c,prior);closeBox();return}
   $('#query')?.dispatchEvent(new Event('input'));explain()
  }
  explain()
 }
 $('.messages').scrollTop=$('.messages').scrollHeight
 if($('#openAgentCanvas'))$('#openAgentCanvas').onclick=()=>sharedDesk.open(c)
 $('#hand').onclick=()=>handoff(c)
 $('#rename').onclick=()=>editChat(c)
 root.onclick=e=>{
  let b=e.target.closest('button');if(!b)return;let a=b.dataset
  if('codeSave' in a){
   const node=b.closest('.bubbletext'),msg=c.messages.find(v=>v.run&&node?.id==='reply-'+v.run)
   if(msg)workspaceHub.saveReply(c,msg,Number(a.codeSave),b)
   return
  }
  if(a.session)return sessionsUI.act(c,a.session)
  if(a.ma&&e.detail<2&&b.isConnected)return actionFor(c,+a.mi,a.ma)
  if('schedule'in a){const text=c.messages[a.schedule].text;planner.task('',{projectId:c.projectId,chatId:c.id,title:text.slice(0,60),note:text.slice(0,6000)})}
  if('prompt'in a||'back'in a){let el=$('#query');el.value=a.prompt||c.messages[Number(a.back)-1]?.text||'';el.oninput();el.focus()}
 }
}
function editChat(c){
 if(running(c))return toast('请先停止会话')
 const m=modal('编辑对话','<div class="stack"><label class="field">标题<input maxlength="150" id="ctitle" value="'+esc(c.title)+'"></label><label class="field">关联项目<select id="cp"><option value="">无项目</option>'+db.projects.map(p=>'<option value="'+p.id+'">'+esc(projectLabel(p))+'</option>').join('')+'</select></label></div><div class="foot"><button class="btn danger" id="delc">移到回收站</button><span class="spacer"></span><button class="btn primary" id="savec">保存</button></div>')
 $('#cp',m).value=c.projectId||''
 function unbind(){sessionsUI.detach(c)}
 $('#delc',m).onclick=()=>sessionsUI.act(c,'remove')
 $('#savec',m).onclick=()=>{if(c.projectId!==$('#cp',m).value){if(!confirm('将对话移至所选项目并解除原任务关联？'))return;unbind();c.projectId=$('#cp',m).value;c.context=false}c.title=$('#ctitle',m).value.trim()||'新对话';save();closeBox();render()}
}
function codexRunLabel(h){
 if(!h)return ''
 if(h.event==='completed'&&h.recoveries>0)return ' · 已恢复回复'
 if(h.event==='empty')return ' · 未收到正文'
 const causes=new Map([['auth','登录状态待核对'],['quota','额度受限'],['limit','请求频率受限'],['context','上下文过长'],['model','模型不可用'],['policy','请求未获接受'],['invalid','参数待核对'],['timeout','回复超时'],['connection','连接中断'],['service','服务暂不可用'],['unknown','原因待核对']])
 return causes.has(h.cause)?' · '+causes.get(h.cause):''
}
function imageRunLabel(h){
 if(!h)return ''
 const detail=h.cause==='storage'?'成图未保存':h.picture?'已收到图片':h.cause==='timeout'?'连接超时':h.cause==='connection'||h.interrupted?'连接中断':h.cause==='quota'?'额度受限':h.event==='textOnly'?'仅收到文字':h.started?'已启动生图，未收到成图':h.accepted?'已接收，未回图':h.submitted?'已提交，结果待核对':'未提交'
 return (Number.isInteger(h.refs)?' · 参考图 '+h.refs+' 张':'')+' · '+detail
}
function runsView(root){
 const records=db.runs.filter(sessionsUI.available)
 const todo=records.filter(r=>r.state==='运行中')
 root.innerHTML='<div class="frame"><div class="section-title"><button class="minor" data-place="chats">所有对话</button><h1>执行记录</h1><span class="muted">'+todo.length+' 项运行中</span><span class="spacer"></span>'+(todo.length?'<button class="btn danger" id="halt">全部停止</button>':'')+'</div><p class="status-note">这里只记录工作台发起的 AI 请求。停止后，远端执行结果和实际用量以原渠道为准。</p><div class="stack section">'+(records.map(r=>'<div class="slab"><div class="row"><button class="grow" style="justify-content:start;text-align:left" data-place="chat" data-id="'+r.chat+'"><b class="cut">'+esc(r.title)+'</b></button><span class="tag '+(r.state==='已验收'?'good':'amber')+'">'+esc(r.state)+'</span></div><div class="row"><span class="muted grow">'+channel(r.provider)+(r.usage?.model?' · '+esc(r.usage.model):r.requestedModel?' · 指定 '+esc(r.requestedModel):'')+' · '+esc(r.mode)+imageRunLabel(r.imageStatus)+codexRunLabel(r.codexStatus)+(r.fileOutcome==='saved'||r.fileOutcome==='partial'?' · 已保留文件，部分步骤未完成':'')+' · '+pretty(r.time)+'</span>'+(r.file?'<button class="btn" data-w="out" data-id="'+r.chat+'">成果目录</button>':'')+'<button class="btn" data-place="chat" data-id="'+r.chat+'">查看对话</button>'+(r.state==='运行中'?'<button class="btn danger" data-stop="'+r.id+'">停止</button>':r.state==='待验收'?'<button class="btn" data-return="'+r.id+'">退回</button><button class="btn primary" data-pass="'+r.id+'">验收通过</button>':'')+'</div></div>').join('')||'<div class="empty">目前没有执行记录<br><br><button class="btn" data-w="newchat">开始对话</button></div>')+'</div></div>'
 root.onclick=e=>{const b=e.target.closest('button');if(!b)return;let k=b.dataset;if(b.id==='halt'&&confirm('停止所有正在执行的本机 AI 请求？'))todo.forEach(r=>api('stop',r.id));if(k.stop)api('stop',k.stop);if(k.pass||k.return){const r=db.runs.find(r=>r.id===(k.pass||k.return));r.state=k.pass?'已验收':'已退回';r.checked=Date.now();save();render()}}
}

