'use strict'
// A model's text, filenames in chat, or a notification alone cannot prove delivery.
// This evidence belongs to one in-memory turn and never crosses IPC.
const path=require('node:path'),fs=require('node:fs'),privacy=require('./privacy.js')
const stamp=Symbol.for('beedesk.local.receipt.052')
function identity(st){return [st.dev,st.ino,st.ctimeMs,st.mtimeMs,st.size].join(':')}
function capture(root,file){
 try{
  const rel=path.relative(root,file)
  if(!rel||path.isAbsolute(rel)||rel.split(path.sep).includes('..')||privacy.blockedPath(rel)||fs.realpathSync(file)!==file)return
  const stat=fs.lstatSync(file)
  if(!stat.isFile()||stat.nlink!==1||!stat.size)return
  return {file,identity:identity(stat)}
 }catch{}
}
function attach(run,proof){
 if(!proof)return
 run.details??={}
 Object.defineProperty(run.details,stamp,{value:proof,configurable:true})
}
function take(result,root,items){
 const proof=result.details?.[stamp]
 if(!proof)return
 delete result.details[stamp]
 if(result.kind!=='error')return
 const item=items.find(f=>f.size>0&&path.join(root,f.rel)===proof.file)
 return item&&capture(root,proof.file)?.identity===proof.identity?{item,proof}:null
}
function finish(result,items,candidate,root,valid){
 const ready=items.filter(it=>it.size>0&&['静态检查通过','结构检查通过','文件已核对'].includes(it.status))
 if((result.kind!=='error'&&result.kind!=='stopped')||!ready.length||!valid())return
 const details=result.details??={}
 details.fileOutcome='partial'
 // A tool refusal is not an explicit user cancellation. Only an ACP end_turn
 // with a completed, previously authorized edit is eligible for a file receipt.
 // Documents with a missing resource or a partial write stay marked incomplete.
 if(!candidate||!ready.includes(candidate.item)||items.some(it=>!it.size||!ready.includes(it))||
    !['静态检查通过','结构检查通过'].includes(candidate.item.status)||
    capture(root,candidate.proof.file)?.identity!==candidate.proof.identity||!valid())return
 details.fileOutcome='saved'
 result.fileReceipt=true
 result.kind='done'
 result.text='已保存 '+String.fromCharCode(96)+candidate.item.rel+String.fromCharCode(96)+'，可在交付结果中预览。'
 result.deliveryNote=['文件已核对。后续有一项操作未执行。',result.deliveryNote].filter(Boolean).join(' ')
}
module.exports={capture,attach,take,finish,identity}
