'use strict'
// Main process only. Endpoint and model only. Never open the previous credential store.
const fs=require('node:fs')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const Privacy=require('./privacy.js')
const {isIP}=require('node:net')
const empty=()=>({enabled:false,endpoint:'',model:'',hasKey:false})
const fail=message=>{throw Object.assign(new Error(message),{display:true})}
const describe=(e,fallback)=>e?.display?e.message:fallback
const cleanModel=s=>typeof s==='string'&&!Privacy.reason(s)&&/^[a-zA-Z0-9._:@/-]{1,120}$/.test(s)?s:undefined
const maxFile=16*1024*1024
function mime(bytes){
 if(bytes.length<12)return ''
 if(bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a')return 'image/png'
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg'
 if(bytes.subarray(0,4).toString('latin1')==='RIFF'&&bytes.subarray(8,12).toString('latin1')==='WEBP')return 'image/webp'
 return ''
}
function images(input=[],limit=6){
 if(!Array.isArray(input)||input.length>limit)fail('每次最多附带 '+limit+' 张图片。')
 let size=0
 return input.map(v=>{
  const url=typeof v==='string'?v:v?.dataUrl||v?.dataURL||v?.url
  const lead=typeof url==='string'&&/^data:(image\/(png|jpeg|webp));base64,/i.exec(url)
  const mimeType=lead?lead[1].toLowerCase():v?.mimeType
  const data=lead?url.slice(lead[0].length):v?.data
  if(typeof data!=='string'||!data||data.length>maxFile*1.34||!/^[a-zA-Z0-9+/]+={0,2}$/.test(data))fail('图片数据不完整或超过 16 MB，请重新选择。')
  const b=Buffer.from(data,'base64')
  size+=b.length
  if(size>maxFile)fail('本次图片合计超过 16 MB，请分次发送。')
  if(!mimeType||mime(b)!==mimeType||data!==b.toString('base64'))fail('附件格式不匹配，请用 PNG、JPEG 或 WebP 图片。')
  return {type:'image',mimeType,data}
 })
}
function urls(blocks){return blocks.map(b=>'data:'+b.mimeType+';base64,'+b.data)}
function provideFiles(run){
 return run.images.map((img,i)=>{
  const filename='ref-'+(i+1)+'.'+img.mimeType.slice(6)
  const dest=path.join(run.stage,filename)
  fs.writeFileSync(dest,Buffer.from(img.data,'base64'),{flag:'wx',mode:0o600})
  run.tmp.push(dest)
  return filename
 })
}
const positive=n=>Number.isFinite(n)&&n>=0&&n<Number.MAX_SAFE_INTEGER?n:undefined
function usage(previous={},data={},model){
 const x=data||{},u=x.usage||x
 const next={...previous}
 const vals={
  model:cleanModel(model||x.model||u.model),
  input:positive(u.input_tokens??u.prompt_tokens??u.inputTokens??u.promptTokens),
  output:positive(u.output_tokens??u.completion_tokens??u.outputTokens??u.completionTokens),
  cached:positive(u.cached_input_tokens??u.prompt_tokens_details?.cached_tokens??u.cachedInputTokens??u.cache_read_input_tokens),
  total:positive(u.total_tokens??u.totalTokens),
  points:positive(u.credits_used??u.creditsUsed??u.credit_cost??u.points_used??u.pointsUsed??x.creditsUsed??x.credits_used)
 }
 if(vals.input!==undefined&&vals.output!==undefined&&vals.total===undefined)vals.total=vals.input+vals.output
 for(const [k,v] of Object.entries(vals))if(v!==undefined)next[k]=v
 return next
}
function endpoint(s){
 if(typeof s!=='string'||Privacy.reason(s)||s.length>360||/[\s\\?#]/u.test(s))fail('请填写完整的 HTTPS 接口地址，不包含参数、密钥或空格。')
 let u;try{u=new URL(s)}catch{fail('请填写完整的接口地址。')}
 const local=['localhost','127.0.0.1','[::1]'].includes(u.hostname)
 if((u.protocol!=='https:'&&!(u.protocol==='http:'&&local))||u.username||u.password||!u.hostname||
   (!local&&(isIP(u.hostname.replace(/^\[|\]$/g,''))||!u.hostname.includes('.')||/\.(?:local|internal)$/.test(u.hostname)))||
   !/^\/[a-zA-Z0-9._~/-]*$/.test(u.pathname)||/(?:^|\/)(?:sk-|key-|token-)/i.test(u.pathname))
  fail('请输入公开 HTTPS 地址，或使用 127.0.0.1 本机服务。请勿在地址中放入密钥。')
 const base=u.pathname.replace(/\/+$/,'')
 u.pathname=base.endsWith('/chat/completions')?base:(base||'/v1')+'/chat/completions'
 return {local,endpoint:u.href}
}
function settings(dir,testing=false){
 const file=path.join(dir,'api-no-secrets-v2.enc')
 const access=require('./access.cjs')
 const protect=()=>{
  let store
  try{store=require('electron').safeStorage}catch{}
  if(!store?.isEncryptionAvailable?.()||(process.platform==='linux'&&store.getSelectedStorageBackend?.()==='basic_text'))
   fail('系统安全存储不可用，没有保存或发送密钥。请检查系统钥匙串。')
  return store
 }
 const read=()=>{
  access.ensure(file)
  if(!fs.existsSync(file))return {...empty(),key:''}
  const store=protect()
  try{
   const stat=fs.lstatSync(file)
   if(!stat.isFile()||stat.size>20000)throw Error()
   const s=JSON.parse(store.decryptString(fs.readFileSync(file)))
   const url=endpoint(s.endpoint)
   if(typeof s.enabled!=='boolean'||s.key!==''||!cleanModel(s.model))throw Error()
   return {enabled:s.enabled,endpoint:url.endpoint,model:s.model,key:s.key}
  }catch{fail('本空间的 API 配置无法解密或已损坏，已停用。')}
 }
 const publicInfo=()=>{
  try{
   const s=read()
   return {enabled:s.enabled,endpoint:s.endpoint,model:s.model,hasKey:Boolean(s.key)}
  }catch(e){return {...empty(),error:describe(e,'暂时无法读取 API 配置。')}}
 }
 const write=s=>{
  if(testing)fail('验收环境不会保存密钥。')
  const safe=protect(),enc=safe.encryptString(JSON.stringify(s))
  access.atomic(file,enc)
  return publicInfo()
 }
 const save=x=>{
  const url=endpoint(x.endpoint),model=cleanModel(x.model)
  if(!model)fail('请填写服务商提供的模型 ID。')
  if(x.key)fail('工作台不保存或转发密钥，请通过无密钥服务或自己管理的本地代理连接。')
  const key=''
  return write({endpoint:url.endpoint,model,key,enabled:x.enabled===true})
 }
 const forget=()=>{
  if(testing)fail('验收环境不能更改配置。')
  if(fs.existsSync(access.ensure(file)))fs.unlinkSync(file)
  return empty()
 }
 const invoke=async(run,prompt,advisor)=>{
  if(testing)fail('验收模式不调用外部服务。')
  const s=read()
  if(!s.enabled)fail('自定义 API 尚未启用，未切换到其他渠道。')
  const ctl=new AbortController()
  run.cancel=()=>ctl.abort()
  const content=run.images.length?[{type:'text',text:prompt},...urls(run.images).map(url=>({type:'image_url',image_url:{url}}))]:prompt
  const r=await fetch(s.endpoint,{method:'POST',redirect:'error',credentials:'omit',signal:ctl.signal,
    headers:{'content-type':'application/json'},
    body:JSON.stringify({model:s.model,messages:[{role:'system',content:advisor},{role:'user',content}],stream:true})})
  if(!r.ok){
   await r.body?.cancel().catch(()=>{})
   if([401,403].includes(r.status))fail('API 认证未通过，请检查密钥及模型访问权限。')
   if([402,429].includes(r.status))fail('API 额度不足或已达速率上限。未切换其他渠道。')
   fail('API 请求未完成（HTTP '+r.status+'），请核对接口地址和模型。')
  }
  if((r.headers.get('content-type')||'').includes('text/event-stream')){
   let answer='',buffer='',end=false,n=0
   const decoder=new TextDecoder()
   function read(line){
    if(!line.startsWith('data:'))return
    const s=line.slice(5).trim()
    if(s==='[DONE]'){end=true;return}
    if(!s)return
    const obj=JSON.parse(s),choice=obj.choices?.[0]
    if(obj.error||choice?.delta?.tool_calls)fail('当前兼容接口无法运行原生工具。')
    if(choice?.finish_reason)end=true
    run.usage=usage(run.usage,obj,obj.model)
    if(typeof choice?.delta?.content==='string'){
      answer+=choice.delta.content
      run.send({id:run.id,kind:'delta',text:choice.delta.content})
    }
   }
   for await(const chunk of r.body){
    n+=chunk.length
    if(n>16*1024*1024||answer.length>1500000){ctl.abort();fail('回复过长，已停止接收。')}
    const lines=(buffer+decoder.decode(chunk,{stream:true})).split(/\r?\n/)
    buffer=lines.pop()
    for(const line of lines)read(line)
   }
   read(buffer+decoder.decode())
   if(!end||!answer.trim())fail('未收到完整回答，未自动重发。')
   return run.finish('done',answer)
  }
  const parts=[]
  let length=0
  for await(const chunk of r.body){
   length+=chunk.length
   if(length>4*1024*1024){ctl.abort();fail('API 返回内容过大，已停止接收。')}
   parts.push(chunk)
  }
  const data=JSON.parse(Buffer.concat(parts).toString('utf8'))
  const choice=data?.choices?.[0],msg=choice?.message
  if(!msg||msg.tool_calls?.length)fail('该接口未返回常规文字，未执行工具调用。')
  const answer=Array.isArray(msg.content)?msg.content.filter(p=>p.type==='text').map(p=>p.text).join(''):msg.content
  if(typeof answer!=='string'||!answer.trim()||answer.length>1500000)fail('API 未返回可显示的文字，请核对响应格式。')
  run.usage=usage({},data,data.model||s.model)
  run.finish('done',answer+(choice.finish_reason==='length'?'\n\n（服务商截断了本次回复）':''))
 }
 return {publicInfo,save,forget,invoke,testing}
}
module.exports={settings,images,urls,provideFiles,usage,describe,mime,cleanModel,maxFile}
