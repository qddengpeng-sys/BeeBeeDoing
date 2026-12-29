'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const access=require('./access.cjs'),privacy=require('./privacy.js'),files=require('./privacy-files.cjs')
const MB=1048576,sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const check=(ok,msg='文件格式或完整性核对失败。')=>{if(!ok)throw Error(msg)}
const safe=p=>{check(path.isAbsolute(p)&&!privacy.blockedPath(p)&&fs.realpathSync(p)===p&&!fs.lstatSync(p).isSymbolicLink(),'请使用真实的本机文件或文件夹。');return p}
const historyDir=/^成果\/[\w-]{1,90}\/\.bee-[a-f0-9]{64}$/
const historyFile=/^成果\/[\w-]{1,90}\/\.bee-[a-f0-9]{64}\/(?:\d{13}-[a-f0-9]{64}\.(?:txt|json)|assets\/[a-f0-9]{64}\.[a-z0-9]{1,8})$/
const canvasFile=/^画布版本\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/(?:canvas\.json|[a-f0-9]{64}\.(?:jpg|webp|avif|png|gif))$/
function entry(root,rel){
 check(typeof rel==='string'&&rel.length<500&&!privacy.blockedPath(rel)&&(/^(附件|成果)\/[a-zA-Z0-9_-]{1,90}\//.test(rel)||canvasFile.test(rel)))
 const parts=rel.split('/')
 check(parts.length<=12&&parts.every((s,i)=>(!s.startsWith('.')||i===2&&historyFile.test(rel))&&!/[\\<>:"|?*\x00-\x1f]|[ .]$/.test(s)&&s&&!/^(?:nul|aux|com\d|lpt\d|prn|con)(\.|$)/i.test(s)))
 check(/\.(?:png|jpg|jpeg|webp|gif|pdf|svg|docx|pptx|xlsx|txt|json|md|csv|html?|css|[cm]?jsx?|tsx?|xml|avif|vue|svelte|py|rs|go|java|swift|vtt)$/i.test(rel))
 if(parts[0]==='附件')check(parts.length===3&&/^(?:source\.\w+|preview\.png|meta\.json|text\.txt)$/.test(parts[2]))
 return path.join(root,...parts)
}
const write=(file,b)=>fs.writeFileSync(file,b,{mode:0o600,flag:'wx'})
function read(file,limit){
 const stat=fs.lstatSync(safe(file))
 check(stat.isFile()&&stat.nlink===1&&stat.size<=limit)
 return fs.readFileSync(file)
}
async function checked(root,rel){
 const file=entry(root,rel)
 const st=fs.lstatSync(safe(file))
 check(st.size<=40*MB&&st.isFile()&&st.nlink===1)
 await files.guard(file,{purpose:'send'})
 const b=read(file,40*MB),after=fs.lstatSync(file)
 check(after.ctimeMs===st.ctimeMs&&st.ino===after.ino&&after.size===b.length)
 return b
}
async function backup(ctx,dir){
 const {current,workfile,profilePath,parseDB}=ctx
 const db=privacy.clean(parseDB(read(workfile,192*MB).toString('utf8')))
 const raw=Buffer.from(JSON.stringify(db))
 const list=[],skipped={files:0},found=new Set(),notices=[]
 function note(file,reason){
  skipped.files++
  if(notices.length<20000)notices.push({item:privacy.blockedPath(file)||privacy.reason(file)?'受保护的路径':file,reason})
 }
 const collect=items=>{if(Array.isArray(items))for(const item of items)if(typeof item?.id==='string'&&/^[\w-]{1,90}$/.test(item.id))found.add(item.id)}
 for(const a of db.assets||[]){collect(a.caseImages);collect(a.attachments);collect(a.images)}
 for(const c of db.chats){
  for(const m of [c,...c.messages,...(c.outbox||[])]){collect(m.attachments);collect(m.images)}
 }
 let bytes=0
 async function walk(rel){
  check(current(),'工作区有变化，已停止导出。请在空闲时重做。')
  const src=access.ensure(path.join(profilePath,rel))
  if(!fs.existsSync(src)){if(rel.startsWith('附件/'))note(rel,'附件不存在');return}
  const d=await fs.promises.opendir(safe(src))
  for await(const f of d){
   const sub=rel+'/'+f.name
   if(f.isSymbolicLink()||f.name.startsWith('.')&&!historyDir.test(sub)||privacy.blockedPath(sub)){note(sub,'链接、隐藏或受保护的项目');continue}
   if(f.isDirectory()&&sub.split('/').length<12){await walk(sub);continue}
   if(!f.isFile()){note(sub,'不支持的类型或目录层数');continue}
   let b
   try{b=await checked(profilePath,sub)}catch{note(sub,'类型、大小、可读性或隐私检查未通过');continue}
   check(list.length<20000&&(bytes+=b.length)<=2*1024*MB,'本批迁移文件超过 2 GB 或 2 万项，请分开保存。')
   const dst=entry(dir,sub)
   fs.mkdirSync(path.dirname(dst),{recursive:true,mode:0o700})
   write(dst,b);list.push({rel:sub,sha:sha(b)})
  }
 }
 for(const [type,ids] of [['附件',found],['成果',new Set(db.chats.map(c=>c.id))]]){
  for(const id of ids)if(typeof id==='string'&&/^[\w-]{1,90}$/.test(id))await walk(type+'/'+id)
 }
 await walk('画布版本')
 check(current(),'工作区有变化，未完成导出。')
 const report={files:list.length,bytes,skipped:skipped.files,details:notices,external:(db.assets||[]).filter(a=>a.path).length,
  canvases:list.filter(f=>f.rel.startsWith('画布版本/')&&f.rel.endsWith('/canvas.json')).length,
  versions:list.filter(f=>historyFile.test(f.rel)&&f.rel.endsWith('.txt')).length,
  note:'仅包括已手动保存的画布版本及可核对的文件。外部素材、音视频原件和账号请另行保管。导入后从画布 Agent 的「版本」中恢复副本。'}
 write(path.join(dir,'迁移说明.json'),JSON.stringify(report,null,2))
 write(path.join(dir,'工作台.json'),raw)
 write(path.join(dir,'迁移清单.json'),JSON.stringify({format:'bee-1',db:sha(raw),list,skipped}))
 return {message:'迁移目录已保存到 '+dir+'。包含索引和 '+list.length+' 份文件，跳过 '+skipped.files+' 项。含 '+report.canvases+' 个画布版本，详情见迁移说明.json。外部素材和账号不在备份内。'}
}
async function restore(ctx,dir){
 const {profilePath,workfile,current,parseDB}=ctx
 const info=JSON.parse(read(path.join(dir,'迁移清单.json'),16*MB))
 const raw=read(path.join(dir,'工作台.json'),192*MB)
 check(info.format==='bee-1'&&info.db===sha(raw)&&Array.isArray(info.list)&&info.list.length<=20000)
 const db=privacy.clean(parseDB(raw.toString('utf8')))
 const paths=new Set(),toCopy=[]
 let total=0
 for(const {rel,sha:digest} of info.list){
  const dst=access.ensure(entry(profilePath,rel))
  check(!paths.has(dst.toLowerCase()))
  paths.add(dst.toLowerCase())
  const b=await checked(dir,rel)
  check(sha(b)===digest&&(total+=b.length)<=2*1024*MB)
  if(fs.existsSync(dst))check(sha(read(dst,40*MB))===digest,'本机有同名不同内容的文件，已停止，未覆盖原件。')
  else toCopy.push({rel,digest,dst})
 }
 const available=()=>check(current(),'工作区发生变化。未替换本机记录。')
 available()
 if(!ctx.confirm(info.list.length))return
 if(fs.existsSync(workfile))ctx.safeCopy(workfile,access.ensure(path.join(profilePath,'迁移前-'+Date.now()+'.json')))
 for(const {rel,digest,dst} of toCopy){
  available()
  const b=read(entry(dir,rel),40*MB)
  check(sha(b)===digest)
  fs.mkdirSync(access.ensure(path.dirname(dst)),{recursive:true,mode:0o700})
  write(access.ensure(dst),b)
 }
 available()
 ctx.saveDB(JSON.stringify(db))
 return {reload:true}
}
async function release(file,app){
 const manifest=JSON.parse(read(file,65536))
 check(manifest.product==='BeeBeeDoing'&&/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(manifest.version))
 const pkg=manifest.packages?.[process.platform+'-'+process.arch]
 check(pkg&&/^[^./\\:][^/\\:]{1,140}\.zip$/.test(pkg.file)&&/^[a-f0-9]{64}$/.test(pkg.sha256),'没有匹配当前电脑的客户端。')
 const zip=safe(path.join(path.dirname(file),pkg.file))
 check(fs.statSync(zip).isFile()&&fs.statSync(zip).size<1024*MB)
 const hash=crypto.createHash('sha256')
 for await(const chunk of fs.createReadStream(zip))hash.update(chunk)
 check(hash.digest('hex')===pkg.sha256,'安装包与清单不符，请勿使用。')
 const v=s=>s.split('.').reduce((n,i)=>n*10000+Number(i),0)
 return {message:'当前 '+app.getVersion()+'，所选版本 '+manifest.version+'。'+(v(manifest.version)>v(app.getVersion())?'发现较新版本。':'无需升级。')+'文件与清单一致。请另行核对来源和发行签名，不会自动安装。'}
}
async function run(act,x,ctx){
 const {dialog,win,app}=ctx
 if(act==='betaFeedback'){
  check(typeof x?.description==='string'&&x.description.length<=3000&&typeof x.category==='string'&&x.category.length<=20)
  const body=[app.getVersion(),process.platform,process.arch,x.category,'',x.description].join('\n')
  privacy.assert(body)
  const r=await dialog.showSaveDialog(win,{title:'另存本机反馈',defaultPath:'得悟反馈-'+Date.now()+'.txt'})
  if(r.canceled)return
  check(!privacy.blockedPath(r.filePath)&&/\.txt$/i.test(r.filePath))
  safe(path.dirname(r.filePath));write(r.filePath,body);return true
 }
 if(x==='release'){
  const r=await dialog.showOpenDialog(win,{title:'选择可信的版本清单，客户端压缩包放在同一目录',properties:['openFile'],filters:[{name:'版本清单',extensions:['json']}]})
  if(!r.canceled)return release(r.filePaths[0],app)
  return
 }
 check(['migrate','recover'].includes(x))
 const r=await dialog.showOpenDialog(win,{title:x==='migrate'?'选择保存位置。新建未加密的迁移目录，包含对话、索引及可核对的附件和成果，请妥善保管。':'选择本人可信的迁移目录',properties:['openDirectory']})
 if(r.canceled)return
 const dir=safe(r.filePaths[0])
 check(!(dir===ctx.profilePath||dir.startsWith(ctx.profilePath+path.sep)),'请在工作区外另选位置。')
 if(x==='migrate'){
  const dest=path.join(dir,'得悟迁移-'+Date.now())
  fs.mkdirSync(dest,{mode:0o700})
  return backup(ctx,dest)
 }
 ctx.confirm=n=>dialog.showMessageBoxSync(win,{type:'warning',message:'确认用此备份替换本机工作记录？',detail:'将导入 '+n+' 份文件，保留当前记录副本，不覆盖同名文件。外部素材需重新关联。',buttons:['取消','导入替换'],cancelId:0,defaultId:0})===1
 return restore(ctx,dir)
}
module.exports={run,backup,restore,release,entry}
