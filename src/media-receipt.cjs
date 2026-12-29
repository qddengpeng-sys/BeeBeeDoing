'use strict'
// Index only image IDs already verified and saved by the main process.
const fs=require('node:fs/promises')
const path=require('node:path')
const {createHash}=require('node:crypto')
function file(root,job){
 const valid=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,90}$/.test(id)
 if(!valid(job?.chat)||!valid(job?.run))throw Error('无法核实本轮任务。')
 const key=createHash('sha256').update(JSON.stringify([job.chat,job.run])).digest('hex')
 return path.join(root,'.output-'+key+'.json')
}
async function record(root,job,items){
 const ids=items.filter(x=>x.id&&x.image&&!x.localOnly&&!x.error).map(x=>x.id)
 if(ids.length&&ids.length<=10&&await fs.realpath(root)===root)
  await fs.writeFile(file(root,job),JSON.stringify(ids),{flag:'wx',mode:0o600})
}
async function recover(root,job,fetchItem){
 const receipt=file(root,job)
 const stat=await fs.lstat(receipt).catch(()=>null)
 if(!stat)return []
 if(!stat.isFile()||stat.nlink!==1||stat.size>1000||await fs.realpath(receipt)!==receipt)throw Error('本机回执不可用。')
 const ids=JSON.parse(await fs.readFile(receipt,'utf8'))
 if(!Array.isArray(ids)||ids.length>10||ids.some(id=>typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id)))throw Error('本机回执不正确。')
 const found=[]
 for(const id of ids){
  const m=await fetchItem(id)
  if(m?.image&&m.id===id&&!m.error&&!m.localOnly)found.push({
   id,name:m.name,thumb:m.thumb,ext:m.ext,size:m.size,scope:'本机找回',image:true
  })
 }
 return found
}
module.exports={record,recover}
