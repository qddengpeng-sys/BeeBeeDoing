'use strict'

// These tests exercise the built-in channel bridge only, never a vendor CLI.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {setImmediate:nextTick}=require('node:timers/promises')
const engine=require('../src/engine.cjs')

const request={id:'sample',chat:'local-chat',provider:'api',prompt:'Approved text'}
const isEnd=m=>['done','stopped','error'].includes(m.kind)
function capture(){
 const messages=[]
 const final=Promise.withResolvers()
 return {messages,final:final.promise,send(m){messages.push(m);if(isEnd(m))final.resolve(m)}}
}

test('local operations only accept their declared shape, without any harness',()=>{
 for(const action of ['schedule','ledger','project','organize']){
  assert.deepEqual(engine.local({action,text:'  draft  '}),{ok:true,action,text:'draft',chat:''})
 }
 const valid={action:'project',text:'draft'}
 for(const bad of [{action:'unavailable'},{text:' '},{text:[]},{text:'a\0b'},{text:'a'.repeat(28001)},
  {chat:0},{chat:'../unexpected'},{extra:true}]){
  assert.equal(engine.local({...valid,...bad}).ok,false)
 }
})

test('invalid channels and model identifiers are rejected before dispatch',async()=>{
 let calls=0
 const channel={start(){calls++;return {ok:false}}}
 for(const invalid of [{id:' '},{chat:'../test'},{prompt:' '},{provider:'unknown'},
  {provider:'codex',model:'invalid model'},{provider:'workbuddy',model:'../test'}]){
  assert.equal((await engine.start(channel,{...request,...invalid},()=>{})).ok,false)
 }
 assert.equal(calls,0)
})

test('channel selection keeps permissions and endpoint checks, without raw chat/history',async()=>{
 const permission=async()=>false
 for(const [provider,model] of [['workbuddy','example-alpha'],['codex','example-beta'],['api',''],['workbuddy',''],['codex','']]){
  const events=capture()
  const params={...request,provider,model,history:[{role:'user',text:'local-only note'}]}
  if(provider==='api')params.confirmedEndpoint={endpoint:'https://example.invalid/',model:'example'}
  else Object.assign(params,{permission,confirmedProgram:'example'})
  let sent
  const channel={start(input,send){
   sent=input
   send({id:input.id,kind:'done',text:'Finished',usage:{model:'chosen'}})
   return {ok:true}
  }}
  assert.deepEqual(await engine.start(channel,params,events.send),{ok:true})
  const result=await events.final
  assert.equal(result.kind,'done')
  assert.equal(result.text,'Finished')
  assert.equal(result.usage.model,'chosen')
  assert.equal(result.engine.mode,'direct')
  const {history,chat,...expected}=params
  if(!model)delete expected.model
  assert.deepEqual(sent,expected)
  assert.equal(params.chat,request.chat)
 }
})

test('pending IDs, unrelated events, resets and duplicate finals cannot duplicate a request',async()=>{
 const events=capture()
 let send,calls=0
 const channel={start(input,callback){calls++;send=callback;return {ok:true}}}
 const {id}=request
 assert.ok((await engine.start(channel,request,events.send)).ok)
 assert.equal((await engine.start(channel,request,events.send)).ok,false)
 send({id:'another',kind:'done',text:'ignore'})
 send({id,kind:'progress',step:{name:'start'}})
 send({id,kind:'delta',text:'ignore'})
 send({id,kind:'reset'})
 send({id,kind:'delta',text:'new'})
 await nextTick()
 send({id,kind:'done',text:'authoritative'})
 send({id,kind:'done',text:'duplicate'})
 assert.equal((await events.final).text,'authoritative')
 assert.deepEqual(events.messages.map(m=>m.kind),['progress','reset','delta','done'])
 assert.equal(events.messages[2].text,'new')
 assert.equal(calls,1)
})

test('complete HTML is reviewed before collection, only the checked receipt is published',async()=>{
 const events=capture()
 const {id}=request
 const channel={start(input,send){
  send({id,kind:'delta',text:'<html><body>[敏感信息已拦截]'})
  send({id,kind:'delta',text:'</body></html>'})
  send({id,kind:'done'})
  return {ok:true}
 }}
 const snapshots=[]
 const output={async collect(m){
  snapshots.push(m.text)
  m.text='Saved'
  m.deliveries=[{rel:'page.html',size:120}]
  return m.deliveries
 }}
 assert.ok((await engine.start(channel,request,events.send,output)).ok)
 const result=await events.final
 assert.deepEqual(snapshots,['<html><body>••••</body></html>'])
 assert.equal(events.messages.length,1)
 assert.equal(result.kind,'done')
 assert.equal(result.text,'Saved')
 assert.equal(result.deliveries[0].rel,'page.html')
 assert.match(result.deliveryNote,/脱敏/)
})

test('a stopped or failed turn collects existing files exactly once and stays interrupted',async()=>{
 for(const kind of ['stopped','error']){
  const events=capture(),collected=[]
  const channel={start({id},send){send({id,kind,text:'Interrupted'});return {ok:true}}}
  const output={async collect(m){
   collected.push(m.kind)
   m.deliveries=[{rel:'partial.txt',size:3}]
   return m.deliveries
  }}
  assert.ok((await engine.start(channel,request,events.send,output)).ok)
  const result=await events.final
  assert.equal(result.kind,kind)
  assert.equal(result.deliveries[0].rel,'partial.txt')
  assert.deepEqual(collected,[kind])
  assert.equal(events.messages.length,1)
 }
})

test('declined admission is never retried and late messages are ignored',async()=>{
 const events=capture()
 let calls=0,send
 const channel={start(input,callback){calls++;send=callback;return {ok:false,error:'Declined'}}}
 assert.deepEqual(await engine.start(channel,request,events.send),{ok:false,error:'Declined'})
 await nextTick()
 send({id:request.id,kind:'progress'})
 send({id:request.id,kind:'done',text:'late'})
 assert.equal(calls,1)
 assert.equal(events.messages.length,0)
})

test('a failed file check cannot show success or expose an internal exception',async()=>{
 const events=capture()
 const channel={start({id},send){send({id,kind:'done',text:'Original reply'});return {ok:true}}}
 const output={async collect(){throw Error('private internal diagnostic')}}
 assert.ok((await engine.start(channel,request,events.send,output)).ok)
 const result=await events.final
 assert.equal(result.kind,'error')
 assert.equal(result.text,'Original reply')
 assert.doesNotMatch(JSON.stringify(result),/internal diagnostic/)
 assert.equal(events.messages.length,1)
})
