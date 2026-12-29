'use strict'
// A WorkBuddy response may itself be the requested deliverable. Never treat
// general chat, a tool invocation, or an incomplete turn as a file operation.
const fs=require('node:fs/promises')
const path=require('node:path')
const privacy=require('./privacy.js')
const {direct,multi}=require('./html-reference.js')
const {randomUUID}=require('node:crypto')
function accepts(params,file,raw,count,docs){
 return params.provider==='workbuddy'&&!params.generate&&file===true&&docs===0&&(direct(raw,count)||multi(raw,count))
}
const htmlFile=item=>/\.html?$/i.test(item.rel)&&item.size>0
function page(text,rel,routes=[]){
 if(typeof text!=='string'||!text||text.length>1000000||text.includes('[敏感信息已拦截]')||privacy.reason(text))return null
 const design=Array.isArray(rel),paths=design?rel:[rel]
 let html=text.trim(),note=''
 const fence=String.fromCharCode(96).repeat(3)
 const parts=html.split(fence)
 if(parts.length===3){
  const [prefix,block,suffix]=parts
  if(!/^[ \t]*(?:html5?)?[ \t]*\r?\n/i.test(block))return null
  html=block.replace(/^[ \t]*(?:html5?)?[ \t]*\r?\n/i,'').trim()
  note=[prefix.trim(),suffix.trim()].filter(Boolean).join('\n')
 }else if(parts.length!==1)return null
 if(design){
  // A model can return the raw document with short surrounding prose.
  const match=html.match(/^([^<>]*?)(<(?:!doctype\s+html\s*>\s*<)?html\b[\s\S]*<\/html\s*>)([^<>]*)$/i)
  if(match){
   html=match[2]
   note=[note,match[1].trim(),match[3].trim()].filter(Boolean).join('\n')
  }
  if(/^<html\b/i.test(html))html='<!doctype html>\n'+html
  if((html.match(/<html(?:\s|>)/ig)||[]).length!==1)return null
 }
 if(!/^<!doctype\s+html\s*>\s*<html(?:\s[^<>]*)?>\s*<head\s*>/i.test(html)||
    !/<\/head>\s*<body(?:\s[^<>]*)?>/i.test(html)||!/<\/body>\s*<\/html>$/i.test(html)||
    (html.match(/<!doctype\b/gi)||[]).length!==1||html.includes('\0'))return null
 // Standalone poster documents use only the selected image and inline styles.
 // Never open or evaluate the reply here. The normal preview remains isolated.
 const inspection=design?html.replace(/\sxmlns(?::xlink)?\s*=\s*(["'])http:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xlink)\1/gi,''):html
 if(/<\s*(?:base|link|iframe|object|embed|frame|applet|portal)\b|<meta\b[^>]*http-equiv|@import\b|file:|https?:\/\/|javascript:|\/\/localhost\b|\/Users\/|\.\.[/\\]/i.test(inspection))return null
 if(!design&&/<\s*form\b/i.test(html))return null
 if(design&&(/(?:\b(?:action|formaction)\s*=|<script\b[^>]*\bsrc\s*=|<\s*(?:animate|set)\b[^>]*attributeName\s*=\s*["']?(?:href|src)|\b(?:srcset|ping)\s*=)/i.test(html)))return null
 const srcs=[...html.matchAll(/\b(?:src|href|poster|srcset)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))|url\(\s*["']?([^"')\s]+)["']?\s*\)/ig)].map(m=>m.slice(1).find(v=>v!=null))
 const reference=s=>paths.includes(s.replace(/^\.\//,''))
 const hasAssets=srcs.some(reference)
 if((!design&&!hasAssets)||srcs.some(s=>!reference(s)&&!s.startsWith('#')&&!routes.includes(s.split(/[?#]/,1)[0])))return null
 if(design){
  const body=html.split(/<body(?:\s[^<>]*)?>/i)[1].replace(/<!--[\s\S]*?-->|<(?:style|script)\b[^>]*>[\s\S]*?<\/(?:style|script)>/gi,'')
  // Reject an empty page or a full screenshot passed off as editable UI.
  if(!/<(?:a|button|input|textarea|details|select|nav|label|h[1-6]|p|li|article|table|svg|canvas)\b/i.test(body)&&
    !body.replace(/<[^>]*>/g,'').trim())return null
 }
 const csp='<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; base-uri \'none\'; form-action \'none\'; img-src \'self\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; connect-src \'none\'; frame-src \'none\'; object-src \'none\'">'
 return {html:html.replace(/<head\s*>/i,'<head>'+csp),note,hasAssets}
}
// The strict fast path is an optimization, never the only way to deliver.
// Never let a model choose a destination. Source is plain text, not executable.
async function save(cwd,asset,result,ready,render){
 const recovery=require('./webpage-recovery.cjs')
 const design=Array.isArray(asset),assets=design?asset:[asset]
 const paths=assets.map(a=>a.rel)
 const text=result.text
 if(!text||typeof text!=='string'||text.includes('[敏感信息已拦截]')||privacy.reason(text))return null
 const id=randomUUID().slice(0,8),sourceName='网页源码-'+id+'.txt'
 const name=(design?'设计稿还原-':'海报-')+id+'.html'
 async function write(filename,value){
  privacy.assert(value)
  for(const asset of assets){
   const input=await fs.lstat(asset.dest)
   if(!input.isFile()||input.nlink!==1||input.dev!==asset.stat.dev||input.ino!==asset.stat.ino||
      input.ctimeMs!==asset.stat.ctimeMs||input.size!==asset.stat.size)throw Error('本轮配图已变更')
  }
  if(!await ready())throw Error('目录已变更')
  const out=await fs.open(path.join(cwd,filename),'wx',0o600)
  try{
   await out.writeFile(value,'utf8')
   const written=await out.stat()
   if(written.nlink!==1||written.size!==Buffer.byteLength(value))throw Error('写入未完成')
  }finally{await out.close()}
 }
 const all=recovery.extractAll(text)
 if(all.length>1){
  await write(sourceName,text.replaceAll('\0','\uFFFD'))
  // Supplied labels are route aliases, never filesystem paths. Keep each
  // document's CSS/JS in that document, even when another page fails.
  const names=all.map((_,i)=>i?name.replace(/\.html$/,'-'+(i+1)+'.html'):name)
  const routes=new Map()
  function route(alias,i){
   if(!alias||privacy.blockedPath(alias))return
   const key=alias.toLowerCase()
   if(!routes.has(key))routes.set(key,names[i])
   else if(routes.get(key)!==names[i])routes.set(key,'')
  }
  for(const [i,p] of all.entries())route(p.label,i)
  if(!routes.has('index.html'))route('index.html',0)
  for(const [i,target] of names.entries()){
   if(!routes.has('page-'+(i+1)+'.html'))route('page-'+(i+1)+'.html',i)
   if(!routes.has('page'+(i+1)+'.html'))route('page'+(i+1)+'.html',i)
   route(target,i)
  }
  const aliases=[...routes.entries()].filter(([,v])=>v)
  const docs=[],notes=new Set()
  for(const [i,p] of all.entries()){
   if(!await ready())throw Error('目录已变更')
   let doc
   if(!p.styles.length&&!p.scripts.length){
    const linked=p.markup.replace(/(<(?:a|area)\b[^>]*?\shref\s*=\s*["'])(?:\.\/)?([^:/\\?#"']+\.html?)(?=["'#?])/ig,
     (m,before,alias)=>routes.get(alias.toLowerCase())?before+routes.get(alias.toLowerCase()):m)
    doc=page(linked,paths,names)
    if(doc&&(recovery.scriptIssue(doc.html)||/\b(?:fetch\s*\(|import\s*\(|from\s+["']|XMLHttpRequest|sendBeacon|WebSocket)\b/i.test(doc.html)))doc=null
   }
   if(!doc)try{doc=await recovery.recover(p,paths,false,render,aliases)}catch{}
   if(!doc)continue
   if(doc.note)notes.add(doc.note)
   docs.push({...doc,name:names[i]})
  }
  if(!docs.length)return {name:sourceName,sourceName,sourceOnly:true,hasAssets:true}
  if(docs.length!==names.length)notes.add('有 '+(names.length-docs.length)+' 页仅保留源码。')
  // Alternate links let the static exporter include unlinked pages from the
  // same request without walking the chat's other files or older versions.
  const head=docs[0].name
  for(const doc of docs){
   const related=doc.name===head?docs.slice(1):[docs[0]]
   const links=related.map(d=>'<link rel="alternate" href="'+d.name+'">').join('')
   await write(doc.name,doc.html.replace(/<\/head\s*>/i,links+'</head>'))
  }
  return {name:head,names:docs.map(v=>v.name),note:[...notes].join(' '),sourceName,hasAssets:true,partial:docs.some(d=>d.partial)}
 }
 let doc=page(text,design?paths:paths[0]),backup=false
 if(!doc||recovery.scriptIssue(doc.html)||/\b(?:fetch\s*\(|import\s*\(|from\s+["']|XMLHttpRequest|sendBeacon|WebSocket)\b/i.test(doc.html)){
  if(!recovery.extract(text))return null
  await write(sourceName,text.replaceAll('\0','\uFFFD'))
  backup=true
  try{doc=await recovery.recover(text,paths,!design,render)}catch{doc=null}
  if(!doc)return {name:sourceName,sourceName,sourceOnly:true,hasAssets:true}
 }
 await write(name,doc.html)
 return {name,note:doc.note,sourceName:backup?sourceName:null,hasAssets:backup||doc.hasAssets,partial:doc.partial}
}
module.exports={accepts,htmlFile,page,save}
