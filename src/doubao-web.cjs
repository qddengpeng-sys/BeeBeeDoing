'use strict'
// Official site in a workbench-owned window. No API adapter, site preload,
// DOM scripting, cookie access, account inspection or sharing of local state.
const {BrowserWindow,WebContentsView,session,ipcMain,screen}=require('electron')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {randomUUID}=require('node:crypto')
const {allowed,link,preferences}=require('./doubao-policy.cjs')
const bar=path.join(__dirname,'doubao-bar.html'),barURL=pathToFileURL(bar).href
const barHeight=62
const testPage=key=>'data:text/html;charset=utf-8,'+encodeURIComponent('<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><style>body{font:16px system-ui;text-align:center;padding:16vh;color:#383a35}p{color:#71746d}</style><h1>离线验收 · '+(key==='chat'?'对话入口':'工作官网入口')+'</h1><p>本页使用临时样本，没有连接豆包或使用账号。</p>')
function create({testing,showDesk}){
 let current=null
 function close(){
  const row=current
  if(!row)return
  if(!row.win.isDestroyed())row.win.destroy()
  if(current===row)current=null
 }
 function present(row){
  if(!row||row!==current||row.win.isDestroyed())return false
  if(!testing){
   if(row.win.isMinimized())row.win.restore()
   row.win.show()
   if(!row.remote.isDestroyed()&&row.view.getVisible?.()!==false)row.remote.focus()
  }
  return true
 }
 async function open(){
  if(current){
   const row=current
   await row.ready
   return present(row)
  }
  const partition='doubao-web-'+randomUUID()
  const isolated=session.fromPartition(partition,{cache:false})
  isolated.setPermissionCheckHandler(()=>false)
  isolated.setPermissionRequestHandler((_wc,_perm,reply)=>reply(false))
  isolated.setDevicePermissionHandler(()=>false)
  const {width,height}=screen.getPrimaryDisplay().workAreaSize
  const win=new BrowserWindow({title:'豆包工作 · 得悟工作台',show:false,center:true,backgroundColor:'#ffffff',
   width:Math.min(1280,Math.floor(width*.93)),height:Math.min(900,Math.floor(height*.92)),
   minWidth:Math.min(840,width),minHeight:Math.min(580,height),autoHideMenuBar:true,
   webPreferences:{...preferences('doubao-bar-'+randomUUID()),preload:path.join(__dirname,'doubao-bar-preload.cjs')}})
  const local=win.webContents
  const view=new WebContentsView({webPreferences:preferences(partition)})
  const remote=view.webContents
  const row={win,view,remote,local,entry:'chat',ready:null}
  current=row
  const live=()=>current===row&&!win.isDestroyed()&&!local.isDestroyed()
  const active=()=>live()&&!remote.isDestroyed()
  const status=(note='',error=false,host='')=>{
   if(!live())return
   local.send('doubao-bar:state',{host:host||(testing?'离线样本':error?'网页加载失败':'正在打开官方网页…'),note,error})
  }
  const hostname=()=>!testing&&active()&&allowed(remote.getURL())?new URL(remote.getURL()).hostname:''
  const blocked=()=>status('此链接不属于当前豆包页面支持的地址，未打开。',false,hostname())
  const failed=()=>{
   if(!live())return
   view.setVisible(false)
   status('页面暂时不可用，未切换到其他渠道。',true)
  }
  function navigate(key){
   if(!active()||!link(key))return
   row.entry=key
   const n=row.ticket=(row.ticket||0)+1
   view.setVisible(false)
   status()
   // Never reload a POST, an OAuth callback, a previous conversation or a
   // URL from the renderer. Navigation always starts from a fixed GET.
   remote.loadURL(testing?testPage(key):link(key)).catch(e=>{
    if(active()&&row.ticket===n&&e.code!=='ERR_ABORTED')failed()
   })
  }
  function action(e,key){
   if(!live()||e.sender!==local||e.senderFrame!==local.mainFrame||e.senderFrame?.url!==barURL)return
   if(key==='desk'){win.hide();showDesk();return}
   if(key==='reload'&&remote.isDestroyed()){close();void open().catch(()=>showDesk());return}
   if(key==='reload')navigate(row.entry)
   else if(link(key))navigate(key)
  }
  const layout=()=>{
   if(!active())return
   const [w,h]=win.getContentSize()
   view.setBounds({x:0,y:barHeight,width:w,height:Math.max(1,h-barHeight)})
  }
  local.setWindowOpenHandler(()=>({action:'deny'}))
  local.on('will-navigate',e=>e.preventDefault())
  local.on('before-input-event',(e,input)=>{if(input.control||input.meta){if(['+','-','=','0'].includes(input.key))e.preventDefault()}})
  local.on('render-process-gone',()=>{if(live()){close();showDesk()}})
  const permit=url=>testing?(url===testPage('chat')||url===testPage('work')):allowed(url)
  isolated.webRequest.onBeforeRequest((req,reply)=>{
   if(testing)return reply({cancel:!permit(req.url)})
   if(req.resourceType==='mainFrame')return reply({cancel:!allowed(req.url)})
   reply({cancel:!/^https:|^wss:|^data:|^blob:/i.test(req.url)})
  })
  const download=(event,item,source)=>{
   if(testing||!active()||source!==remote||!allowed(remote.getURL())||
      !/^(https:|blob:https:)/i.test(item.getURL()))return event.preventDefault()
   item.setSaveDialogOptions({title:'保存豆包文件',defaultPath:path.basename(item.getFilename())})
  }
  isolated.on('will-download',download)
  const guard=(e,url,inPlace,mainFrame)=>{
   if(mainFrame===false)return
   if(!permit(url)){e.preventDefault();blocked()}
  }
  remote.on('will-navigate',guard)
  remote.on('will-redirect',guard)
  remote.on('will-attach-webview',e=>e.preventDefault())
  remote.setWindowOpenHandler(({url,postBody})=>{
   // Keep official HTTPS links in the isolated page. Do not transfer
   // submitted forms, hand URLs to another app or create privileged windows.
   if(!testing&&active()&&!postBody&&allowed(url)){
    setImmediate(()=>{if(active())remote.loadURL(url).catch(e=>{if(e.code!=='ERR_ABORTED')failed()})})
   }else blocked()
   return {action:'deny'}
  })
  remote.on('did-navigate',(_,url,code)=>{
   if(!active())return
   if(!permit(url)||code>=400)return failed()
   view.setVisible(true)
   status('',false,testing?'离线样本':new URL(url).hostname)
  })
  remote.on('did-fail-load',(_,code,desc,url,main)=>{if(main&&code!==-3)failed()})
  remote.on('render-process-gone',failed)
  remote.on('zoom-changed',e=>e.preventDefault())
  remote.on('destroyed',()=>{if(live())failed()})
  ipcMain.on('doubao-bar:command',action)
  win.on('closed',()=>{
   if(current===row)current=null
   ipcMain.removeListener('doubao-bar:command',action)
   isolated.removeListener('will-download',download)
   if(!remote.isDestroyed())remote.close({waitForBeforeUnload:false})
   isolated.closeAllConnections().catch(()=>{})
  })
  win.contentView.addChildView(view)
  view.setVisible(false)
  layout()
  win.on('resize',layout)
  row.ready=win.loadFile(bar).then(()=>{
   if(!active())return false
   navigate('chat')
   return present(row)
  }).catch(()=>{if(live())close();throw Error('无法打开豆包网页窗口。')})
  return row.ready
 }
 return {open,close,...(testing?{sample:()=>current}:{})}
}
module.exports={create}
