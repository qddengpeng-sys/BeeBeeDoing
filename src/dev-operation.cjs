'use strict'
// A development request is a description, never source to run. The provider
// receives its one-use decision only after the caller checks targets again.
const fs=require('node:fs')
const Privacy=require('./privacy.js')
const runtime=require('./platform-runtime.cjs')
const component='[\\p{L}\\p{N}_.-]+'
const pathName=new RegExp('^(?:\\./)?'+component+'(?:/'+component+')*$','u')
function rel(s){
 return typeof s==='string'&&s.length<=380&&pathName.test(s)&&!s.startsWith('-')&&
  !s.split('/').some(p=>p==='..'||p.startsWith('-'))&&!Privacy.blockedPath(s)&&
  (!runtime.win||runtime.validWin(s,true))
}
const apiName=/^(build|test|check|lint|typecheck|type-check|compile|verify)(?::[A-Za-z0-9_-]+)?$/
const explanation='本次将运行项目代码和依赖项，可能改写或删除文件、生成缓存或联网。无法逐项检查脚本内部行为。请核对后仅允许可信代码，其他操作仍需单独确认。'
const reject=notice=>{throw Object.assign(Error(),{notice})}
const oneShot='只支持一次性构建或测试。请先使用项目已有的 build、test 或 check 脚本，交付预览文件。'
function parse(command){
 if(typeof command!=='string'||command.length>1000||!command.trim()||
    /[\x00-\x1f\x7f"'\\$<>|!#;@~\x60(){}?*%=]/.test(command)||Privacy.reason(command))return
 const parts=command.trim().split(/ *&& */)
 if(parts.length>12||parts.some(v=>!v||v.includes('&')))return
 let cwd='',group=[]
 if(parts[0].startsWith('cd ')){
  if(runtime.win||parts.length===1)return
  cwd=parts.shift().slice(3).trim()
  if(!rel(cwd))return
 }
 const info=(role,files,effect,script='',name='')=>({role,cwd,files:files.map(f=>cwd?cwd+'/'+f:f),effect,script,name})
 if(parts.every(part=>/^node +--check +\S+$/.test(part))){
  group=parts.map(p=>p.split(/ +/).at(-1))
  if(group.every(v=>rel(v)&&/\.[cm]?js$/i.test(v)))return info('read',group,'检查列出的 JavaScript 文件语法，不运行项目代码。')
  return
 }
 if(parts.length!==1)return
 const [program,...args]=parts[0].split(/ +/)
 if(['npm','pnpm','yarn'].includes(program)){
  if(runtime.win)return // never grant a .cmd, .bat or PowerShell shim as an executable
  const [task,...extra]=args[0]==='run'?args.slice(1):args
  if(!apiName.test(task)||extra.length||program==='npm'&&args[0]!=='run'&&task!=='test')return
  return info('script',['package.json'],explanation,true,task)
 }
 if(program==='node'&&args[0]==='--test'&&args.length>1&&args.slice(1).every(v=>rel(v)&&/\.[cm]?js$/i.test(v)))
  return info('script',args.slice(1),explanation,true)
 if(['python','python3'].includes(program)&&args[0]==='-m'&&['pytest','unittest'].includes(args[1])&&args.length>2&&
    args.slice(2).every(v=>rel(v)&&/\.py$/i.test(v)))return info('script',args.slice(2),explanation,true)
 if(args.length===1&&rel(args[0])&&((program==='node'&&/\.[cm]?js$/i.test(args[0]))||(['python','python3'].includes(program)&&/\.py$/i.test(args[0]))))
  return info('script',args,explanation,true)
}
// Read a small manifest only after its ordinary file identity is pinned.
// Include pre/post lifecycle commands so a user can decline the whole operation.
function describe(task,file){
 if(!task.name)return task.effect
 const st=fs.lstatSync(file)
 if(!st.isFile()||st.nlink!==1||!st.size||st.size>256*1024||fs.realpathSync(file)!==file)reject('无法核实项目脚本文件。')
 const raw=fs.readFileSync(file,'utf8')
 Privacy.assert(raw)
 let scripts
 try{scripts=JSON.parse(raw).scripts}catch{}
 if(!scripts||typeof scripts!=='object'||!Object.hasOwn(scripts,task.name))reject('没有找到该脚本，请先检查当前项目的 package.json。')
 const descriptions=[]
 for(const name of ['pre'+task.name,task.name,'post'+task.name]){
  if(!Object.hasOwn(scripts,name))continue
  const value=scripts[name]
  if(typeof value!=='string'||!value.trim()||value.length>440||/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value))reject(oneShot)
  Privacy.assert(value)
  const words=value.trim().split(/\s+/)
  if(Privacy.blockedPath(value)||words.some(word=>Privacy.blockedPath(word)||word.split('/').includes('..')||word.startsWith('/'))||
     /(?:https?:|[;&|<>\x60$"'\\~()%]|(?:^|\s)(?:curl|wget|ssh|scp|rsync|rm|del|mv|sudo|npx|kill|powershell|cmd)(?:\s|$)|\b(?:npm|yarn|pnpm)\s+(?:install|i|add|publish|exec|start|dev)\b|--(?:watch|host|serve)\b)/i.test(value))
   reject('项目脚本包含需要单独核实的操作。请拆分网络、覆盖或常驻操作后再申请。')
  descriptions.push(name+' → '+value)
 }
 return [task.effect,'包含的脚本',...descriptions].join('\n')
}
const instruction='开发任务请优先完成独立可检查的前端页面、后端或测试文件。可以用 node --check 检查一份或多份 JS 文件，用 && 串联纯语法检查。运行项目代码、node --test 文件、python -m pytest 文件或 npm run build 等脚本时，先确认现有脚本和依赖，每次单独申请，不启动常驻服务。未安装工具时仍可交付源码并指出未验证的步骤。执行被拒后，不重复该操作，不自行绕过限制，继续可独立完成的工作。'
module.exports={parse,describe,instruction}
