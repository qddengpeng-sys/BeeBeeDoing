'use strict'
// The caller passes a native directory picker result to link(). Once bound,
// the renderer can request only opaque IDs, never a source path or cursor.
// No timers, persistent directory handles, content reads or writes to sources.
const fs=require('node:fs/promises')
const path=require('node:path')
const os=require('node:os')
const {randomUUID}=require('node:crypto')
const {eligible,rootScope,blocked}=require('./discovery.cjs')

const iwork=/\.(?:key|numbers|pages)$/i
const idPattern=/^[0-9a-f-]{36}$/
const mark=s=>[s.dev,s.ino,s.birthtimeMs].join(':')
const clean=s=>typeof s==='string'?s.trim().slice(0,160):''
function metadata(m={}){
 const tags=Array.isArray(m?.tags)?m.tags:clean(m?.tags).split(/[\s,，、;；#]+/)
 return {category:['素材','知识','案例','灵感'].includes(m?.category)?m.category:'',
         projectId:clean(m?.projectId),client:clean(m?.client),
         tags:[...new Set(tags.map(clean).filter(Boolean))].slice(0,30)}
}
function safeName(name){
 // The old privacy expression recognizes "key" as a possible secret. Check
 // the basename of a Keynote file separately. No file body is read here.
 return !!name&&!name.startsWith('.')&&!/[\0-\x1f/\u202a-\u202e\u2066-\u2069]/.test(name)&&
        !blocked.test(name)&&eligible(name.replace(/\.key$/i,''))
}
function allowed(dir,storage){
 if(typeof dir!=='string'||!path.isAbsolute(dir)||path.resolve(dir)!==dir||
    dir===os.homedir()||rootScope(dir,storage)||rootScope(storage,dir))return false
 if(/^\/(?:$|Users(?:\/[^/]+)?$|Volumes(?:\/[^/]+)?$|Network$|(?:usr|bin|sbin|dev|opt|etc|var|cores|System|Library|Applications|tmp)(?:\/|$))/i.test(dir))return false
 // macOS temporary folders are under /private. Only ignore that specific
 // system prefix. Never bypass filtering within the user's folder.
 let relative=dir.slice(path.parse(dir).root.length)
 if(!relative||process.platform==='win32'&&(!require('./platform-runtime.cjs').validWin(dir)||/^(?:Users(?:\\[^\\]+)?$|(?:Windows|Program Files(?: \(x86\))?|ProgramData)(?:\\|$))/i.test(relative)))return false
 if(/^\/private(?:\/|$)/i.test(dir)){
  const prefix=dir.match(/^\/private\/(?:tmp|var\/folders\/[\w-]+\/[\w-]+\/T)\/(.+)$/)
  if(!prefix)return false
  relative=prefix[1]
 }
 return relative.split(/[\\/]/).every(part=>safeName(part)&&!iwork.test(part))
}
async function statFolder(dir){
 const s=await fs.lstat(dir)
 if(!s.isDirectory()||s.isSymbolicLink()||await fs.realpath(dir)!==dir)throw Error('invalid folder')
 return s
}
function visible(row,online){
 return {id:row.id,name:path.basename(row.dir),path:row.dir,meta:metadata(row.meta),online,more:!!row.stack?.length}
}
async function checkRoot(row,storage){
 if(!allowed(row.dir,storage))return null
 try{
  const s=await statFolder(row.dir)
  if(mark(s)===row.mark)return s
 }catch{}
 return null
}
function resume(row){
 if(Array.isArray(row.stack)&&row.stack.length>0&&row.stack.length<=32&&row.stack.every((f,i)=>
    f&&Number.isSafeInteger(f.pos)&&f.pos>=0&&typeof f.mark==='string'&&
    (i===0?f.name===''&&f.mark===row.mark:typeof f.name==='string'&&safeName(f.name)&&!iwork.test(f.name))
 ))return row.stack
 return [{name:'',mark:row.mark,pos:0}]
}
const offline='目录离线、已移动或已替换。请检查磁盘和权限，必要时重新关联。'
const failed=(error,meta)=>({items:[],more:false,skipped:0,error,meta})

// Keep a bounded depth-first cursor. The last frame corresponds to the
// current directory. Reopening and seeking avoids preventing disk eject.
async function walk(row,base){
 const stack=resume(row),items=[],seen=new Set(),deadline=Date.now()+1000
 let skipped=0,steps=0
 const active=()=>steps<220&&items.length<40&&Date.now()<deadline
 while(stack.length&&active()){
  const frame=stack.at(-1),dir=path.join(row.dir,...stack.map(f=>f.name))
  steps++
  try{
   const s=await statFolder(dir)
   if(s.dev!==base.dev||mark(s)!==frame.mark)throw Error('directory replaced')
   if(frame.mtime!==s.mtimeMs){frame.mtime=s.mtimeMs;frame.pos=0}
   const folder=await fs.opendir(dir,{bufferSize:128})
   let index=0,finished=true
   for await(const f of folder){
    if(index++<frame.pos)continue
    // Make at least one step after seeking a very large directory.
    if(!active()&&steps>1){finished=false;break}
    frame.pos=index;steps++
    if(!safeName(f.name)||f.isSymbolicLink()||(!f.isFile()&&!f.isDirectory())){skipped++;continue}
    const full=path.join(dir,f.name)
    try{
     const st=await fs.lstat(full)
     if(st.isSymbolicLink()||st.dev!==base.dev||await fs.realpath(full)!==full){skipped++;continue}
     const bundle=st.isDirectory()&&iwork.test(f.name)
     if(st.isDirectory()&&!bundle){
      if(stack.length>=32){skipped++;continue}
      stack.push({name:f.name,pos:0,mark:mark(st),mtime:st.mtimeMs})
      finished=false;break
     }
     if((!st.isFile()&&!bundle)||seen.has(mark(st))){skipped++;continue}
     seen.add(mark(st))
     items.push({full,size:st.size,mtime:st.mtimeMs,dev:st.dev,ino:st.ino,birth:st.birthtimeMs,...(bundle?{package:true}:{})})
    }catch{skipped++}
   }
   if(finished)stack.pop()
  }catch{
   if(stack.length===1)return failed(offline,row.meta)
   stack.pop();skipped++
  }
 }
 row.stack=stack
 return {items,more:!!stack.length,skipped,meta:metadata(row.meta)}
}
function create(root){
 const storage=path.resolve(root),file=path.join(storage,'linked-folders.json')
 let queue=Promise.resolve()
 // Serialize edits so an in-flight scan cannot resurrect an unlinked source.
 function run(fn){
  const work=queue.then(async()=>{
   let entries=[]
   try{
    const stat=await fs.lstat(file)
    if(!stat.isFile()||stat.size>8*1024*1024)throw Error('invalid folder registry')
    const parsed=JSON.parse(await fs.readFile(file,'utf8'))
    if(parsed.version!==1||!Array.isArray(parsed.sources)||!parsed.sources.every(s=>s&&idPattern.test(s.id)&&typeof s.dir==='string'&&typeof s.mark==='string'))throw Error('invalid folder registry')
    entries=parsed.sources
   }catch(e){
    if(e.code!=='ENOENT')throw Error('无法读取已关联目录，关联设置未更改。')
   }
   return fn(entries)
  })
  queue=work.catch(()=>{})
  return work
 }
 async function save(sources){
  const access=require('./access.cjs')
  access.ensure(file)
  await fs.mkdir(storage,{recursive:true,mode:0o700})
  const tmp=path.join(storage,randomUUID()+'.tmp')
  const data=JSON.stringify({version:1,sources})
  if(Buffer.byteLength(data)>8*1024*1024)throw Error('关联目录记录过大。')
  await fs.writeFile(tmp,data,{mode:0o600,flag:'wx'})
  await fs.rename(tmp,access.ensure(file))
 }
 function link(dir,meta){
  return run(async sources=>{
   if(!allowed(dir,storage))return {error:'请选择具体的普通资料目录，跳过系统、私密、程序包和磁盘根目录。'}
   let s
   try{s=await statFolder(dir);await fs.access(dir,fs.constants.R_OK|fs.constants.X_OK)}catch{return {error:offline}}
   let row=sources.find(r=>r.dir===dir)
   if(!row){row={id:randomUUID(),dir};sources.push(row)}
   Object.assign(row,{mark:mark(s),meta:metadata(meta),stack:[]})
   await save(sources)
   return visible(row,true)
  })
 }
 function list(){
  return run(async sources=>{
   const rows=[]
   for(const row of sources)rows.push(visible(row,!!await checkRoot(row,storage)))
   return rows
  })
 }
 function unlink(id){
  return run(async sources=>{
   const keep=sources.filter(r=>r.id!==id)
   if(keep.length===sources.length)return {error:'该目录尚未关联。'}
   await save(keep)
   return {ok:true}
  })
 }
 function scan(id){
  return run(async sources=>{
   const row=sources.find(r=>r.id===id)
   if(!row)return failed('该目录尚未关联。')
   const base=await checkRoot(row,storage)
   if(!base)return failed(offline,row.meta)
   const pending=!!row.stack?.length
   const result=await walk(row,base)
   if(result.error)return result
   if(!await checkRoot(row,storage))return failed(offline,row.meta)
   if(pending||result.more)await save(sources)
   return result
  })
 }
 return {link,list,unlink,scan}
}
module.exports={create}
