'use strict'
const fs=require('node:fs')
const path=require('node:path')
const F=require('./channels.cjs')
function codexLimit(label){
 if(!label||typeof label.usedPercent!=='number'||!Number.isFinite(label.usedPercent))return null
 return {percent:label.usedPercent,minutes:Number.isFinite(label.windowDurationMins)?label.windowDurationMins:null,resets:Number.isFinite(label.resetsAt)?label.resetsAt:null}
}
function subscription(run,{launch,codex,classify,statuses}){
 run.arm(25000)
 let seq=0,plan='',why=statuses.unknown
 const c=launch(run,codex,['app-server','--stdio','-c','mcp_servers={}','-c','model_provider="openai"'],(line,err)=>{
  if(err){const s=classify(line,'codex');if(s!==statuses.unknown)why=s;return}
  let m;try{m=JSON.parse(line)}catch{return}
  if(m.id!==seq||m.method)return
  if(m.error){
   if(seq===3)return run.finish('done','已核实 ChatGPT 登录，当前无法获取额度。')
   return run.finish('error',classify(String(m.error.message||''),'codex'))
  }
  if(seq===1){
   send(undefined,'initialized',{})
   send(++seq,'account/read',{refreshToken:false})
  }else if(seq===2){
   const a=m.result?.account
   if(a?.type!=='chatgpt')return run.finish('error',statuses.codex)
   plan=F.cleanModel(a.planType)||''
   run.details={source:'chatgpt',plan}
   send(++seq,'account/rateLimits/read',{})
  }else if(seq===3){
   const r=m.result?.rateLimitsByLimitId?.codex||m.result?.rateLimits
   const windows=[codexLimit(r?.primary),codexLimit(r?.secondary)].filter(Boolean)
   run.details={source:'chatgpt',plan:plan||F.cleanModel(r?.planType)||'',windows}
   run.finish('done',windows.length?'已读取 ChatGPT 订阅与配额。':'已核实 ChatGPT 登录，服务未返回配额。')
  }
 },()=>run.finish('error',why))
 function send(id,method,params){c.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n')}
 send(++seq,'initialize',{clientInfo:{name:'beedesk',title:'BeeDesk',version:require('./package.json').version},capabilities:{}})
}
function draw(run,text,{launch,buddy,nodeBin,classify,statuses}){
 run.arm(300000)
 const output=path.join(run.stage,'generated-images')
 const refs=F.provideFiles(run)
 const request={prompt:text,output_dir:'generated-images'}
 if(refs.length)request.images=refs
 fs.mkdirSync(output,{mode:0o700})
 run.outputImages=output
 const args=[buddy,'-p',...(run.model?['--model',run.model]:[]),'--tool-mode','create',
   '--tools','ImageGen,ToolSearch,DeferExecuteTool','--strict-mcp-config','--setting-sources','project',
   '--input-format','stream-json','--permission-mode','default','--no-session-persistence','--max-turns','3',
   '--output-format','stream-json','--verbose','--append-system-prompt',
   '只用 ToolSearch 查找 ImageGen，再用 DeferExecuteTool 调用 ImageGen 一次。严格按用户 JSON 参数生成单张图片，禁止更改参数、重试、写代码或操作其他文件。']
 let allowed=false,called=false,finished=false,reason=''
 const c=launch(run,nodeBin,args,(line,err)=>{
  if(err)return
  let x;try{x=JSON.parse(line)}catch{return}
  if(x.type==='control_request'){
   const r=x.request||{}
   const wrapped=r.tool_name==='DeferExecuteTool'&&r.input?.toolName==='ImageGen'
   const p=wrapped?r.input?.params:r.input
   const safe=!allowed&&r.subtype==='can_use_tool'&&!r.blocked_path&&(wrapped||r.tool_name==='ImageGen')&&p&&
    !p.list_models&&(!p.output_dir||p.output_dir===request.output_dir)&&JSON.stringify(p.images||[])===JSON.stringify(refs)
   if(safe)allowed=true
   else reason='操作超出单张生图范围，已停止。'
   const response=safe?{allowed:true,updatedInput:wrapped?{toolName:'ImageGen',params:request}:request}:{allowed:false,interrupt:true,reason}
   c.stdin.write(JSON.stringify({type:'control_response',response:{subtype:'success',request_id:x.request_id,response}})+'\n')
   return
  }
  if(Array.isArray(x.message?.content))for(const p of x.message.content){
   if(p?.type==='tool_use'&&(p.name==='ImageGen'||(p.name==='DeferExecuteTool'&&p.input?.toolName==='ImageGen'))){
    if(called)return run.finish('error','已阻止重复生图，请先核对原渠道。')
    called=true
   }
   if(p?.type==='tool_result'&&p.is_error)reason='腾讯图片服务未生成文件，请核对积分和生图权限。'
  }
  if(x.type==='result'){
   run.usage=F.usage(run.usage,x,run.model||'')
   const issue=classify(String(x.result||''),'workbuddy')
   if(issue!==statuses.unknown)reason=issue
   else if(x.is_error)reason='腾讯图片服务未成功，请核对账号用量。'
   finished=true
   c.stdin.end()
  }
 },code=>{
  if(reason)return run.finish('error',reason)
  if(code!==0||!called||!finished)return run.finish('error','未确认生图完成，请先检查腾讯账号中的记录和积分。')
  if(fs.lstatSync(output).isDirectory()){
   for(const entry of fs.readdirSync(output,{withFileTypes:true})){
    if(!entry.isFile()||!/[.](?:png|jpeg|jpg|webp)$/i.test(entry.name))continue
    const file=path.join(output,entry.name),stat=fs.lstatSync(file)
    if(!stat.isFile()||stat.nlink!==1||stat.size>F.maxFile)continue
    const bytes=fs.readFileSync(file)
    const mime=F.mime(bytes)
    if(!mime)continue
    run.media=['data:'+mime+';base64,'+bytes.toString('base64')]
    run.tmp.push(file)
    return run.finish('done','已生成一张图片。')
   }
  }
  run.finish('error','未收到可读取的图片，请先核对腾讯任务记录。')
 })
 c.stdin.write(JSON.stringify({type:'user',message:{role:'user',content:'生成一张图片，按原参数调用 ImageGen '+JSON.stringify(request)}})+'\n')
}
module.exports={subscription,draw}
