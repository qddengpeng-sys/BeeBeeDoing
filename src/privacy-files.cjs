'use strict'
const fs=require('node:fs/promises'),path=require('node:path')
const {O_RDONLY,O_NOFOLLOW}=require('node:fs').constants
const {createHash}=require('node:crypto')
const exec=require('node:util').promisify(require('node:child_process').execFile)
const Privacy=require('./privacy.js')
const doc=require('./library-text.cjs')
const MB=1024*1024
const textExt=/^(?:md|markdown|txt|tex|html?|xhtml|svg|xml|js|jsx|ts|tsx|cjs|mjs|css|scss|less|csv|tsv|sql|py|rb|java|go|rs|swift|pl|sh|bash|zsh|c|cc|cpp|h|lua|srt|vtt|log|jsonl?|json5|toml|ya?ml|ini|rtx|r|php|vue|svelte|diff|patch|ipynb)$/i
const images=/^(?:jpe?g|gif|png|webp|heic|heif|avif|bmp|tiff?)$/i
const office=/^(?:docx|pptx|xlsx)$/i
const extOf=name=>path.extname(name).toLowerCase().slice(1)
const invalid='无法完整核对文件，请改用脱敏后的文本或图片。'
const fail=message=>{throw Object.assign(new Error(message),{privacy:true})}
const unchanged=(s,v)=>s.isFile()&&v.isFile()&&s.dev===v.dev&&s.ino===v.ino&&s.size===v.size&&s.ctimeMs===v.ctimeMs&&s.mtimeMs===v.mtimeMs
const memo=new Set(),maxRemember=96
let last=Promise.resolve()
async function scan(file,mode,bytes){
 const args=['-l','JavaScript',path.join(__dirname,'privacy-vision.js'),file,mode]
 const job=last.then(async()=>{
   try{
    if(process.platform==='win32'){
     if(!bytes&&(await fs.stat(file)).size>40*MB)fail('本机安全识别限 40 MB，请压缩或分段后再添加。')
     const report=await require('./windows-vision.cjs').read(bytes||await fs.readFile(file),mode)
     Privacy.assert(report.text)
     Privacy.assert(report.text.replace(/\n/g,' '))
     Privacy.assert(report.text.replace(/[ \t]/g,''))
     return report
    }
    const proc=exec('/usr/bin/osascript',args,{timeout:35000,maxBuffer:6*MB,encoding:'utf8',env:{PATH:'/usr/bin:/bin',LANG:'zh_CN.UTF-8'}})
    if(bytes){
     proc.child.stdin.on('error',()=>{})
     proc.child.stdin.end(bytes)
    }
    const {stdout}=await proc
    const report=JSON.parse(stdout)
    if(report.error||typeof report.text!=='string')fail(invalid)
    Privacy.assert(report.text)
    if(mode==='image')Privacy.assert(report.text.replace(/\n/g,' '))
   }catch(err){
    if(err.privacy)throw err
    if(process.platform==='win32')fail(mode==='pdf'?'本机无法安全识别此 PDF。请使用 24 页以内的未加密文档，并检查系统文字识别语言。':'本机无法安全识别图片。请检查 Windows 文字识别语言，或换用较小的 PNG、JPEG 图片。')
    fail(mode==='image'?'无法在本机核对图片，请检查格式或分辨率。':invalid)
   }
 })
 last=job.catch(()=>{})
 return job
}
async function guardImage(src){
 let bytes
 if(Buffer.isBuffer(src))bytes=src
 else{
  if(typeof src!=='string'||src.length>54*MB||!/^data:image\/(?:jpeg|jpg|png|gif|webp|heic|heif|avif|bmp|tiff?);base64,/i.test(src))fail('图片来源无法核对。')
  bytes=Buffer.from(src.slice(src.indexOf(',')+1),'base64')
 }
 if(!bytes.length||bytes.length>40*MB)fail('请先将图片压缩至 40 MB 以内。')
 const id=createHash('sha256').update(bytes).digest('hex')
 if(memo.has(id))return
 await scan('-','image',bytes)
 if(memo.size>=maxRemember)memo.delete(memo.keys().next().value)
 memo.add(id)
}
async function officeText(file,ext){
 // Also look in headers, comments, notes, hidden worksheets and deleted runs.
 // No external links are followed, archive members never touch the filesystem.
 const parts=await require('./office-parts.cjs').xmlParts(file)
 const xml=Array.from(parts.values()).join('\n')
 const words=xml.replace(/<\/(?:[\w-]+:)?(?:p|tc|c|row|sld|si|text)>/g,'\n').replace(/<[^<>]*>/g,'')
    .replace(/&#(?:x([\da-f]+)|(\d+));/gi,(_,hex,d)=>String.fromCodePoint(Math.min(0x10ffff,hex?parseInt(hex,16):Number(d))))
 Privacy.assert(words)
 const result=await doc.readOffice(file,ext,parts)
 Privacy.assert(result.text)
 return result
}
async function check(file,{purpose='send',name=path.basename(file),metadataOnly=false,preview=false}={}){
 if(typeof file!=='string'||!path.isAbsolute(file)||Privacy.blockedPath(file)||Privacy.blockedPath(name))fail('请移除凭据、账户或支付资料。')
 const ext=extOf(name),st=await fs.lstat(file)
 if(!st.isFile())fail(invalid)
 if(metadataOnly)return {ok:true,kind:'link'}
 const h=await fs.open(file,O_RDONLY|O_NOFOLLOW)
 try{
  if(!unchanged(st,await h.stat()))fail(invalid)
  const header=Buffer.alloc(Math.min(st.size,65536))
  await h.read(header,0,header.length,0)
  if(doc.privateKeyHeader(header))fail('检测到私钥，已拦截文件。')
  let kind='binary',result=null
  const pdf=header.subarray(0,1024).includes('%PDF-')
  const zip=header.toString('latin1',0,2)==='PK'
  if(pdf||ext==='pdf'){
   if(!pdf||st.size>192*MB)fail(invalid)
   result=await scan(file,'pdf')
   kind='document'
  }else if(office.test(ext)){
   if(!zip||st.size>192*MB)fail(invalid)
   result=await officeText(file,ext)
   kind='document'
  }else if(['doc','rtf','odt','ppt','xls','key','pages','numbers'].includes(ext)){
   if(ext==='key'&&!zip)fail('无法确认这是 Keynote 文件。')
   const item=await doc.extract({full:file,size:st.size,dev:st.dev,ino:st.ino,birth:st.birthtimeMs,mtime:st.mtimeMs,privacy:true})
   if(item.sensitive)fail(item.error)
   if(!item.text&&purpose==='send')fail(invalid)
   kind='document'
  }else if(images.test(ext)){
   if(st.size<=40*MB)await guardImage(await h.readFile())
   else if(st.size<=192*MB&&purpose!=='send')await scan(file,'image')
   else fail(invalid)
   kind='image'
  }else if(textExt.test(ext)||(!zip&&!header.includes(0)&&!/[\x01-\x08\x0e-\x1f\ufffd]/.test(header.toString('utf8').slice(0,-1)))){
   if(st.size>12*MB)fail('文本超过 12 MB，请分段检查后再添加。')
   const text=doc.decode(await h.readFile(),false)
   Privacy.assert(text)
   if(['json','ipynb'].includes(ext)){
    let parsed
    try{parsed=JSON.parse(text)}catch{}
    if(parsed)Privacy.assertData(parsed)
   }
   kind='text'
  }else{
   if(purpose==='send')fail('当前只能对已核对的文本、文档摘要或图片发送给 AI。')
   if(header.length&&!zip)Privacy.assert(header.toString('utf8').replace(/\x00/g,''))
  }
  if(!unchanged(st,await h.stat())||!unchanged(st,await fs.lstat(file)))fail('文件在检查中发生变化，请重新添加。')
  return {ok:true,kind,result}
 }finally{await h.close()}
}
async function inspect(file,opts){
 try{return await check(file,opts)}
 catch(error){return {ok:false,reason:error.privacy?error.message:invalid}}
}
async function guard(file,opts){
 const report=await inspect(file,opts)
 if(!report.ok)fail(report.reason)
 return report
}
module.exports={guard,inspect,guardImage}
