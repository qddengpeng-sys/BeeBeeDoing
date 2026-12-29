'use strict';
// Only the native picker and trusted local discovery grant access. Renderer paths are ignored.
const {app, dialog, BrowserWindow, nativeImage, shell} = require('electron')
const Privacy=require('./privacy.js')
const access=require('./access.cjs')
const {linkView,askOpen}=require('./delivery.cjs')
const fs = require('node:fs/promises')
const path = require('node:path')
const {randomUUID} = require('node:crypto')
const discovery = require('./discovery.cjs')
const {createDrive,materialRoot} = require('./asset-drive.cjs')
const {formats,ext,useThumbnail} = discovery
const allowedOpen = new Set('jpg jpeg jpe jfif png gif webp bmp heic heif tif tiff avif ico icns pdf psd psb ai cdr eps indd idml sketch fig doc docx ppt pptx xls xlsx key numbers pages txt md rtf csv tsv mov mp4 mkv avi m4v mp3 aac wav flac m4a aiff'.split(' '))
const isId = id=>typeof id==='string' && /^[0-9a-f-]{36}$/.test(id)
async function picker(options){
  const win=BrowserWindow.getFocusedWindow()
  return win ? dialog.showOpenDialog(win,options) : dialog.showOpenDialog(options)
}
function create(dir,attach,sampleDrive) {
  const driveRoot=sampleDrive||materialRoot
  let drive=createDrive(driveRoot)
  // Re-selecting the same folder through the native picker can restore access.
  // The picker never changes the browse scope or starts an indexing job.
  async function reconnect(args){
    const volume=path.dirname(driveRoot)
    const denied=reason=>({offline:true,permission:true,reason})
    if(lock)return denied('正在处理其他资源，请完成后重新连接。')
    lock=true
    try{
      const res=await picker({
        title:'重新连接素材盘',buttonLabel:'连接素材目录',defaultPath:volume,
        message:'请选择「'+path.basename(volume)+'」中的「素材」文件夹。工作台只读取该目录，不会移动或修改原件。',
        properties:['openDirectory','noResolveAliases']
      })
      if(res.canceled||!res.filePaths?.length)return denied('已取消选择，原有收录保留。可重新选择「素材」文件夹。')
      const chosen=res.filePaths[0]
      if(chosen!==driveRoot&&chosen!==volume)return denied('目录不匹配。请选择「'+path.basename(volume)+'」中的「素材」文件夹。')
      const candidate=createDrive(driveRoot)
      const result=await candidate.list({refresh:true,sort:args.sort,direction:args.direction})
      if(result.permission)return denied('仍无法读取。请在系统设置的「隐私与安全性」中检查「文件与文件夹」下工作台的可移动宗卷权限。')
      if(!result.offline&&!result.busy)drive=candidate
      return result
    }catch{
      return denied('未能完成文件夹选择，请重新连接并选择「素材」文件夹。')
    }finally{lock=false}
  }
  const temporary=key=>typeof key==='string'&&key.startsWith('disk:')
  const root=path.join(dir,'library-local'),index=path.join(root,'grants.json')
  const grants=new Map(), lookup=new Map(), cache=key=>path.join(root,key+'.jpg')
  const progress=path.join(root,"discovery.json")
  let init, lock=false, previews=Promise.resolve(),jobsActive=0
  async function initialize(){
    access.ensure(index)
    await fs.mkdir(root,{recursive:true,mode:0o700})
    let items=[]
    try { items=JSON.parse(await fs.readFile(index,'utf8')) } catch(e){if(e.code!=='ENOENT')throw e}
    for (const a of items) if(isId(a?.key)&&typeof a.full==='string'&&path.isAbsolute(a.full)&&path.resolve(a.full)===a.full) {
      grants.set(a.key,a);lookup.set(a.full,a.key)
    }
  }
  async function persist(){
    access.ensure(index)
    const tmp=path.join(root,randomUUID()+'.tmp')
    await fs.writeFile(tmp,JSON.stringify(Array.from(grants.values())),{mode:0o600,flag:'wx'})
    access.ensure(index)
    await fs.rename(tmp,index)
  }
  function get(key) {
    const grant=isId(key)&&grants.get(key)
    if(!grant)throw Error('文件尚未授权，请重新收录。')
    return grant
  }
  async function verified(g){
    try {
      const s=await fs.lstat(g.full)
      if(!Privacy.blockedPath(g.full)&&(s.isFile()&&s.nlink===1||g.package&&s.isDirectory()&&require('./intake.cjs').packageExt(g.full))&&s.dev===g.dev&&s.ino===g.ino&&s.birthtimeMs===g.birth&&await fs.realpath(g.full)===g.full) return s
    } catch {}
    throw Error('原件离线、移动或已替换。连接原磁盘或重新收录后再试。')
  }
  // At most one preview task. Reuse a preview when disconnected without serving a replacement file.
  async function thumbnail(key){
    const live=temporary(key)
    const g=live?await drive.file(key).catch(()=>null):get(key)
    if(!g)return {offline:true}
    if(!useThumbnail.has(ext(g.full))) return {}
    let stat
    try {stat=await verified(g)} catch {}
    const stale=!!stat&&(g.size!==stat.size||g.mtime!==stat.mtimeMs)
    let buf
    if(!live&&!stale){
      try {
        const st=await fs.lstat(cache(key))
        if(st.isFile()&&st.nlink===1&&st.size<=500000&&await fs.realpath(cache(key))===cache(key))buf=await fs.readFile(cache(key))
      } catch {}
    }
    if(!buf&&stat&&stat.size<150*1024*1024){
      try{
        const img=await nativeImage.createThumbnailFromPath(g.full,{width:360,height:232})
        if(!img.isEmpty()){
          buf=img.toJPEG(78)
          if(buf.length>500000)buf=null
          // Unchecked linked originals are previewed in memory only. Never persist their pixels.
        }
      }catch {}
    }
    return {url:buf?'data:image/jpeg;base64,'+buf.toString('base64'):'',offline:!stat,stale}
  }
  // A fresh checkout never imports a resource index from the repository.
  async function initial(){return {items:[]}}
  async function grantDiscovered(records){
    const byId=new Map(),items=[]
    const physical=f=>[f.dev,f.ino,f.birth].join(':')
    for(const g of grants.values())byId.set(physical(g),g)
    let repeats=0,conflicts=0
    for(const f of records){
      const p=f.full,extension=ext(p)
      if(Privacy.blockedPath(p)){conflicts++;continue}
      const same=byId.get(physical(f)),old=grants.get(lookup.get(p))
      if(same&&same.full!==p){repeats++;continue}
      if(old&&physical(old)!==physical(f)){conflicts++;continue}
      const key=old?.key||randomUUID()
      if(old&&(old.size!==f.size||old.mtime!==f.mtime))await fs.unlink(access.ensure(cache(key))).catch(()=>{})
      const grant={...old,key,...f}
      grants.set(key,grant);lookup.set(p,key);byId.set(physical(f),grant)
      items.push({key,name:path.basename(p),ext:extension.toUpperCase(),folder:path.basename(path.dirname(p)),path:p,format:formats.get(extension),size:f.size,mtime:f.mtime,thumb:useThumbnail.has(extension),category:discovery.category(p),labels:discovery.autoTags(p)})
    }
    if(items.length)await persist()
    return {items,repeats,conflicts}
  }
  let scan
  async function discover(args={}){
    const session=typeof args.session==='string'?args.session:''
    if(!session||scan?.session!==session)scan={session,roots:sampleDrive?[sampleDrive]:await discovery.sources()}
    const roots=scan.roots
    let previous=null
    try{
      const p=JSON.parse(await fs.readFile(progress,'utf8'))
      if(p.version===1&&p.hasMore&&p.state&&Array.isArray(p.state.sources))previous=p.state
    }catch(e){if(e.code!=='ENOENT')throw e}
    const batch=await discovery.walk(roots,previous,{limit:480,steps:3600,ms:1300})
    const accepted=await grantDiscovered(batch.items)
    // Only commit the cursor after the renderer has durably saved this batch.
    const token=randomUUID()
    pending={token,hasMore:batch.hasMore,state:batch.state}
    const {seen,skipped,omitted,unavailable,sources}=batch.state
    const remaining=sources.filter(b=>roots.includes(b.root)&&b.stack.length).length
    return {...accepted,token,remaining,hasMore:batch.hasMore,seen,skipped,omitted,unavailable,roots:batch.roots,offline:sources.filter(b=>b.stack.length&&!roots.includes(b.root)).length}
  }
  let pending=null
  async function advance(token){
    if(!pending||pending.token!==token)throw Error('资源整理状态已失效')
    access.ensure(progress)
    const next=path.join(root,randomUUID()+'.tmp')
    await fs.writeFile(next,JSON.stringify({...pending,version:1}),{flag:'wx',mode:0o600})
    access.ensure(progress)
    await fs.rename(next,progress)
    pending=null
    return {ok:true}
  }
  const intake=require('./intake.cjs').create({root,dir,grants,lookup,persist,picker,verified,cache})
  return async function library(action,args={}){
    try{
      await (init ||= initialize())
      if(action==='disk-list')return await drive.list(args)
      if(action==='disk-connect')return await reconnect(args)
      if(action==='disk-folder'){
        const folder=await drive.folder(args.key)
        if(!await askOpen(folder.full,true))return {canceled:true}
        if((await drive.folder(args.key)).full!==folder.full||await fs.realpath(folder.full)!==folder.full)throw Error('原件位置已变化。')
        shell.showItemInFolder(folder.full)
        return {ok:true}
      }
      if(action==='chat-attachment'&&attach){
        const g=get(args.key)
        await verified(g)
        if(g.package)return {error:'文稿包请先导出为 PDF，或引用文字。'}
        if(g.attachment){
          const {dir:_,file:__,...meta}=await require('./files.cjs').itemFor(path.join(await fs.realpath(dir),'附件'),g.attachment)
          return [meta]
        }
        return await attach(g.full)
      }
      if(action==='excerpt'){
        const g=get(args.key),st=await verified(g)
        if(!['md','txt','csv','tsv'].includes(ext(g.full))||st.size>8*1024*1024)return {error:'仅可引用 8 MB 以内的 UTF-8 文本资料。'}
        const handle=await fs.open(g.full,'r')
        try {const check=await handle.stat()
          if(check.dev!==g.dev||check.ino!==g.ino)return {error:'文件已替换，请重新收录。'}
          const buf=Buffer.alloc(24576),{bytesRead}=await handle.read(buf)
          const text=buf.subarray(0,bytesRead).toString('utf8').slice(0,6000)
          if(text.includes('\0')||text.includes('\ufffd'))return {error:'不支持该文本编码，请手动填写笔记。'}
          Privacy.assert(text)
          return {text}
        }finally{await handle.close()}
      }
      if(action==='thumbnail'){
        if(jobsActive>=64)return {}
        jobsActive++
        const next=previews.then(()=>thumbnail(args.key))
        previews=next.catch(()=>{})
        try{return await next}finally{jobsActive--}
      }
      if(action==='link'){
        try{return await linkView(args.url,true)?{ok:true}:{canceled:true}}
        catch(e){return {error:e.privacy?e.message:'无法打开。仅支持普通网页，不允许跳转或登录。'}}
      }
      if(action==='show'||action==='open'){
        const g=temporary(args.key)?await drive.file(args.key):get(args.key)
        const st=await verified(g)
        if(action==='open'&&!allowedOpen.has(ext(g.full)))return {error:'请在访达中定位并选择打开方式。'}
        if(!await askOpen(g.full,action==='show'))return {canceled:true}
        const now=await verified(g)
        if(st.ctimeMs!==now.ctimeMs||st.size!==now.size)return {error:'文件已变化，请重新选择。'}
        if(action==='show')shell.showItemInFolder(g.full)
        else {
          if(await shell.openPath(g.full))return {error:'无法直接打开，请在访达中定位文件。'}
        }
        return {ok:true}
      }
      if(lock)return {error:'上一批尚未完成，请稍后再试。'}
      access.ensure(root)
      lock=true
      try{
        if(action==='disk-save'){
          const g=await drive.file(args.key),s=await verified(g)
          const result=await grantDiscovered([{full:g.full,dev:s.dev,ino:s.ino,birth:s.birthtimeMs,size:s.size,mtime:s.mtimeMs}])
          if(!result.items.length)return {error:'同一文件已有其他位置记录，或原文件已替换。请在已收录中核对。'}
          const item=result.items[0],parts=path.relative(driveRoot,g.full).split(path.sep)
          item.category='素材'
          if(parts.length>1)item.labels=[parts[0],...item.labels]
          return result
        }
        if(action==='seed')return await initial()
        if(action==='discover')return await discover(args)
        if(action==='advance')return await advance(args.token)
        if(action==='forget'){
          const g=get(args.key)
          const linked=lookup.get(g.full)===g.key
          grants.delete(g.key);if(linked)lookup.delete(g.full)
          try{await persist()}catch(e){grants.set(g.key,g);if(linked)lookup.set(g.full,g.key);throw e}
          await fs.unlink(access.ensure(cache(g.key))).catch(()=>{})
          return {ok:true}
        }
        if(action==='stage-drop')return await intake.fromPaths(args.paths)
        if(/^(stage-|resource-|folder-)/.test(action))return await intake.dispatch(action,args)
        return {error:'不支持的资源操作。'}
      }finally{lock=false}
    }catch(e){return {error:e.privacy||/^(原件|文件尚|本次选取)/.test(e.message)?e.message:'暂时无法读取资源，请检查磁盘或文件权限。'}}
  }
}
module.exports={create}
