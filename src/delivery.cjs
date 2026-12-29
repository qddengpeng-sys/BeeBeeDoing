'use strict'
// This module accepts conversation-relative identifiers only. Never trust the
// path, extension or size reported in a message, preview URL or renderer.
const path=require('node:path')
const fs=require('node:fs/promises')
const {O_RDONLY,O_WRONLY,O_CREAT,O_EXCL,O_NOFOLLOW}=require('node:fs').constants
const {randomUUID}=require('node:crypto')
const {promisify}=require('node:util')
const execFile=promisify(require('node:child_process').execFile)
const Privacy=require('./privacy.js')
const web=require('./delivery-site.cjs')
const history=require('./delivery-history.cjs')
const {extract,canExtract,privateKeyHeader,decode}=require('./library-text.cjs')
const MB=1024*1024
// Each decision belongs to this invocation. A selected workspace never grants
// permission to start an application, execute a page or send a request.
async function ask(kind,text,targets){
 try{
  return await require('./access.cjs').confirm({kind,text,targets,provider:'工作台'})===true
 }catch{return false}
}
function askOpen(file,reveal=false,label=''){
 const note=label?'「'+label+'」的本机副本。':''
 return ask(reveal?'访达定位':'打开文件',note+(reveal?'在访达中定位下列项目，不打开文件内容。':'将这份文件交给本机默认应用打开。该应用可读取内容，并可能按其设置载入外部资源。'),[file])
}
const sameFile=(s,v)=>s.isFile()&&s.nlink===1&&s.dev===v.dev&&s.ino===v.ino&&s.mtimeMs===v.mtimeMs&&s.size===v.size&&s.ctimeMs===v.ctimeMs
// The file chooser is the only authority for this exact destination. Never
// truncate an existing entry, dereference a link, or reopen by a mutable name.
async function saveNew(item,target,bytes){
 if(typeof target!=='string'||!path.isAbsolute(target)||path.normalize(target)!==target||Privacy.blockedPath(target)||/[\0-\x1f\u202a-\u202e\u2066-\u2069]/.test(target))throw Error('请在本机选择有效的另存位置。')
 const parent=path.dirname(target)
 if(!path.isAbsolute(item.file)||await fs.realpath(parent)!==parent||await fs.realpath(item.file)!==item.file)throw Error('路径包含链接或位置已改变，请重新选择。')
 const input=await fs.open(item.file,O_RDONLY|O_NOFOLLOW)
 let output
 try{
  if(!sameFile(await input.stat(),item.s))throw Error('原件已变更，请重新选择。')
  output=await fs.open(target,O_WRONLY|O_CREAT|O_EXCL|O_NOFOLLOW,0o600)
  const saved=await output.stat()
  if(await fs.realpath(target)!==target||!sameFile(saved,await fs.lstat(target)))throw Error('目标路径已变化，操作已停止。')
  if(bytes){
   await output.writeFile(bytes)
   if((await output.stat()).size!==bytes.length)throw Error('另存未完成。')
   return
  }
  const buffer=Buffer.alloc(Math.min(MB,item.s.size))
  for(let pos=0;pos<item.s.size;){
   const {bytesRead}=await input.read(buffer,0,Math.min(buffer.length,item.s.size-pos),pos)
   if(!bytesRead)throw Error('原件已变更，副本不完整。')
   for(let n=0;n<bytesRead;){
    const {bytesWritten}=await output.write(buffer,n,bytesRead-n,pos+n)
    if(!bytesWritten)throw Error('另存未完成，请检查剩余磁盘空间。')
    n+=bytesWritten
   }
   pos+=bytesRead
  }
  if(!sameFile(await input.stat(),item.s))throw Error('原件正在更新，请核对副本。')
 }finally{await input.close();await output?.close()}
}
const validChat=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,90}$/.test(s)
const ignored=/^(?:node_modules|__pycache__|__MACOSX|\.git|Thumbs\.db|vendor-cache|id_(rsa|ed25519)(\.pub)?|credentials?|\.env.*)$/i
const unsafe=/\.(?:app|keychain(?:-db)?|p12|pfx|pem|ppk|kdbx|keytab|cer|der|crt|mobileprovision|jks)$/i
const leaf=s=>!!s&&s.length<=255&&!/^[.]/.test(s)&&!/[\\/:\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(s)&&!ignored.test(s)&&!unsafe.test(s)&&!Privacy.blockedPath(s)&&!Privacy.reason(s)
function relative(rel){
 if(typeof rel!=='string'||!rel||rel.length>4096||!rel.split('/').every(leaf))throw Error('请在当前对话的成果中选择普通文件。')
 return rel
}
const ext=name=>path.extname(name).slice(1).toLowerCase()
const webPages=new Set(['html','htm'])
const textTypes=new Set('md mdx txt js ts tsx jsx mjs cjs vue svelte css scss less py sh bash zsh rb rs java html htm sql c cpp cc h hpp cs swift kt go json jsonc jsonl xml svg yaml yml toml ini log conf csv tsv vtt srt tex dart r php pl lua graphql'.split(' '))
const raster=new Set('png jpeg jpg gif apng webp heic heif tif tiff avif psd bmp ico'.split(' '))
const openable=new Set('pdf psd ai docx xlsx pptx doc ppt xls pages numbers key md txt csv tsv rtf odt ods odp mov mp4 m4v mp3 aac wav m4a webm'.split(' '))
const MIME={pdf:'application/pdf',txt:'text/plain',csv:'text/csv',vtt:'text/vtt',html:'text/html',htm:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',json:'application/json',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',avif:'image/avif',ico:'image/x-icon',woff2:'font/woff2',woff:'font/woff',ttf:'font/ttf',otf:'font/otf',mp4:'video/mp4',webm:'video/webm',mp3:'audio/mpeg',wav:'audio/wav',wasm:'application/wasm'}
const pageHeaders={
 'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin',
 'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=(), display-capture=()',
 'Content-Security-Policy':"default-src 'none'; base-uri 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'; worker-src 'none'"
}
const metadata=(chat,rel,s)=>({chat,rel,name:path.basename(rel),ext:ext(rel),size:s.size,mtime:s.mtimeMs})
async function folder(profile,chat){
 if(!validChat(chat))throw Error('会话编号不正确。')
 const root=path.join(await fs.realpath(profile),'成果',chat)
 if(await fs.realpath(root)!==root||!(await fs.lstat(root)).isDirectory())throw Error('成果目录不可用。')
 return root
}
async function check(root,rel,dir=false){
 const file=path.join(root,relative(rel))
 const s=await fs.lstat(file)
 if((dir?!s.isDirectory():!s.isFile()||s.nlink!==1)||await fs.realpath(file)!==file)throw Error('已跳过非普通文件或指向其他目录的链接。')
 return {s,file}
}
async function list(profile,chat){
 let root
 try{root=await folder(profile,chat)}catch(e){if(e.code==='ENOENT')return [];throw e}
 const queue=[''],items=[]
 for(const dir of queue){
  const parent=dir?(await check(root,dir,true).catch(()=>null))?.file:root
  if(!parent)continue
  const stream=await fs.opendir(parent).catch(()=>null)
  if(!stream)continue
  for await (const entry of stream){
   if(!leaf(entry.name)||!dir&&/^案例快照-[\da-f-]{36}$/i.test(entry.name))continue
   const rel=dir?dir+'/'+entry.name:entry.name
   if(entry.isDirectory())queue.push(rel)
   else if(entry.isFile()){
    const item=await check(root,rel).catch(()=>null)
    if(item)items.push(metadata(chat,rel,item.s))
   }
  }
 }
 return items.sort((a,b)=>b.mtime-a.mtime||a.rel.localeCompare(b.rel,'zh-CN',{numeric:true}))
}
async function read(item,limit,siteAsset=false){
 const fd=await fs.open(item.file,O_RDONLY|O_NOFOLLOW)
 try{
  const s=await fd.stat()
  if(!s.isFile()||s.nlink!==1||s.dev!==item.s.dev||s.ino!==item.s.ino||s.mtimeMs!==item.s.mtimeMs||s.size!==item.s.size)throw Error('文件已更新，请刷新。')
  const b=Buffer.alloc(Math.min(s.size,limit))
  let offset=0
  while(offset<b.length){
   const {bytesRead}=await fd.read(b,offset,b.length-offset,offset)
   if(!bytesRead)throw Error('文件已变更。')
   offset+=bytesRead
  }
  const suffix=ext(item.file)
  const html=webPages.has(suffix)
  if(b.length===s.size&&(html||siteAsset&&/^(?:m?js|css|svg)$/.test(suffix))){
   const raw=decode(b,false)
   // Never treat a key file renamed to .html as a page.
   if(privateKeyHeader(b)&&!(html&&/<html\b/i.test(raw)&&/<\/html\s*>/i.test(raw)))throw Error('不能预览凭据。')
   const safe=require('./web-reply.cjs').forDelivery(raw,suffix)
   if(safe.text!==raw){
    const bytes=Buffer.from(safe.text,'utf8')
    if(privateKeyHeader(bytes))throw Error('不能预览凭据。')
    if(safe.masked){bytes.masked=true;bytes.report=safe.report}
    return bytes
   }
  }
  if(privateKeyHeader(b))throw Error('不能预览凭据。')
  return b
 }finally{await fd.close()}
}
function checkedUrl(input){
 if(typeof input!=='string'||input.length>4096||/[\0-\x1f\u202a-\u202e\u2066-\u2069]/.test(input))throw Error('仅支持普通网页链接。')
 Privacy.assertURL(input)
 const target=new URL(input)
 if(!['https:','http:'].includes(target.protocol)||target.username||target.password||target.href.length>4096)throw Error('仅支持普通网页链接。')
 Privacy.assertURL(target.href)
 return target.href
}
const externalWindows=new Set()
function closeLinks(){
 for(const child of externalWindows)if(!child.isDestroyed())child.close()
 externalWindows.clear()
}
// Each confirmed visit receives an empty, non-persistent partition. Only the
// exact document and its same-origin visual assets may perform read requests.
// Never use the person's default browser profile to load an untrusted URL.
async function linkView(input,detached=false,current=()=>true,platform){
 const url=checkedUrl(input),target=new URL(url)
 const approved=await ask(detached?'在独立窗口访问网页':'在右栏访问网页','本次通过网络读取指定页面和同站图片、样式、字体。网站会收到访问请求，不携带登录信息。禁用脚本、表单、自动跳转和下载。',[url])
 if(!approved||!current())return null
 target.hash=''
 const {session,WebContentsView,BrowserWindow}=platform||require('electron')
 const temp=session.fromPartition('beedesk-link-'+randomUUID(),{cache:false})
 temp.setPermissionRequestHandler((_,__,cb)=>cb(false))
 temp.setPermissionCheckHandler(()=>false)
 temp.on('will-download',e=>e.preventDefault())
 let first=true
 temp.webRequest.onBeforeRequest((r,cb)=>{
  let allowed=false
  try{
   const next=new URL(checkedUrl(r.url))
   next.hash=''
   if(current()&&r.method==='GET'&&next.origin===target.origin){
    if(first&&r.resourceType==='mainFrame'&&next.href===target.href){first=false;allowed=true}
    else if(!first&&['image','stylesheet','font'].includes(r.resourceType))allowed=true
   }
  }catch{}
  cb({cancel:!allowed})
 })
 temp.webRequest.onBeforeSendHeaders((r,cb)=>{
  const headers={...r.requestHeaders}
  for(const k of Object.keys(headers))if(/^(?:cookie2?|authorization|proxy-authorization|referer)$/i.test(k))delete headers[k]
  cb({requestHeaders:headers})
 })
 temp.webRequest.onHeadersReceived((r,cb)=>{
  if(!current()||r.statusCode>=300&&r.statusCode<400||[401,407].includes(r.statusCode))return cb({cancel:true})
  const headers={...r.responseHeaders}
  for(const k of Object.keys(headers))if(/^(?:set-cookie2?|www-authenticate|proxy-authenticate|refresh|link|report-to|reporting-endpoints|nel|alt-svc|location|content-security-policy(?:-report-only)?)$/i.test(k))delete headers[k]
  headers['Content-Security-Policy']=["default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; sandbox allow-same-origin"]
  headers['Referrer-Policy']=['no-referrer']
  headers['X-DNS-Prefetch-Control']=['off']
  cb({responseHeaders:headers})
 })
 const webPreferences={session:temp,sandbox:true,contextIsolation:true,nodeIntegration:false,javascript:false,devTools:false,allowRunningInsecureContent:false,webSecurity:true,webviewTag:false,disableDialogs:true,plugins:false}
 const child=detached?new BrowserWindow({show:false,width:1150,height:770,webPreferences,title:'只读预览 · '+target.host}):new WebContentsView({webPreferences})
 const wc=child.webContents
 wc.setWindowOpenHandler(()=>({action:'deny'}))
 for(const event of ['will-navigate','will-frame-navigate','will-redirect','page-title-updated','login','select-client-certificate'])wc.on(event,e=>e.preventDefault())
 if(detached){
  externalWindows.add(child)
  child.once('closed',()=>externalWindows.delete(child))
  try{
   await wc.loadURL(url)
   if(!current()||child.isDestroyed()){if(!child.isDestroyed())child.close();return null}
   child.show()
  }catch{if(!child.isDestroyed())child.close();throw Error('网页无法加载。自动跳转和登录已禁用，请核对目标网址。')}
 }
 return child
}
const webPath=rel=>rel.split('/').map(encodeURIComponent).join('/')
// Only web assets from the selected site may be served. No directory indexes,
// package caches, source maps, dotfiles, executable scripts or system URLs.
async function resource(root,url,mainFrame=false){
 try{
  let rel=decodeURIComponent(url.pathname.slice(1))
  if(!rel||rel.endsWith('/'))rel+='index.html'
  const suffix=ext(rel)
  if(!Object.hasOwn(MIME,suffix)||mainFrame&&!webPages.has(suffix))throw Error()
  const item=await check(root,rel)
  if(item.s.size>32*MB)throw Error()
  // PDF is a checked, explicit download, never an embedded document.
  if(suffix==='pdf')await require('./privacy-files.cjs').guard(item.file,{purpose:'send'})
  const bytes=await read(item,32*MB,true)
  if(textTypes.has(suffix))Privacy.assert(decode(bytes,false))
  return {code:200,body:bytes,masked:bytes.masked===true,report:bytes.report,headers:{...pageHeaders,...(suffix==='pdf'?{'Content-Disposition':'attachment'}:{}),'Content-Type':MIME[suffix]+(textTypes.has(suffix)?'; charset=utf-8':'')}}
 }catch{return {code:404,body:Buffer.from('此资源不在可预览范围内。'),headers:{...pageHeaders,'Content-Type':'text/plain; charset=utf-8'}}}
}
async function siteFor(root,rel){
 relative(rel)
 let dir=path.posix.dirname(rel)
 // A nested page may use ../styles.css or ../index.html. Keep the closest
 // parent that actually has a site entry; never cross a revision boundary.
 let parent=dir
 while(parent!=='.'&&!/^版本-[\w-]{6}$/.test(parent)){
  parent=path.posix.dirname(parent)
  const candidate=path.posix.join(parent,'index.html')
  const index=await check(root,candidate).catch(()=>null)
  if(index){dir=parent;break}
 }
 return {base:dir==='.'?root:(await check(root,dir,true)).file,entry:webPath(dir==='.'?rel:rel.slice(dir.length+1))}
}
async function documentPreview(fileInfo,name,page,mask){
 const {file,s}=fileInfo
 const suffix=ext(name)
 const info={name,size:s.size,ext:suffix}
 if(textTypes.has(suffix)){
  const limit=512*1024
  const webFile=webPages.has(suffix)
  const data=await read(fileInfo,webFile&&s.size<=32*MB?s.size:limit)
  try{
   info.text=mask(Privacy.redact(decode(data,s.size>data.length&&!webFile))).slice(0,limit)
   if(s.size>limit)info.note='已显示开头 512 KB，完整内容请打开原件。'
   if(data.masked)info.note=['网页预览已局部脱敏，原文件未改动。',data.report,info.note].filter(Boolean).join(' ')
  }catch{info.note='当前编码无法显示，请在访达查看原文件。'}
  return info
 }
 if(!s.size)return {...info,note:'文件为空。'}
 if(suffix==='pptx'){
  try{return {...info,...await require('./delivery-slides.cjs').preview(file,page,mask)}}catch{}
 }
 const head=await read(fileInfo,8192)
 if((suffix==='pdf'||suffix==='ai')&&head.subarray(0,1024).includes('%PDF-')&&s.size<=192*MB){
  try{
   if(process.platform==='win32'&&s.size<=40*MB)return {...info,...await require('./windows-vision.cjs').read(await read(fileInfo,40*MB),'preview',page)}
   const r=await execFile('/usr/bin/osascript',['-l','JavaScript',path.join(__dirname,'delivery-pdf.js'),file,String(page||1)],{timeout:12000,encoding:'utf8',maxBuffer:18*MB,env:{PATH:'/usr/bin:/bin'}})
   const data=JSON.parse(r.stdout)
   if(data.image&&data.pages)return {...info,...data}
  }catch{}
 }
 const {nativeImage}=require('electron')
 if(s.size<=192*MB&&(raster.has(suffix)||canExtract(suffix))){
  try{
   const thumb=await nativeImage.createThumbnailFromPath(file,{width:1500,height:1500})
   if(!thumb.isEmpty())info.image=thumb.toDataURL()
  }catch{}
 }
 if(canExtract(suffix)&&!raster.has(suffix)){
  const data=await extract({full:file,dev:s.dev,ino:s.ino,birth:s.birthtimeMs,size:s.size,mtime:s.mtimeMs})
  if(data.text)info.text=mask(Privacy.redact(data.text))
  if(data.partial)info.note='正文节选，完整排版请打开原件。'
 }
 if(!info.image&&!info.text)info.note='此格式暂时没有内嵌预览。请查看原件或在访达中快速查看。'
 return info
}
// These two routines run only inside a separate, local preview world. No node
// bridge, form values, scripts from the supplied page, or remote URLs are used.
function comparePage(options){
 const key='beeCompareImage'
 if(!options){globalThis[key]?.remove();delete globalThis[key];return true}
 let image=globalThis[key]
 if(!image||image.src!==options.src||!image.isConnected){
  image?.remove()
  image=new Image()
  globalThis[key]=image
  image.alt=''
  image.setAttribute('aria-hidden','true')
  image.style.cssText='all:initial!important;position:absolute!important;display:block!important;top:0!important;left:0!important;width:100%!important;height:auto!important;pointer-events:none!important;z-index:2147483646!important'
  image.src=options.src
  document.documentElement.appendChild(image)
 }
 image.style.setProperty('opacity',String(options.opacity),'important')
 return image.decode().then(()=>image.isConnected,()=>{image.remove();return false})
}
function pickRegion(){
 globalThis.beeStopPick?.()
 return new Promise(resolve=>{
  const outline=document.createElement('div')
  outline.style.cssText='all:initial!important;position:fixed!important;outline:2px solid #eea700!important;background:#ffcc3326!important;pointer-events:none!important;z-index:2147483647!important'
  document.documentElement.appendChild(outline)
  const abort=new AbortController(),opts={capture:true,signal:abort.signal}
  const finish=value=>{abort.abort();outline.remove();delete globalThis.beeStopPick;clearTimeout(timer);resolve(value)}
  const cancel=()=>finish(null),timer=setTimeout(cancel,90000)
  globalThis.beeStopPick=cancel
  const target=e=>e.target?.closest?.('button,a,li,h1,h2,h3,h4,p,img,summary,label,section,figure,main')||e.target
  addEventListener('pointermove',e=>{
   const b=target(e)?.getBoundingClientRect?.()
   if(!b)return
   for(const field of ['left','top','width','height'])outline.style.setProperty(field,b[field]+'px','important')
  },opts)
  addEventListener('keydown',e=>{if(e.key==='Escape')cancel()},opts)
  addEventListener('pagehide',cancel,opts)
  for(const type of ['pointerdown','mousedown','click'])addEventListener(type,e=>{
   if(!e.isTrusted)return
   e.preventDefault();e.stopImmediatePropagation()
   if(type!=='click')return
   const node=target(e),b=node?.getBoundingClientRect?.()
   if(!b)return cancel()
   const label=(node.innerText||node.getAttribute('alt')||'').replace(/\s+/g,' ').trim()
   finish({text:label.slice(0,4000),tag:node.localName.slice(0,30),x:Math.round(b.left+scrollX),y:Math.round(b.top+scrollY),width:Math.round(b.width),height:Math.round(b.height)})
  },opts)
 })
}
function create({getWindow,getProfile,testing=false,mask=x=>x,platform}){
 const {session,WebContentsView,BrowserWindow,dialog,shell}=platform||require('electron')
 let owner=null,view=null,generation=0
 function close(){
  generation++
  if(!view)return
  const {child,session:ses}=view
  view=null
  try{owner?.contentView.removeChildView(child)}catch{}
  if(!child.webContents.isDestroyed())child.webContents.close()
  try{ses.protocol.unhandle('beedelivery')}catch{}
 }
 let closeSnapshot
 function stop(){close();closeLinks();closeSnapshot?.();closeSnapshot=null}
 function position(b){
  if(!view||!owner||owner.isDestroyed())return
  const [w,h]=owner.getContentSize()
  const x=Math.floor(b?.x),y=Math.floor(b?.y),width=Math.floor(b?.width),height=Math.floor(b?.height)
  const ok=[x,y,width,height].every(Number.isFinite)&&x>=Math.min(190,w*.25)&&y>46&&x+width<=w+2&&y+height<=h+2&&width>90&&height>80
  if(ok)view.child.setBounds({x,y,width:Math.min(width,w-x),height:Math.min(height,h-y)})
  if(ok){
   const target=[1440,768,390].includes(b.previewWidth)?b.previewWidth:0
   const zoom=target?Math.min(1,width/target):1
   if(view.zoom!==zoom){
    view.zoom=zoom
    view.child.webContents.setZoomFactor(zoom)
   }
  }
  view.child.setVisible(ok)
 }
 async function display(site,bounds,token,profile,detached=false){
  if(!detached&&token!==generation||profile!==getProfile())return false
  const win=getWindow()
  if(win!==owner){
   owner=win
   win.once('closed',()=>{if(win===owner)stop()})
   win.webContents.on('did-start-navigation',(_,__,inPlace,main)=>{if(!inPlace&&main&&win===owner)stop()})
  }
  const ses=session.fromPartition('delivery-'+randomUUID(),{cache:false})
  ses.setPermissionRequestHandler((_,__,cb)=>cb(false))
  ses.setPermissionCheckHandler(()=>false)
  ses.on('will-download',ev=>ev.preventDefault())
  const home='beedelivery://preview/'
  let initial=true
  // Internal links remain inside this preview's local, read-only site.
  const localPage=value=>{
   if(typeof value!=='string'||!value.startsWith(home))return false
   try{
    const url=new URL(value),rel=decodeURIComponent(url.pathname.slice(1))+(url.pathname.endsWith('/')?'index.html':'')
    return webPages.has(ext(relative(rel)))
   }catch{return false}
  }
  ses.webRequest.onBeforeRequest((r,cb)=>{
   if(r.resourceType==='mainFrame'){
    const ok=initial?r.url===home+site.entry:localPage(r.url)
    if(ok)initial=false
    return cb({cancel:!ok})
   }
   cb({cancel:!(r.url.startsWith(home)||/^(?:data:|blob:|about:blank$)/.test(r.url))})
  })
  ses.protocol.handle('beedelivery',async req=>{
   if(req.method!=='GET'||!req.url.startsWith(home)||!detached&&token!==generation||profile!==getProfile())return new Response('',{status:403})
   const item=await resource(site.base,new URL(req.url),req.destination==='document')
   return new Response(item.body,{status:item.code,headers:item.headers})
  })
  const webPreferences={session:ses,sandbox:true,nodeIntegration:false,contextIsolation:true,devTools:false,webSecurity:true,allowRunningInsecureContent:false,webviewTag:false,plugins:false,safeDialogs:true,disableDialogs:true}
  const child=detached?new BrowserWindow({show:false,width:1200,height:790,title:'本地预览 · '+decodeURIComponent(site.entry),webPreferences}):new WebContentsView({webPreferences})
  const wc=child.webContents
  if(detached){
   externalWindows.add(child)
   child.once('closed',()=>{externalWindows.delete(child);ses.protocol.unhandle('beedelivery')})
  }else{
   child.setVisible(false)
   view={child,session:ses,site,profile}
   win.contentView.addChildView(child)
   position(bounds)
  }
  wc.setWindowOpenHandler(()=>({action:'deny'}))
  wc.setWebRTCIPHandlingPolicy?.('disable_non_proxied_udp')
  wc.on('will-navigate',(ev,url)=>{if(!localPage(ev.url||url))ev.preventDefault()})
  wc.on('will-redirect',ev=>ev.preventDefault())
  wc.on('page-title-updated',ev=>ev.preventDefault())
  try{await wc.loadURL(home+site.entry)}catch{
   if(detached){if(!child.isDestroyed())child.close()}
   else if(token!==generation)return false
   else close()
   throw Error('页面加载失败，请检查网页入口及引用文件。')
  }
  if(detached){
   if(child.isDestroyed()||profile!==getProfile()){if(!child.isDestroyed())child.close();return false}
   child.show();return true
  }
  if(view?.child===child&&view.zoom)wc.setZoomFactor(view.zoom)
  return token===generation
 }
 return async function delivery(x){
  const profile=require('./access.cjs').ensure(getProfile())
  const ensure=()=>{if(profile!==getProfile())throw Error('工作区已切换。')}
  if(x.action==='close'){stop();return}
  if(x.action==='hide'){close();return}
  if(x.action==='bounds'){position(x.bounds);return}
  if(x.action==='list'){const data=await list(profile,x.chat);ensure();return data}
  if(x.action==='caseSnapshot'){
   const root=await folder(profile,x.chat)
   ensure()
   return require('./case-snapshot.cjs').freeze(root,x.files,{ensure,check,relative,saveNew,siteFor,snapshot:web.snapshot,resource})
  }
  if(x.action==='caseFiles'){
   const refs=Array.isArray(x.refs)?new Set(x.refs):null
   const items=(await list(profile,x.chat)).filter(it=>!refs||refs.has(it.rel)),files=[]
   const {inspect}=require('./privacy-files.cjs')
   if(!items.length)return {files,skipped:0}
   const root=await folder(profile,x.chat)
   for(const entry of items){
    ensure()
    const file=await check(root,entry.rel).catch(()=>null)
    if(!file||file.s.mtimeMs!==entry.mtime||!(await inspect(file.file,{purpose:'index'})).ok)continue
    files.push(entry)
   }
   ensure()
   return {files,skipped:items.length-files.length}
  }
  if(x.action==='url'){
   if(testing)return false
   return !!await linkView(x.url,true,()=>profile===getProfile(),platform)
  }
  if(x.action==='compare'||x.action==='region'||x.action==='designRef'){
   const current=view,wc=current?.child.webContents
   const live=()=>!!wc&&view===current&&!wc.isDestroyed()&&profile===current.profile&&current.site.chat===x.chat
   const isolated=(fn,data)=>wc.executeJavaScriptInIsolatedWorld(562,[{code:'('+fn.toString()+')('+JSON.stringify(data)+')'}])
   if(x.action!=='designRef'&&!live())throw Error('请先打开要检查的网页。')
   if(x.action==='region'){
    const value=await isolated(pickRegion,null)
    if(!live()||!value)return null
    ensure()
    return {...value,text:mask(Privacy.redact(value.text||'')).slice(0,180)}
   }
   if(x.action==='compare'&&!x.opacity)return isolated(comparePage,null)
   const rel=relative(x.rel)
   if(!/(?:^|\/)assets-[a-z0-9_-]{6}\/reference-\d+\.(png|jpeg|jpg|webp|gif|avif)$/i.test(rel))throw Error('请使用本次网页制作时提供的原始设计图。')
   const root=await folder(profile,x.chat)
   const asset=await check(root,rel)
   if(asset.s.size>40*MB)throw Error('设计图过大。')
   const bytes=await read(asset,40*MB)
   await require('./privacy-files.cjs').guardImage(bytes)
   ensure()
   if(x.action==='designRef')return {image:'data:'+MIME[ext(rel)]+';base64,'+bytes.toString('base64')}
   if(!live()||!Number.isFinite(x.opacity))return false
   const sub=path.relative(current.site.base,asset.file).split(path.sep).join('/')
   const src='beedelivery://preview/'+relative(sub).split('/').map(encodeURIComponent).join('/')
   return isolated(comparePage,{src,opacity:Math.min(1,Math.max(.01,x.opacity))})
  }
  if(!['thumb','preview','source','site','show','save','single','open','browser','versions','restore','revise'].includes(x.action))throw Error('无效的文件操作。')
  if(x.action==='site')close()
  const token=generation
  const root=await folder(profile,x.chat)
  const rel=relative(x.rel),name=path.basename(rel),suffix=ext(name)
  const item=await check(root,rel).catch(()=>{throw Error('成果已移动或不可用，请刷新成果列表。')})
  ensure()
  if(x.action==='versions'||x.action==='restore'){
   const result=await history.inspect(root,rel,item,read,x.revision,x.action==='restore',ensure)
   ensure();return result
  }
  if(x.action==='revise'){
   if(/[「」\r\n]/.test(rel)||rel.length>480)throw Error('文件名过长或含特殊字符。')
   if(!item.s.size)throw Error('此文件为空。')
   return true
  }
  if(x.action==='thumb'){
   if(item.s.size>192*MB||!(raster.has(suffix)||['ai','pdf','pptx','docx','key'].includes(suffix)))return {}
   const image=await require('electron').nativeImage.createThumbnailFromPath(item.file,{width:300,height:220}).catch(()=>null)
   ensure()
   return image&&!image.isEmpty()?{image:'data:image/jpeg;base64,'+image.toJPEG(78).toString('base64')}:{}
  }
  if(x.action==='preview'||x.action==='source'){
   const result=await documentPreview(item,name,Math.max(1,Math.floor(+x.page||1)),mask)
   ensure();return result
  }
  if(x.action==='site'||x.action==='browser'){
   if(!webPages.has(suffix))throw Error('请选择 HTML 网页。')
   const detached=x.action==='browser'
   if(testing&&detached)return false
   const site=await siteFor(root,rel)
   if(detached){
    if(!await ask('在默认浏览器预览','在本机临时开放 10 分钟只读预览，仅包含选定页面及引用资源。浏览器会运行网页脚本，请只预览可信内容。',[item.file,site.base]))return false
    ensure()
    const snapshot=await web.snapshot(site,resource)
    ensure()
    closeSnapshot?.()
    closeSnapshot=await web.browser(snapshot,shell,()=>profile===getProfile())
    return true
   }
   const local=[item.file,site.base].every(require('./access.cjs').inside)
   if(!local&&!await ask(detached?'在独立浏览器窗口运行本地网页':'在右栏运行本地网页','执行所选页面的 JavaScript，允许读取下列目录内的网页资源。禁用外部网络、弹窗和下载。关闭页面后再次运行需要重新确认。',[item.file,site.base]))return false
   ensure()
   if(!sameFile((await check(root,rel)).s,item.s))throw Error('网页已变化，请重新预览。')
   const data=await resource(site.base,new URL('beedelivery://preview/'+site.entry),true)
   if(data.code!==200)throw Error('网页不可预览，请检查是否包含敏感内容或超过 32 MB。')
   ensure()
   return display({...site,chat:x.chat},x.bounds,token,profile,detached)
  }
  if(testing)return false
  if(x.action==='show'||x.action==='open'){
   const reveal=x.action==='show'||!openable.has(suffix)&&!raster.has(suffix)
   if(!await askOpen(item.file,reveal))return false
   if(!sameFile((await check(root,rel)).s,item.s))throw Error('文件已变化，请重新选择。')
   ensure()
   if(reveal){shell.showItemInFolder(item.file);return x.action==='show'?true:'revealed'}
   const err=await shell.openPath(item.file)
   if(err)throw Error('不能直接打开，请在访达中选择应用。')
   return true
  }
  const html=webPages.has(suffix),single=x.action==='single'
  if(single&&!html)throw Error('请选择 HTML 网页。')
  const targetExt=html&&!single?'zip':suffix
  const snapshot=html?await web.snapshot(await siteFor(root,rel),resource):null
  ensure()
  const bytes=snapshot?web.bundle(snapshot,single):null
  const result=await dialog.showSaveDialog(getWindow(),{title:html?(single?'另存独立网页':'另存网页及配套资源'):'另存交付文件',message:html?'仅包括识别到的静态资源。动态加载内容请另行核对。':'将「'+rel+'」另存为一个新文件，不覆盖已有文件。',defaultPath:html&&!single?name.replace(/\.html?$/i,'.zip'):name})
  if(result.canceled||!result.filePath)return false
  if(ext(result.filePath)!==targetExt)throw Error('请保留 .'+targetExt+' 扩展名。')
  const now=await check(root,rel)
  if(now.s.ino!==item.s.ino||now.s.mtimeMs!==item.s.mtimeMs)throw Error('文件已更新，请刷新后另存。')
  ensure()
  try{await saveNew(item,result.filePath,bytes)}catch(e){
   if(e.code==='EEXIST')throw Error('该位置已有同名文件，请使用其他名称。')
   throw Error('无法保存，请检查目标目录。')
  }
  return true
 }
}
module.exports={create,list,folder,relative,resource,check,checkedUrl,documentPreview,siteFor,askOpen,linkView,saveNew,read}
