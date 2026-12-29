'use strict'
// Collect capabilities for this profile. The renderer only sees opaque tickets until confirmation.
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os')
const {randomUUID}=require('node:crypto')
const {COPYFILE_EXCL,COPYFILE_FICLONE}=require('node:fs').constants
const D=require('./discovery.cjs'),doc=require('./library-text.cjs')
const {itemFor,systemPaste}=require('./files.cjs')
const {clipboard}=require('electron')
const Privacy=require('./privacy.js')
const checks=require('./privacy-files.cjs')
const MB=1024*1024, limit=512*MB, page=100
const category=p=>/\.key$/i.test(p)?'知识':D.category(p)
const packageExt=p=>/\.(key|pages|numbers)$/i.test(p)
const pathName=g=>g.name||path.basename(g.full)
const fingerprint=f=>[f.dev,f.ino,f.birth].join(':')
const same=(a,b)=>a&&b&&fingerprint(a)===fingerprint(b)
const unchanged=(a,b)=>same(a,b)&&a.mtime===b.mtime&&a.size===b.size
const hasSecrets=s=>/(?:银行卡|银行流水|交易明细|收付款|支付|信用卡|密码|验证码|口令|私钥|助记词|交易记录|账户流水|账单|(?:^|[\/_. -])(?:keys?|passwords?|tokens?|secrets?|credentials?|keychain|auth|payments?|wallet|bank|id_rsa|id_ed25519)(?:[\/_. -]|$)|\d{15,19})/i.test(s)
function permitted(p,folder=false){
 const clean=p.normalize('NFKC').replace(/^\/private\/(tmp|var)\//,'/$1/').replace(/\.key$/i,'')
 if(Privacy.blockedPath(p)||hasSecrets(clean)||/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(p))return false
 if(clean.split(/[\\/]/).some(n=>n.startsWith('.')||/^(?:Keychains|Credentials|Cookies)$/i.test(n)))return false
 if(/\.(pem|pfx|p12|keychain|keychain-db|kdbx|mobileprovision)$/i.test(p))return false
 return folder?D.manualEligible(clean):true
}
const meta=(full,s)=>({full,dev:s.dev,ino:s.ino,birth:s.birthtimeMs,size:s.size,mtime:s.mtimeMs,...(s.isDirectory()?{package:true}:{})})
const safeTop=full=>!['/Users','/Volumes'].includes(path.dirname(full))&&![path.parse(full).root,'/Users','/Volumes',os.homedir(),'/System','/Library','/Applications','/private','/private/tmp','/private/var'].includes(full)&&!D.blocked.test(full)
async function inspect(full){
 if(!path.isAbsolute(full)||path.resolve(full)!==full)throw Error('路径无效')
 const s=await fs.lstat(full)
 if(s.isSymbolicLink()||!s.isDirectory()&&!s.isFile())throw Error('已跳过替身或特殊文件')
 const real=await fs.realpath(full)
 if(real!==full&&!(real==='/private'+full&&/^\/(var|tmp)\//.test(full)))throw Error('路径已变更')
 return meta(real,s)
}
async function checkDocument(g){
 if(g.package||g.pasted||!/\.key$/i.test(pathName(g)))return
 const handle=await fs.open(g.full,'r')
 try{
   const head=Buffer.alloc(8192)
   await handle.read(head)
   if(doc.privateKeyHeader(head)||head.toString('ascii',0,2)!=='PK')throw Error('无法确认是 Keynote 文稿，已跳过')
 }finally{await handle.close()}
}
function describe(g){
 const name=pathName(g),extension=D.ext(name),source=g.origin||g.full
 const format=D.formats.get(extension)||(/^(?:dmg|tar|xz|bz|zst|iso)$/.test(extension)?'压缩包':/^(?:xml|txt|markdown|log|json|yaml|html|tex)$/.test(extension)?'文档':'其他')
 const labels=D.autoTags(name+' '+path.basename(path.dirname(source)))
 if(source.startsWith('/Volumes/')){if(labels.includes('本机'))labels.splice(labels.indexOf('本机'),1);labels.push('外接盘')}
 if(/报价|价格|价目|成本/.test(name))labels.unshift('报价')
 return {key:g.key,name,ext:extension.toUpperCase(),format,size:g.size,mtime:g.mtime,thumb:D.useThumbnail.has(extension),readable:doc.canExtract(extension),package:!!g.package,folder:g.attachment?'AI 对话':g.pasted?'剪贴板':path.basename(path.dirname(source)),path:g.full,origin:g.origin,copy:!!g.origin||!!g.pasted,attachment:g.attachment,category:category(g.attachment?name:source),labels}
}
function create({root,dir,grants,lookup,persist,picker,verified,cache}){
 const queue=new Map(),jobs=new Map(),copies=new Map(),folders=require('./library-folders.cjs').create(root)
 const sessions=new Map(),identities=new Map()
 let bytesQueued=0,indexedSize=-1
 const now=()=>Date.now()+60*60*1000
 // The library can also be changed by discovery, forget and relinking.
 // Rebuild once on membership changes instead of indexing all files per page.
 function indexKnown(){
   if(indexedSize===grants.size)return
   identities.clear();copies.clear()
   for(const g of grants.values()){
     identities.set(fingerprint(g),g)
     if(g.origin)copies.set(g.origin,g)
   }
   indexedSize=grants.size
 }
 function release(id){
   bytesQueued-=queue.get(id)?.g.buffer?.length||0
   queue.delete(id)
 }
 async function closeFrame(n){
   if(!n.h)return
   const h=n.h
   n.h=null
   await h.close().catch(()=>{})
 }
 async function suspend(job){
   clearTimeout(job.idle)
   for(const n of job.stack)await closeFrame(n)
 }
 async function finish(key){
   const job=jobs.get(key)
   if(!job)return
   jobs.delete(key)
   await suspend(job)
 }
 async function prune(){
   const time=Date.now()
   for(const [key,r] of queue)if(r.expires<=time)release(key)
   for(const [key,r] of jobs)if(r.expires<=time)await finish(key)
   for(const [key,r] of sessions)if(r.expires<=time)sessions.delete(key)
 }
 function stage(g){
   if(queue.size>=2500||bytesQueued+(g.buffer?.length||0)>48*MB)throw Error('待选列表已满，请先确认收录。')
   const ticket=randomUUID(),item=describe(g)
   bytesQueued+=g.buffer?.length||0
   queue.set(ticket,{g,expires:now()})
   indexKnown()
   const ref=identities.get(fingerprint(g))
   const known=grants.get(lookup.get(g.full))||grants.get(ref?.key)
   return {...item,ticket,identity:fingerprint(g),existing:same(known,g)?known.key:'',changed:!!known&&!unchanged(known,g)}
 }
 async function gather(token){
   const job=jobs.get(token)
   if(!job)return {error:'选取已结束，请重新添加。'}
   if(queue.size>=2500)return {error:'待选列表已满，请先确认收录。'}
   clearTimeout(job.idle)
   const {stack}=job,items=[],errors=[]
   const checked=new Set()
   let budget=700,start=Date.now(),skipped=0
   while((stack.length||job.offset<job.paths.length)&&items.length<page&&queue.size<2500&&budget-->0&&Date.now()-start<1600){
    let n=stack.at(-1)
    try{
     if(n){
       // One live cursor per tree level, independent of the directory size.
       if(!checked.has(n)){
         const current=await inspect(n.full)
         if(!same(n,current)||n.mtime!==current.mtime)throw Error('目录已变化，请重新选择')
         checked.add(n)
       }
       if(!n.h){
         n.h=await fs.opendir(n.full,{bufferSize:64})
         // Only seek after an idle pause. Normal pages resume at the next entry.
         for(let i=0;i<n.pos;i++)if(!await n.h.read())throw Error('目录已变化，请重新选择')
       }
       const f=await n.h.read()
       if(!f){stack.pop();await closeFrame(n);continue}
       n.pos++
       if(f.name.startsWith('.')||f.isSymbolicLink()||(!f.isFile()&&!f.isDirectory())||
          f.isDirectory()&&(D.blocked.test(f.name)||/^(node_modules|vendor|build|dist|target|cache|caches|Library|Applications|System|__pycache__)$/.test(f.name))){skipped++;continue}
       n={full:path.join(n.full,f.name),dev:n.dev,depth:n.depth+1}
     }else n={full:job.paths[job.offset++],depth:0}
     if(!permitted(n.full,!!n.depth))throw Error('隐私或隐藏文件')
     const g=await inspect(n.full)
     if(n.dev!==undefined&&n.dev!==g.dev)throw Error('跨磁盘目录')
     if(g.package&&!packageExt(g.full)){
       if(!safeTop(g.full)||D.rootScope(g.full,dir)||D.rootScope(dir,g.full)||n.depth>=32||!permitted(g.full,true))throw Error('请选具体的工作目录')
       stack.push({...g,pos:0,depth:n.depth,h:null})
     }else items.push(stage(g))
    }catch(err){
      if(stack.at(-1)===n){stack.pop();await closeFrame(n)}
      skipped++
      if(errors.length<4)errors.push((err.code?'无法访问':err.message)+(n.depth||!permitted(n.full)?'':' · '+path.basename(n.full)))
    }
   }
   const more=stack.length>0||job.offset<job.paths.length
   if(!more)await finish(token)
   else{
     job.expires=now()
     // Do not keep a removable disk open while a tray is left unattended.
     job.idle=setTimeout(()=>suspend(job),60000)
     job.idle.unref()
   }
   return {items,skipped,errors,token:more?token:null}
 }
 async function fromPaths(paths){
   await prune()
   if(!Array.isArray(paths)||paths.some(p=>typeof p!=='string'||!path.isAbsolute(p)))return {error:'请选择本机文件或文件夹。'}
   if(!paths.length)return {canceled:true}
   if(queue.size>=2500)return {error:'待选列表已满，请先确认收录。'}
   // Keep only the native picker array and its cursor, never an expanded tree.
   for(const job of jobs.values())await suspend(job)
   const id=randomUUID()
   jobs.set(id,{stack:[],paths,offset:0,expires:now()})
   return gather(id)
 }
 async function paste(){
   const paths=systemPaste()
   if(paths.length)return fromPaths(paths)
   const image=clipboard.readImage()
   if(!image.isEmpty()){
     const {width,height}=image.getSize()
     if(width*height>32000000)return {error:'请先将大图保存为文件后添加。'}
     const buffer=image.toPNG(),name='剪贴板-'+Date.now()+'.png'
     const g={name,full:path.join(root,name),pasted:true,size:buffer.length,mtime:Date.now(),ino:randomUUID(),buffer}
     return {items:[stage(g)]}
   }
   const text=clipboard.readText().trim()
   if(!text||/^file:\/\//.test(text))return {error:'请先复制文件、图片、文字或网址。'}
   if(text.length>18000||Privacy.reason(text)||hasSecrets(text))return {error:'请检查文字长度及敏感信息。'}
   return {text,link:/^https?:\/\/\S+$/i.test(text)}
 }
 async function store(info,wantCopy,archive,changes){
   const before=info.g
   if(!before.buffer&&!unchanged(before,await inspect(before.full)))throw Error('文件已变化，请重新选择')
   const old=grants.get(before.key||lookup.get(before.full))
   if(!wantCopy&&unchanged(old,before)&&!!old.attachment===!!before.attachment)return old
   Privacy.assert(pathName(before))
   await checkDocument(before)
   if(before.buffer)await checks.guardImage(before.buffer)
   else if(wantCopy)await checks.guard(before.full,{purpose:'index',name:pathName(before)})
   let g={...before}
   // A different object at the same path must never inherit the old record's permissions.
   const sameFile=identities.get(fingerprint(g))
   if(!wantCopy&&sameFile&&grants.get(sameFile.key)===sameFile&&!sameFile.origin&&sameFile.full!==g.full&&await verified(sameFile).catch(()=>null))return sameFile
   if(before.buffer||wantCopy){
     if(g.package)throw Error('文稿包请使用关联原文件')
     if(path.basename(pathName(before))!==pathName(before))throw Error('文件名无效')
     const found=copies.get(before.full)
     if(found&&grants.get(found.key)===found&&unchanged(found.originInfo,before)&&await verified(found).catch(()=>null))return found
     if(archive.copied+before.size>limit)throw Error('本次副本总大小上限 512 MB，可改为关联原文件')
     const libraryRoot=path.join(await fs.realpath(dir),'library-local')
     if(await fs.realpath(root)!==libraryRoot)throw Error('资源库目录已变更')
     const copyRoot=path.join(libraryRoot,'独立副本')
     await fs.mkdir(copyRoot,{recursive:true,mode:0o700})
     if(await fs.realpath(copyRoot)!==copyRoot)throw Error('副本目录已变更')
     const dirCopy=path.join(copyRoot,randomUUID())
     await fs.mkdir(dirCopy,{mode:0o700})
     if(await fs.realpath(dirCopy)!==dirCopy)throw Error('副本目录不可用')
     const target=path.join(dirCopy,pathName(before))
     if(before.buffer)await fs.writeFile(target,before.buffer,{flag:'wx',mode:0o600})
     else{
       await fs.copyFile(before.full,target,COPYFILE_EXCL|COPYFILE_FICLONE)
       await fs.chmod(target,0o600)
       if(!unchanged(before,await inspect(before.full)))throw Error('复制期间文件已变更')
     }
     archive.copied+=before.size
     const saved=await inspect(target)
     if(saved.size!==before.size)throw Error('副本不完整')
     g={...saved,...(before.pasted?{pasted:true}:{origin:before.full,originInfo:before}),name:pathName(before)}
   }
   g.key=same(old,g)&&old.full===g.full?old.key:randomUUID()
   const previous=grants.get(g.key)
   if(previous&&!unchanged(previous,g))await fs.unlink(cache(g.key)).catch(()=>{})
   changes.push({g,previous,lookup:lookup.get(g.full)})
   grants.set(g.key,g);lookup.set(g.full,g.key);identities.set(fingerprint(g),g)
   indexedSize=grants.size
   if(g.origin)copies.set(g.origin,g)
   return g
 }
 async function commit(entries,copy,readText,explicit=false,archive={copied:0}){
   const items=[],failed=[],changes=[]
   indexKnown()
   const seen=new Set()
   let reads=0,duplicates=0
   for(const [ticket,info] of entries){
     if(!info){failed.push({ticket,error:'暂存已过期，请重新选择'});continue}
     const i=fingerprint(info.g)
     if(seen.has(i)){duplicates++;continue}
     seen.add(i)
     try{
       const g=await store(info,copy&&!info.g.attachment&&!info.g.origin,archive,changes)
       const item=describe(g)
       if(readText&&item.readable&&(explicit||g.size<=16*MB&&reads<8)){
          reads++
          try{
            const docInfo=await doc.extract(g)
            if(docInfo.text){
             item.excerpt=docInfo.text.slice(0,12000)
             item.partial=!!docInfo.partial||docInfo.text.length>12000
             for(const [label,re] of [['报价',/报价单|单价|报价表/],['包装',/包装|刀版/],['品牌',/品牌|标志规范/],['印刷',/印刷|出血/]])if(re.test(item.excerpt))item.labels.push(label)
            }else item.textError=docInfo.error||'未找到可检索文字'
          }catch{item.textError='未能提取正文'}
       }
       items.push({...item,ticket})
     }catch(err){failed.push({ticket,error:err.code?'无法访问文件或保存副本':err.message})}
   }
   if(changes.length)try{await persist()}catch{
     for(const {g,previous,lookup:prev} of changes.reverse()){
       if(previous)grants.set(g.key,previous);else grants.delete(g.key)
       if(prev)lookup.set(g.full,prev);else lookup.delete(g.full)
       if(g.origin)copies.delete(g.origin)
     }
     indexedSize=-1
     return {error:'未能保存本机索引，请检查空间或磁盘权限。'}
   }
   return {items,failed,duplicates,copiedBytes:archive.copied}
 }
 async function dispatch(action,args){
   await prune()
   switch(action){
    case 'stage-files':case 'stage-folder':{
     const folder=action==='stage-folder'
     const r=await picker({title:folder?'添加文件夹或文件':'上传文件 · 所有格式',buttonLabel:'加入待收录',message:'可多选。加入后还可以切换目录继续添加。',properties:['openFile',...(folder?['openDirectory']:[]),'multiSelections','noResolveAliases']})
     return r.canceled?{canceled:true}:fromPaths(r.filePaths)
    }
    case 'stage-paste':return paste()
    case 'stage-attachment':{
     const f=await itemFor(path.join(await fs.realpath(dir),'附件'),args.id)
     if(!permitted(f.name))return {error:'请检查文件是否包含敏感资料。'}
     // Keep an unchanged resource's identity on a round trip through the chat draft.
     const previous=grants.get(args.libraryKey)
     if(previous&&pathName(previous)===f.name&&previous.size===f.size){
       const current=await inspect(previous.full).catch(()=>null)
       if(unchanged(previous,current))return {items:[stage(previous)]}
     }
     const g=await inspect(f.file)
     return {items:[stage({...g,name:f.name,attachment:f.id})]}
    }
    case 'stage-next':return gather(args.token)
    case 'stage-commit':{
     if(!Array.isArray(args.tickets)||!args.tickets.length||args.tickets.length>2000)return {error:'本次待处理的列表无效。'}
     const id=args.copySession
     let archive
     if(id!==undefined){
       if(typeof id!=='string'||!id||id.length>128)return {error:'收录请求无效。'}
       archive=sessions.get(id)||{copied:0}
       archive.expires=now()
       sessions.set(id,archive)
     }
     return commit(args.tickets.map(k=>[k,queue.get(k)]),args.copy===true,args.text!==false,false,archive)
    }
    case 'stage-release':{
      for(const id of (args.tokens||[]))await finish(id)
      for(const id of (args.tickets||[]))release(id)
      if(args.copySession)sessions.delete(args.copySession)
      return {ok:true}
    }
    case 'resource-status':{
      const g=grants.get(args.key)
      if(!g)return {offline:true}
      const st=await verified(g).catch(()=>null)
      return {offline:!st,changed:!!st&&(g.size!==st.size||g.mtime!==st.mtimeMs),readable:doc.canExtract(D.ext(pathName(g)))}
    }
    case 'resource-refresh':{
      const g=grants.get(args.key)
      if(!g)return {error:'请重新定位原件。'}
      const s=await verified(g)
      return commit([['update',{g:{...g,size:s.size,mtime:s.mtimeMs}}]],false,true,true)
    }
    case 'resource-locate':{
      const g=grants.get(args.key)
      if(!g)return {error:'请重新选择文件收录。'}
      const r=await picker({title:'重新定位原件',message:'请选择移动或改名后的原件。只更新关联，不改动文件。',buttonLabel:'定位',properties:['openFile','noResolveAliases']})
      if(r.canceled)return {canceled:true}
      const f=r.filePaths[0]
      if(!f||!permitted(f)||g.attachment||g.origin||g.pasted)return {error:'请检查文件，原关联已保留。'}
      const n=await inspect(f)
      if(n.package&&!packageExt(f)||!!n.package!==!!g.package)return {error:'请选同类型的原文件。'}
      if(path.basename(f)!==pathName(g)&&(!same(g,n)||D.ext(f)!==D.ext(pathName(g))))return {error:'文件名称或类型不匹配，原关联已保留。'}
      if(lookup.has(n.full)&&lookup.get(n.full)!==g.key)return {error:'目标已有独立记录，未修改关联。'}
      if(!same(g,n)){
       const answer=await require('electron').dialog.showMessageBox({type:'warning',message:'这份同名文件的标识已更改，仍要重新关联？',detail:n.full,buttons:['取消','重新关联'],defaultId:0,cancelId:0})
       if(answer.response!==1)return {canceled:true}
       if(!unchanged(n,await inspect(f)))return {error:'文件已变化，请重新定位。'}
      }
      await checkDocument(n)
      const updated={...n,key:g.key}
      indexedSize=-1
      if(lookup.get(g.full)===g.key)lookup.delete(g.full)
      lookup.set(n.full,g.key);grants.set(g.key,updated)
      try{await persist()}catch(e){lookup.delete(n.full);grants.set(g.key,g);lookup.set(g.full,g.key);throw e}
      await fs.unlink(cache(g.key)).catch(()=>{})
      return {items:[describe(updated)]}
    }
    case 'folder-add':{
     const r=await picker({title:'关联本地目录',buttonLabel:'关联目录',message:'在资源库打开时分批检查更新，不移动和删除原件。',properties:['openDirectory','noResolveAliases']})
     return r.canceled?{canceled:true}:folders.link(r.filePaths[0],args.meta||{})
    }
    case 'folder-list':return {folders:await folders.list()}
    case 'folder-unlink':return folders.unlink(args.id)
    case 'folder-sync':{
     const r=await folders.scan(args.id)
     if(r.error)return r
     const items=r.items.filter(f=>permitted(f.full,true))
     const result=await commit(items.map(f=>['sync',{g:f}]),false,false)
     return {...result,meta:r.meta,more:r.more,skipped:r.skipped+r.items.length-items.length}
    }
    default:return {error:'未知收录请求。'}
   }
 }
 return {fromPaths,dispatch}
}
module.exports={create,describe,packageExt,permitted}
