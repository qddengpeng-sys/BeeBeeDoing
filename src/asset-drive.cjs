'use strict'
// Live view of the studio's material directory. No renderer supplied paths,
// no persistent grants or thumbnail writes until "收录此文件" is pressed.
const fs=require('node:fs/promises')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const {eligible,formats,ext,useThumbnail,rootScope}=require('./discovery.cjs')
const materialRoot=path.join(require('node:os').homedir(),'Pictures','素材')
const sorter=new Intl.Collator('zh-Hans-CN',{numeric:true,sensitivity:'base'})
const searchOrder=require('./search-order.js')
const pageSize=36

const readable=p=>eligible(p)&&!/[\u202a-\u202e\u2066-\u2069]/.test(p)
const safeFile=p=>formats.has(ext(p))&&!/\.(?:plugin|jsx|zxp|atn|webloc|url)$/i.test(p)
const descriptor=(full,s)=>({full,dev:s.dev,ino:s.ino,birth:s.birthtimeMs,mtime:s.mtimeMs,size:s.size})
const identity=(r,s)=>r.dev===s.dev&&r.ino===s.ino&&r.birth===s.birthtimeMs
function createDrive(root=materialRoot){
 const entries=new Map(),byPath=new Map()
 let cache,search,browsing=false
 function register(full,stat,isDirectory){
   const prev=entries.get(byPath.get(full))
   if(prev&&prev.isDirectory===isDirectory&&identity(prev,stat)){
     entries.delete(prev.key);entries.set(prev.key,prev)
     if(!isDirectory){prev.size=stat.size;prev.mtime=stat.mtimeMs}
     return prev
   }
   if(entries.size>=1200){
     const first=entries.values().next().value
     if(byPath.get(first.full)===first.key)byPath.delete(first.full)
     entries.delete(first.key)
   }
   const ref={key:'disk:'+randomUUID(),isDirectory,...descriptor(full,stat)}
   entries.set(ref.key,ref);byPath.set(full,ref.key)
   return ref
 }
 async function inspect(full,isDirectory,device){
   if(!rootScope(full,root)||!readable(full)||path.resolve(full)!==full||(!isDirectory&&!safeFile(full)))throw Error('范围外')
   const s=await fs.lstat(full)
   if((device!==undefined&&device!==s.dev)||(isDirectory?!s.isDirectory():!s.isFile())||await fs.realpath(full)!==full)throw Error('目录或文件已变更')
   return s
 }
 async function resolve(key,isDirectory){
   const top=await inspect(root,true)
   if(isDirectory&&key==='')return register(root,top,true)
   const ref=entries.get(key)
   if(!ref||ref.isDirectory!==isDirectory)throw Error('无效的资源')
   const s=await inspect(ref.full,isDirectory,top.dev)
   if(!identity(ref,s))throw Error('请刷新目录')
   return ref
 }
 async function crumbs(dir){
   const trail=[{name:path.basename(root),key:''}]
   let full=root
   for(const name of path.relative(root,dir.full).split(path.sep).filter(Boolean)){
     full=path.join(full,name)
     const ref=register(full,await inspect(full,true,dir.dev),true)
     trail.push({name,key:ref.key})
   }
   return trail
 }
 const accepted=d=>readable(d.name)&&!d.isSymbolicLink()&&(d.isDirectory()||d.isFile()&&safeFile(d.name))
 // Keep the owner's A-Z sections together, followed by unprefixed folders.
 const group=name=>/^[A-Z][-_]/.test(name)?0:1
 function order(a,b){return Number(b.dir)-Number(a.dir)||group(a.name)-group(b.name)||sorter.compare(a.name,b.name)}
 // Name and type need no metadata pass. Size and modification time need the
 // metadata of all matching rows; only fetch it on request, in bounded batches.
 function ranked(full,name,dir,rank){
   const score=rank(name,path.relative(root,path.dirname(full)))
   return score<0?null:{name,dir,full,rank:score,ext:dir?'':ext(name).toUpperCase()}
 }
 async function metadata(rows,device){
   const pending=rows.filter(a=>!a.stat&&!a.missing).sort((a,b)=>a.rank-b.rank)
   const deadline=Date.now()+800
   for(let i=0;i<Math.min(320,pending.length)&&Date.now()<deadline;i+=4){
     await Promise.all(pending.slice(i,i+4).map(async a=>{
       try{
         const stat=await inspect(a.full,a.dir,device)
         a.stat=true
         a.mtime=stat.mtimeMs
         a.size=a.dir?null:stat.size
       }catch{a.missing=true}
     }))
   }
 }
 // Only list the selected directory. Subdirectory traversal remains explicit.
 async function listing(dir,refresh){
   const stat=await inspect(dir.full,true,dir.dev)
   if(!refresh&&cache?.key===dir.key&&cache.mtime===stat.mtimeMs&&(cache.incomplete||Date.now()-cache.when<30000))return cache.rows
   const raw=await fs.readdir(dir.full,{withFileTypes:true})
   const rows=raw.filter(accepted).map(d=>({name:d.name,dir:d.isDirectory(),full:path.join(dir.full,d.name)})).sort(order)
   cache={key:dir.key,mtime:stat.mtimeMs,rows,when:Date.now()}
   return rows
 }
 // A search below the open folder is explicit and resumable. No background sweep.
 async function searchBatch(dir,terms,format,more,rank){
   const id=JSON.stringify([dir.key,terms,format])
   if(!search||search.id!==id||more==='restart')search={id,queue:[{full:dir.full,offset:0}],rows:[],seen:0,skipped:0}
   if(more!=='next'&&search.seen)return search
   const hits=search.rows.length,until=Date.now()+850
   let steps=1000,folders=16
   while(search.queue.length&&steps>0&&folders-->0&&Date.now()<until&&search.rows.length<hits+120){
     const row=search.queue[0]
     try{
       await inspect(row.full,true,dir.dev)
       const handle=await fs.opendir(row.full,{bufferSize:64})
       let pos=0,ended=true
       for await(const d of handle){
         if(pos++<row.offset)continue
         if(steps--<=0||Date.now()>=until||search.rows.length>=hits+120){ended=false;break}
         row.offset=pos;search.seen++
         if(!accepted(d))continue
         const full=path.join(row.full,d.name),isDirectory=d.isDirectory()
         if(isDirectory){
           if(search.queue.length<4096)search.queue.push({full,offset:0})
           else search.skipped++
         }
         if(!format||!isDirectory&&formats.get(ext(full))===format){
           const item=ranked(full,d.name,isDirectory,rank)
           if(item)search.rows.push(item)
         }
       }
       if(ended)search.queue.shift()
     }catch(error){
       // A failed read of the starting folder is not a successful empty search.
       if(row.full===dir.full)throw error
       search.skipped++;search.queue.shift()
     }
   }
   return search
 }
 async function list(args={}){
   if(browsing)return {busy:true}
   browsing=true
   try{
     const folder=await resolve(args.folder??'',true)
     const trail=await crumbs(folder)
     const query=searchOrder.norm(args.q).slice(0,150)
     const rank=searchOrder.matcher(query)
     const format=typeof args.format==='string'?args.format:''
     const deep=args.deep&&query?await searchBatch(folder,query,format,args.more,rank):null
     const parent=path.relative(root,folder.full)
     let rows=deep?[...deep.rows]:(await listing(folder,args.refresh)).filter(a=>{
       if(format&&(a.dir||formats.get(ext(a.full))!==format))return false
       a.rank=rank(a.name,parent)
       a.ext=a.dir?'':ext(a.name).toUpperCase()
       return a.rank>=0
     })
     const sort=['date','size','type','name'].includes(args.sort)?args.sort:'group'
     const metric=sort==='date'||sort==='size'
     // Paging must not expand a partial metadata batch and silently reorder it.
     const memo=deep||cache
     const signature=JSON.stringify([query,format,rows.length])
     if(metric&&(memo.lastMetric!==signature||args.more==='metadata')){
       await metadata(rows,folder.dev)
       memo.lastMetric=signature
       memo.when=Date.now()
     }
     const incomplete=metric?rows.filter(a=>!a.stat&&!a.missing).length:0
     memo.incomplete=incomplete
     const skips=metric?rows.filter(a=>a.missing).length:0
     if(metric)rows=rows.filter(a=>a.stat)
     const cmp=sort==='group'?order:searchOrder.compare(sort,args.direction)
     rows.sort((a,b)=>a.rank-b.rank||cmp(a,b))
     const page=Math.min(Math.max(0,Math.floor((rows.length-1)/pageSize)),Math.max(0,Number(args.page)|0))
     const part=rows.slice(page*pageSize,(page+1)*pageSize)
     const items=[]
     // Small staggered chunks bound metadata I/O on external disks.
     for(let i=0;i<part.length;i+=4){
       const chunk=await Promise.all(part.slice(i,i+4).map(async a=>{
         try{
           const stat=await inspect(a.full,a.dir,folder.dev)
           const ref=register(a.full,stat,a.dir)
           const rel=path.relative(root,a.full).split(path.sep)
           const basic={name:a.name,key:ref.key,dir:a.dir,rank:a.rank,mtime:stat.mtimeMs,relative:rel.join('/'),parent:rel.slice(0,-1).join('/')||'素材'}
           if(a.dir)return basic
           const extension=ext(a.full)
           return {...basic,path:a.full,kind:'file',format:formats.get(extension),ext:extension.toUpperCase(),size:stat.size,mtime:stat.mtimeMs,thumb:useThumbnail.has(extension)&&stat.size<150*1024*1024}
         }catch{return null}
       }))
       items.push(...chunk.filter(Boolean))
     }
     return {trail,items,incomplete,page,pages:Math.ceil(rows.length/pageSize),total:rows.length,dirs:rows.reduce((n,r)=>n+Number(r.dir),0),more:!!deep?.queue.length,seen:deep?.seen||0,skipped:(deep?.skipped||0)+skips+part.length-items.length}
   }catch(error){
     cache=null;search=null
     if(['EPERM','EACCES'].includes(error.code))return {offline:true,permission:true,reason:'请点下方按钮，在系统窗口中选择「素材」文件夹，允许工作台读取。'}
     if(args.folder)return {offline:true,stale:true,reason:'原文件夹已移动或磁盘已断开。请返回素材根目录。'}
     return {offline:true,reason:'请从收录资源选择可访问的素材文件夹。'}
   }finally{browsing=false}
 }
 return {list,folder:key=>resolve(key,true),file:key=>resolve(key,false)}
}
module.exports={createDrive,materialRoot}
