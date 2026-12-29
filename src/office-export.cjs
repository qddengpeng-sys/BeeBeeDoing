'use strict'
const fs=require('node:fs/promises'),path=require('node:path')
const {randomUUID}=require('node:crypto')
const privacy=require('./privacy.js')
const {docx,xlsx,span}=require('./office-package.cjs')
const pptx=require('./office-slides.cjs')
const writers={docx,pptx,xlsx}
const formats={
 docx:{pattern:/(?:\bword\b|\bdocx?\b|文档文件|文字文档)/i,label:'Word',schema:'{"title":"标题","sections":[{"heading":"小标题","paragraphs":["段落正文"]}]}，1 至 250 节，每节 1 至 150 段。'},
 pptx:{pattern:/(?:\bpptx?\b|\bpowerpoint\b|幻灯片|演示文稿|演示文件)/i,label:'PowerPoint',schema:'{"title":"演示名称","slides":[{"title":"本页标题","points":["本页要点"]}]}，最多 200 个小节，每节 1 至 30 条短句。超过 5 条自动分到续页。标题各不超过 26 个汉字，要点各不超过 60 个汉字，均不得换行。'},
 xlsx:{pattern:/(?:\bexcel\b|\bxlsx?\b|工作簿|电子表格)/i,label:'Excel',schema:'{"title":"表格名称","columns":["项目","数量"],"rows":[["示例",1]]}，1 至 128 列，1 至 10000 行，总计最多 80000 个单元格，行宽与表头一致。单元格仅限文字、数字或 null。'}
}
function select(params,file,request){
 if(!['workbuddy','codex','api'].includes(params.provider)||file!==true||params.generate||params.posterPage||typeof request!=='string')return ''
 const s=require('./work-intent.js').prepare(request.normalize('NFKC').split(/(?:^|\n)\s*参考以下回复中的设计要求/)[0])
 if(!require("./work-intent.js").fileRequest?.(request)&&/不要|无需|不必|暂不|先不|别做|先别|只要|只需|仅需|只写|只讨论|如何|怎么|为什么|教程|大纲|只分析|提示词|网页|网站|\b(?:html?|csv|pdf|json|markdown)\b/i.test(s))return ''
 const matches=Object.keys(formats).filter(ext=>formats[ext].pattern.test(s))
 return matches.length===1?matches[0]:''
}
function instruction(ext){
 const {label,schema}=formats[ext]
 const extras={
  docx:'每节可加 "table":[["项目","预算"],["甲","20"]]，第一行为表头，等宽 1–12 列，最多 500 行，均为文字。',
  pptx:'如需插入本轮 JPG 或 PNG 参考图，可在对应页添加 "image":1（按本轮图片序号，从 1 开始），图文页每条要点最多 32 个汉字。无图片时省略。',
  xlsx:'如需对比图表且有 1–200 行数据，可在顶层加 "chart":{"category":1,"value":2}，使用从 1 开始的列序号，可加 "kind":"line" 折线或 "bar" 条形，默认柱形。数值列须全部为数字。'
 }
 return '用户要求交付可编辑的 '+label+' 文件。有用户指定的模板或旧版文件时，优先使用原生工具在新副本保留原结构、原生可编辑文本、图片和图表。若已用原生工具生成完整的 .'+ext+'，直接说明成果即可。若无法原生写入，工作台可代为生成。请仅返回一个 json 代码块，按下面结构填写本轮全部实际内容，勿使用占位词、路径、公式、宏或凭据。'+schema+extras[ext]+' 可以使用顶层字段 accent 指定可复用的品牌主题色（六位十六进制，不带井号）。按用户指定语言填写。不要声称尚未生成的文件已经交付。'
}
function check(v){if(!v)throw Error('办公数据格式不符')}
function shape(x,keys,optional=[]){
 check(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>keys.includes(k)||optional.includes(k))&&keys.every(k=>Object.hasOwn(x,k)))
}
function text(v,max=8000){
 check(typeof v==='string'&&v.trim()&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufffe\uffff\ud800-\udfff]/u.test(v)&&!v.includes('[敏感信息已拦截]'))
 privacy.assert(v)
}
function line(v,width){text(v,width);check(!/[\r\n\t]/.test(v)&&span(v)<=width)}
function list(a,max,visit){check(Array.isArray(a)&&a.length>0&&a.length<=max);a.forEach(visit)}
function parse(ext,raw){
 check(typeof raw==='string'&&raw.length<=1500000&&Object.hasOwn(formats,ext))
 privacy.assert(raw)
 const fence=String.fromCharCode(96).repeat(3)
 const parts=raw.trim().split(fence)
 check(parts.length===1||parts.length===3&&/^\s*(?:json)?[ \t]*\r?\n/i.test(parts[1]))
 const payload=parts.length===1?parts[0]:parts[1].replace(/^\s*(?:json)?[ \t]*\r?\n/i,'')
 const d=JSON.parse(payload)
 check(d&&typeof d==='object')
 text(d.title,180)
 const accent=d.accent
 if(accent!==undefined){check(typeof accent==='string'&&/^[a-f0-9]{6}$/i.test(accent));delete d.accent}
 if(ext==='docx'){
  shape(d,['title','sections'])
  list(d.sections,250,s=>{
   shape(s,['heading','paragraphs'],['table']);text(s.heading,240);list(s.paragraphs,150,p=>text(p))
   if(s.table!==undefined)list(s.table,500,r=>{
    list(r,12,value=>text(value,256))
    check(r.length===s.table[0].length)
    privacy.assert(r.join(''))
    r.forEach((v,i)=>privacy.assert(s.table[0][i]+'：'+v))
   })
  })
 }else if(ext==='pptx'){
  shape(d,['title','slides']);line(d.title,62)
  list(d.slides,200,s=>{
   shape(s,['title','points'],['image']);line(s.title,56)
   if(s.image!==undefined)check(Number.isInteger(s.image)&&s.image>=1&&s.image<=60)
   list(s.points,30,t=>line(t,s.image?64:120))
  })
  d.slides=d.slides.flatMap(slide=>{
   const pages=[]
   for(let i=0;i<slide.points.length;i+=5)pages.push({...slide,points:slide.points.slice(i,i+5),continuation:i/5})
   return pages
  })
  check(d.slides.length<=300)
 }else{
  shape(d,['title','columns','rows'],['chart'])
  list(d.columns,128,c=>text(c,128))
  check(d.rows?.length*d.columns.length<=80000)
  list(d.rows,10000,r=>{
   check(Array.isArray(r)&&r.length===d.columns.length)
   for(const v of r){
    if(v===null||v==='')continue
    if(typeof v==='number'){check(Number.isFinite(v)&&Math.abs(v)<1e13);continue}
    text(v,2048)
   }
   privacy.assert(r.join(' '))
   privacy.assert(r.join(''))
   d.columns.forEach((k,i)=>{if(r[i]!==null&&r[i]!=='')privacy.assert(k+'：'+r[i])})
  })
  if(d.chart!==undefined){
   shape(d.chart,['category','value'],['kind']);check(['column','bar','line',undefined].includes(d.chart.kind))
   const {category,value}=d.chart
   check(category!==value&&[category,value].every(i=>Number.isInteger(i)&&i>=1&&i<=d.columns.length))
   check(d.rows.length<=200&&d.rows.every(r=>typeof r[value-1]==='number'&&r[category-1]!=null&&r[category-1]!==''))
  }
 }
 if(accent)d.accent=accent.toUpperCase()
 privacy.assertData(d)
 return d
}
async function save(ext,cwd,result,ready,images=[]){
 let parsed
 try{parsed=parse(ext,result.text)}catch(error){
  if(error.privacy)throw error
  return null
 }
 if(ext==='pptx'){
  const files=new Map()
  let total=0
  for(const slide of parsed.slides){
   if(!slide.image)continue
   const item=images[slide.image-1]
   check(item&&['image/jpeg','image/png'].includes(item.mimeType))
   if(!files.has(slide.image)){
    const bytes=Buffer.from(item.data,'base64')
    total+=bytes.length
    check(total<=24*1048576)
    const {width,height}=require('electron').nativeImage.createFromBuffer(bytes).getSize()
    check(width>0&&height>0)
    files.set(slide.image,{bytes,width,height,ext:item.mimeType.slice(6)})
   }
   slide.picture=files.get(slide.image)
  }
 }
 const bytes=writers[ext](parsed)
 const title=Array.from(parsed.title.normalize('NFKC').replace(/[^\p{L}\p{N} _-]+/gu,' ').trim()).slice(0,38).join('')
 const name=(title&&!privacy.blockedPath(title)&&!/^(?:CON|PRN|AUX|NUL|COM\d|LPT\d)$/i.test(title)?title:formats[ext].label)+'-'+randomUUID().slice(0,8)+'.'+ext
 const file=path.join(cwd,name)
 if(privacy.blockedPath(name)||!await ready())throw Error('工作区已变化')
 const h=await fs.open(file,'wx',0o600)
 try{
  const st=await h.stat()
  check(st.isFile()&&st.nlink===1&&await ready())
  await h.writeFile(bytes)
  await h.sync()
  const checkFile=await fs.lstat(file)
  check(checkFile.isFile()&&checkFile.nlink===1&&checkFile.dev===st.dev&&checkFile.ino===st.ino&&checkFile.size===bytes.length&&await fs.realpath(file)===file)
 }finally{await h.close()}
 return name
}
// A file extension alone does not prove a native tool produced a document.
// Verify the package structure without extracting or executing its contents.
async function native(ext,root,items){
 const access=require('./access.cjs')
 const {xmlParts}=require('./office-parts.cjs')
 const tests={
  docx:[['word/document.xml',/<(?:w:)?document[\s>]/]],
  pptx:[['ppt/presentation.xml',/<(?:p:)?presentation[\s>]/],[/^ppt\/slides\/slide\d+\.xml$/,/<(?:p:)?sld[\s>]/]],
  xlsx:[['xl/workbook.xml',/<(?:x:)?workbook[\s>]/],[/^xl\/worksheets\/sheet\d+\.xml$/,/<(?:x:)?worksheet[\s>]/]]
 }
 for(const it of items.filter(f=>f.ext===ext&&f.size>0).slice(0,8)){
  try{
   const file=access.ensure(path.join(root,it.rel))
   if(!file.startsWith(root+path.sep)||await fs.realpath(file)!==file)continue
   const parts=await xmlParts(file)
   if(tests[ext].every(([key,tag])=>typeof key==='string'?tag.test(parts.get(key)||''):[...parts].some(([name,xml])=>key.test(name)&&tag.test(xml))))return true
  }catch{} // Missing, incomplete or replaced package. Do not report success.
 }
 return false
}
module.exports={select,instruction,save,parse,native}
