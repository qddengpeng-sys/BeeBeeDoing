'use strict'
;(()=>{
 let active=false
 // A normal click starts local import. Holding Option or using the alternate
 // action opens the file chooser, including when another export was detected.
 window.oneClickHistory=async function(pick=false){
  if(active){toast('正在导入聊天，请稍候');return}
  if(dirty&&!save())return
  const dest=db,space=ctx.epoch
  active=true
  toast('正在本机查找 ChatGPT 导出记录…')
  try{
   const result=await api('history',{pick:pick===true||!!pick?.altKey})
   if(dest!==db||space!==ctx.epoch)return
   if(!result||result.canceled){toast('已取消导入');return}
   if(!result.ok){
    const box=modal('聊天导入未完成','<p class="light">'+esc(result.error||'请检查导出文件。')+'</p><div class="foot"><button class="btn" id="historyPick">另选导出文件</button></div>',440)
    $('#historyPick',box).onclick=()=>{closeBox();window.oneClickHistory(true)}
    return
   }
   const existing=new Set(dest.chats.map(c=>c.id))
   const fresh=result.chats.filter(c=>{if(existing.has(c.id))return false;existing.add(c.id);return true})
   const duplicates=result.chats.length-fresh.length+result.repeated
   if(fresh.length){
    const n=dest.chats.length
    dest.chats.push(...fresh)
    if(!save()){dest.chats.length=n;return}
   }
   go('chats')
   const facts=[fresh.length?'已导入 '+fresh.length+' 条本地对话':'没有可新增的对话',duplicates?'已跳过 '+duplicates+' 条重复记录':'',result.skipped?'无法解析 '+result.skipped+' 条':'',result.partial?'含非文字或截断消息 '+result.partial+' 条':''].filter(Boolean)
   toast(facts.join(' · '))
  }catch{if(dest===db)toast('无法读取聊天导出，请确认文件权限和格式。')}
  finally{active=false}
 }
})()
