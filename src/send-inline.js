'use strict'
// This disclosure belongs to one mounted composer. No persistent "always allow".
function inlineSendScope(el,c,input){
 const d=composeData(c),box=input.closest('.compose')
 if(input.disabled||!['codex','workbuddy'].includes(d.provider))return ()=>null
 const line=document.createElement('details')
 line.className='send-inline'
 const summary=document.createElement('summary'),more=document.createElement('div')
 line.append(summary,more);box.append(line)
 const tag=document.createElement('button')
 tag.type='button';tag.className='send-reference';tag.hidden=true;input.before(tag)
 let reference=null
 function refresh(){
  const raw=input.value.trim(),{draw,file}=imageAgent.decision(c,raw)
  const program=ctx.sendPrograms?.[d.provider]
  const to=channel(d.provider),cost=d.provider==='workbuddy'?'可能扣除积分':'使用订阅额度'
  reference=draw?null:htmlReference.pick(c,raw)
  tag.hidden=!reference
  if(reference){
   const name=reference.name||'上一张成图'
   tag.textContent='引用到 '+to+' · '+name+'  ×'
   tag.title='移除引用 · '+name;tag.setAttribute('aria-label',tag.title)
  }
  const items=[...(d.attachments||[]),...(reference?[reference]:[])]
  const scope=dialogContext.scope(c,raw,items,c?c.context:d.homePid,draw||file)
  const draft=c||{projectId:d.homePid||'',context:!!d.homePid,provider:d.provider,messages:[]}
  const locks=draw?[]:authorizedLocks(draft,scope)
  const selection=!draw&&scope.messages.length?historyPlan(draft,scope.messages):null
  const n={provider:d.provider,program,outputRoot:ctx.outputRoot,epoch:ctx.epoch,chat:c?.id||'',
    model:codexPicker.selected(d),project:scope.project,history:Math.min(historyCount(c),scope.messages.length),
    attachments:items.map(a=>a.id)}
  const ready=program&&ctx.outputRoot&&ctx.available?.[d.provider]
  line.hidden=!!draw
  if(ready&&!draw)line.dataset.notice=JSON.stringify(n)
  else delete line.dataset.notice
  const parts=[scope.plainReply?'仅本条消息':'本条消息',n.project?'项目':'',n.history?'历史 '+n.history+' 条':'',items.length?'附件 '+items.length+' 份':''].filter(Boolean)
  if(selection?.excerpt)parts.push('超出字数，已节选')
  else if(selection?.omitted)parts.push('已略过 '+selection.omitted+' 条')
  if(locks.length)parts.push('锁定要求 '+locks.length+' 条')
  if(!draw&&window.workspaceHub?.memory(draft,scope))parts.push('已授权笔记')
  if(!draw&&d.provider==='workbuddy'&&file&&htmlReference.attached(raw,items))
   parts.push(scope.multiPage?'多页设计稿 · 分页交付 HTML':htmlReference.design(raw)?'设计稿转 HTML · 直接生成网页':scope.posterResume?'续做 HTML · 直接生成网页':'海报转 HTML · 直接生成网页')
  const message=(ready?'发送至 ':'')+to+' · '+cost+' · '+parts.join('、')
  if(summary.textContent!==message)summary.textContent=message
  const folders=(ctx.permissionRoots||[]).filter(x=>x.active).map(x=>x.path)
  const body=scope.plainReply&&ready?'只发送这条问候，不带入项目和历史，不调用工作工具。':[ready?'点击发送或按回车，仅确认本轮启动 '+to+' 并提交上述内容。':'请先连接 '+to+'。',n.model||'渠道默认模型',
    program,ctx.outputRoot&&ctx.outputRoot+'/'+(n.chat||'新对话'),n.history?'带入首条要求和近期消息'+(selection?.excerpt?'节选':'')+'，共 '+selection.text.length+' 字。':'',
    ...locks.map(({label,x})=>label+'锁定 · '+x.text),
    scope.posterResume&&scope.messages[0]?'沿用要求 · '+scope.messages[0].text:'',
    ...items.map(x=>x.name||'图片'),'本机查看、读取、新建和范围明确的本地执行可直接进行。覆盖或移动原件、删除、额外外发另行确认。',folders.length?'默认工作目录':'',...folders].filter(Boolean).join('\n')
  if(more.textContent!==body)more.textContent=body
 }
 tag.onclick=()=>{if(reference){d.omitRef=reference.id;later();input.dispatchEvent(new Event('input'));input.focus()}}
 input.addEventListener('input',refresh)
 box.querySelector('#scope')?.addEventListener('change',refresh)
 const updates=new MutationObserver(refresh)
 for(const child of box.querySelectorAll('.attachmentsList,#codexModel span'))updates.observe(child,{childList:true,subtree:true})
 refresh()
 return ()=>reference&&!tag.hidden&&reference.id===htmlReference.pick(c,input.value.trim())?.id?reference:null
}
