'use strict'
// Freeze a copy in the local conversation. Only ordinary project files that pass
// content checks qualify. No fetched resources or hidden folders are included.
const fs=require('node:fs/promises'),path=require('node:path')
const {randomUUID}=require('node:crypto')
const {inspect}=require('./privacy-files.cjs')
const vault=/^案例快照-[\da-f-]{36}\//i
async function freeze(root,entries,{ensure,check,relative,saveNew,siteFor,snapshot,resource}){
 if(!Array.isArray(entries)||entries.length>2000)throw Error('请分批归档。')
 const wanted=new Map(),pages=new Set()
 const saved=new Map(),notices=new Set()
 const batch='案例快照-'+randomUUID()
 const base=path.join(root,batch)
 const warn=()=>notices.add('部分配图或资源待核对。')
 for(const entry of entries){
  const rel=relative(entry.rel)
  if(vault.test(rel)||!Number.isSafeInteger(entry.size)||entry.size<0||!Number.isFinite(entry.mtime))throw Error('请在当前对话重新选定交付文件。')
  wanted.set(rel,entry)
 }
 const primary=new Set(wanted.keys())
 for(const rel of primary){
  if(!/\.html?$/i.test(rel)||pages.has(rel))continue
  ensure()
  try{
   const site=await siteFor(root,rel),sub=path.posix.dirname(rel)
   const report=await snapshot(site,resource)
   if(report.errors.length||report.notes?.length)warn()
   for(const key of report.files.keys()){
    const name=relative(path.posix.join(sub,key))
    if(vault.test(name)){warn();continue}
    if(/\.html?$/i.test(name))pages.add(name)
    if(wanted.size<2000&&!wanted.has(name))wanted.set(name,null)
    else if(!wanted.has(name))warn()
   }
  }catch{warn()}
 }
 let bytes=0,created=false
 for(const [rel,source] of wanted){
  ensure()
  try{
   const item=await check(root,rel)
   if(source&&(source.size!==item.s.size||source.mtime!==item.s.mtimeMs))throw Error()
   if(bytes+item.s.size>512*1024*1024||!(await inspect(item.file,{purpose:'send'})).ok)throw Error()
   ensure()
   if(await fs.realpath(root)!==root)throw Error()
   if(!created){await fs.mkdir(base,{mode:0o700});created=true}
   const dest=path.join(base,rel)
   let parent=base
   for(const segment of rel.split('/').slice(0,-1)){
    if(await fs.realpath(parent)!==parent)throw Error()
    parent=path.join(parent,segment)
    try{await fs.mkdir(parent,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
   }
   if(await fs.realpath(parent)!==parent)throw Error()
   ensure()
   await saveNew(item,dest)
   bytes+=item.s.size
   if(primary.has(rel))saved.set(rel,{source:rel,rel:batch+'/'+rel})
  }catch{if(!primary.has(rel))warn()}
 }
 ensure()
 return {snapshots:[...saved.values()],notes:[...notices]}
}
module.exports={freeze}
