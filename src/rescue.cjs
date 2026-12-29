'use strict'
// Caller has verified the workspace, filtered sensitive data and obtained a new path.
// Large backups also get importable conversation volumes. Never replace a user file.
const fs=require('node:fs'),path=require('node:path')
function exportIndex(db,dest,limit=192*1024*1024){
 const json=JSON.stringify(db),write=(p,s)=>fs.writeFileSync(p,s,{flag:'wx',mode:0o600,flush:true})
 if(path.extname(dest).toLowerCase()!=='.json')throw Error('请使用 .json 扩展名')
 write(dest,json)
 if(Buffer.byteLength(json)<=limit)return true
 const dir=dest+'.分卷'
 fs.mkdirSync(dir,{mode:0o700})
 let n=0,rows=[],bytes=0
 function flush(){
  if(!rows.length)return
  write(path.join(dir,'对话-'+(++n)+'.json'),JSON.stringify({format:'bee-chats-1',chats:rows}))
  rows=[];bytes=0
 }
 for(const chat of db.chats){
  const count=Buffer.byteLength(JSON.stringify(chat))+1
  if(bytes+count>limit/2)flush()
  if(count<limit-256){rows.push(chat);bytes+=count;continue}
  flush()
  const {messages,...head}=chat
  for(let i=0;i<messages.length;i+=50){
   const part={...head,id:require('node:crypto').randomUUID(),title:head.title+' · '+(i/50+1),messages:messages.slice(i,i+50)}
   rows.push(part);flush()
  }
 }
 flush()
 write(path.join(dir,'工作区索引.json'),JSON.stringify({...db,chats:[],runs:[]}))
 return '已备份原始索引，另存 '+n+' 个对话分卷，可在还原中逐批追加。'
}
module.exports={exportIndex}
