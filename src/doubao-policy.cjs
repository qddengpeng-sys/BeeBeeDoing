'use strict'
// Only fixed entry points may be requested by the local UI. Accept no
// prompt, account, return URL, tracking information or local file path.
const origins=new Set(['www.doubao.com','doubao.com','accounts.doubao.com','passport.doubao.com'])
function allowed(value){
 if(typeof value!=='string'||!/^https:\/\//i.test(value)||/[\x00-\x20\x7f\\]/.test(value))return false
 const authority=value.slice(8).split(/[/?#]/,1)[0]
 if(!/^[a-z0-9.-]+(?::443)?$/i.test(authority))return false
 try{
  const u=new URL(value)
  return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&origins.has(u.hostname)
 }catch{return false}
}
function link(name){
 return name==='chat'?'https://www.doubao.com/chat/':name==='work'?'https://www.doubao.com/work':''
}
function preferences(partition){
 return {partition,sandbox:true,nodeIntegration:false,nodeIntegrationInWorker:false,nodeIntegrationInSubFrames:false,
  contextIsolation:true,webSecurity:true,allowRunningInsecureContent:false,webviewTag:false,devTools:false,
  spellcheck:false,plugins:false,disableDialogs:true,navigateOnDragDrop:false}
}
module.exports={allowed,link,preferences}
