const {contextBridge,ipcRenderer,webUtils}=require('electron')
const call=(a,x)=>ipcRenderer.invoke('desk',a,x)
// Only an actual, currently dispatching user action can authorize its own draft.
let gesture=null
function capture(e){
 gesture=null
 if(!e.isTrusted||e.defaultPrevented)return
 const target=e.type==='keydown'?
  (e.key==='Enter'&&!e.repeat&&!e.isComposing&&e.keyCode!==229&&!e.shiftKey&&e.target.id==='query'?e.target:null):
  (e.button===0&&e.detail<=1?e.target.closest?.('#send'):null)
 const box=target?.closest('.compose')
 if(!box)return
 const input=box.querySelector('#query'),line=box.querySelector('.send-inline[data-notice]')
 if(!input||input.disabled||box.querySelector('#send')?.disabled||!line||!line.getClientRects().length)return
 const text=line.querySelector('summary')
 if(!text?.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))return
 const r=text.getBoundingClientRect()
 if(r.width<1||r.height<1||r.top<0||r.bottom>innerHeight)return
 try{
  const notice=JSON.parse(line.dataset.notice),raw=input.value.trim()||(notice.attachments?.length?'请分析这些附件。':'')
  if(!raw)return
  gesture={e,raw,notice}
  setTimeout(()=>{if(gesture?.e===e)gesture=null},0)
 }catch{}
}
window.addEventListener('click',capture,true)
window.addEventListener('keydown',capture,true)
contextBridge.exposeInMainWorld('desktop',{
  takeSend:turn=>{
   const one=gesture;gesture=null
   if(!one?.e.eventPhase)return null
   return ipcRenderer.invoke('composer:approve',{raw:one.raw,notice:one.notice,turn}).catch(()=>null)
  },
  stageFiles:files=>ipcRenderer.invoke('library:fromFiles',Array.from(files).map(f=>webUtils.getPathForFile(f)).filter(Boolean)),
  addFile:file=>{
   const path=webUtils.getPathForFile(file)
   return path?ipcRenderer.invoke('attachment:fromFile',path):null
  },
  pathForFile:file=>webUtils.getPathForFile(file),call,lib:(action,args)=>call('lib',{action,args}),
  save:(s,v)=>ipcRenderer.sendSync('persist',s,v),
  listen:fn=>ipcRenderer.on('push',(_,event,val)=>fn(event,val))
})

