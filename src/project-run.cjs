'use strict'
const fs=require('node:fs')
const path=require('node:path')
const privacy=require('./privacy.js')
const {randomUUID,createHash}=require('node:crypto')
const Access=require('./access.cjs')
function rootFor(profile,chat){
 if(!/^[a-zA-Z0-9_-]{1,128}$/.test(chat))throw Error('会话编号无效')
 let root=fs.realpathSync(Access.ensure(profile))
 for(const name of ['成果',chat]){
  root=Access.ensure(path.join(root,name))
  if(!fs.existsSync(root))fs.mkdirSync(root,{mode:0o700})
  if(!fs.lstatSync(root).isDirectory()||fs.realpathSync(root)!==root)throw Error('成果目录的位置异常。')
 }
 return root
}
function report(snapshot,items){
 const before=new Map(snapshot.map(o=>[o.rel,o]))
 const weight=f=>/^index\.html?$/i.test(f.name)?0:/^(?:pdf|pptx?|docx?|xlsx?|html?|key|pages|numbers)$/i.test(f.ext)?1:2
 return items.filter(o=>{
  const prev=before.get(o.rel)
  return !prev||prev.size!==o.size||prev.mtime!==o.mtime
 }).sort((a,b)=>weight(a)-weight(b)).map(o=>({...o,status:before.has(o.rel)?'已更新':'已生成'}))
}
function create({testing}){
 // Nothing persisted. Bind one gesture to the exact outgoing request before file expansion.
 const permits=new Map()
 const stamp=(provider,model,epoch,program,chat,directory,project,ids,prompt,history)=>
  createHash('sha256').update(JSON.stringify([provider,model,epoch,program,chat,directory,project,ids,prompt,
    history.map(m=>[m.role,m.provider||'',m.text])])).digest('hex')
 function issue({raw,notice:n,turn:t}={},epoch,actual={}){
  if(!n||!t||!['codex','workbuddy'].includes(n.provider)||n.epoch!==epoch||typeof n.model!=='string'||
     !actual.program||actual.program!==n.program||!path.isAbsolute(n.program)||privacy.blockedPath(n.program)||
     !actual.outputRoot||n.outputRoot!==actual.outputRoot||!Access.inside(n.outputRoot)||
     !/^[a-zA-Z0-9_-]{1,128}$/.test(t.chat)||(n.chat!==t.chat&&!(n.chat===''&&n.history===0))||
     typeof n.project!=='boolean'||!Array.isArray(n.attachments)||n.attachments.length>10||
     n.attachments.some(id=>typeof id!=='string'||!/^[\w-]{1,128}$/.test(id))||
     !Array.isArray(t.history)||t.history.length!==n.history||n.history>96||
     typeof raw!=='string'||!raw.trim()||privacy.reason(raw)||typeof t.prompt!=='string'||
     t.prompt.length>80000||!t.prompt.endsWith('【本次要求】\n'+raw)||privacy.reason(t.prompt))return null
  try{privacy.assertData(t.history)}catch{return null}
  const receipt=randomUUID(),now=Date.now()
  for(const [key,value] of permits)if(value.until<=now)permits.delete(key)
  if(permits.size>=16)permits.delete(permits.keys().next().value)
  const hash=stamp(n.provider,n.model,epoch,n.program,t.chat,path.join(n.outputRoot,t.chat),n.project,n.attachments,t.prompt,t.history)
  permits.set(receipt,{hash,until:now+45000})
  return receipt
 }
 async function authorize(params,epoch,api,scope={}){
  if(testing)return true
  const {provider,model,generate,history=[],prompt='',images=[]}=params
  if(!['codex','workbuddy','api'].includes(provider))return false
  const name={codex:'Codex',workbuddy:'WorkBuddy',api:'自定义 API'}[provider]
  const client=provider==='api'?api?.endpoint:scope.program
  if(!client)return false
  const permit=permits.get(scope.sendPermit)
  permits.delete(scope.sendPermit)
  if(permit&&permit.until>Date.now()&&!generate&&!api&&provider!=='api'&&scope.valid?.()&&
     Access.inside(scope.directory)&&Array.isArray(scope.attachmentIds)&&scope.attachmentIds.length===scope.attachments?.length&&
     Array.isArray(scope.rawHistory)&&scope.rawHistory.length===history.length&&
     permit.hash===stamp(provider,model,epoch,client,params.chat,scope.directory,scope.project,scope.attachmentIds,scope.rawPrompt,scope.rawHistory))return true
  const targets=[client,...(scope.directory&&!params.plainReply?[scope.directory]:[]),...(scope.attachments||[])]
  const cost={codex:'使用 ChatGPT 订阅额度，不改用 API。',workbuddy:'使用 WorkBuddy 账号，可能扣除积分。',api:'请求将发往上列接口，可能产生费用。仅发送内容，不执行本机命令。'}[provider]
  const parts=[cost,generate?'生成一张图片。':'提交一轮对话。',provider==='api'?'':'启动上列本机组件并连接 '+name+' 服务。' ,
   '包含提问及所选上下文共 '+prompt.length+' 字符'+(scope.project?'，含项目信息':'')+'。'+(history.length?'含最近至多 '+history.length+' 条历史节选和首条要求。':''),
   '参考资料 '+(scope.attachments||[]).length+' 份，图片 '+images.length+' 张。',
   api&&scope.directory?'工作台将在所示目录新建文件。接口仅返回内容，不授予本机操作权限。':params.plainReply?'仅回答当前消息，不带入历史、项目或附件，不调用工作工具。':scope.directory?'可查看工作目录、读取有关文件、新建和执行可核实的本地操作。删除、移动、覆盖原件及其他外发需另行确认。默认工作目录\n'+Access.activeRoots().join('\n'):'']
  return Access.confirm({provider:name,kind:(generate?'生图':'发送')+' · '+(api?.model||model||'渠道默认模型'),targets,text:parts.filter(Boolean).join('\n'),valid:scope.valid})
 }
 const permission=info=>testing?Promise.resolve(false):Access.confirm(info)
 return {issue,authorize,permission}
}
async function inputs(workspace,items){
 if(!items?.length)return null
 const root=await fs.promises.mkdtemp(path.join(Access.ensure(workspace),'.beedesk-input-'))
 const names=[],files=[]
 const clean=async()=>{
  try{
   if(await fs.promises.realpath(root)!==root)return
   for(const f of files)await fs.promises.unlink(f).catch(()=>{})
   await fs.promises.rmdir(root).catch(()=>{})
  }catch{}
 }
 try{
  for(const [n,item] of items.entries()){
   const name=path.basename(item.name||'参考资料.txt').replace(/[^\p{L}\p{N}._ -]/gu,'_')
   if(privacy.blockedPath(name))throw Error('已拦截可能包含机密信息的文件。')
   const file=path.join(root,(n+1)+'-'+name.slice(-65))
   if(!fs.lstatSync(item.file).isFile())throw Error('参考文件不可用')
   await fs.promises.copyFile(item.file,file,fs.constants.COPYFILE_EXCL)
   files.push(file)
   await fs.promises.chmod(file,0o400)
   await require('./privacy-files.cjs').guard(file,{purpose:'send'})
   names.push(path.relative(workspace,file))
  }
  return {clean,names}
 }catch(e){await clean();throw Error('本轮参考材料未能安全准备，未发送。')}
}
module.exports={create,rootFor,report,inputs}
