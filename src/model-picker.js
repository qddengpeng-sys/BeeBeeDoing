'use strict'
const codexPicker=(()=>{
 const isBuddy=d=>d?.provider==='workbuddy'
 const catalog=d=>(isBuddy(d)?ctx.buddyCatalog:ctx.catalog)||{models:[],defaultModel:''}
 const selected=(d,provider=d?.provider)=>provider==='workbuddy'?(d?.buddyModel??(d?.id?'':db.prefs.buddyModel)??''):
  provider==='api'?'':d?.codexModel||db.prefs.codexModel||ctx.catalog?.defaultModel||''
 const caption=d=>{
  const id=selected(d)
  return catalog(d).models.find(m=>m.id===id)?.name||id||(isBuddy(d)?'WorkBuddy 默认':'客户端默认')
 }
 function ability(d,m){
  if(!m||!catalog(d).checkedAt)return '模型能力待核实'
  const image=isBuddy(d)?m.supportsImages:m.capabilityKnown===true?m.inputModalities?.includes('image'):undefined
  return image===true?'文字、图片与视频抽帧':image===false?'仅文字和文档摘录':'读图能力待核实'
 }
 function display(){
  const d=page==='chat'?byChat(focusId):db.prefs
  const b=$('#codexModel')
  if(b&&d){
   $('span',b).textContent=caption(d)
   const data=catalog(d),m=data.models.find(row=>row.id===(selected(d)||data.defaultModel))
   b.title='选择 '+(isBuddy(d)?'WorkBuddy':'Codex')+' 模型 · '+(selected(d)||'客户端默认')+' · '+ability(d,m)
  }
 }
 function acceptBuddy(data){
  if(!data?.ok||!Array.isArray(data.models))return false
  ctx.buddyCatalog={models:data.models,checkedAt:data.checkedAt||data.at||Date.now(),defaultModel:data.defaultModel||data.model||''}
  ctx.available.workbuddy=true
  display()
  return true
 }
 function open(c){
  if(running(c)||c?._submitting)return toast('这轮完成后可以切换模型')
  const d=composeData(c),buddy=isBuddy(d),name=buddy?'WorkBuddy':'Codex',provider=d.provider
  const key=buddy?'buddyModel':'codexModel'
  const panel=modal('选择 '+name+' 模型','<div class="row"><p class="model-tip grow">'+(c?'用于此对话的下一条消息，历史记录保留。':'作为首页和新对话的默认模型。')+'</p><button class="btn" id="modelRefresh">'+ic('undo',14)+'刷新列表</button></div><div class="model-choice"></div><p class="model-tip" role="status" style="margin-top:12px"></p>'+
   (buddy?'<button type="button" class="minor" id="modelConnect">连接 WorkBuddy</button>':''),510)
  const list=$('.model-choice',panel),refresh=$('#modelRefresh',panel),info=$('[role=status]',panel)
  const current=()=>panel.isConnected&&$('#modal').open&&provider===d.provider&&(c?byChat(c.id)===c:d===db.prefs)
  if(buddy)$('#modelConnect',panel).onclick=()=>window.channelPanel.setupBuddy()
  function paint(message=''){
   const value=selected(d),{models,checkedAt}=catalog(d)
   info.classList.toggle('err',!!message)
   info.textContent=message||(models.length?(checkedAt?'上次由 '+name+' 返回 · '+pretty(checkedAt):'内置候选，尚未核对账号。请刷新列表确认实际可用模型。')+(buddy?'。各模型可能消耗不同积分，以腾讯账户为准。':' 按 ChatGPT 账户权益使用。')+' 读图和生图分别取决于模型和渠道。视频按抽帧处理，不发送原片。':
    buddy?'尚未取得模型，点「刷新列表」只核对会话，不发送消息。':'请刷新列表。未查询到模型时可沿用客户端默认设置。')
   const choices=buddy?[{id:'',name:'跟随 WorkBuddy 默认',automatic:true},...models]:models
   list.innerHTML=choices.map(m=>{
    const detail=m.automatic?'由腾讯组件按账户设置选择 · '+ability(d,models.find(m=>m.id===catalog(d).defaultModel)):[
     m.id,ability(d,m),
     buddy&&m.credits?String(m.credits)+(/^\d+(?:\.\d+)?$/.test(m.credits)?' 积分':''):''
    ].filter(Boolean).join(' · ')
    return '<button class="pick" aria-pressed="'+(value===m.id)+'" data-model="'+esc(m.id)+'"><span class="grow">'+esc(m.name)+'<span class="tiny">'+esc(detail)+'</span></span>'+(m.isDefault?'<span class="tag">'+name+' 默认</span>':'')+(value===m.id?ic('check',18):'')+'</button>'
   }).join('')+(value&&!models.some(m=>m.id===value)?'<p class="light">已选 '+esc(value)+(models.length?' 不在当前列表中，请核对后重新选择。':'，刷新后可核对是否可用。')+'</p>':'')
   for(const b of $$('[data-model]',list))b.onclick=()=>{
    if(!current()||running(c)||c?._submitting)return
    const prev=d[key]
    d[key]=b.dataset.model
    if(!save()){d[key]=prev;return}
    closeBox();display();toast((c?'当前对话':'新对话默认')+' · '+caption(d))
   }
  }
  async function update(){
   if(refresh.disabled||!current())return
   refresh.disabled=true;info.textContent='正在从本机 '+name+' 读取模型…'
   try{
    const result=buddy?await api('channels',{action:'inspect',provider:'workbuddy'}):await api('models',{refresh:true})
    if(!current())return
    const data=buddy?result?.checks?.workbuddy:result
    if(data?.ok){if(buddy)acceptBuddy(data);else{ctx.catalog=data;display()}}
    paint(data?.ok?'':data?.message||result?.error||'未能更新，保留上次列表。')
   }catch{if(current())paint('未能更新，保留上次列表。')}
   finally{refresh.disabled=false}
  }
  refresh.onclick=update
  paint()
  if(buddy&&!catalog(d).models.length){
   // A model list is fetched only when explicitly refreshed.
   if(ctx.testing){if(ctx.available.workbuddy)void update();return}
   api('buddySetup').then(info=>{
    if(!current())return
    if(!info?.found)return paint('请点「连接 WorkBuddy」，跟随提示发送两段指令。')
    ctx.available.workbuddy=true
    if(acceptBuddy(info.verified))paint()
    else paint('点击刷新，核对本机组件的可用模型。')
   }).catch(()=>{if(current())paint('请先核对 WorkBuddy 连接。')})
  }
 }
 function check(c){
  if(!['codex','workbuddy'].includes(c.provider))return true
  const id=selected(c)||catalog(c).defaultModel
  if(!id&&isBuddy(c))return true
  const m=catalog(c).models.find(m=>m.id===id)
  if(catalog(c).models.length&&!m){toast('当前列表中没有此模型，请重新选择');return false}
  if(c.attachments?.some(a=>a.image||a.videoFrame)&&m&&(isBuddy(c)?m.supportsImages===false:m.capabilityKnown!==false&&Array.isArray(m.inputModalities)&&!m.inputModalities.includes('image'))){
   toast('请先选择支持图片的模型');return false
  }
  return true
 }
 return {caption,selected,display,open,check,acceptBuddy,ability}
})()
