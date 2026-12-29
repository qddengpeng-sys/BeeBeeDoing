'use strict'
// Only the vendor's supported launcher is executed. Never open another app's profile,
// credential store, login export or session files. The ACP client owns authentication.
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const {spawn,spawnSync}=require('node:child_process')
const {createInterface}=require('node:readline')
const Privacy=require('./privacy.js')
const Access=require('./access.cjs')
const runtime=require('./platform-runtime.cjs')
const base=()=>Access.ensure(runtime.profile())
function temp(){
 const dir=base()
 fs.mkdirSync(dir,{mode:0o700,recursive:true})
 return Access.ensure(dir)
}
const pkg='@tencent-ai/codebuddy-code'
const macCLI='WorkBuddy.app/Contents/Resources/app.asar.unpacked/cli'
const privateBase=home=>path.join(runtime.profile(home),'components/workbuddy')
const exists=p=>{try{return fs.statSync(p).isFile()}catch{return false}}
const field=value=>typeof value==='string'&&value.length<=120&&!Privacy.reason(value)&&!/[\x00-\x1f\x7f<>\\]|\d{12}|api[-_ ]?key|password|bearer |token\s*[:=]|sk-[\w-]{12,}|https?:|验证码|密码|口令|密钥/i.test(value)?value.trim():''
const identifier=x=>/^\w[\w.:/@+~-]{0,119}$/.test(field(x))&&field(x)===x&&!x.includes('..')?x:''
function catalog(result={}){
 const info=result?.models??result??{}
 const config=Array.isArray(result?.configOptions)?result.configOptions.find(c=>c?.category==='model'||c?.id==='model'):null
 const current=identifier(info.currentModelId)||identifier(config?.currentValue)||identifier(result?.defaultModel)
 const list=Array.isArray(info.availableModels)?info.availableModels:Array.isArray(info)?info:config?.options||[]
 const seen=new Set(),models=[]
 function add(m){
  const id=identifier(m?.modelId??m?.id??m?.value)
  if(!id||seen.has(id)||models.length>=256)return
  seen.add(id)
  const meta=m._meta||{}
  const image=typeof meta.supportsImages==='boolean'?meta.supportsImages:m.supportsImages
  const credits=meta.credits??m.credits
  models.push({id,name:field(m.name)||id,isDefault:id===current,
    ...(typeof image==='boolean'?{supportsImages:image}:{}),
    ...(typeof credits==='number'&&Number.isFinite(credits)?{credits:String(credits)}:field(credits)?{credits:field(credits)}:{})})
 }
 if(Array.isArray(list))for(const m of list){if(Array.isArray(m?.options))m.options.forEach(add);else add(m)}
 if(current&&!seen.has(current))add({id:current})
 return {models,defaultModel:current,checkedAt:Date.now()}
}
function examine(file){
 try{
  const bin=fs.realpathSync(file)
  if(runtime.win&&(!runtime.validWin(bin)||bin.toLowerCase()!==file.toLowerCase()))return null
  if(path.basename(bin)!=='codebuddy'||path.basename(path.dirname(bin))!=='bin'||!exists(bin))return null
  const root=path.dirname(path.dirname(bin))
  const manifest=path.join(root,'package.json')
  if(!exists(manifest)||fs.statSync(manifest).size>256*1024)return null
  const data=JSON.parse(fs.readFileSync(manifest,'utf8'))
  const bundled=runtime.win?/\\WorkBuddy\\resources\\app\.asar\.unpacked\\cli$/i.test(root):root.endsWith('/'+macCLI)
  if(data.name!==pkg&&!(bundled&&data.name==='@genie/agent-cli'))return null
  const full=exists(path.join(root,'dist/codebuddy.js'))||exists(path.join(root,'dist/codebuddy-headless.js'))
  const lite=exists(path.join(root,'dist/codebuddy-lite-wb.mjs'))
  if(!full&&!lite)return null
  fs.accessSync(bin,fs.constants.R_OK)
  return {bin,lite:!full&&lite,version:field(data.version),source:bundled?'WorkBuddy 客户端':root.replaceAll('\\','/').includes('/components/workbuddy/')?'BeeBeeDoing 组件':'腾讯命令行组件'}
 }catch{return null}
}
function discover({home=os.homedir(),platform=true}={}){
 const paths=runtime.win?runtime.buddyPaths(runtime.dirs(home,platform?process.env:{})):[
  path.join(privateBase(home),'node_modules',pkg,'bin/codebuddy'),

  path.join(home,'Applications',macCLI,'bin/codebuddy'),
  ...(platform?[path.join('/Applications',macCLI,'bin/codebuddy')]:[]),
  ...['.local/bin','.npm-global/bin','.volta/tools/image/packages/@tencent-ai/codebuddy-code/bin','.bun/bin'].map(d=>path.join(home,d,'codebuddy')),
  ...(platform?['/opt/homebrew/bin/codebuddy','/usr/local/bin/codebuddy']:[])
 ]
 for(const file of paths){
  if(!exists(file))continue
  const hit=examine(file)
  if(hit)return hit
 }
 return null
}
function find(){return discover()?.bin||''}
function envFor(bin=find()){return bin&&examine(bin)?.lite?{CODEBUDDY_FORCE_LITE_WB_BUNDLE:'1'}:{}}
function quote(value){return "'"+String(value).replaceAll("'","'\\''")+"'"}
// A handoff only advances the guide. Only the app's own ACP session can verify it.
const life=30*60*1000
let pairing
function ticket(){
 return {id:randomUUID(),started:Date.now()}
}
function marker(id){
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id||''))throw Error('请从工作台重新复制指令。')
 return Access.ensure(path.join(base(),'beedesk-workbuddy-'+id+'.json'))
}
function progress(id,hit){
 try{
  const file=marker(id),st=fs.lstatSync(file)
  if(!st.isFile()||st.nlink!==1||(!runtime.win&&st.uid!==process.getuid())||st.size>512||st.mtimeMs>Date.now()+1000||Date.now()-st.mtimeMs>life)return 0
  const data=JSON.parse(fs.readFileSync(file,'utf8'))
  if(!hit||data.id!==id||data.component!==fingerprint(hit))return 0
  return data.stage===2?2:data.stage===1?1:0
 }catch{return 0}
}
function fingerprint(hit){
 return require('node:crypto').createHash('sha256').update(JSON.stringify([hit.bin,hit.version,hit.lite])).digest('hex')
}
function portable(p){
 if(!path.isAbsolute(p)||/[\r\n\x00]/.test(p)||Privacy.blockedPath(p))throw Error('请检查工作台安装位置。')
 const home=os.homedir()+'/'
 return p.startsWith(home)?'"$HOME"/'+quote(p.slice(home.length)):quote(p)
}
function setup({testing=false,reset=false}={}){
 if(testing)return {found:false,testing:true,stage:0,commands:[],verified:null}
 const hit=discover()
 if(!pairing||reset||Date.now()-pairing.started>life)pairing=ticket()
 const {id,started}=pairing
 const stage=progress(id,hit)
 const prefix=runtime.win?'':'/usr/bin/env -i HOME="$HOME" TMPDIR='+portable(runtime.profile())+' PATH="/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin" LANG=zh_CN.UTF-8 ELECTRON_RUN_AS_NODE=1 '+portable(process.execPath)+' '+portable(__filename)+' '
 const first=hit?'prepare':'install'
 const limits='只执行下面这一条本机指令一次，不修改其他配置，不读取或输出任何登录凭据。若被拒绝或失败就停下，只告诉我原因，不要换方案或重试。'
 const prepare='请为得悟工作台检查 WorkBuddy 连接组件。'+(hit?'无需安装或联网。':'若需安装，先请我确认从 registry.npmjs.org 安装 @tencent-ai/codebuddy-code@2.191.1 到工作台专用目录。')+limits+'成功后回复「连接组件已就绪，请回工作台复制第二段」。'
 const login='请为得悟工作台连接当前 WorkBuddy 账号，仅通过腾讯官方组件建立空会话。如需登录，让我在官方页面自行完成。不要发送生成请求。'+limits+'成功后回复「请回工作台点验证连接」。'
 const command=runtime.win?runtime.windowsHandoff(process.execPath,__filename):action=>prefix+action+' '+id+' '+started
 const detail=runtime.win?' 由你在本机使用 PowerShell 执行，保留单引号和空格。':''
 const commands=[prepare+detail+'\n\n'+command(first,id,started),login+detail+'\n\n'+command('connect',id,started)]
 return {found:!!hit,source:hit?.source||'',version:hit?.version||'',stage,testing:false,commands,issuedAt:started,verified:null}
}
function connect(hit,login,run=spawn){
 const dir=fs.mkdtempSync(path.join(temp(),'BeeDesk-Connect-'))
 const env={HOME:os.homedir(),TMPDIR:dir,LANG:'zh_CN.UTF-8',NO_COLOR:'1',ELECTRON_RUN_AS_NODE:'1',CODEBUDDY_DISABLE_COMPILE_CACHE:'1',
  PATH:'/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin',...envFor(hit.bin)}
 if(runtime.win)Object.assign(env,runtime.winEnv(dir))
 return new Promise((resolve,reject)=>{
  const c=run(process.execPath,[hit.bin,'--acp','--tools','','--strict-mcp-config','--setting-sources','project','--no-session-persistence'],{cwd:dir,env,stdio:['pipe','pipe','ignore'],shell:false,windowsHide:true})
  let done=false,seq=0,method='',canLogin=false
  const timer=setTimeout(()=>end('核验未在预期时间完成，请在腾讯客户端查看登录结果。'),login?180000:35000)
  function end(error,data){
   if(done)return
   done=true;clearTimeout(timer)
   c.stdin.end()
   if(c.exitCode==null)c.kill('SIGTERM')
   try{fs.rmdirSync(dir)}catch{}
   if(error)reject(Error(error));else resolve(data)
  }
  const failure=()=>end('无法与腾讯组件通信，请检查组件版本与网络。')
  c.once('error',failure);c.once('exit',failure);c.stdin.on('error',failure)
  const send=obj=>c.stdin.write(JSON.stringify({jsonrpc:'2.0',...obj})+'\n')
  function call(name,params){method=name;send({id:++seq,method:name,params})}
  createInterface({input:c.stdout}).on('line',line=>{
   if(done)return
   let msg
   try{msg=JSON.parse(line)}catch{return}
   if(!msg)return
   if(msg.method){
    if(msg.id!=null)send({id:msg.id,error:{code:-32601,message:'Not supported'}})
    return
   }
   if(msg.id!==seq||!seq)return
   if(msg.error){
    const needsAuth=(msg.error.code===-32000&&msg.error.data?.category==='auth'&&msg.error.data?.reason!=='writer_occupied')||/auth(?:entication)? (?:required|needed)|not (?:authenticated|logged in)|login (?:is )?required|unauthorized|未登录|请(?:先)?登录|需要登录|需要认证/i.test(String(msg.error.message))
    if(login&&canLogin&&method==='session/new'&&needsAuth){
     canLogin=false
     console.log('请在腾讯官方页面完成登录，然后回到工作台。')
     return call('authenticate',{methodId:'internal'})
    }
    return end(needsAuth?'腾讯会话未连接，请完成第二步。':'腾讯组件未能建立会话，请核对网络、组件版本及登录状态。')
   }
   if(method==='initialize'){
    canLogin=!!msg.result?.authMethods?.some?.(m=>m?.id==='internal')
    return call('session/new',{cwd:dir,mcpServers:[]})
   }
   if(method==='authenticate')return end(null,{authorized:true})
   if(method==='session/new'&&msg.result?.sessionId)return end(null,catalog(msg.result))
   failure()
  })
  call('initialize',{protocolVersion:1,clientCapabilities:{}})
 })
}
async function handoff(action,id,issued,open=connect){
 if(!['prepare','install','connect'].includes(action))throw Error('请从工作台重新复制指令。')
 const now=Date.now(),started=Number(issued)
 if(!Number.isSafeInteger(started)||started>now+1000||now-started>life)throw Error('指令已过期，请重新复制第一段。')
 const file=marker(id)
 let hit=discover()
 const stage=progress(id,hit)
 if(action==='connect'&&!stage)throw Error('未收到本次准备结果，请先完成第一步。')
 if(stage===2)return '这两步已完成，请回工作台点「验证连接」。'
 if(action==='install'&&!hit){
  const prefix=Access.ensure(privateBase(os.homedir()))
  const dir=temp(),cache=Access.ensure(path.join(dir,'npm-cache'))
  if(fs.existsSync(prefix))throw Error('工作台连接组件不完整，请先检查 WorkBuddy 客户端是否为最新版本。')
  // Windows npm.cmd is a shell script. Invoke only Node's npm-cli.js through node.exe.
  const tools=runtime.win?path.join(runtime.dirs().program,'nodejs'):''
  const bin=runtime.win?path.join(tools,'node.exe'):'npm'
  const args=runtime.win?[path.join(tools,'node_modules/npm/bin/npm-cli.js')]:[]
  if(runtime.win&&![bin,...args].every(p=>runtime.validWin(p)&&exists(p)&&fs.realpathSync.native(p).toLowerCase()===p.toLowerCase()))
   throw Error('未找到本机 Node.js 的 npm 组件。请使用包含连接组件的 WorkBuddy 版本。')
  const env=runtime.win?runtime.winEnv(dir):{HOME:os.homedir(),TMPDIR:dir,PATH:process.env.PATH}
  const config=runtime.win?['--userconfig='+path.join(cache,'empty-'+randomUUID()),'--globalconfig='+path.join(cache,'empty-'+randomUUID())]:['--userconfig=/dev/null','--globalconfig=/dev/null']
  const result=spawnSync(bin,[...args,'install','--prefix',prefix,...config,'--registry=https://registry.npmjs.org','--ignore-scripts','--no-fund','--no-audit','--no-save','--no-package-lock',pkg+'@2.191.1'],{cwd:dir,env:{...env,npm_config_cache:cache,LANG:'zh_CN.UTF-8'},stdio:'ignore',shell:false,windowsHide:true,timeout:120000})
  if(result.status!==0)throw Error('未能准备连接组件，请确认官方 WorkBuddy 客户端可用后再试。')
  hit=discover()
 }
 if(!hit)throw Error('未检测到兼容组件，请回到工作台重新复制第一段。')
 const step=action==='connect'?2:1
 if(step===2){
  const result=await open(hit,true)
  if(!result?.authorized&&!Array.isArray(result?.models))throw Error('连接尚未完成，请核对 WorkBuddy 的反馈。')
 }
 temp()
 // Do not put account identifiers, session ids, model replies or third-party data on disk.
 Access.atomic(file,JSON.stringify({id,stage:step,component:fingerprint(hit)}))
 return step===1?'连接组件已就绪，请回工作台复制第二段。':'已完成账号连接步骤，请回工作台点「验证连接」。'
}
if(require.main===module){
 if(!runtime.win)process.umask(0o077)
 handoff(process.argv[2],process.argv[3],process.argv[4]).then(text=>console.log(text)).catch(err=>{
  console.error(err.code?'未能完成本机连接，请回工作台查看进度。':err.message)
  process.exitCode=1
 })
}
module.exports={find,discover,envFor,catalog,identifier,setup,connect,handoff}
