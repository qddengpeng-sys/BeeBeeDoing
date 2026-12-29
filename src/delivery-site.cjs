'use strict'
// Snapshot only statically referenced local resources. Do not crawl directories,
// execute page scripts, follow external URLs or serve a live filesystem.
const {randomUUID}=require('node:crypto')
const {Script}=require('node:vm')
const {zip}=require('./office-package.cjs')
const MB=1048576
const attrs=/\b(src|href|poster|srcset)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi
const urls=/\burl\(\s*(?:"([^"]+)"|'([^']+)'|([^)'"]+))\s*\)/gi
const val=m=>m.slice(1).find(v=>v!=null)
const nameOf=url=>decodeURIComponent(url.pathname.slice(1))
const siteOrigin='https://preview.invalid/'
function resolve(base,raw){
 const value=raw.trim().replace(/&amp;/gi,'&')
 if(!value||/^(?:#|data:|blob:|mailto:|tel:)/i.test(value))return null
 const url=new URL(value,base)
 if(url.origin+'/'!==siteOrigin||value.includes('\\')||value.startsWith('/')||/^\w+:/.test(value))throw Error()
 if(url.pathname.endsWith('/'))url.pathname+='index.html'
 return url
}
async function snapshot(site,resource){
 const start=new URL(site.entry,siteOrigin)
 const anchors=new Map(),links=[]
 const files=new Map(),pending=new Map([[nameOf(start),start]]),errors=new Set(),notes=new Set()
 let bytes=0
 function add(base,value){
  if(!value)return
  let url
  try{url=resolve(base,value)}catch{errors.add('存在外部、绝对或无效资源路径，请改用相对路径。');return}
  if(!url)return
  try{
   const name=nameOf(url)
   if(/(?:^|\/)(?:\.|$)|[\\:\x00-\x1f]/.test(name)||pending.size>=2000&&!pending.has(name))throw Error()
   pending.set(name,url)
  }catch{errors.add('资源名称无效或文件数超过 2000。')}
 }
 function css(url,s){
  for(const match of s.matchAll(urls))add(url,val(match))
  for(const m of s.matchAll(/@import\s+["']([^"']+)["']/gi))add(url,m[1])
 }
 function js(url,s,module){
  if(!s.trim())return
  if(module||/\b(?:export|import)\s/.test(s))notes.add('模块脚本请在预览中核对。')
  else try{new Script(s)}catch{errors.add('脚本存在语法错误。')}
  for(const m of s.matchAll(/(?:\bfrom|\bimport\s*\(?|\bfetch\s*\()\s*["']([^"']+)["']/g))add(url,m[1])
  if(/\bfetch\s*\(|\.src\s*=|\bimport\s*\(/.test(s))notes.add('动态资源需手动核对。')
 }
 for(const [name,url] of pending){
  const r=await resource(site.base,url)
  if(r.code!==200||!r.body.length){
   const leaf=name.split('/').at(-1)
   const safe=leaf.length<90&&/^[\p{L}\p{N} _.()-]+$/u.test(leaf)&&!require('./privacy.js').reason(leaf)&&!require('./privacy.js').blockedPath(leaf)
   errors.add('缺少、为空或不可读取的资源'+(safe?'「'+leaf+'」':'')+'。')
   continue
  }
  bytes+=r.body.length
  if(bytes>128*MB){errors.add('静态资源合计超过 128 MB。');break}
  if(r.masked)notes.add('网页预览和导出已局部脱敏，原文件未改动。'+(r.report||''))
  files.set(name,r)
  if(!/\.(?:html?|m?js|css|svg)$/i.test(name))continue
  if(r.body.length>4*MB){errors.add('单个网页或脚本超过 4 MB，无法完整检查。');continue}
  const text=r.body.toString('utf8')
  if(/\.css$/i.test(name)){css(url,text);continue}
  if(/\.m?js$/i.test(name)){js(url,text,/\.mjs$/i.test(name));continue}
  const clean=text.replace(/<!--[\s\S]*?-->/g,'').replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,(_,a,s)=>{
   if(!/\btype\s*=\s*["'](?:application\/(?:ld\+)?json|importmap|text\/template)/i.test(a))js(url,s,/\bmodule\b/i.test(a))
   return '<script'+a+'></script>'
  })
  if(/\.html?$/i.test(name)&&(!/<[a-z][^>]*>/i.test(clean)||/<script\b(?![^>]*><\/script>)/i.test(clean)))errors.add('页面缺少有效标记或脚本未闭合。')
  // Inspect actual style syntax only. A paragraph may discuss url(foo.png).
  for(const node of clean.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/ig))css(url,node[1])
  const ids=new Set()
  anchors.set(name,ids)
  for(const tag of clean.matchAll(/<[a-z][^>]*>/ig)){
   for(const m of tag[0].matchAll(/\s(style|fill|stroke|filter|clip-path|mask|id|name)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/ig)){
    const raw=val(m.slice(1))
    if(/^(?:id|name)$/i.test(m[1]))ids.add(raw)
    else css(url,raw)
   }
  }
  for(const match of clean.matchAll(/<(img|image|use|source|video|audio|link|script|track|iframe|area|a)\b[^>]*>/ig)){
   for(const attr of match[0].matchAll(attrs)){
    const ref=val(attr.slice(1))
    if(/^(a|area)$/i.test(match[1])){
     if(!ref||/^(?:[a-z][\w+.-]*:|\/\/)/i.test(ref))continue
     if(ref.includes('#')&&!ref.endsWith('#')){
      try{const u=new URL(ref,url);if(u.pathname.endsWith('/'))u.pathname+='index.html'
       links.push([nameOf(u),decodeURIComponent(u.hash.slice(1))])}catch{notes.add('有锚点无法识别。')}
     }
     if(ref.startsWith('#'))continue
    }
    if(/^srcset$/i.test(attr[1])){
     if(/^data:/i.test(ref)){notes.add('请核对多分辨率图片。');continue}
     for(const v of ref.split(','))add(url,v.trim().split(/\s+/)[0])
    }else add(url,ref)
   }
  }
 }
 const broken=links.filter(([page,id])=>anchors.has(page)&&!anchors.get(page).has(id))
 if(broken.length)notes.add('有 '+broken.length+' 处页内链接未找到目标，请核对动态内容。')
 return {files,entry:nameOf(start),errors:[...errors],notes:[...notes]}
}
function bundle(data,single){
 const {files,entry,errors}=data
 if(errors.length)throw Error(errors.join(' '))
 if(!single)return zip(Object.fromEntries([...files].map(([k,v])=>{
  if(!/\.html?$/i.test(k))return [k,v.body]
  const base=new URL(k.split('/').map(encodeURIComponent).join('/'),siteOrigin)
  // A directory URL works under the local server. The extracted file://
  // copy needs the index filename to open that same page directly.
  const html=v.body.toString('utf8').replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>|<(?:a|area)\b[^>]*>/ig,tag=>{
   if(!/^<(?:a|area)\b/i.test(tag))return tag
   return tag.replace(/(\shref\s*=\s*["']?)([^"'<>\s?#]*\/)(?=[?#"'\s>])/i,(all,field,ref)=>{
    try{const url=resolve(base,ref);return url&&files.has(nameOf(url))?field+ref+'index.html':all}catch{return all}
   })
  })
  return [k,Buffer.from(html)]
 })))
 if(files.size===1)return files.get(entry).body
 // Self-contained posters use inline styles and scripts. Do not change JS
 // execution order by inlining external scripts, modules or linked styles.
 const base=new URL(entry.split('/').map(encodeURIComponent).join('/'),siteOrigin)
 const embedded=new Set([entry])
 let output=0
 function replace(all,ref){
  const url=resolve(base,ref)
  if(!url)return all
  const key=nameOf(url),asset=files.get(key)
  const mime=asset?.headers['Content-Type']
  if(!asset||!/^image\/(?:png|jpeg|webp|avif|gif|x-icon)$/.test(mime)||url.hash)throw Error('有独立脚本、样式或其他配套资源，请使用 ZIP。')
  output+=asset.body.length
  if(output>24*MB)throw Error('内嵌资源过大，请使用 ZIP。')
  embedded.add(key)
  return all.replace(ref,'data:'+mime+';base64,'+asset.body.toString('base64'))
 }
 let html=files.get(entry).body.toString('utf8')
 if(/\bsrcset\s*=|<base\b/i.test(html))throw Error('页面使用复杂资源路径，请使用 ZIP。')
 const css=text=>text.replace(urls,(...a)=>replace(a[0],val(a.slice(0,4))))
 html=html.replace(/<!--[\s\S]*?-->|<(script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>|<[a-z][^>]*>/ig,(tag,raw)=>{
  if(raw)return raw.toLowerCase()==='style'?css(tag):tag
  if(tag.startsWith('<!--'))return tag
  if(/^<(?:img|image|video|source|link)\b/i.test(tag))tag=tag.replace(attrs,(...a)=>replace(a[0],val(a.slice(1,5))))
  return tag.replace(/\s(?:style|fill|stroke|filter|mask|clip-path)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/ig,css)
 })
 if(embedded.size!==files.size)throw Error('有未内嵌的资源，请使用 ZIP。')
 return Buffer.from(html.replace(/img-src 'self';/g,"img-src 'self' data:;"))
}
async function browser(data,shell,current){
 if(data.errors.length)throw Error(data.errors.join(' '))
 const token='/'+randomUUID()+'/'
 const server=require('node:http').createServer((req,res)=>{
  try{
   const url=new URL(req.url,'http://'+host)
   if(req.method!=='GET'||req.headers.host!==host||url.host!==host||!current()||!url.pathname.startsWith(token))throw Error()
   const file=data.files.get(decodeURIComponent(url.pathname.slice(token.length))+(url.pathname.endsWith('/')?'index.html':''))
   if(!file)throw Error()
   res.writeHead(200,{...file.headers,'X-DNS-Prefetch-Control':'off','Content-Security-Policy':file.headers['Content-Security-Policy']+'; sandbox allow-scripts allow-same-origin'})
   res.end(file.body)
  }catch{res.writeHead(404);res.end()}
 })
 let host,timer
 const stop=()=>{clearTimeout(timer);server.close();server.closeAllConnections?.()}
 await new Promise((ok,bad)=>{
  server.once('error',bad)
  server.listen(0,'127.0.0.1',ok)
 })
 try{
  host='127.0.0.1:'+server.address().port
  if(!current())throw Error()
  timer=setTimeout(stop,600000)
  timer.unref?.()
  await shell.openExternal('http://'+host+token+data.entry.split('/').map(encodeURIComponent).join('/'))
  return stop
 }catch{stop();throw Error('系统浏览器无法打开本地预览。')}
}
module.exports={snapshot,bundle,browser}
