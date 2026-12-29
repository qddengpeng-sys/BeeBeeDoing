'use strict'
// Normal source builds use the desktop provider directly. The optional DSH
// adapter resolves packages only when explicitly selected at process startup.
// It never boots another desktop, account store, shell or plugin auto-loader.
const {identifier}=require('./codex-models.cjs')
const useHarness=process.env.BEEBEEDOING_ENGINE==='dsh'
const moduleFor=n=>require('@deepseek-ai/dsh-'+n)
let modules
function load(){
 if(modules)return modules
 const {Context}=require('@deepseek-ai/cordis')
 const llm=moduleFor('llm'),session=moduleFor('session'),tools=moduleFor('tools')
 const plugins=['agent','session','llm','system-prompt','tools','session-projection','agent-loop'].map(n=>moduleFor(n).default)
 return modules={Context,llm,session,tools,plugins}
}
const providers=new Set(['codex','workbuddy','api'])
const safeId=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(s)
const localTools=new Map([
 ['schedule','日程'],['ledger','本机收支'],['project','项目'],['organize','资源整理']
])
const localKeys=new Set(['action','text','chat'])
const unavailable='工作引擎启动失败，请检查可选依赖或使用默认渠道模式。本次没有发送消息。'
function local(input){
 try{
  if(!input||typeof input!=='object'||Array.isArray(input)||!Object.hasOwn(input,'text')||!Object.hasOwn(input,'action')||Object.keys(input).some(k=>!localKeys.has(k)))return {ok:false,error:'本机操作格式无效'}
  const {action,text,chat=''}=input
  // These are first-party, renderer-initiated operations. The remote model
  // never receives a callable registry for them or the raw accounting text.
  if(!localTools.has(action)||typeof text!=='string'||typeof chat!=='string'||
   !text.trim()||text.length>28000||text.includes('\0')||(chat!==''&&!safeId(chat)))
   return {ok:false,error:'本机操作或内容无效，请检查后再试'}
  return {ok:true,action,text:text.trim(),chat}
 }catch{return {ok:false,error:unavailable}}
}
const content=text=>[{type:'text',text}]
function user(llm,text){return llm.createUserMessage({content:content(text),source:{kind:'user'}})}
function historySeed(runtime,params){
 // Keep only the bounded, local text projection. Replaying a session must not
 // dispatch its earlier tool calls or re-upload earlier files.
 if(!Array.isArray(params.history)||params.generate)return undefined
 const {session,llm}=runtime
 const seed=new session.Session(params.chat||params.id)
 let turn=0
 for(const m of params.history.slice(-96)){
  if(!m||m.error||typeof m.text!=='string'||!m.text.trim())continue
  const text=m.text.slice(-10000)
  if(m.role==='user'){
   turn++
   seed.append('user/message',user(llm,text),{surfaceOp:'append'})
  }else if(m.role==='assistant'){
   const source={provider:providers.has(m.provider)?m.provider:params.provider,model:identifier(m.model)||'current'}
   const message=llm.createAssistantMessage({content:content(text),source})
   seed.append('assistant/message',{stream:[],turn,step:1,message},{surfaceOp:'append'})
  }
 }
 const facts=seed.snapshotEvents()
 return facts.length?facts:undefined
}
const pending=new Set()
async function start(AI,params,send,output){
 const {id,chat,provider,prompt}=params||{}
 const model=provider==='codex'?identifier(params.model):provider==='workbuddy'?require('./buddy.cjs').identifier(params.model):''
 if(provider==='workbuddy'&&params.model!=null&&params.model!==''&&!model)return {ok:false,error:'WorkBuddy 模型编号无效，请重新选择。'}
 if(provider==='codex'&&params.model!=null&&params.model!==''&&!model)return {ok:false,error:'Codex 模型编号无效，请重新选择。'}
 if(!safeId(id)||(chat!=null&&chat!==''&&!safeId(chat))||!providers.has(provider)||typeof prompt!=='string'||!prompt.trim()||prompt.length>110000||typeof send!=='function')
  return {ok:false,error:'请检查会话、渠道和消息长度。'}
 if(pending.has(id))return {ok:false,error:'当前请求正在处理，未重复发送。'}
 pending.add(id)
 const accepted=Promise.withResolvers()
 const publish=m=>{try{Promise.resolve(send(m)).catch(()=>{})}catch{/* Window may have closed. */}}
 async function drive(){
  let ctx,handle,dispatched=false,started=false,terminal=null,delivered=false
  let closed=false
  // Both modes cross the same admission, privacy and collection boundaries.
  // The main process already assembled the authorized request. Keep raw
  // history and chat identifiers on this side of the provider boundary.
  async function* channelStream(){
   if(dispatched)throw Error('duplicate request')
   dispatched=true
   const {history:_local,chat:_id,...outgoing}=params
   if(model)outgoing.model=model
   else delete outgoing.model
   outgoing.prompt=prompt
   let wake,streamed='',webSource=false
   const queue=[]
   const callback=ev=>{
    if(!ev||terminal||ev.id!==id||closed)return
    if(ev.kind==='reset'){queue.length=0;streamed='';webSource=false;publish(ev);return}
    if(ev.kind==='progress'){publish(ev);return}
    if(ev.kind==='delta'){
     if(typeof ev.text!=='string'||!ev.text)return
     queue.push(ev.text)
    }else if(['done','error','stopped'].includes(ev.kind))terminal={...ev}
    else return
    wake?.()
   }
   let admission
   try{admission=await AI.start(outgoing,callback)}
   catch{admission={ok:false,error:'未能确认渠道是否接收，请先检查原客户端。'}}
   if(!admission?.ok){
    accepted.resolve({ok:false,error:admission?.error||'渠道无法接收请求'})
    throw Error('channel admission failed')
   }
   started=true
   accepted.resolve({ok:true})
   while(!terminal||queue.length){
    if(!queue.length){await new Promise(r=>{wake=r});wake=null;continue}
    const chunk=queue.splice(0).join('')
    if(!webSource&&/<(?:!doctype\s+html|html\b)/i.test(streamed.slice(-32)+chunk))webSource=true
    streamed+=chunk
    // Keep incomplete page source out of both UI and session memory.
    if(webSource)continue
    publish({id,kind:'delta',text:chunk})
    yield {type:'text-delta',text:chunk,index:0}
   }
   // Gather actual files once, even if a later tool ended the request.
   // A stopped request cannot generate new output from an incomplete reply.
   let records
   if(terminal.kind!=='done'&&output)records=await output.collect(terminal)
   if(terminal.kind!=='done')throw Error('channel stopped')
   if(!terminal.text)terminal.text=streamed
   // Cover complete HTML returned as chat/code as well as file turns,
   // including text-only providers. This grants no new write permissions.
   if(!params.posterPage&&typeof terminal.text==='string'&&/<html\b/i.test(terminal.text)&&/<\/html\s*>/i.test(terminal.text)){
    const checked=require('./web-reply.cjs').review(terminal.text,true)
    if(checked.error){
     terminal.text=checked.error
     terminal.kind='error'
     throw Error('invalid document')
    }
    terminal.text=checked.text
    if(checked.masked)terminal.deliveryNote='网页中疑似涉及隐私的内容已局部脱敏，请核对预览。'
   }
   if(output){
    records??=await output.collect(terminal)
   }
   if(ctx&&records?.length){
    const controller=new AbortController()
    for(let k=0;k<records.length;k+=8){
     const files=records.slice(k,k+8).filter(f=>f.size>0).map(f=>({path:f.rel,description:f.status||'已生成'}))
     if(!files.length)continue
     try{
      const response=await ctx.tools.execute({agent:handle.agent,callId:id+'-files-'+k,name:'present',arguments:{files},signal:controller.signal})
      if(response.isError)break
     }catch{break}
    }
   }
   const answer=terminal.text||(terminal.images?.length?'已生成图片。':terminal.deliveries?.length?'文件已生成。':'')
   if(terminal.kind!=='done'||!answer)throw Error('incomplete answer')
   // Authoritative final content can differ from provisional deltas.
   yield {type:'block-end',index:0,block:{type:'text',text:answer}}
   yield {type:'finish',reason:{kind:'stop'}}
  }
  try{
   if(!useHarness){
    let answer
    for await(const event of channelStream()){
     if(event.type==='block-end')answer=event.block.text
    }
    if(!answer||terminal?.kind!=='done')throw Error('incomplete answer')
    delivered=true
    publish({...terminal,id,text:answer,engine:{mode:'direct'}})
    return
   }
   const runtime=load(),{llm}=runtime
   // Each request owns its own context. In particular, a provider adapter
   // cannot see another active workspace, draft, abort controller or channel.
   ctx=new runtime.Context()
   const fibers=runtime.plugins.map(p=>ctx.plugin(p,{}))
   if(output){
    // Register the same file presenter used by the harness. No shell service,
    // account store or plugin loader is needed to validate deliverables.
    try{
     ctx.plugin(moduleFor('fs-local').default,{cwd:output.root})
     ctx.plugin(moduleFor('tool-present'),{maxFiles:8})
    }catch{ /* Keep the chat usable if a platform lacks the optional file provider. */ }
   }
   await new Promise(r=>setImmediate(r))
   if(fibers.some(f=>f.error)||!ctx.agents||!ctx.agentLoop||!ctx.llm)throw Error()
   class DesktopChannel extends llm.LlmAdapter {
    providerRetryPolicy(){return llm.resolveRetryPolicy({mode:'normal',maxRetries:0},'desktop')}
    async *stream(request){
     // The renderer prepares a single, already redacted message. Prior
     // messages on the local session surface are never appended here.
     const latest=request.messages.findLast(m=>m.role==='user')
     if(dispatched||request.provider!==provider||latest?.content?.[0]?.text!==prompt)throw Error()
     yield* channelStream()
    }
   }
   ctx.llm.registerAdapter([provider],new DesktopChannel())
   handle=await ctx.agents.create({sessionId:chat||id,...(output?{meta:{cwd:output.root}}:{}),agentOptions:{provider,model:model||'current'},seed:historySeed(runtime,params)})
   const agent=handle.agent
   agent.followup(user(llm,prompt))
   await agent.whenIdle()
   const events=agent.session.snapshotEvents()
   const last=events.at(-1)
   if(!started)throw Error()
   if(terminal?.kind==='done'&&last?.type==='turn/end'&&last.data?.reason?.kind==='completed'){
    const answer=events.findLast(e=>e.type==='assistant/message')
    const text=answer?.data?.message?.content?.filter(b=>b.type==='text').map(b=>b.text).join('')
    if(!text||answer.seq<=events.findLast(e=>e.type==='user/message')?.seq)throw Error()
    const presented=new Set(events.filter(e=>e.type==='deliverables/presented').flatMap(e=>e.data.files.map(f=>f.path)))
    if(terminal.deliveries){
     for(const f of terminal.deliveries)if(presented.has(f.rel))f.presented=true
     if(terminal.deliveries.some(f=>f.size>0&&!f.presented))terminal.deliveryNote=[terminal.deliveryNote,'部分文件尚未完成引擎登记，已保留本机清单。'].filter(Boolean).join('\n')
    }
    const audit={presented:presented.size,turn:last.data.turn,steps:events.filter(e=>e.type==='step/end').length,
     history:events.filter(e=>e.type==='user/message'||e.type==='assistant/message').length-2}
    delivered=true
    publish({...terminal,id,text:terminal.text||text,engine:audit})
   }else if(terminal&&terminal.kind!=='done'){
    delivered=true
    publish(terminal)
   }
  }catch{/* Never leak module paths, raw history, tokens or internal stack traces. */}
  finally{
   // Preserve the adapter's safe terminal status if the session loop rejects
   // after the callback. Do not replace it with an unrelated generic error.
   if(started&&!delivered&&['error','stopped'].includes(terminal?.kind)){
    delivered=true
    publish(terminal)
   }
   if(started&&!delivered&&terminal?.kind==='done'&&(terminal.text||terminal.images?.length||terminal.deliveries?.length)){
    delivered=true
    publish({...terminal,id,kind:'error',deliveryNote:'回复已保留，但执行记录未能完整核对。请检查已有成果，无需重复提交。'})
   }
   if(started&&!delivered)publish({id,kind:'error',text:'本次结果未能完整记录，请先核对原渠道，避免重复发送。'})
   if(!started)accepted.resolve({ok:false,error:dispatched?'渠道未确认请求状态，请先核对原客户端。':unavailable})
   closed=true
   pending.delete(id)
   try{await handle?.dispose()}catch{}
   try{await ctx?.fiber.dispose()}catch{}
  }
 }
 void drive()
 return accepted.promise
}
module.exports={start,local}
