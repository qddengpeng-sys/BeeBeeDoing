'use strict'
// A page from the agent is data. Extract the markup without evaluating it.
// A source copy is saved BEFORE invoking the optional offline renderer.
const {Script}=require('node:vm')
const privacy=require('./privacy.js')
const {review}=require('./web-reply.cjs')
const fragment=/<(?:!doctype\s+html|html|head|body|main|nav|header|footer|section|article|div|form|button|svg|img|h[1-6]|p|table|canvas|style|script)\b/i
const documentStart=/<(?:!doctype\s+html|html)\b/i
function extractAll(source){
 if(typeof source!=='string'||!source.trim())return []
 const parts=[],shared={styles:[],scripts:[]}
 function add(body,hint=''){
  let start=body.search(documentStart)
  if(start<0)start=body.search(fragment)
  if(start<0)return
  let markup=body.slice(start).replace(/\n[ \t]*(?:\x60{3,}|~{3,})\s*$/,'').trim()
  // Do not split e.g. a JavaScript string containing "</html>".
  const boundary=/<!--[\s\S]*?-->|<(script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>|<\/html\s*>/gi
  let finish
  for(const m of markup.matchAll(boundary))if(/^<\/html/i.test(m[0])){finish=m.index+m[0].length;break}
  if(finish)markup=markup.slice(0,finish)
  const label=(hint+'\n'+markup.slice(0,130).match(/^<!--\s*([^>]*?)\s*-->/)?.[1]).match(/[\p{L}\p{N}_-][\p{L}\p{N}_.-]{0,70}\.html?\b/giu)?.at(-1)||''
  parts.push({markup,label,styles:[...shared.styles],scripts:[...shared.scripts],partial:!finish})
 }
 const fence=/^[ \t]*(\x60{3,}|~{3,})[ \t]*([\w.+-]*)([^\n]*)\r?\n([\s\S]*?)(?:^[ \t]*\1[ \t]*\r?$|(?![\s\S]))/gm
 let last=0
 for(const m of source.matchAll(fence)){
  const lang=m[2].toLowerCase(),body=m[4].trim()
  const hint=source.slice(Math.max(last,m.index-150),m.index).trim().split('\n').at(-1)+' '+m[3]
  last=m.index+m[0].length
  if(/^(?:html5?|htm|xml|xhtml|)$/.test(lang)&&fragment.test(body))add(body,hint+' '+(body.match(/^<!--\s*([^>]*?)\s*-->/)?.[1]||''))
  const dest=parts.at(-1)||shared
  if(lang==='css'&&!/<\/style/i.test(body))dest.styles.push(body)
  if(/^(?:js|javascript)$/.test(lang)&&!/<\/script/i.test(body))dest.scripts.push(body)
 }
 if(!parts.length){
  const starts=[]
  for(const m of source.matchAll(/<!--[\s\S]*?-->|<(script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>|(?:<!doctype\s+html[^>]*>\s*)?<html\b/gi))
   if(documentStart.test(m[0].slice(0,14))&&!m[0].startsWith('<!--')&&!m[1])starts.push(m.index)
  if(starts.length<2)add(source)
  else starts.forEach((i,j)=>add(source.slice(i,starts[j+1]||source.length)))
 }
 return parts
}
function extract(source){return extractAll(source)[0]||null}
function validScript(code){
 try{new Script(code);return true}catch{return false}
}
const scriptTags=/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi
function scriptIssue(html){
 for(const [,attrs,src] of html.matchAll(scriptTags)){
  if(!/\btype\s*=/i.test(attrs)&&src.trim()&&!validScript(src))return true
 }
 return false
}
// This function is serialized into an isolated JS world. It never attaches
// the returned nodes to a live document. Inert documents have no view.
function repairDocument({markup,styles,scripts,partial,paths,poster,aliases=[]}){
 const doc=document.implementation.createHTMLDocument('')
 if(doc.defaultView!==null)throw Error('active')
 // Keep the original root attributes, head, body and SVG namespaces.
 const inert=doc.createElement('html')
 const root=markup.match(/^\s*(?:<!doctype[^>]*>\s*)?<html\b([^<>]*)>/i)
 if(root){
  const tpl=doc.createElement('template')
  tpl.innerHTML='<div '+root[1]+'></div>'
  for(const a of tpl.content.firstElementChild?.attributes||[]){
   if(/^(?:lang|dir|class|id|style|data-[\w-]+)$/i.test(a.name))inert.setAttribute(a.name,a.value)
  }
 }
 inert.innerHTML=markup
 const head=inert.querySelector('head'),body=inert.querySelector('body')
 if(!body||!head)return null
 for(const value of styles){
  const node=doc.createElement('style');node.textContent=value;head.append(node)
 }
 for(const value of scripts){
  const node=doc.createElement('script');node.textContent=value;body.append(node)
 }
 const changed=new Set(),assets=new Set()
 function ref(name){
  let value=String(name).trim()
  if(/^#[^\s"'<>]*$/.test(value))return value
  if(/^data:image\/(?:png|jpe?g|gif|webp|avif);base64,[a-z0-9+/]+=*$/i.test(value))return value
  if(!value||/^(?:[a-z][\w+.-]*:|\/)|(?:^|[\\/])\.\.(?:[\\/]|$)|\\|[\x00-\x1f]/i.test(value))return ''
  try{value=decodeURIComponent(value.split(/[?#]/,1)[0]).replace(/^\.\/+/,'')}catch{return ''}
  if(/(?:^|[\\/])\.\.(?:[\\/]|$)|[:\\]/.test(value))return ''
  const leaf=value.split('/').pop()
  let use=paths.find(p=>p===value||p.split('/').pop()===leaf)
  const match=leaf.match(/^(?:ref(?:erence)?|design|screenshot|mockup|source|原图|设计稿)[-_ ]?(\d{0,2})\.(?:jpe?g|png|webp)$/i)
  if(!use&&match&&(match[1]||paths.length===1))use=paths[Number(match[1]||1)-1]
  if(use){assets.add(use);if(value!==use)changed.add('path');return use}
  return ''
 }
 function css(text){
  return text.replace(/@import\s+(?:url\s*\([^)]*\)|"[^"]*"|'[^']*')[^;{}]*;?/gi,()=>{changed.add('remote');return ''})
   .replace(/\burl\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"]*))\s*\)/gi,(_,one,two,three)=>{
    const value=ref(one??two??three)
    if(!value){changed.add('missing');return 'none'}
    return 'url("'+value+'")'
   })
 }
 // No base tag, automatic refresh, remote fonts, frames, service imports,
 // tracking attributes, form targets or executable file links in this copy.
 for(const node of inert.querySelectorAll('base,link,meta[http-equiv],meta[charset],iframe,frame,frameset,portal,object,embed,applet,script[src],template,animate,set,animateTransform,animateMotion')){
  if(!node.matches('meta[charset]'))changed.add('remote')
  node.remove()
 }
 for(const node of [inert,...inert.querySelectorAll('*')]){
  const tag=node.localName.toLowerCase()
  if(tag==='style')node.textContent=css(node.textContent)
  for(const a of Array.from(node.attributes)){
   const key=a.name.toLowerCase(),v=a.value
   if(key==='style'){node.setAttribute(a.name,css(v));continue}
   if(/^(?:action|formaction|target|ping|srcdoc|download|manifest|background|data-srcset|integrity|nonce)$/.test(key)){
    node.removeAttribute(a.name);changed.add('remote');continue
   }
   if(key==='srcset'){
    const picked=v.split(',').map(candidate=>ref(candidate.trim().split(/\s+/)[0])).find(Boolean)
    node.removeAttribute(a.name)
    if(picked&&!node.hasAttribute('src'))node.setAttribute('src',picked)
    continue
   }
   if(/^(?:src|href|xlink:href|poster|data-src|data-background|data-href)$/.test(key)){
    // Only the generated local names for pages actually returned this turn.
    let dest=''
    if((tag==='a'||tag==='area')&&key==='href'){
     const local=v.trim().match(/^(?:\.\/)?([^:/\\?#]+\.html?)((?:[?#][^\s<>"']*)?)$/i)
     if(local){
      let key=local[1];try{key=decodeURIComponent(key)}catch{}
      const route=aliases.find(([from])=>from.toLowerCase()===key.toLowerCase())
      if(route)dest=route[1]+local[2]
     }
    }
    if(!dest)dest=ref(v)
    if(dest)node.setAttribute(a.name,dest)
    else if(tag==='a'||tag==='area'){
     node.removeAttribute(a.name);changed.add('remote')
    }else{
     node.removeAttribute(a.name);changed.add('missing')
    }
   }
   if(/^on/i.test(key)&&/(?:location\b|window\.open\b|fetch\s*\(|https?:|file:|javascript:)/i.test(v)){
    node.removeAttribute(a.name);changed.add('remote')
   }
  }
  if(tag==='script'&&/\b(?:fetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|window\.open\s*\(|(?:window\.)?location(?:\.href)?\s*=(?!=)|(?:import\s*\(|\bfrom\s*)['"](?:https?:|\.{0,2}\/))/i.test(node.textContent)){
   changed.add('script');node.remove()
  }
 }
 if(!body.textContent.trim()&&!body.querySelector('svg,img,video,canvas,button,main,section,div,form,input'))return null
 if(poster&&!assets.size&&paths.length===1&&!body.querySelector('img[src]')){
  const image=doc.createElement('img')
  image.alt='海报原图';image.src=paths[0];image.setAttribute('style','display:block;width:100%;height:auto')
  body.prepend(image);assets.add(paths[0]);changed.add('path')
 }
 const charset=doc.createElement('meta');charset.setAttribute('charset','utf-8')
 const csp=doc.createElement('meta');csp.setAttribute('http-equiv','Content-Security-Policy')
 csp.setAttribute('content',"default-src 'none'; base-uri 'none'; form-action 'none'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; frame-src 'none'; object-src 'none'; worker-src 'none'")
 head.prepend(charset,csp)
 if(partial)changed.add('partial')
 return {html:'<!doctype html>\n'+inert.outerHTML,changed:[...changed],hasAssets:assets.size>0}
}
function runInWindow(win,input){
 if(!win||win.isDestroyed()||win.webContents.isDestroyed())throw Error('window closed')
 // Only the fixed parser is executable. The argument is a JSON value.
 const data=JSON.stringify(input).replace(/[\u2028\u2029]/g,ch=>ch==='\u2028'?'\\u2028':'\\u2029')
 return win.webContents.executeJavaScriptInIsolatedWorld(456,[{code:'('+repairDocument.toString()+')('+data+')'}])
}
async function recover(source,paths,poster,render,aliases=[]){
 const input=typeof source==='string'?extract(source):source
 if(!input||!render)return null
 const out=await render({...input,paths,poster,aliases})
 if(!out||typeof out.html!=='string'||!/<body\b/i.test(out.html)||!/<\/html>$/i.test(out.html))return null
 const changed=new Set(out.changed)
 // Compile only, never run agent code in the desktop process.
 const html=out.html.replace(scriptTags,(all,attrs,code)=>{
  if(!code.trim()||/type\s*=\s*["'](?:application\/(?:ld\+)?json|module|text\/template|importmap)/i.test(attrs)||validScript(code))return all
  changed.add('script')
  return ''
 })
 const checked=review(html,true)
 if(checked.error||privacy.reason(checked.text))return null
 const note=[changed.has('partial')&&'已保存可用部分，请核对页面末尾。',changed.has('path')&&'已重新关联本轮图片。',changed.has('missing')&&'部分配图未提供，已保留对应位置。',changed.has('remote')&&'外部资源或跳转未启用。',changed.has('script')&&'有脚本未启用，请核对交互。',checked.masked&&'已局部脱敏。'].filter(Boolean).join('')
 return {html:checked.text,note,hasAssets:out.hasAssets,partial:changed.has('partial')}
}
module.exports={extract,extractAll,scriptIssue,runInWindow,recover}
