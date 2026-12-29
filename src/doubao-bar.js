'use strict'
const el=id=>document.getElementById(id)
for(const id of ['desk','chat','work','reload'])el(id).onclick=()=>window.pageBar.command(id)
window.pageBar.listen(({host,note,error})=>{
 el('origin').textContent=host
 el('tip').textContent=note||'请在网页内登录和发送，额度和回复以豆包显示为准。'
 el('title').textContent=error?'暂时无法显示豆包网页':'正在打开豆包'
 el('help').textContent=error?'可以手动重新打开「豆包对话」，或返回工作台。工作台未重发消息。':'工作台不会自动提交对话、草稿或附件。'
})
