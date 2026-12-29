'use strict'
// Only the main process configures this. IPC cannot grant or remember a permission.
const fs=require('node:fs'),path=require('node:path'),Privacy=require('./privacy.js')
const runtime=require('./platform-runtime.cjs')
// A release has exactly one private data root, derived in the main process.
// Do not transport the developer's projects, usernames or grants to other machines.
const app=process.versions.electron&&process.env.ELECTRON_RUN_AS_NODE!=='1'?require('electron').app:null
const profile=app?path.join(app.getPath('appData'),runtime.leaf):runtime.profile()
const roots=Object.freeze([profile])
const invisible=/[\x00-\x08\x0b-\x1f\x7f-\x9f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/
const valid=p=>typeof p==='string'&&path.isAbsolute(p)&&(!runtime.win||runtime.validWin(p))&&!invisible.test(p)&&!p.includes('\n')&&!p.includes('\t')&&!p.split(/[\\/]/).includes('..')&&!Privacy.blockedPath(p)
function inside(file){
 try{
  if(!valid(file))return false
  const p=path.resolve(file)
  const root=roots.find(r=>p===r||p.startsWith(r+path.sep))
  if(!root)return false
  // Check each component, including dangling links. Only an absent tail may be created.
  let cursor=path.parse(p).root
  for(const part of p.slice(cursor.length).split(path.sep)){
   cursor=path.join(cursor,part)
   const st=fs.lstatSync(cursor,{throwIfNoEntry:false})
   if(!st)return cursor===root||cursor.startsWith(root+path.sep)
   if(st.isSymbolicLink())return false
   if(!st.isDirectory())return cursor===p&&cursor!==root&&st.isFile()&&st.nlink===1
   if(cursor===root&&fs.realpathSync(cursor)!==cursor)return false
  }
  return true
 }catch{return false}
}
function activeRoots(){
 return roots.filter(p=>{try{return inside(p)&&fs.lstatSync(p).isDirectory()}catch{return false}})
}
function ensure(file){
 if(!inside(file))throw Error('工作位置不在指定目录内，或目录含链接、敏感路径。已暂停写入。')
 return file
}
function atomic(file,contents){
 ensure(file)
 const next=file+'.'+require('node:crypto').randomUUID()+'.next'
 fs.writeFileSync(next,contents,{mode:0o600,flag:'wx',flush:true})
 ensure(file)
 fs.renameSync(next,file)
}
let config={},queue=Promise.resolve(),revision=0
function configure(opts){config={...opts};revision++}
function confirm(info={}){
 const {provider='工作台',kind,text,targets,valid:current}=info
 if(![provider,kind,text].every(x=>typeof x==='string'&&x.trim()&&!invisible.test(x)&&!Privacy.reason(x)))return Promise.resolve(false)
 if(/[\n\t]/.test(kind+provider)||!Array.isArray(targets)||!targets.length||targets.length>50)return Promise.resolve(false)
 const objects=[...new Set(targets)]
 for(const p of objects){
  if(typeof p!=='string'||!p.trim()||invisible.test(p)||/[\n\t]/.test(p)||Privacy.blockedPath(p))return Promise.resolve(false)
  if(/^https?:/i.test(p)){try{Privacy.assertURL(p);const u=new URL(p);if(u.username||u.password)return Promise.resolve(false)}catch{return Promise.resolve(false)}}
 }
 const detail='本次对象\n'+objects.map(p=>'• '+p).join('\n')+'\n\n操作范围\n'+text+'\n\n只授权这一次，取消后不会自动改用其他渠道。'
 const message=provider+' · '+kind
 if(message.length+detail.length>4400)return Promise.resolve(false)
 const options={type:'question',title:'得悟工作台 · 单次授权',message,detail,buttons:['取消','仅允许本次'],cancelId:0,defaultId:0,noLink:true}
 const ticket=revision
 const alive=()=>ticket===revision&&(!current||current())
 const ask=async()=>{
  if(!alive()||config.testing)return false
  const win=config.getWindow?.()
  if(!config.ask&&(!win||win.isDestroyed()))return false
  const reply=await (config.ask?config.ask(options):require('electron').dialog.showMessageBox(win,options))
  return reply?.response===1&&alive()&&(!win||!win.isDestroyed())
 }
 const result=queue.then(ask).catch(()=>false)
 queue=result.then(()=>{})
 return result
}
module.exports=Object.freeze({roots,activeRoots,inside,ensure,atomic,configure,confirm})
