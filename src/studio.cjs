'use strict'
// The canvas and the original tools live in separate, local-only browser partitions.
// Only selected raster files cross this boundary. Opening the canvas alone never submits a request.
const Access=require('./access.cjs')
const path=require('node:path')
const fs=require('node:fs')
const {app, BrowserWindow, session, ipcMain, screen}=require('electron')
const key='infinite-canvas'
const origin='beecanvas://local'
const toolIds=new Set(['bibi-vector','bibi-beauty','bibi-format','image-watermark','image-compress',
 'image-stitch','image-cutout','image-upscale','image-recolor','bibi-color','bibi-crop','color-convert','px-convert','size-guide'])
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
 '.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.webp':'image/webp','.gif':'image/gif',
 '.png':'image/png','.jpg':'image/jpeg','.json':'application/json','.wasm':'application/wasm','.ico':'image/x-icon'}
const components=app.isPackaged?process.resourcesPath:path.join(__dirname,'..','runtime')
const root=path.join(components,'bee-canvas')
const skin=path.join(components,'bee-skin.js')
const routes=/^\/(?:canvas(?:\/[a-zA-Z0-9_-]+)?|image|video|prompts|assets|config)?\/?$/
const deadlines=(task,ms,msg)=>new Promise((yes,no)=>{const timer=setTimeout(()=>no(Error(msg)),ms);Promise.resolve(task).then(x=>{clearTimeout(timer);yes(x)},e=>{clearTimeout(timer);no(e)})})
const fail=()=>new Response('',{status:404})
async function localAsset(req){
 try{
  const url=new URL(req.url)
  if(url.host!=='local'||req.method!=='GET')return fail()
  const name=decodeURIComponent(url.pathname)
  const dest=path.resolve(root,routes.test(name)?'index.html':'.'+name)
  if(!dest.startsWith(root+path.sep)||/[\\\0]/.test(name)||process.platform==='win32'&&name.includes(':'))return fail()
  const real=await fs.promises.realpath(dest)
  if(path.relative(dest,real)!=='')return fail()
  const data=await fs.promises.readFile(real)
  const headers={'Content-Type':mime[path.extname(dest)]||'application/octet-stream','X-Content-Type-Options':'nosniff'}
  if(dest.endsWith('.html'))headers['Content-Security-Policy']="default-src 'self' data: blob:; connect-src 'self' blob: data:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none';"
  return new Response(data,{headers})
 }catch{return fail()}
}
const configured=new WeakSet()
function setup(partition){
 const ses=session.fromPartition(partition)
 if(configured.has(ses))return
 configured.add(ses)
 ses.protocol.handle('beecanvas',localAsset)
 ses.setPermissionCheckHandler(()=>false)
 ses.setPermissionRequestHandler((_w,_p,cb)=>cb(false))
 ses.webRequest.onBeforeRequest((req,cb)=>cb({cancel:! /^(?:beecanvas:\/\/local\/|blob:|data:|about:blank)/.test(req.url)}))
 ses.on('will-download',(_e,item)=>item.setSaveDialogOptions({title:'导出画布成果',defaultPath:path.join(app.getPath('downloads'),path.basename(item.getFilename()))}))
}
function raster(input){
 if(!input?.dataUrl)return null
 const src=input.dataUrl
 if(typeof src!=='string'||src.length>32*1024*1024)throw Error('请使用不超过 24 MB 的图片')
 const m=/^data:image\/(png|jpe?g|webp|gif|avif);base64,/i.exec(src)
 if(!m||!/^[A-Za-z0-9+/]+=*$/.test(src.slice(m[0].length)))throw Error('请使用 PNG、JPEG、WebP、GIF 或 AVIF 图片')
 const ext=m[1].toLowerCase().replace('jpeg','jpg')
 const stem=path.basename(String(input.name||'对话图片')).replace(/\.[a-zA-Z0-9]{1,8}$/,'').replace(/[\x00-\x1f\\/:]/g,'_').slice(0,90)
 return {dataUrl:src,name:(stem||'对话图片')+'.'+ext}
}
// Executed only in the local renderer. Canvas drop creates a new image node
// and will never reuse a prior file replace operation from a cancelled picker.
async function sendRaster(asset,canvas,expectedPath,sendBefore){
 if(canvas&&(Date.now()>sendBefore||location.pathname!==expectedPath))return 'missing'
 const pause=ms=>new Promise(r=>setTimeout(r,ms))
 let target
 for(let n=0;n<(canvas?1:140);n++){
  if(canvas){
   target=document.querySelector('div.relative.h-full.w-full.select-none.overflow-hidden:has(> .origin-top-left)')
   if(target?.clientWidth&&target?.clientHeight&&/^\/canvas\/[^/]+$/.test(location.pathname))break
  }else{
   target=[...document.querySelectorAll('input[type=file]')].find(i=>!i.disabled&&(!i.accept||i.accept.includes('image/')||/png|jpg|webp/i.test(i.accept)))
   if(target)break
  }
  target=null
  await pause(65)
 }
 if(!target)return 'missing'
 const res=await fetch(asset.dataUrl)
 const blob=await res.blob()
 const file=new File([blob],asset.name,{type:blob.type})
 const dt=new DataTransfer()
 dt.items.add(file)
 if(!canvas){
  target.files=dt.files
  target.dispatchEvent(new Event('input',{bubbles:true}))
  target.dispatchEvent(new Event('change',{bubbles:true}))
  return 'received'
 }
 if(Date.now()>sendBefore||location.pathname!==expectedPath||!target.isConnected||!target.clientWidth||!target.clientHeight)return 'missing'
 const old=new Set([...target.querySelectorAll('[data-node-id]')].map(el=>el.dataset.nodeId))
 const r=target.getBoundingClientRect()
 const shift=(old.size%6)*14
 const ev=new DragEvent('drop',{bubbles:true,cancelable:true,clientX:r.left+r.width*0.43+shift,
    clientY:r.top+r.height*0.37+shift,dataTransfer:dt})
 target.dispatchEvent(ev)
 if(!ev.defaultPrevented)return 'missing'
 for(let n=0;n<120;n++){
  if([...target.querySelectorAll('[data-node-id]')].some(el=>!old.has(el.dataset.nodeId)))return 'added'
  await pause(70)
 }
 return 'unverified'
}
function create(options){
 const {tools,toolWindow,testing,getProfile,showDesk}=options
 const agent=require('./canvas-agent.cjs').create({...options,getWindow:()=>tools.get(key)})
 ipcMain.handle('beedesk:canvas-agent',agent.handle)
 const loading=new WeakSet()
 async function openCanvas(withImage,wanted){
  if(wanted&&!/^[A-Za-z0-9_-]{1,160}$/.test(wanted))throw Error('画布编号无效。')
  const destination=wanted?origin+'/canvas/'+wanted:origin+'/canvas'+(withImage?'?mode=new':'')
  let w=tools.get(key)
  if(w&&!w.isDestroyed()){
   if(wanted&&agent.current()&&agent.current()!==wanted){
    throw Error('另一张画布正在编辑。请先保存并关闭那张画布，再打开原对话的画布。')
   }
   if(w.isMinimized())w.restore()
   if(!testing){w.show();w.focus()}
   if(withImage&&!/^beecanvas:\/\/local\/canvas\/[^/?#]+/.test(w.webContents.getURL())){
    if(!/^beecanvas:\/\/local\/canvas(?:[?#]|$)/.test(w.webContents.getURL()))throw Error('请先回到无限画布页面，保留当前编辑中的内容')
    await w.loadURL(destination)
   }
   return w
  }
  {
   const index=path.join(root,'index.html')
   for(const [file,isDir] of [[root,true],[skin,false],[index,false]]){
    const stat=await fs.promises.lstat(file).catch(()=>null)
    if(!stat||(isDir?!stat.isDirectory():!stat.isFile())||path.relative(file,await fs.promises.realpath(file))!=='')
     throw Error(options.getLanguage?.()==='en'?'The canvas is an optional component and is not bundled with the source edition.':'无限画布为选装组件。开源版未附带，请检查画布文件是否齐全。')
   }
  }
  if(!app.isPackaged&&!Access.inside(root)&&!await Access.confirm({kind:'运行本地画布',targets:[root,skin],text:'加载无限画布和本地界面脚本。只在本机显示，发送给 AI 时会另行列出对象和范围。'}))throw Error('已取消打开画布。')
  const partition='persist:bee-canvas-'+path.basename(getProfile())
  if(testing)console.log('载入画布分区',Date.now())
  setup(partition)
  const {width,height}=screen.getPrimaryDisplay().workAreaSize
  w=new BrowserWindow({title:'BeeBeeDoing · 无限画布',backgroundColor:'#f7f7f7',width:Math.min(width,Math.max(1180,Math.round(width*.82))),
    height:Math.min(height,Math.max(740,Math.round(height*.86))),minWidth:880,minHeight:630,show:false,
    ...(process.platform==='darwin'?{titleBarStyle:'hiddenInset',trafficLightPosition:{x:16,y:13}}:{}),
    webPreferences:{partition,backgroundThrottling:false,preload:path.join(__dirname,'studio-preload.js'),sandbox:true,contextIsolation:true,nodeIntegration:false,devTools:!!testing}})
  tools.set(key,w)
  const wc=w.webContents
  w.once('closed',()=>{agent.closed(wc);tools.delete(key)})
  if(testing){
   console.log('画布窗口已创建')
   wc.on('did-fail-load',(_,code,desc)=>console.log('画布加载',code,desc))
   wc.on('console-message',d=>{if(['error','warning'].includes(d.level)&&!d.message?.includes('https://'))console.log('画布',d.message?.slice(0,156))})
   wc.on('render-process-gone',(_,d)=>console.log('画布进程',d.reason))
   wc.on('did-finish-load',()=>console.log('画布加载完成'))
  }
  wc.setWindowOpenHandler(()=>({action:'deny'}))
  wc.on('will-navigate',(event,url)=>{if(!url.startsWith(origin+'/'))event.preventDefault()})
  wc.on('did-finish-load',async()=>{
    wc.send('beedesk:language',options.getLanguage?.()||'zh-CN')
    try{
     await wc.insertCSS(await fs.promises.readFile(path.join(__dirname,'studio.css'),'utf8'))
     await wc.mainFrame.executeJavaScript(await fs.promises.readFile(skin,'utf8'))
    }catch{/* The original canvas can still render without additional styling. */}
  })
  try{
   await deadlines(w.loadURL(destination),39000,'本机画布没有加载完成，已暂停本次请求。')
   if(!testing&&!w.isDestroyed())w.show()
   return w
  }catch(err){if(!w.isDestroyed())w.close();throw err}
 }
 // Stay in the main process until the library has created a project and
 // the actual drop surface is present. The library page may be replaced.
 async function waitForEditor(w,profile,until,requested){
  const wc=w.webContents
  let route=requested?'/canvas/'+requested:''
  const current=()=>!w.isDestroyed()&&!wc.isDestroyed()&&tools.get(key)===w&&getProfile()===profile
  const probe=`(()=>{
   const editor=document.querySelector('div.relative.h-full.w-full.select-none.overflow-hidden:has(> .origin-top-left)')
   return editor?.clientWidth&&editor?.clientHeight?location.pathname:''
  })()`
  let last='',progress=Date.now()
  while(Date.now()<until&&current()){
   const href=wc.getURL()
   if(href.startsWith(origin+'/canvas/')){
    const target=new URL(href).pathname
    if(!/^\/canvas\/[a-zA-Z0-9_-]+$/.test(target))break
    if(!route)route=target
    if(target!==route)break
    if(!wc.isLoadingMainFrame()){
     const ready=await wc.mainFrame.executeJavaScript(probe)
     if(ready===route&&current()&&Date.now()<until&&wc.getURL()===href){
      if(testing) console.log('编辑区已就绪',Date.now())
      return route
     }
    }
   }else if(route||!/^beecanvas:\/\/local\/canvas(?:[?#]|$)/.test(href))break
   if(testing&&Date.now()-progress>12000){progress=Date.now();console.log('正在初始化画布',new URL(href).pathname)}
   if(testing&&href!==last){console.log('检查编辑区',href);last=href}
   await new Promise(r=>setTimeout(r,100))
  }
  throw Error('画布尚未准备好或已切换，未发送图片或任务。')
 }
 async function open(id,input){
  const sendBefore=Date.now()+90000
  const data=raster(input),canvas=id===key
  const task=input?.shared,profile=getProfile()
  if(task&&(!canvas||data))throw Error('请仅将生图草稿送入画布。')
  if(!canvas&&!toolIds.has(id))throw Error('工具未安装')
  let w
  if(canvas)w=await openCanvas(!!data||!!task,task?.canvas)
  else{
   await toolWindow(id)
   w=tools.get(id)
   if(!w||w.isDestroyed())throw Error('工具窗口未就绪')
   if(w.isMinimized())w.restore()
   if(!testing)w.focus()
  }
  if(task){
   const wc=w.webContents
   const isCurrent=()=>!wc.isDestroyed()&&getProfile()===profile&&tools.get(key)===w
   await waitForEditor(w,profile,sendBefore,task.canvas)
   if(!isCurrent())throw Error('画布或工作区已切换，未交接生图。')
   if(task.canvas&&agent.current()!==task.canvas)throw Error('未打开对应画布，请检查原画布是否还在。')
   return agent.draft(wc,task)
  }
  if(!data)return {ok:true,imported:false}
  const wc=w.webContents
  if(loading.has(wc))throw Error('上一张图片还在载入，请稍后再送入')
  loading.add(wc)
  try{
   const route=canvas?await waitForEditor(w,profile,sendBefore):''
   if(!canvas&&wc.isLoadingMainFrame())await new Promise((res,rej)=>{
    const done=()=>{wc.off('did-finish-load',done);wc.off('destroyed',done);res()}
    wc.once('did-finish-load',done);wc.once('destroyed',done)
   })
   if(wc.isDestroyed()||!wc.getURL().startsWith(canvas?origin+'/canvas':'beetool://'+id+'/'))throw Error('请先打开目标工具')
   if(canvas&&(getProfile()!==profile||tools.get(key)!==w||Date.now()>=sendBefore||new URL(wc.getURL()).pathname!==route))throw Error('画布或工作区已变化，未发送图片。')
   if(testing&&canvas)console.log('开始单次导入')
   const result=await wc.mainFrame.executeJavaScript('('+sendRaster.toString()+')('+JSON.stringify(data)+','+canvas+','+JSON.stringify(route)+','+sendBefore+')',true)
   if(testing&&canvas)console.log('图片导入结果',result)
   if(result==='unverified')throw Error('已发送图片，未确认节点生成。请先查看画布，避免重复导入。')
   if(result==='missing')throw Error('工具未显示图片入口，请打开编辑页')
   return {ok:true,imported:true}
  }finally{loading.delete(wc)}
 }
 let copying=false
 ipcMain.handle('beedesk:canvas-version',async(ev,x)=>{
  const w=tools.get(key),profile=getProfile()
  const valid=()=>w&&!w.isDestroyed()&&getProfile()===profile&&ev.sender===w.webContents&&ev.senderFrame===ev.sender.mainFrame&&ev.senderFrame?.url.startsWith(origin+'/canvas')
  if(!valid()||copying)throw Error('正在保存，或画布已切换。')
  copying=true
  try{return await require('./canvas-versions.cjs').run(profile,x,Access.ensure,valid)}
  finally{copying=false}
 })
 ipcMain.handle('beedesk:studio-tool',(ev,id,input)=>{
  const w=tools.get(key)
  if(!w||w.isDestroyed()||ev.sender!==w.webContents||ev.senderFrame!==ev.sender.mainFrame||!ev.senderFrame.url.startsWith(origin+'/'))throw Error('画布来源无效')
  if(id==='workbench'){showDesk?.();return {ok:true}}
  if(!toolIds.has(id))throw Error('工具尚未启用')
  return deadlines(open(id,input),39000,'本次未确认导入，请检查工具窗口，避免重复添加。')
 })
 const launch=input=>{
  const id=({canvas:key,vector:'bibi-vector'})[input?.target]
  if(typeof id!=='string')throw Error('请选择画布或矢量工具')
  return deadlines(open(id,input),id===key?112000:32000,input?.shared?'尚未确认对话，请查看画布当前状态。':'图片尚未载入，请查看画布当前状态。')
 }
 return Object.assign(launch,{sync:agent.sync,current:agent.current,delta:agent.delta})
}
module.exports={create}




