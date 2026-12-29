'use strict'
const {app, BrowserWindow, dialog, ipcMain, session, Menu, Tray, nativeImage, Notification, shell,protocol,net}=require('electron')
const fs=require('node:fs'), path=require('node:path'),crypto=require('node:crypto'),{pathToFileURL}=require('node:url')
const Access=require('./access.cjs')
const NAME='得悟·BeeBeeDoing'
const testing=!app.isPackaged&&process.argv.includes('--isolated-test')
// Separate profile and storage partition from the original desktop distribution.
const profileRoot=Access.roots[0]
if(!Access.inside(profileRoot)){
 dialog.showErrorBox(NAME,'本机资料目录未获授权或含有链接。为避免在指定目录外写入，已停止启动。\n'+profileRoot+'\n请核对设备用户名与工作台授权路径。')
 app.exit(1)
}
const win32=process.platform==='win32'
if(testing)fs.mkdirSync(Access.ensure(profileRoot),{recursive:true,mode:0o700})
const data=testing?fs.mkdtempSync(path.join(profileRoot,'BeeDesk-Isolated-')):Access.ensure(profileRoot)
if(!win32)process.umask(0o077)
fs.mkdirSync(data,{recursive:true,mode:0o700})
app.setName(NAME);app.setPath('userData',data);app.setPath('sessionData',data)
const AI=require('./ai.cjs'),auth=require('./account.cjs').auth
const home=path.join(__dirname,'index.html'),mainURL=pathToFileURL(home).href
const validId=s=>typeof s==='string'&&/^[0-9a-zA-Z_-]{1,90}$/.test(s)
let win,tray,quitting=false,profile,profilePath,lib,workfile,lastBackup=0,isReady=false
let lastCapture=0,epoch=0
const active=new Set(),tools=new Map()
const toolsPath=path.join(__dirname,'kit')
const engine=require('./engine.cjs')
const Privacy=require('./privacy.js')
const Workspace=require('./project-run.cjs')
const TurnFiles=require('./turn-files.cjs')
const DialogContext=require('./dialog-context.js')
const Buddy=require('./buddy.cjs')
Access.configure({getWindow:()=>BrowserWindow.getFocusedWindow()||win,testing})
const usageGate=Workspace.create({testing})
const doubaoWeb=require('./doubao-web.cjs').create({testing,showDesk:()=>{if(!testing)show()}})
async function probe(provider,action){
 if(testing)throw Error('离线验收不会调用真实服务。')
 const client=AI.componentPath(provider)
 if(!client)throw Error('请先安装或连接所选渠道。')
 const name=provider==='codex'?'Codex':'WorkBuddy'
 const initial=epoch
 const accepted=await Access.confirm({provider:name,kind:action,targets:[client],
  text:'运行上列组件，向 '+name+' 查询登录状态、可用模型或订阅信息。本次不发送对话或附件，不生成内容。',valid:()=>initial===epoch})
 if(!accepted||AI.componentPath(provider)!==client)throw Error('已取消或组件发生变化，没有查询。')
 return client
}
async function openObject(file,kind='在本机打开'){
 if(testing)throw Error('离线验收不打开外部程序。')
 if(Privacy.blockedPath(file))throw Error('已拦截敏感路径。')
 if(!Access.inside(file)){
  const target=fs.realpathSync(file)
  if(!await Access.confirm({kind,targets:[file,target],text:'用系统默认方式打开指定对象。外部应用将独立运行。'})||fs.realpathSync(file)!==target)throw Error('已取消或位置已变化。')
 }
 return shell.openPath(file)
}
const pendingChats=new Set()
let buddyCatalog=null
async function buddyModels({refresh=false}={}){
 if(testing)return {ok:false,models:[],error:'验收不连接账户'}
 if(!refresh)return buddyCatalog||{ok:true,models:[],defaultModel:''}
 await probe('workbuddy','刷新模型')
 const result=await AI.channels({action:'inspect',provider:'workbuddy'})
 const data=result?.checks?.workbuddy
 if(data?.ok){buddyCatalog=data;push('buddyModels',data);return data}
 return {ok:false,models:[],error:data?.message||result?.error||'连接尚未就绪'}
}
const seedCatalog=require('./codex-list.json')
let catalog={ok:true,...seedCatalog}
let preferred={provider:'codex',model:seedCatalog.defaultModel}
function defaults(prefs){
 preferred={provider:prefs?.provider==='workbuddy'?'workbuddy':'codex',model:prefs?.provider==='workbuddy'?Buddy.identifier(prefs?.buddyModel):require('./codex-models.cjs').identifier(prefs?.codexModel)||catalog.defaultModel}
}
async function models({refresh=false}={}){
 if(!refresh||testing)return catalog
 await probe('codex','刷新模型')
 const initial=epoch, result=await AI.models({refresh:true})
 if(initial!==epoch)throw Error('工作区已切换')
 if(result.ok){
  catalog={...result,checkedAt:Date.now()}
  const cache=path.join(profilePath,'Codex可选模型.json')
  try{Access.atomic(cache,JSON.stringify(catalog))}catch{}
  push('models',catalog)
 }
 return result.ok?catalog:result
}
function updateMenus(code){
   const labels=({
    'zh-CN':['打开得悟工作台','新增日程','完全退出','设置','编辑','窗口'],
    'zh-TW':['開啟得悟工作臺','新增行程','結束程式','設定','編輯','視窗'],
    en:['Open BeeBeeDoing','New event','Quit','Settings','Edit','Window'],
    ru:['Открыть BeeBeeDoing','Новое событие','Выйти','Настройки','Правка','Окно'],
    es:['Abrir BeeBeeDoing','Nuevo evento','Salir','Ajustes','Edición','Ventana'],
    pt:['Abrir BeeBeeDoing','Novo evento','Sair','Configurações','Editar','Janela'],
    ja:['BeeBeeDoing を開く','新規予定','終了','設定','編集','ウインドウ']
   })[code]
   if(tray&&!tray.isDestroyed())tray.setContextMenu(Menu.buildFromTemplate([{label:labels[0],click:show},{label:labels[1],click:()=>{show();push('new')}},{type:'separator'},{label:labels[2],role:'quit'}]))
   Menu.setApplicationMenu(Menu.buildFromTemplate([{label:NAME,submenu:[{role:'about'},{label:labels[3],accelerator:'CmdOrCtrl+,',click:()=>{show();push('settings')}},{type:'separator'},{role:'hide'},{role:'quit'}]},{label:labels[4],submenu:[{role:'undo'},{role:'redo'},{type:'separator'},{role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'}]},{label:labels[5],submenu:[{role:'minimize'},{role:'close'},{role:'togglefullscreen'},{role:'front'}]}]))
}
const language=require('./language.cjs').create(data,app,testing?null:(...args)=>net.fetch(...args),code=>{
 updateMenus(code)
 const w=tools.get('infinite-canvas')
 if(w&&!w.isDestroyed())w.webContents.send('beedesk:language',code)
})
const studio=require('./studio.cjs').create({tools,toolWindow,testing,getLanguage:()=>language.code,bridge,getProfile:()=>profilePath,showDesk:show,AI:{...AI,models,buddyModels},engine,mask,active,getDefaults:()=>preferred,files:(x,w)=>files(x,undefined,w)})
const files=require('./files.cjs').create({getWindow:()=>win,getProfile:()=>profilePath,testing,studio,folder})
const delivery=require('./delivery.cjs').create({getWindow:()=>win,getProfile:()=>profilePath,testing,mask})
const kit=['bibi-vector','bibi-beauty','bibi-format','image-watermark','image-compress','image-stitch','image-cutout','image-upscale','image-recolor','bibi-color','bibi-crop','color-convert','px-convert','size-guide']
protocol.registerSchemesAsPrivileged([{scheme:'beedelivery',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true}},{scheme:'beecanvas',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}},{scheme:'beetool',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}}])
if(!app.requestSingleInstanceLock()){app.quit()}else{
app.on('second-instance',show)
app.on('activate',show)
app.on('window-all-closed',()=>{})
app.on('before-quit',event=>{
 if(quitting)return
 if(!testing){
  const running=active.size||pendingChats.size
  if(running||tools.size){
   const warning=[running&&('有 '+running+' 项任务仍在处理，退出将停止本机接收，已发出的请求仍可能计费。'),tools.size&&'画布或设计工具尚未关闭，请先保存编辑内容。'].filter(Boolean).join('\n')
   if(dialog.showMessageBoxSync({type:'warning',message:'确定退出工作台？',detail:warning,buttons:['返回工作台','仍然退出'],defaultId:0,cancelId:0})!==1){event.preventDefault();show();return}
  }
 }
 quitting=true
})
app.on('will-quit',()=>{doubaoWeb.close();AI.close()})
app.whenReady().then(boot).catch(e=>{if(testing)console.error('隔离验收未通过',e.stack,'样本位置',data);else dialog.showErrorBox(NAME,'启动失败：'+e.message);app.exit(1)})
}
function show(){if(win&&!win.isDestroyed()){if(win.isMinimized())win.restore();win.show();win.focus()}}
function push(...args){if(win&&!win.isDestroyed())win.webContents.send('push',...args)}
// Changes are always committed by the workbench, never by a second JSON writer.
const bridgeRequests=new Map()
function bridge(action,data){
 if(!isReady||!win||win.isDestroyed())throw Error('工作台尚未就绪。')
 const id=crypto.randomUUID(),origin=epoch
 return new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>{
   bridgeRequests.delete(id)
   reject(Error('暂未收到工作台确认，请核对原对话，不要重复发送。'))
  },['start','replyImage'].includes(action)?600000:15000)
  bridgeRequests.set(id,result=>{
   clearTimeout(timeout)
   if(origin!==epoch||!result?.ok)reject(Error(result?.error||'工作区已切换。'))
   else resolve(result)
  })
  push('shared',{id,action,payload:{...data,epoch}})
 })
}
function guard(e){if(!win||win.isDestroyed()||e.sender!==win.webContents||!e.senderFrame||e.senderFrame!==win.webContents.mainFrame||e.senderFrame.url!==mainURL)throw Error('请求来源无效')}
function setProfile(){
 doubaoWeb.close()
 profile=null;buddyCatalog=null;epoch++;lastBackup=0;isReady=false
 profilePath=Access.ensure(path.join(data,'spaces','local'))
 fs.mkdirSync(profilePath,{recursive:true,mode:0o700})
 workfile=Access.ensure(path.join(profilePath,'工作台.json'))
 AI.configure({dir:profilePath,testing})
 catalog={ok:true,...seedCatalog}
 try{
   const saved=JSON.parse(fs.readFileSync(path.join(profilePath,'Codex可选模型.json'),'utf8'))
   const safe=require('./codex-models.cjs').summarize(saved.models.map(m=>({...m,displayName:m.name})))
   if(safe.models.length)catalog={ok:true,...safe,checkedAt:Number(saved.checkedAt)||0}
 }catch{}
 defaults()
 const sourceEpoch=epoch
 lib=require('./library.cjs').create(profilePath,source=>{
  if(epoch!==sourceEpoch)throw Error('工作区已改变')
  return files({},source)
 })
}
function parseDB(s){
 const val=JSON.parse(s)
 if(val?.schema!==1||!['projects','tasks','chats','assets','runs','summaries'].every(k=>Array.isArray(val[k])&&val[k].every(x=>x&&typeof x==='object'&&!Array.isArray(x)&&validId(x.id)))||!val.prefs||typeof val.prefs!=='object')throw Error('资料格式不匹配')
 for(const p of val.projects)if(typeof p.name!=='string'||!Array.isArray(p.decisions||[]))throw Error('项目数据损坏')
 for(const c of val.chats)if(typeof c.title!=='string'||!Array.isArray(c.messages))throw Error('对话数据损坏')
 for(const t of val.tasks)if(typeof t.title!=='string')throw Error('任务数据损坏')
 return val
}
function safeCopy(src,dst){
 const value=Privacy.clean(parseDB(fs.readFileSync(src,'utf8')))
 fs.writeFileSync(dst,JSON.stringify(value),{flag:'wx',mode:0o600})
}
function snapshot(){
 if(!fs.existsSync(Access.ensure(workfile)))return
 const dir=Access.ensure(path.join(profilePath,'备份'))
 fs.mkdirSync(dir,{recursive:true})
 const t=new Date()
 const slot='星期'+t.getDay()+'-'+(t.getHours()<12?'上午':'下午')+'.json'
 const dst=path.join(dir,slot)
 if(!fs.existsSync(dst)||Date.now()-fs.statSync(dst).mtimeMs>24*3600000){
   const tmp=dst+'.'+Date.now()+'.next';safeCopy(workfile,tmp);fs.renameSync(tmp,dst)
 }
}
function saveDB(s){
 if(!isReady)throw Error('工作区未就绪')
 if(typeof s!=='string'||Buffer.byteLength(s)>192*1024*1024)throw Error('索引超过 192 MB，请另存当前备份后分批整理历史对话')
 const value=Privacy.clean(parseDB(s))
 s=JSON.stringify(value)
 if(Date.now()-lastBackup>1800000){snapshot();lastBackup=Date.now()}
 Access.atomic(workfile,s);defaults(value.prefs)
 studio.sync(value)
 return true
}
async function toolWindow(id){
 if(!kit.includes(id))return
 if(tools.has(id)){tools.get(id).show();return}
 const moduleRoot=path.join(toolsPath,id)
 const entry=path.join(moduleRoot,id==='image-cutout'?'dist':'app','index.html')
 if(!fs.statSync(entry,{throwIfNoEntry:false})?.isFile()||fs.realpathSync(entry)!==entry)
  throw Error(language.code==='en'?'This design tool is optional and not included in the source edition.':'此设计工具为选装组件，开源版未附带。')
 const partition='persist:design-'+path.basename(profilePath)
 const ses=session.fromPartition(partition)
 if(!ses.protocol.isProtocolHandled('beetool')) {
  ses.protocol.handle('beetool',async req=>{
   const url=new URL(req.url)
   if(!kit.includes(url.hostname))return new Response(null,{status:404})
   const root=path.join(toolsPath,url.hostname)
   const file=path.resolve(root,'.'+decodeURIComponent(url.pathname))
   if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.realpathSync(file).startsWith(fs.realpathSync(root)+path.sep)||!fs.statSync(file).isFile())return new Response(null,{status:404})
   return net.fetch(pathToFileURL(file).href)
  })
  ses.setPermissionRequestHandler((_,__,cb)=>cb(false))
  ses.webRequest.onBeforeRequest((r,cb)=>cb({cancel:! /^(beetool:|data:|blob:|about:)/.test(r.url)}))
  ses.on('will-download',(_,item)=>item.setSaveDialogOptions({title:'保存设计成果',defaultPath:path.join(app.getPath('downloads'),path.basename(item.getFilename()))}))
 }
 const w=new BrowserWindow({width:1250,height:810,minWidth:800,minHeight:570,show:!testing,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,partition}})
 tools.set(id,w);w.on('closed',()=>tools.delete(id))
 w.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 w.webContents.on('will-navigate',(ev,url)=>{if(!url.startsWith('beetool://'+id+'/'))ev.preventDefault()})
 try{await w.loadURL('beetool://'+id+'/'+(id==='image-cutout'?'dist':'app')+'/index.html')}
 catch{if(!w.isDestroyed())w.close();throw Error('设计工具加载失败，请检查组件。')}
}
function inform(title,text,task){
 if(testing||!Notification.isSupported())return
 const n=new Notification({title,body:text,silent:true})
 n.on('click',()=>{show();push('notice',task)})
 n.show()
}
function folder(id){
 if(!validId(id))throw Error('会话编号无效')
 return Workspace.rootFor(profilePath,id)
}
function plain(v,n=500){return typeof v==='string'?v.slice(0,n):''}
function readConversations(text){
 const raw=JSON.parse(text)
 if(!Array.isArray(raw))throw Error('请选择导出包内的 conversations.json')
 let size=0,skipped=0,partial=0
 const chats=[]
 for(const item of raw){
  const map=item?.mapping
  if(!map||typeof map!=='object'){skipped++;continue}
  let key=item.current_node
  const seen=new Set(),chain=[]
  while(typeof key==='string'&&Object.hasOwn(map,key)&&!seen.has(key)){
   seen.add(key);let node=map[key],m=node?.message,role=m?.author?.role
   if(['assistant','user'].includes(role)&&m?.metadata?.is_visually_hidden_from_conversation!==true){
    const parts=m?.content?.parts
    const text=Array.isArray(parts)?parts.filter(x=>typeof x==='string').join('\n'):''
    if(!text||text.length>60000||parts.some(x=>typeof x!=='string'))partial++
    if(text)chain.push({role,text:mask(text.slice(0,60000)),time:Number(m.create_time)*1000||0})
   }
   key=node?.parent
  }
  if(!chain.length){skipped++;continue}
  size+=JSON.stringify(chain).length
  if(size>15000000||chats.length>=3000)throw Error('单批对话超出轻量导入范围，请选择较小的分卷')
  const external=crypto.createHash('sha256').update(String(item.conversation_id||item.id||JSON.stringify(chain))).digest('hex')
  chats.push({id:'snap_'+external,title:mask(plain(item.title,180))||'导出对话',provider:'snapshot',draft:'',projectId:'',messages:chain.reverse(),updated:Number(item.update_time)*1000||0})
 }
 return {chats,partial,skipped}
}
function mask(t){return Privacy.redact(String(t??''))}
async function request(act,x){
 switch(act){
 case 'bridgeResult':{
   const complete=bridgeRequests.get(x.id)
   if(complete){bridgeRequests.delete(x.id);complete(x.result)}
   return true
 }
 case 'language':return language.save(x)
 case 'regionLanguage':{
  if(!testing&&!await Access.confirm({kind:'按所在地区推荐语言',targets:['https://www.cloudflare.com/cdn-cgi/trace'],text:'查询一次网络所在国家或地区，对方会看到当前 IP 地址。不会发送资料或对话。'}))return {code:language.code,via:'default'}
  return language.detect()
 }
 case 'atCanvas':return studio.current()===x
 case 'load':{
  let db=null
  if(fs.existsSync(Access.ensure(workfile)))db=Privacy.clean(parseDB(fs.readFileSync(workfile,'utf8')))
  isReady=true
  defaults(db?.prefs)
  const roots=Access.activeRoots()
  return {db,catalog,platform:process.platform,arch:process.arch,sendPrograms:testing?{}:{workbuddy:AI.componentPath('workbuddy'),codex:AI.componentPath('codex')},outputRoot:path.join(profilePath,'成果'),permissionRoots:Access.roots.map(p=>({path:p,active:roots.includes(p)})),lang:language.code,firstUse:!db&&!profile&&!language.chosen&&!testing,version:app.getVersion(),startChats:process.argv.includes('--show-conversations'),testing,user:profile,epoch,available:testing?{}:AI.info(),hasPlan:false,canResume:false}
 }
 case 'auth':return auth(x?.action)
 case 'license':return openObject(path.join(__dirname,'..','third-party'))
 case 'openFolder': return openObject(profilePath)
 case 'output':return openObject(folder(x))
 case 'tool':await toolWindow(x);break
 case 'lib':if(typeof x.action!=='string'||x.action==='stage-drop')throw Error('无效的资源请求');return await lib(x.action,x.args)
 case 'alert':inform('得悟·BeeBeeDoing',plain(x.text,140),x.task);break
 case 'doubaoWeb':{
  if(x!==undefined||!isReady||quitting)throw Error('仅支持从工作台打开豆包官方网页。')
  try{return await doubaoWeb.open()}catch{throw Error('暂时无法打开豆包网页，原对话已保留。')}
 }
 case 'client':if(!testing&&['ChatGPT','WorkBuddy'].includes(x)){
   if(!win32)return openObject('/Applications/'+x+'.app','启动 '+x)
   const url=x==='ChatGPT'?'https://chatgpt.com/':'workbuddy://home'
   if(await Access.confirm({kind:'打开 '+x,targets:[url],text:'仅打开应用或网站，不附带当前会话。'}))await shell.openExternal(url)
   return true
 }break
 case 'history':return require('./history.cjs').run(x,{win,readConversations,testing,profilePath})
 case 'local':return engine.local(x)
 case 'files':{
  if(x?.action==='resolve'){const {inputs,...shared}=await files({...x,internal:false});return shared}
  return files(x)
 }
 case 'delivery':return delivery(x)
 case 'buddySetup':{
   const details=Buddy.setup({testing,reset:x?.reset===true})
   return {...details,program:!testing&&details.found?AI.componentPath('workbuddy'):''}
 }
 case 'buddyOpen':{
  if(testing)throw Error('离线验收不会打开 WorkBuddy。')
  const initial=epoch
  const allowed=await Access.confirm({kind:'打开 WorkBuddy',targets:['workbuddy://home'],text:'仅切换到 WorkBuddy 首页。不会附带指令、对话或附件，也不会替你发送。',valid:()=>initial===epoch})
  if(!allowed)return false
  await shell.openExternal('workbuddy://home')
  return true
 }
 case 'studio':return studio(x)
 case 'experts':return require('./experts.cjs').handle(x)
 case 'models':return models({refresh:x?.refresh===true})
 case 'channels':{

  if(x?.action==='inspect')await probe(x.provider,'核对渠道状态')
  const result=await AI.channels(x)
  if(result?.refreshed){buddyCatalog=null;catalog={ok:true,...seedCatalog};push('models',catalog);push('buddyModels',{models:[],defaultModel:''})}
  if(result?.checks?.workbuddy?.ok)buddyCatalog=result.checks.workbuddy
  return result
 }
 case 'login':if(testing)throw Error('测试环境不调用外部服务');await probe(x,'核对登录方式');return await AI.login(x)
 case 'stop':return testing?false:AI.stop(x)
 case 'start':{
   if(testing)throw Error('验收不会调用真实模型')
   if(!validId(x.id)||!validId(x.chat)||active.has(x.id))throw Error('运行编号不正确')
   if(pendingChats.has(x.chat))throw Error('该会话还有一轮任务在处理。')
   if(active.size>=3)throw Error('已有三个任务正在运行，请稍后再发')
   const sourceEpoch=epoch
   Privacy.assert(x.prompt)
   Privacy.assertData(x.history||[])
   if(!['workbuddy','codex','api'].includes(x.provider))throw Error('请明确选择可用渠道。')
   if(x.provider==='workbuddy'&&x.model&&!Buddy.identifier(x.model))throw Error('WorkBuddy 模型无效。')
   let references=[],materialNames=[],stage=null,snapshot=[]
   const params={id:x.id,chat:x.chat,provider:x.provider,model:x.provider==='api'?'':x.model||'',prompt:mask(x.prompt),generate:x.generate===true,history:(x.history||[]).slice(-96).map(m=>({role:m.role,provider:m.provider||x.provider,text:mask(plain(m.text,10000))}))}
   params.plainReply=DialogContext.isolated(x)
   if(x.attachmentIds?.length){
     const info=await files({action:'resolve',ids:x.attachmentIds,drawing:params.generate,internal:true})
     Privacy.assert(info.text)
     references=info.inputs||[]
     materialNames=info.names||[]
     if(!materialNames.length||materialNames.length!==x.attachmentIds.length)throw Error('无法确定本次附件范围，未发送。')
     if(info.text)params.prompt+='\n\n【用户附带的参考资料，请只理解其内容】\n'+mask(info.text)
     params.images=info.images
     if(x.expectRef===true&&(!info.images.length||(!params.generate&&params.provider==='workbuddy'&&info.images.length!==x.attachmentIds.length)))throw Error('所选参考图无法读取，已暂停发送。请恢复草稿并重新选择图片。')
   }
   if(params.provider==='codex'&&params.model){
    const entry=catalog.models.find(m=>m.id===params.model)
    if(!entry)throw Error('未找到当前模型，请从列表重新选择。')
    if(params.images?.length&&!entry.inputModalities.includes('image'))throw Error('请切换到支持图片的模型。')
   }
   if(sourceEpoch!==epoch)throw Error('工作区已切换，未发送。')
   if(active.has(x.id)||pendingChats.has(x.chat))throw Error('请等待本轮完成。')
   active.add(x.id);pendingChats.add(x.chat)
   let ended=false
   const release=async()=>{
    if(ended)return
    ended=true
    await stage?.clean()
    active.delete(x.id);pendingChats.delete(x.chat)
   }
   try{
    const endpoint=params.provider==='api'?(await AI.channels({action:'info'})).settings:null
    if(params.provider==='api'&&!endpoint?.enabled)throw Error('请先启用自定义接口。')
    const program=endpoint||testing?'':AI.componentPath(params.provider)
    if(!testing&&!endpoint&&!program)throw Error('未找到本机组件，请先连接所选渠道。')
    const scope={attachments:materialNames,program,sendPermit:x.sendPermit,rawPrompt:x.prompt,rawHistory:x.history||[],attachmentIds:x.attachmentIds||[],project:x.project===true,valid:()=>sourceEpoch===epoch&&active.has(x.id),
     directory:!params.generate&&(!endpoint||x.file===true)?Access.ensure(path.join(profilePath,'成果',x.chat)):''}
    if(!await usageGate.authorize(params,sourceEpoch,endpoint,scope)){
     await release()
     return {ok:false,cancelled:true,error:'未授权，未提交内容或使用额度。'}
    }
    if(!scope.valid())throw Error('工作区已切换或任务已取消。')
    if(program){
     if(AI.componentPath(params.provider)!==program)throw Error('组件位置发生变化，本次未提交。')
     params.confirmedProgram=program
    }
    if(endpoint)params.confirmedEndpoint={endpoint:endpoint.endpoint,model:endpoint.model}
    if(endpoint&&x.file===true&&!params.generate){
     // The provider receives text and selected images only. No shell, directories
     // or local documents are handed to a compatible chat completion endpoint.
     const local={...params},brief=x.prompt.split('【本次要求】\n').at(-1)
     snapshot=await delivery({action:'list',chat:x.chat})
     stage=await TurnFiles.prepare(folder(x.chat),local,[],{file:true,render:v=>require('./webpage-recovery.cjs').runInWindow(win,v),request:brief})
     if(!scope.valid())throw Error('空间已更改，未发送')
     params.prompt=local.prompt+'\n仅以回复交付完整文件内容，无需也无法调用本地程序。'
    }else if(params.plainReply&&!endpoint){
     stage=await TurnFiles.reply(profilePath,params)
     if(!scope.valid())throw Error('工作区已切换或任务已取消，未发送。')
    }else if(!params.generate&&params.provider!=='api'){
     params.workspace=folder(x.chat)
     params.permission=info=>scope.valid()?usageGate.permission({...info,valid:()=>scope.valid()&&(!info.valid||info.valid())}):Promise.resolve(false)
     snapshot=await delivery({action:'list',chat:x.chat})
     stage=await TurnFiles.prepare(params.workspace,params,references,{file:x.file,render:input=>require('./webpage-recovery.cjs').runInWindow(win,input),request:x.prompt.split('【本次要求】\n').at(-1)})
     if(!scope.valid())throw Error('工作区已切换或任务已取消，未发送。')
    }
    let tail='',redacted=false
    let collected=false
    const output=stage&&!params.plainReply?{root:scope.directory,webReply:stage?.webReply,async collect(m){
      if(collected)return m.deliveries||[]
      collected=true
      // A plain website request can also return a complete document in a
      // code fence. Only a checked, complete page may replace provisional text.
      if(stage.webReply&&m.kind==='done'&&require('./reply-asset.cjs').page(m.text))redacted=false
      const reply=mask(m.text),finished=m.kind==='done'
      m.text=reply
      try{
       const changed=await stage.collect(snapshot,()=>delivery({action:'list',chat:x.chat}),m,()=>!redacted&&scope.valid())
       m.deliveries=changed.filter(v=>!Privacy.blockedPath(v.rel))
       // Direct HTML is a file payload. Keep the collector's short receipt
       // instead of putting the entire source back into the next prompt.
       if(!params.posterPage&&!m.webReceipt&&!m.fileReceipt&&m.text!==reply&&reply&&!redacted){
        m.deliveryNote=[m.deliveryNote,mask(m.text.replace(reply,'').trim())].filter(Boolean).join('\n')
        m.text=reply
       }
       if(changed.length>m.deliveries.length)m.deliveryNote=[m.deliveryNote,'涉及敏感路径的文件未列出。'].filter(Boolean).join('\n')
       if(x.file&&m.kind==='done'&&!m.deliveries.length){
        m.kind='error'
        m.deliveryNote='本轮未检测到新增或更新的文件。已保留回答，未自动重发。'
       }
      }catch{
       stage?.retainOnError()
       if(x.file&&finished)m.kind='error'
       m.text=params.posterPage&&finished?'本轮网页保存状态待核对。':reply
       m.deliveryNote='成果清单暂时无法读取，请检查本机目录。'
      }
      m.text=mask(m.text||m.deliveryNote||'')
      if(m.deliveryNote===m.text)delete m.deliveryNote
      return m.deliveries||[]
    }}:null
    const result=await engine.start(AI,params,async m=>{
     if(sourceEpoch!==epoch){await release();return}
     if(['delta','progress','reset'].includes(m.kind)){
      if(m.kind==='progress')m.step=Privacy.clean(m.step)
      if(m.kind==='reset'){tail='';redacted=false}
      if(m.kind==='delta'){
       if(params.posterPage||redacted)return
       const joined=tail+String(m.text||'')
       if(Privacy.reason(joined)){
        redacted=true;tail=''
        const clear={id:m.id,kind:'reset',text:''};push('ai',clear);studio.delta(clear)
        m={id:m.id,kind:'delta',text:'[敏感信息已拦截]'}
       }else tail=joined.slice(-512)
      }
      push('ai',m)
      studio.delta(m)
      return
     }
     m.text=mask(m.text)
     if(output&&!collected)await output.collect(m)
     if(params.generate&&m.kind==='done'&&!m.images?.length){
       m.kind='error';m.text='未收到成图。请先查看渠道记录，避免重复生成。'
     }
     if(m.images?.length){
       try{m.images=await files({action:'store',items:m.images.map((dataUrl,i)=>({dataUrl,name:'生成图-'+(i+1)+'.png'}))},undefined,undefined,{run:x.id,chat:x.chat})}
       catch{if(m.details?.imageStatus)m.details.imageStatus.cause='storage';m.kind='error';delete m.images;m.text='已收到图片，但未能保存到本机附件区。请核对原渠道，避免重复消费。'}
     }
     await release()
     if(sourceEpoch===epoch){push('ai',m);if(m.kind==='delta')studio.delta(m)}
    },output)
    if(!result?.ok)await release()
    return result
   }catch(err){await release();throw err}
 }
 case 'saveReply':{
   if(!x||!validId(x.chat)||!validId(x.run)||pendingChats.has(x.chat))throw Error('请等待回复完成。')
   const db=parseDB(fs.readFileSync(Access.ensure(workfile),'utf8'))
   return require('./reply-asset.cjs').selected(db,x,folder)
 }
 case 'portable':case 'betaFeedback':{
   if(testing||active.size||tools.size)throw Error('请先完成运行中的任务并关闭设计工具。')
   const now=epoch,rev=fs.statSync(workfile,{throwIfNoEntry:false})?.mtimeMs
   return require('./portable.cjs').run(act,x,{app,win,dialog,profilePath,workfile,parseDB,saveDB,safeCopy,current:()=>now===epoch&&!active.size&&!tools.size&&rev===fs.statSync(workfile,{throwIfNoEntry:false})?.mtimeMs})
 }
 case 'export':{
   const src=Access.ensure(workfile),v=epoch
   const emergency=x?.epoch===v&&typeof x?.value==='string'
   if(testing)return false
   if(!emergency&&!fs.existsSync(src))throw Error('暂无数据')
   const r=await dialog.showSaveDialog(win,{title:'导出工作区备份',message:'在所选位置新建明文备份，包含已过滤的对话、安排和资源索引，不覆盖现有文件。',defaultPath:'得悟工作台-'+Date.now()+'.json',filters:[{name:'工作台备份',extensions:['json']}]})
   if(!r.canceled){
     if(Privacy.blockedPath(r.filePath))throw Error('请更换备份位置。')
     if(fs.realpathSync(path.dirname(r.filePath))!==path.dirname(r.filePath))throw Error('请指定真实目录。')
     if(epoch!==v)throw Error('已切换空间，未导出')
     if(emergency){
       const value=Privacy.clean(parseDB(x.value))
       return require('./rescue.cjs').exportIndex(value,r.filePath)
     }
     safeCopy(src,r.filePath);return true
   }
   break
 }
 case 'restore':case 'import':{
   const oldEpoch=epoch
   const r=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'JSON',extensions:['json']}]})
   if(r.canceled||oldEpoch!==epoch)return
   const f=r.filePaths[0]
   if(fs.statSync(f).size>192*1024*1024)throw Error('请选择 192 MB 以内的备份。较大备份可先选择其中需要的对话分卷。')
   const source=await fs.promises.readFile(f,'utf8')
   if(oldEpoch!==epoch)return
   if(act==='import')return readConversations(source)
   const fragment=JSON.parse(source)
   if(fragment?.format==='bee-chats-1'){
     if(!Array.isArray(fragment.chats)||fragment.chats.some(c=>!validId(c.id)||typeof c.title!=='string'||!Array.isArray(c.messages)))throw Error('分卷无效')
     return {volume:Privacy.clean(fragment.chats)}
   }
   const db=parseDB(source)
   if(active.size||tools.size)throw Error('请先结束运行并关闭设计工具')
   if(dialog.showMessageBoxSync(win,{type:'warning',message:'用这份备份替换当前工作区？',detail:'只还原工作台数据。请只选择本人的可信备份，当前资料将先留存独立副本。',buttons:['取消','还原备份'],cancelId:0,defaultId:0})===1){
    if(fs.existsSync(workfile))safeCopy(workfile,path.join(profilePath,'还原前-'+Date.now()+'.json'))
    saveDB(JSON.stringify(db));return true
   }
   break
 }
 default: throw Error('未知操作')
 }
}
async function boot(){
 setProfile()
 ipcMain.on('persist',(e,s,v)=>{try{guard(e);if(epoch!==v)throw Error('身份已改变');e.returnValue=saveDB(s)}catch(err){e.returnValue={error:err.message}}})
 ipcMain.handle('library:fromFiles',(e,paths)=>{guard(e);return lib('stage-drop',{paths})})
 ipcMain.handle('attachment:fromFile',(e,source)=>{guard(e);if(typeof source!=='string'||!path.isAbsolute(source))throw Error('无效的附件');return files({},source)})
 ipcMain.handle('composer:approve',(e,body)=>{
  guard(e)
  if(testing||!['workbuddy','codex'].includes(body?.notice?.provider))return null
  return usageGate.issue(body,epoch,{program:AI.componentPath(body.notice.provider),outputRoot:path.join(profilePath,'成果')})
 })
 ipcMain.handle('desk',async(e,act,value)=>{guard(e);return request(act,value)})
 session.defaultSession.setPermissionRequestHandler((_,__,cb)=>cb(false))
 session.defaultSession.on('will-download',(e,item)=>{
  if(!item.getURL().startsWith('blob:')||!item.getFilename().endsWith('.png')){e.preventDefault();return}
  item.setSaveDialogOptions({title:'导出画板 PNG',defaultPath:path.join(app.getPath('downloads'),path.basename(item.getFilename()))})
 })
 const {width:sw,height:sh}=require('electron').screen.getPrimaryDisplay().workAreaSize
 const width=Math.min(sw,Math.max(1200,Math.round(sw*.78))), height=Math.min(sh,Math.max(784,Math.round(sh*.86)))
 win=new BrowserWindow({title:NAME,width,height,center:true,minWidth:Math.min(970,sw),minHeight:Math.min(660,sh),show:false,...(win32?{}:{titleBarStyle:'hiddenInset',trafficLightPosition:{x:18,y:19}}),backgroundColor:'#ffffff',webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,nodeIntegration:false,contextIsolation:true,backgroundThrottling:false,devTools:testing}})
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 win.webContents.on('will-navigate',e=>e.preventDefault())
 win.webContents.on('will-prevent-unload',e=>{
   quitting=false;show()
   if(dialog.showMessageBoxSync(win,{type:'warning',message:'工作内容还没有保存',detail:'建议返回工作台，点「另存备份」保留当前内容。',buttons:['返回并保留','放弃未保存内容并关闭'],defaultId:0,cancelId:0})===1){quitting=true;e.preventDefault()}
 })
 win.on('close',e=>{
   if(!quitting){
     e.preventDefault()
     if(tray&&!tray.isDestroyed())win.hide()
     else app.quit()
   }
 })
 if(!testing){
   const im=nativeImage.createFromPath(path.join(__dirname,'media','bee-mark-256.png'))
   if(!im.isEmpty()){
     try{
       tray=new Tray(im.resize({height:18}))
       tray.setToolTip(NAME)
       tray.on('click',show)
     }catch{tray=null}
   }
 }
 updateMenus(language.code)
 win.once('ready-to-show',show)
 win.webContents.on('render-process-gone',(_,d)=>{if(!quitting&&d.reason!=='clean-exit'){AI.close();active.clear();win.reload()}})
 await win.loadFile(home)
}
