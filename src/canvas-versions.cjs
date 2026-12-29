'use strict'
// Independent named copies only. No access to the canvas's settings, account,
// prompts cache, credential stores, browser profile or generation logs.
const fs=require('node:fs/promises'),path=require('node:path')
const {randomUUID,createHash}=require('node:crypto')
const privacy=require('./privacy.js'),checks=require('./privacy-files.cjs')
const MB=1024*1024,uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const idKey=s=>typeof s==='string'&&/^[a-z0-9_:-]{1,160}$/i.test(s)
const formats={png:'png',jpeg:'jpg',webp:'webp',gif:'gif',avif:'avif'}
function projectCopy(input){
 if(!input||!Array.isArray(input.nodes)||!Array.isArray(input.connections)||!idKey(input.id))throw Error('请等画布保存后再试。')
 const selected={}
 for(const key of ['id','title','nodes','connections','createdAt','updatedAt','viewport','backgroundMode','showImageInfo','designBrief','chatSessions','activeChatId','groups','layers','version','tags','description'])
  if(Object.hasOwn(input,key))selected[key]=input[key]
 const json=JSON.stringify(selected,(key,value)=>{
  if(/^(?:__proto__|prototype|constructor|authorization|cookie|.*(?:apiKey|password|secret|accessToken|refreshToken|credential)|aiConfig|channelConfig|webdav|headers)$/i.test(key))return undefined
  if(typeof value==='string'){
   if(/^(?:blob:|data:|file:|javascript:)/i.test(value))return ''
   if(/^https?:/i.test(value))try{privacy.assertURL(value)}catch{return ''}
  }
  return value
 })
 if(Buffer.byteLength(json)>10*MB)throw Error('画布结构超过 10 MB，请分图保存。')
 return privacy.clean(JSON.parse(json))
}
const hash=b=>createHash('sha256').update(b).digest('hex')
async function run(profile,x,ensure,current){
 if(!current())throw Error('画布已切换')
 const root=ensure(path.join(profile,'画布版本'))
 const target=(...dirs)=>ensure(path.join(root,...dirs))
 async function read(file,limit){
  const st=await fs.lstat(file)
  if(!st.isFile()||st.nlink!==1||st.size>limit||await fs.realpath(file)!==file)throw Error('快照文件异常')
  return fs.readFile(file)
 }
 await fs.mkdir(root,{mode:0o700,recursive:true})
 if(x.action==='list'){
  const result=[]
  for(const id of await fs.readdir(root)){
   if(!uuid.test(id))continue
   try{
    const info=JSON.parse(await read(target(id,'canvas.json'),12*MB))
    if(info.version===1)result.push({id,title:privacy.redact(String(info.project.title||'未命名画布')).slice(0,85),time:info.time,missing:info.missing||0})
   }catch{}
  }
  return result.sort((a,b)=>b.time-a.time)
 }
 if(x.action==='save'){
  const project=projectCopy(x.project)
  if(!Array.isArray(x.images)||x.images.length>200)throw Error('单次最多暂存 200 张图片')
  const id=randomUUID(),images=[]
  let total=0,missing=Number(x.missing)||0
  await fs.mkdir(target(id),{mode:0o700})
  for(const item of x.images){
   if(!current())throw Error('画布已切换')
   const type=String(item.type).replace(/^image\//,'')
   if(!Object.hasOwn(formats,type)||!idKey(item.key)||privacy.reason(item.key)){missing++;continue}
   const buf=Buffer.from(item.buffer)
   if((total+=buf.length)>160*MB)throw Error('超过 160 MB，未完成快照')
   try{await checks.guardImage(buf)}catch{missing++;continue}
   const name=hash(buf)+'.'+formats[type]
   if(!images.some(v=>v.name===name))await fs.writeFile(target(id,name),buf,{flag:'wx',mode:0o600})
   images.push({key:item.key,name,type:'image/'+type})
  }
  if(!current())throw Error('画布已切换')
  const data={version:1,time:Date.now(),project,images,missing}
  privacy.assertData(data)
  await fs.writeFile(target(id,'canvas.json'),JSON.stringify(data),{flag:'wx',mode:0o600})
  return {id,count:images.length,missing}
 }
 if(x.action==='read'&&uuid.test(x.id)){
  const info=JSON.parse(await read(target(x.id,'canvas.json'),12*MB))
  if(info.version!==1||!Array.isArray(info.images)||info.images.length>200)throw Error('快照版本不匹配')
  const images=[]
  let total=0,missing=Number(info.missing)||0
  for(const it of info.images){
   if(!idKey(it.key)||!/^image\/(png|jpeg|webp|gif|avif)$/.test(it.type)||!/^[a-f0-9]{64}\.(png|jpg|webp|gif|avif)$/.test(it.name))throw Error('图片记录无效')
   try{
    const buffer=await read(target(x.id,it.name),40*MB)
    if((total+=buffer.length)>160*MB||!it.name.startsWith(hash(buffer)+'.'))throw Error()
    await checks.guardImage(buffer)
    images.push({key:it.key,type:it.type,buffer})
   }catch{missing++}
  }
  if(!current())throw Error('画布已切换')
  return {project:projectCopy(info.project),images,missing}
 }
 throw Error('请选择画布版本')
}
module.exports={run,projectCopy}
