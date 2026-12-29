'use strict'
// Only original text from the saved message can be selected. Never eval it or
// take a destination, executable suffix, or file name from the response.
const path=require('node:path')
const fs=require('node:fs')
const access=require('./access.cjs'),privacy=require('./privacy.js')
const {randomUUID}=require('node:crypto')
const ext={html:'html',html5:'html',css:'css',js:'js',javascript:'js',typescript:'ts',ts:'ts',markdown:'md',md:'md',json:'json',csv:'csv',xml:'xml',txt:'txt',text:'txt',python:'py',py:'py',sql:'sql',jsx:'jsx',tsx:'tsx'}
function block(text,index){
 const pieces=text.split('\x60\x60\x60')
 if(!Number.isSafeInteger(index)||index<0||index*2+2>=pieces.length)return
 const src=pieces[2*index+1],tag=src.match(/^([a-zA-Z0-9+_.#-]*)\r?\n/)
 const lang=(tag?.[1]||'').toLowerCase()
 return {content:tag?src.slice(tag[0].length):src,extension:Object.hasOwn(ext,lang)?ext[lang]:'txt'}
}
function page(text){
 if(typeof text!=='string'||text.length>2e6||privacy.reason(text))return
 const source=text.includes('\x60\x60\x60')?(text.split('\x60\x60\x60').length===3?block(text,0)?.content:''):text
 if(!source||!/^(\s*<!doctype\s+html\s*>)?\s*<html\b[^>]*>[\s\S]*<body\b[^>]*>[\s\S]*<\/body>\s*<\/html>\s*$/i.test(source)||source.match(/<html\b/gi)?.length!==1)return
 return source
}
function store(root,output,label='回答'){
 if(output?.extension==='html'&&typeof output.content==='string'&&output.content.length<=2e6){
  const safe=require('./web-reply.cjs').forDelivery(output.content,'html')
  output={...output,content:safe.text,masked:safe.masked}
 }
 if(!output||!Object.values(ext).includes(output.extension)||typeof output.content!=='string'||!output.content.trim()||output.content.length>2e6||output.content.includes('\0')||output.content.includes('[敏感信息已拦截]'))throw Error('请选择完整且不含敏感资料的文本。')
 privacy.assert(output.content)
 if(fs.realpathSync(access.ensure(root))!==root)throw Error('成果目录发生变化。')
 const name=label+'-'+randomUUID().slice(0,8)+'.'+output.extension
 const file=access.ensure(path.join(root,name))
 fs.writeFileSync(file,output.content,{flag:'wx',mode:0o600})
 const stats=fs.lstatSync(file)
 if(!stats.isFile()||stats.size!==Buffer.byteLength(output.content))throw Error('文件大小不符，请先核对。')
 return {name,rel:name,ext:output.extension,mtime:stats.mtimeMs,size:stats.size,status:output.masked?'已脱敏另存':'已另存'}
}
function selected(db,x,folder){
 const chat=db.chats.find(c=>c.id===x?.chat&&!c.removed&&c.provider!=='snapshot')
 const msg=chat?.messages.find(m=>m.role==='assistant'&&m.run===x.run&&x.run&&!m.error)
 if(!msg?.text||!db.runs.some(r=>r.id===x.run&&r.chat===x.chat&&['已完成','待验收','已验收'].includes(r.state)))throw Error('请选择已完成的回复。')
 const output=x.block===null?{extension:'md',content:msg.text}:block(msg.text,x.block)
 return {...store(folder(chat.id),output),chat:chat.id}
}
module.exports={block,store,selected,page}
