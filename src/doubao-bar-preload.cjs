'use strict'
const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('pageBar',{
 command:id=>ipcRenderer.send('doubao-bar:command',id),
 listen:fn=>ipcRenderer.on('doubao-bar:state',(_,state)=>fn(state))
})
