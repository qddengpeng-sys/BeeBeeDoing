'use strict'
window.channelPanel=(()=>{
 const names={codex:'ChatGPT / Codex',workbuddy:'WorkBuddy'}
 const title=s=>s?String(s).replace(/^[a-z]/,x=>x.toUpperCase()):''
 const num=x=>Number.isFinite(x)?x.toLocaleString('zh-CN',{maximumFractionDigits:4}):'—'
 const label=w=>w.minutes===300?'5 小时':w.minutes===10080?'每周':w.minutes?w.minutes+' 分钟':'当前周期'
 const describe=provider=>{
   const list=db.runs.filter(r=>r.provider===provider&&r.end&&!['已停止','需核对','失败'].includes(r.state)).sort((a,b)=>b.end-a.end)
   if(!list.length)return '工作台内尚无已完成回复'
   const r=list[0],recent=[pretty(r.end)+' 收到回复']
   if(Number.isFinite(r.usage?.total))recent.push(num(r.usage.total)+' token')
   if(provider==='workbuddy'&&Number.isFinite(r.usage?.points))recent.push(num(r.usage.points)+' 积分')
   return recent.join(' · ')
 }
 const checked=(k,c)=>{
   if(!ctx.available[k]&&!c?.ok)return '<p class="caution">未找到本机组件</p>'
   if(!c)return '<span class="chan-dim">'+(k==='codex'?'发送时核验 ChatGPT 登录方式':'通过本机腾讯组件访问，积分以官方明细为准')+'</span>'
   if(!c.ok)return '<span class="caution">'+esc(c.message)+'</span>'
   if(k==='workbuddy')return '<span class="chan-ok">已连接'+(c.models?.length?' · '+c.models.length+' 个模型':'')+(c.model?' · '+esc(c.model):'')+'</span>'
   let rows='<span class="chan-ok">ChatGPT '+esc(title(c.plan))+'</span>'
   if(!c.windows?.length)return rows+'　当前无法读取用量'
   return rows+c.windows.map(w=>{
    const remaining=Math.max(0,Math.min(100,100-w.percent))
    return '<div class="chan-quota"><span>'+esc(label(w))+'</span><progress max="100" value="'+remaining+'" aria-label="剩余额度"></progress><b>剩余 '+num(remaining)+'%</b><span>'+(w.resets?esc(pretty(w.resets*1000))+' 重置':'')+'</span></div>'
   }).join('')
 }
 const request=async x=>{
   const original=ctx
   let r
   try{r=await api('channels',x)}catch{return {ok:false,error:'无法访问本机配置。'}}
   if(ctx!==original)return {ok:false,error:'工作区已切换。'}
   if(r?.settings&&ctx?.available)ctx.available.api=r.settings.enabled===true
   if(r?.ok&&r.diagnostics&&ctx.available&&!ctx.testing){
    for(const k of ['codex','workbuddy']){
     const bin=r.diagnostics[k]?.program
     if(typeof bin!=='string')continue
     ctx.available[k]=!!bin
     if(ctx.sendPrograms)ctx.sendPrograms[k]=bin
    }
    if(r.refreshed||!ctx.available.workbuddy)ctx.buddyCatalog=null
   }
   return r||{ok:false,error:'未读取到配置。'}
 }
 function localNote(k,r){
  const local=r?.diagnostics?.[k],windows=r?.diagnostics?.platform==='Windows'
  if(!local)return ''
  const status=local.program?[local.source,local.version,local.lite?'精简组件，部分工具需实测':''].filter(Boolean).join(' · '):
    k==='workbuddy'?'先安装并登录 WorkBuddy，再点「连接 WorkBuddy」跟随提示完成两步复制。':
    windows?'请安装并登录含 codex.exe 的 Codex 客户端或 x64 命令行组件，再重新检测。不会直接执行 .cmd 启动文件。':
    '请安装 Codex 并用 ChatGPT 账号登录，再点「重新检测」。'
  return '<p class="status-note">'+esc(status)+'</p>'
 }
 function form(root,s){
   const m=modal('自定义 API','<form id="chanApi" class="stack"><p class="light">仅连接本机免密服务或自管代理。工作台不保存、不转发 API 密钥。代理的外部用量由服务商计费，启用后仍需手动选择渠道。</p>'+
   '<label class="field">服务地址<input type="url" name="endpoint" required maxlength="360" autocomplete="off" placeholder="http://127.0.0.1:8080/v1"><small>可填本机服务地址或完整的 /chat/completions 路径，请勿在地址中填写密钥。</small></label>'+
   '<label class="field">模型 ID<input name="model" required maxlength="120" placeholder="服务商提供的模型名称" autocomplete="off"></label>'+
   '<label class="row"><input type="checkbox" name="enable">允许在对话中手动选择此 API</label>'+
   '<div role="alert" class="err"></div><div class="row">'+(s.endpoint||s.error?'<button type="button" class="btn danger" id="forgetApi">移除配置</button>':'')+
   '<span class="spacer"></span><button class="btn" type="button" id="cancelApi">取消</button><button type="submit" class="btn primary">保存</button></div></form>',535)
   const f=$('#chanApi',m)
   f.endpoint.value=s.endpoint||''
   f.model.value=s.model||''
   f.enable.checked=!!s.enabled
   const done=async x=>{
    const buttons=$$('button',f)
    buttons.forEach(b=>b.disabled=true)
    $('.err',f).textContent=''
    const r=await request(x)
    buttons.forEach(b=>b.disabled=false)
    if(!r.ok){$('.err',f).textContent=r.error;return}
    if(f.isConnected&&$('#modal').open)closeBox()
    if(root.isConnected)display(root,r)
    toast(x.action==='forget'?'已移除 API 配置':r.settings.enabled?'已保存，请从对话中选择自定义 API':'配置已保存，API 未启用')
   }
   let el=$('#forgetApi',f)
   if(el)el.onclick=()=>{if(confirm('移除此空间的服务配置？订阅与聊天记录将保留。'))done({action:'forget'})}
   $('#cancelApi',f).onclick=()=>{f.reset();closeBox()}
   f.onsubmit=e=>{
    e.preventDefault()
    const x={action:'save',endpoint:f.endpoint.value.trim(),model:f.model.value.trim(),enabled:f.enable.checked}
    done(x)
   }
 }
 function setupBuddy(){
   const panel=modal('连接 WorkBuddy',
    '<ol id="buddySteps" aria-label="连接进度"></ol><section id="buddyGuide"><div id="buddyProgress" role="status" aria-live="polite">正在检查连接进度…</div><div id="buddyAction"></div></section><div id="buddyLinks"></div>',530)
   const original=ctx,dialog=$('#modal'),status=$('#buddyProgress',panel),actions=$('#buddyAction',panel)
   const steps=$('#buddySteps',panel),links=$('#buddyLinks',panel)
   const current=()=>panel.isConnected&&dialog.open&&original===ctx
   const names=['准备连接','确认账号','验证连接']
   let info=null,complete=false,checking=false,loadSeq=0,timer,waiting=0,stopped=false
   const stop=()=>{
    stopped=true;clearTimeout(timer)
    window.removeEventListener('focus',focus)
    dialog.removeEventListener('close',onClose)
   }
   const onClose=()=>{if(!current())stop()}
   const focus=()=>{if(current())void refresh();else stop()}
   window.addEventListener('focus',focus)
   dialog.addEventListener('close',onClose)
   function pulse(){
    clearTimeout(timer)
    if(waiting>Date.now()&&info?.stage<2&&!complete&&!checking&&!stopped)timer=setTimeout(focus,1800)
   }
   function header(stage){
    steps.innerHTML=names.map((name,n)=>'<li class="'+(n<stage?'done':n===stage?'now':'')+'"'+(n===stage?' aria-current="step"':'')+'><span>'+(n<stage?ic('check',15):n+1)+'</span><b>'+name+'</b></li>').join('')
   }
   function message(s,kind=''){
    status.className=kind;status.textContent=s
   }
   const again='<button type="button" class="minor" data-restart>重新连接</button>'
   function wire(){
    const againButton=$('[data-restart]',panel)
    if(againButton)againButton.onclick=()=>{if(!checking){againButton.disabled=true;waiting=0;void refresh(true)}}
    const verifyButton=$('[data-verify]',panel)
    if(verifyButton)verifyButton.onclick=verify
   }
   function paint(){
    const k=info.stage
    header(k)
    links.innerHTML=''
    if(k===2){
     message('已收到第二步反馈','received')
     actions.innerHTML='<p class="buddy-note">只查询会话和可用模型，不发送对话或附件。</p><button class="btn primary" data-verify>验证连接</button>'
     links.innerHTML=again
    }else{
     const text=info.commands[k]
     message(k?'已收到第一步反馈':'复制后，粘贴到 WorkBuddy 对话框并发送。',k?'received':'')
     actions.innerHTML='<p class="buddy-note">'+(k?'请在刚才的 WorkBuddy 对话中发送第二段。':'等 WorkBuddy 回复后，回到这里继续。')+'</p>'+
      (k?'<p class="buddy-note">如需登录，请在官方页面完成。</p>':'')+
      (!info.found?'<p class="buddy-install">未检测到连接组件。若需要安装，请在 WorkBuddy 中先核对来源和位置。</p>':'')+
      '<div class="buddy-buttons"><button type="button" class="btn primary" data-copy="'+k+'">'+ic('copy',15)+'<span>'+(k?'复制第二段':'复制第一段')+'</span></button>'+
      '<button type="button" class="btn" data-open>打开 WorkBuddy</button></div>'+
      '<details><summary>查看指令</summary><code translate="no"></code></details>'
     $('code',actions).textContent=text
     links.innerHTML='<small>发送到 WorkBuddy 可能消耗积分。</small>'+(info.found?'<button type="button" class="minor" data-verify>已连接过？直接验证</button>':'')
     const copy=$('[data-copy]',actions)
     copy.onclick=async()=>{
      if(checking||copy.disabled)return
      copy.disabled=true
      try{
       if(!info.found&&!confirm('本机尚未找到连接组件。发送第一段后，WorkBuddy 可能需要从 registry.npmjs.org 安装腾讯组件到工作台数据目录下的 components/workbuddy。请先核对安装提示。继续复制？'))return
       await navigator.clipboard.writeText(text)
       if(!current()||!copy.isConnected)return
       message('已复制，请到 WorkBuddy 粘贴并发送。','received')
       $('span:last-child',copy).textContent='重新复制'
       $('.buddy-note',actions).textContent=k?'返回工作台后，点「验证连接」。':'回到工作台后自动进入下一步。'
      }catch{
       if(!current()||!copy.isConnected)return
       $('details',actions).open=true
       const range=document.createRange()
       range.selectNodeContents($('code',actions))
       const sel=window.getSelection()
       sel.removeAllRanges();sel.addRange(range)
       message('未能自动复制，请选中指令后手动复制。','error')
      }finally{copy.disabled=false}
      if(current()&&copy.isConnected){waiting=Date.now()+180000;pulse()}
     }
     const open=$('[data-open]',actions)
     open.onclick=async()=>{
      if(checking||open.disabled)return
      open.disabled=true
      try{await api('buddyOpen')}
      catch{if(current()&&open.isConnected)message('无法打开 WorkBuddy，请切换到已打开的对话。','error')}
      finally{open.disabled=false}
     }
    }
    wire()
   }
   async function refresh(reset=false){
    if(!current()||stopped||complete||checking)return
    const seq=++loadSeq
    try{
     const next=await api('buddySetup',reset?{reset:true}:undefined)
     if(!current()||checking||complete||seq!==loadSeq)return
     if(next?.testing){message('离线验收空间未连接真实账号。');stop();return}
     if(!next||typeof next.found!=='boolean'||![0,1,2].includes(next.stage)||next.commands?.length!==2||!next.commands.every(s=>typeof s==='string'&&s.trim()))throw Error()
     const expired=info?.issuedAt&&next.issuedAt!==info.issuedAt&&!reset
     const changed=reset||!info||next.stage!==info.stage||next.found!==info.found||next.issuedAt!==info.issuedAt
     info=next
     ctx.available.workbuddy=info.found
     if(ctx.sendPrograms&&typeof info.program==='string')ctx.sendPrograms.workbuddy=info.program
     if(changed){
      waiting=0;paint()
      if(expired)message('指令已过期，请重新复制第一段。','error')
     }
     pulse()
    }catch{
     if(!current()||seq!==loadSeq)return
     clearTimeout(timer);waiting=0;info=null
     message('无法读取连接进度，请重新连接。','error')
     actions.innerHTML='';links.innerHTML=again;wire()
    }
   }
   async function verify(){
    if(!current()||checking||complete||!info?.found)return
    checking=true;waiting=0;clearTimeout(timer);++loadSeq
    for(const b of $$('button',panel))b.disabled=true
    message('正在验证连接…')
    try{
     const reply=await api('channels',{action:'inspect',provider:'workbuddy'})
     if(!current())return
     const data=reply?.checks?.workbuddy
     if(!reply?.ok||data?.ok!==true||data.session!==true||!Array.isArray(data.models)||!codexPicker.acceptBuddy(data)){
      message(data?.message||reply?.error||'连接未确认，请查看 WorkBuddy 的回复。','error')
      return
     }
     complete=true;stop();header(3)
     message('已连接 WorkBuddy','received')
     actions.innerHTML=(data.models.length?'<details class="buddy-models"><summary><span>查看可用模型</span> · '+data.models.length+'</summary><div>'+data.models.map(m=>'<span>'+esc(m.name||m.id)+'</span>').join('')+'</div></details>':'<p class="buddy-note">已连接，客户端未提供模型列表。</p>')+
      '<button class="btn primary" type="button" data-finish>完成</button>'
     links.innerHTML=''
     $('[data-finish]',panel).onclick=()=>{closeBox();if(page==='settings')render()}
    }catch(e){
     if(current())message(/取消/.test(e?.message||'')?'连接已取消，未发送对话或附件。':'连接未确认，请查看 WorkBuddy 的回复。','error')
    }finally{
     checking=false
     if(current())for(const b of $$('button',panel))b.disabled=false
    }
   }
   void refresh()
 }
 async function openDoubao(button,fromPicker=false){
   if(!button?.isConnected||button.disabled)return false
   button.disabled=true
   try{
    const opened=await api('doubaoWeb')
    if(!opened)throw Error()
    if(fromPicker&&button.isConnected&&button.closest('dialog')?.open)closeBox()
    return true
   }catch{
    toast('暂时无法打开豆包网页，原对话已保留。')
    return false
   }finally{if(button.isConnected)button.disabled=false}
 }
 function display(root,r){
   const s=r.settings||{},checks={...r.checks}
   for(const k of ['codex','workbuddy'])if(r.diagnostics?.[k]&&!r.diagnostics[k].program)delete checks[k]
   if(ctx.buddyCatalog?.checkedAt>(checks.workbuddy?.at||0))checks.workbuddy={...ctx.buddyCatalog,ok:true,at:ctx.buddyCatalog.checkedAt,model:ctx.buddyCatalog.defaultModel}
   root.innerHTML='<section class="slab chan-block"><div class="row"><div class="grow"><h3>连接与用量</h3><p class="status-note" role="status">'+(r.refreshed?'已重新检测本机组件，请按需验证账号。':'检测组件仅在本机进行。验证连接、刷新模型和额度需经确认后联网，不发送对话或附件。')+'</p></div><button type="button" class="btn" data-rescan>重新检测</button></div>'+
    ['codex','workbuddy'].map(k=>{
     const c=checks[k]
     return '<div class="row"><div class="grow"><div class="chan-h"><b>'+names[k]+'</b>'+(c?'<span class="tiny">'+esc(pretty(c.at))+' 核对</span>':'')+'</div><div class="chan-data">'+checked(k,c)+'</div>'+localNote(k,r)+'<div class="tiny">'+esc(describe(k))+'</div></div>'+
     '<div class="chan-menu"><button type="button" class="btn" data-account="'+k+'" '+(ctx.available[k]?'':'disabled')+'>'+(k==='codex'?(c?.ok?'刷新订阅额度':'验证连接与额度'):'验证连接')+'</button>'+
     (k==='workbuddy'?'<button class="minor" type="button" data-buddy-setup>连接 WorkBuddy</button><button type="button" class="minor" data-buddy-open>打开 WorkBuddy ↗</button>':'')+'</div></div>'
    }).join('')+
   '<div class="row"><div class="grow"><div class="chan-h"><b>豆包工作</b><span class="tag">官方网页</span></div>'+
   '<p class="status-note">在工作台内登录豆包并发送，回复和用量在豆包查看。不会自动带入工作台的对话或附件。</p><div class="tiny">返回工作台可保留页面，关闭豆包窗口后需重新登录。</div></div>'+
   '<button type="button" class="btn" data-doubao-web>打开豆包网页</button></div>'+
   '<div class="row"><div class="grow"><div class="chan-h"><b>自定义 API</b><span class="tag '+(s.enabled?'good':'')+'">'+(s.enabled?'可选用':'未启用')+'</span></div>'+
   '<p class="status-note">'+esc(s.error||(s.model?s.model+' · '+s.endpoint:'仅连接本机免密服务或自管代理。不会自动调用。'))+'</p></div>'+
   '<button type="button" class="btn" id="chanConfigure">'+(s.endpoint?'编辑配置':'配置 API')+'</button></div>'+
   '<details class="status-note"><summary>可用工具与限制</summary>'+
   '<p>Codex 和 WorkBuddy 可按需创建文件、检查代码和申请运行一次性测试或构建。读图、视频抽帧和可用工具取决于当前模型与组件，生图另按所选渠道核对。自定义 API 仅提供兼容对话。</p>'+
   '<p>额外联网、删除或覆盖原件需要单独确认。工作台不自动加载第三方插件，不同步原生长期记忆，不自动启动常驻服务。'+(r.diagnostics?.platform==='Windows'?'Windows 不能直接运行 .cmd 脚本，请使用本机可识别的程序。':'')+'</p></details></section>'
   $('[data-doubao-web]',root).onclick=e=>openDoubao(e.currentTarget)
   $('#chanConfigure',root).onclick=()=>form(root,s)
   $('[data-buddy-setup]',root).onclick=setupBuddy
   $('[data-buddy-open]',root).onclick=async e=>{
    const button=e.currentTarget
    button.disabled=true
    try{await api('buddyOpen')}catch{toast('未能打开 WorkBuddy，请检查客户端是否已安装。')}
    finally{button.disabled=false}
   }
   $('[data-rescan]',root).onclick=async e=>{
    const button=e.currentTarget
    button.disabled=true
    const next=await request({action:'rescan'})
    if(!button.isConnected)return
    if(next.ok){display(root,next);codexPicker.display()}
    else{button.disabled=false;toast(next.error)}
   }
   codexPicker.acceptBuddy(checks.workbuddy)
   for(const el of $$('[data-account]',root))el.onclick=async()=>{
    const copy=el.textContent
    const all=$$('[data-account]:enabled,[data-rescan]:enabled',root)
    all.forEach(b=>b.disabled=true)
    el.textContent='正在核对…'
    const next=await request({action:'inspect',provider:el.dataset.account})
    if(!root.isConnected)return
    if(next.ok)return display(root,next)
    el.textContent=copy
    all.forEach(b=>b.disabled=false)
    toast(next.error)
   }
 }
 async function mount(root){
   if(!root)return
   root.textContent='读取本机渠道设置…'
   const r=await request({action:'info'})
   if(!root.isConnected)return
   if(!r.ok){root.textContent=r.error;return}
   display(root,r)
 }
 function quickStart(){
   const panel=modal('连接这台电脑上的 AI','<p class="status-note">先验证你打算使用的渠道。稍后也可以从设置继续，不会自动切换渠道或发送消息。</p><div data-local-channels></div><div class="row"><span class="grow"></span><button type="button" class="btn" data-done>完成</button></div>',650)
   $('[data-done]',panel).onclick=()=>closeBox()
   return mount($('[data-local-channels]',panel))
 }
 return {mount,setupBuddy,quickStart,openDoubao}
})()
