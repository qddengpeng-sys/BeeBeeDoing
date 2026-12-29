'use strict'
// WorkBuddy's standalone page is a single file, not a stream of independent
// chat messages. All changes below are to the actual bytes that will be
// saved. The normal privacy checks still run on that file and on preview.
const privacy=require('./privacy.js')
const account=require('./page-numbers.cjs')
const numbers='银行卡或账户号码'
const arity={M:2,L:2,H:1,V:1,C:6,S:4,Q:4,T:2,A:7,Z:0}
function coords(data,kind){
 if(data.length>120000||privacy.reason(data)!==numbers)return data
 // Do not reformat arbitrary strings, long integers or card-style groups.
 if(!/^[\d\s,.\-+mMlLhHvVcCsSqQtTaAzZ]+$/.test(data)||
    /(?:^|[^\d])\d{4}(?:[ \t-]\d{4}){2}/.test(data))return data
 const path=kind==='d'
 if(path&&!/^\s*m/i.test(data)||!path&&/[a-z]/i.test(data))return data
 let out='',end=0,count=0,group='',need=path?0:2
 const complete=()=>!need||count>0&&count%need===0
 for(const token of data.matchAll(/[a-z]|[-+]?(?:\d+\.?\d*|\.\d+)/ig)){
  const v=token[0],gap=data.slice(end,token.index)
  if(!/^[\s,]*$/.test(gap))return data
  end=token.index+v.length
  if(/[a-z]/i.test(v)){
   if(!complete())return data
   group=v.toUpperCase();need=arity[group];count=0
   out+=v
  }else{
   if(!need||!/^[-+]?(?:\d{1,4}(?:\.\d{0,10})?|\.\d{1,10})$/.test(v))return data
   if(group==='A'&&[3,4].includes(count%7)&&!/^[01]$/.test(v))return data
   out+=(count?',':'')+v;count++
  }
 }
 if(!complete()||data.slice(end).trim())return data
 return out
}
function css(value){
 // Only lengths/percentages in layout declarations. Preserve strings, URLs,
 // comments, custom text, attribute values, JS and all plain prose verbatim.
 return value.replace(/(?:^|[;{])\s*(?:--[\w-]+|background(?:-size|-position(?:-[xy])?)?|(?:min-|max-)?(?:width|height)|padding(?:-[a-z]+)?|margin(?:-[a-z]+)?|left|top|bottom|right|inset|transform(?:-origin)?|translate|clip-path|object-position|aspect-ratio|border-radius|font-size|line-height|gap|flex-basis|grid-template-(?:rows|columns))\s*:[^;{}]*/gi,rule=>{
  if(/["'\\@]|\/\*|\*\/|url\s*\(/i.test(rule))return rule
  return rule.replace(/(^|[:\s,(])([-+]?\d{0,5}\.\d{13,24})(?=%|(?:px|em|rem|vw|vh|vmin|vmax|deg)\b|[,)\s]|$)/ig,
   (_,gap,n)=>gap+String(Number(Number(n).toFixed(8))))
 })
}
function markup(s){
 // Do not match HTML-looking text inside raw script/style or comments.
 return s.replace(/<!--[\s\S]*?-->|<(script|textarea|title|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<[a-z][^<>]{0,16000}>/gi,(tag,raw)=>{
  if(raw)return raw.toLowerCase()==='style'?tag.replace(/(>)([\s\S]*)(<\/style\s*>)/i,(_,a,body,b)=>a+css(body)+b):tag
  if(tag.startsWith('<!--'))return tag
  const svg=/^<(?:path|polygon|polyline)\s/i.test(tag)
  const attrs=/\s([a-z][\w:.-]*)\s*=\s*("[^"]*"|'[^']*'|[^\s"'=<>]+)/gi
  return tag.replace(attrs,(attr,key,lit)=>{
   const q=lit[0],quoted=q==='"'||q==="'",value=quoted?lit.slice(1,-1):lit
   key=key.toLowerCase()
   const update=v=>v===value?attr:' '+key+'='+q+v+q
   if(quoted&&svg&&(key==='d'||key==='points'))return update(coords(value,key))
   if(quoted&&key==='style')return update(css(value))
   return attr
  })
 })
}
function failure(type){
 return {error:'返回的网页中检测到疑似'+type+'。为保护资料，本轮未保存网页，也没有自动重发。请让模型将相关内容留空。'}
}
function review(source,asset=false){
 if(typeof source!=='string'||!source.trim())return {error:'本轮未收到网页内容，未自动重发。'}

 if(!asset&&source.length>1000000)return {error:'网页回复超过单页保存上限，请将页面拆分后制作。没有自动重发。'}
 if(/^data:image\//i.test(source.trimStart()))return {error:'收到的内容不是完整的 HTML 文档。未自动重发。'}
 let text=source,masked=false,report=''
 if(asset||/<html\b/i.test(text)&&/<\/html\s*>/i.test(text)){
  // A labelled account earlier in the document can take precedence over
  // the coordinate match. Always process valid geometry before masking.
  text=markup(text)
  if(text.includes('[敏感信息已拦截]')){
   text=text.replaceAll('[敏感信息已拦截]','••••')
   masked=true
  }
  const safe=account.clean(text)
  text=safe.text
  masked=masked||safe.masked
  report=safe.report||''
  const visibleIssue=account.issue(text)
  if(visibleIssue)return failure(visibleIssue)
 }else{
  const type=privacy.reason('\n'+text)
  if(type)return failure(type)
 }
 return {text,masked,...(report?{report}:{})}
}
// The selected site may have been written by a native tool. Only serve
// cleaned bytes to the preview, exports and history, never edit that original.
function forDelivery(source,ext){
 const wrapper=/^m?js$/i.test(ext)?'script':ext==='css'?'style':''
 const begin=wrapper?'<'+wrapper+'>':'',end=wrapper?'</'+wrapper+'>':''
 const checked=review(begin+source+end,true)
 if(checked.error)throw Error('这份网页资源无法安全读取。')
 if(wrapper&&(!checked.text.startsWith(begin)||!checked.text.endsWith(end)))throw Error('资源结构不完整。')
 const text=wrapper?checked.text.slice(begin.length,-end.length):checked.text
 privacy.assert(text)
 return {text,masked:checked.masked,...(checked.report?{report:checked.report}:{})}
}
module.exports={review,forDelivery}
