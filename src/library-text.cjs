'use strict'
// Read a bounded excerpt only from a main-process grant. Returned text is data,
// never rendered as markup. No archive member is written to disk.
const Privacy=require('./privacy.js')
const fs=require('node:fs/promises'),path=require('node:path')
const {O_RDONLY,O_NOFOLLOW}=require('node:fs').constants
const exec=require('node:util').promisify(require('node:child_process').execFile)
const MB=1024*1024, maxText=12000
const plain=new Set('txt md markdown csv tsv json xml svg yaml yml srt vtt log'.split(' '))
const office=new Set(['docx','xlsx','pptx'])
const spotlight=new Set(['key','numbers','pages','xls','ppt'])
const canExtract=ext=>plain.has(ext)||office.has(ext)||spotlight.has(ext)||['doc','rtf','odt','pdf','ai'].includes(ext)
const privateKeyHeader=b=>b.includes('openssh-key-v1\x00')||/-----BEGIN (?:[A-Z0-9_-]+ )*PRIVATE KEY(?: BLOCK)?-----|^PuTTY-User-Key-File-\d+:/im.test(b.toString('latin1').replace(/\x00/g,''))
const fail=error=>({text:'',error})
const unavailable='原件已移动、离线或有变动，请重新收录后查看。'
const clean=s=>s.replace(/\r\n?/g,'\n').replace(/\u0000/g,'').replace(/[\x01-\x08\x0b-\x0c\x0e-\x1f]/g,'').replace(/\n{3,}/g,'\n\n').trim()
const cmd=async(bin,args,maxBuffer=8*MB)=>(await exec('/usr/bin/'+bin,args,{encoding:'utf8',timeout:8000,maxBuffer,env:{PATH:'/usr/bin:/bin',LANG:'en_US.UTF-8'}})).stdout
const unescapeXML=s=>s.replace(/&(lt|gt|quot|apos|amp|#x[\da-fA-F]{1,6}|#\d{1,7});/g,(v,k)=>{
 if(k[0]!=='#')return {lt:'<',gt:'>',quot:'"',apos:"'",amp:'&'}[k]
 const point=k[1]==='x'?parseInt(k.slice(2),16):Number(k.slice(1))
 return point<=0x10ffff&&!(point>=0xd800&&point<=0xdfff)?String.fromCodePoint(point):v
})
function *tags(xml){
 // Ignore XML directives, comments and text outside known office elements.
 // Excluding '<' from the tag run keeps malformed input linear.
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('XML')
 for(const m of xml.matchAll(/<[^<>]*>|[^<]+/g)){
  const v=m[0]
  if(v[0]!=='<'){yield {v:unescapeXML(v)};continue}
  const t=/^<(\/?)(?:[a-zA-Z0-9_-]+:)?([a-zA-Z0-9_-]+)(?=[\s/>])/.exec(v)
  if(!t)continue
  const name=t[2]
  yield {name,close:!!t[1],v}
  if(!t[1]&&v.endsWith('/>'))yield {name,close:true,v}
 }
}
const attr=(v,key)=>new RegExp('(?:^|\\s)'+key+'\\s*=\\s*["\\x27]([^"\\x27]*)["\\x27]').exec(v)?.[1]||''
function paragraphs(xml){
 let out='',inside=false,skip=0
 for(const {v,name,close} of tags(xml)){
  if(!name){if(inside&&!skip)out+=v;continue}
  if(name==='del'||name==='moveFrom')skip=Math.max(0,skip+(close?-1:1))
  if(skip)continue
  if(name==='t')inside=!close
  if(!close&&(name==='tab'||name==='br'||name==='cr'))out+=name==='tab'?'\t':'\n'
  if(close&&(name==='p'||name==='tr'||name==='sld'))out+='\n'
  if(close&&name==='tc'){if(out.endsWith('\n'))out=out.slice(0,-1);out+='\t'}
 }
 return clean(out)
}
function spreadsheet(xml){
 const strings=[]
 let entry='',inString=false,inText=false,inValue=false,kind='',cell='',col=0,skipRow=false,tab='',text='',partial=false,phonetic=false
 for(const {v,name,close} of tags(xml)){
  if(!name){
   if(inString&&inText&&!phonetic)entry+=v
   else if(inValue||inText&&!phonetic)cell+=v
   continue
  }
  if(name==='t')inText=!close
  if(name==='rPh')phonetic=!close
  if(name==='si'){
   inString=!close
   if(close)strings.push(entry)
   entry=''
  }
  if(name==='row'){
   if(close){if(!skipRow)text+='\n';skipRow=false}
   else{col=0;skipRow=/^(1|true)$/i.test(attr(v,'hidden'))}
  }
  if(name==='v')inValue=!close
  if(name==='c'&&!skipRow){
   if(!close){
    kind=attr(v,'t');cell=''
    const ref=/^[A-Z]{1,3}/.exec(attr(v,'r'))?.[0]||''
    const position=Array.from(ref).reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)||col+1
    const gap=col?Math.max(position-col,1):position-1
    tab=gap>30?'\t…\t':'\t'.repeat(gap)
    col=position
   }else{
    if(kind==='s'){
     const value=/^\d+$/.test(cell)?strings[Number(cell)]:undefined
     if(value===undefined)partial=true
     cell=value??''
    }else if(kind==='b')cell=cell==='1'?'TRUE':cell==='0'?'FALSE':''
    text+=tab+cell.replace(/[\t\r\n]+/g,' ')
   }
  }
  if(name==='worksheet'&&close)text+='\n'
  if(text.length>120000){partial=true;break}
 }
 return {text:clean(text),partial}
}
async function readOffice(file,ext,partsByName){
 const archive=partsByName||await require('./office-parts.cjs').xmlParts(file)
 const names=Array.from(archive.keys())
 const match=ext==='docx'?/^word\/document\.xml$/:ext==='xlsx'?/^xl\/worksheets\/sheet\d+\.xml$/:/^ppt\/slides\/slide\d+\.xml$/
 const parts=names.filter(n=>match.test(n)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
 if(!parts.length)throw Error('No documents')
 const chosen=parts.slice(0,64)
 if(ext==='xlsx'&&names.includes('xl/sharedStrings.xml'))chosen.unshift('xl/sharedStrings.xml')
 const xml=chosen.map(name=>archive.get(name)).join('\n')
 const result=ext==='xlsx'?spreadsheet(xml):{text:paragraphs(xml)}
 if(parts.length>64)result.partial=true
 return result
}
async function metadata(file){
 // -t uses the on-device test importer, never indexing the original.
 const raw=await cmd('mdimport',['-t','-d3',file],2*MB)
 const field=/(?:^|\n)\s*"?kMDItemTextContent"?\s*=\s*"((?:[^"\\]|\\.)*)"\s*;/.exec(raw)?.[1]
 if(!field)return ''
 return field.replace(/\\(?:[uU][0-9a-fA-F]{4}|[nrt"\\])/g,s=>s.length>2?String.fromCharCode(parseInt(s.slice(2),16)):({n:'\n',r:'\r',t:'\t','"':'"','\\':'\\'})[s[1]])
}
function decode(b,partial){
 const type=b[0]===255&&b[1]===254?'utf-16le':b[0]===254&&b[1]===255?'utf-16be':'utf-8'
 const result=new TextDecoder(type,{fatal:true}).decode(b,{stream:partial})
 if(/[\x00-\x08\x0b\x0e-\x1f]/.test(result))throw Error('Binary file')
 return result
}
function matches(g,st){
 return st.isFile()&&st.dev===g.dev&&st.ino===g.ino&&st.birthtimeMs===g.birth&&st.size===g.size&&st.mtimeMs===g.mtime
}
async function extract(g){
 if(!g||typeof g.full!=='string'||!path.isAbsolute(g.full))return fail(unavailable)
 const file=g.full,ext=path.extname(file).slice(1).toLowerCase()
 if(!canExtract(ext))return fail('暂不支持此格式的正文提取。仍可在访达中定位原件。')
 let h
 try{
  const st=await fs.lstat(file)
  if(st.isDirectory())return fail('这是文稿包，请导出为 PDF 或 Office 文档后再提取正文。')
  if(!matches(g,st)||await fs.realpath(file)!==file)return fail(unavailable)
  if(!st.size)return fail('文件为空。')
  if(!plain.has(ext)&&st.size>192*MB)return fail('文档超过 192 MB，已跳过本地正文提取。')
  h=await fs.open(file,O_RDONLY|O_NOFOLLOW)
  if(!matches(g,await h.stat()))return fail(unavailable)
  const buf=Buffer.alloc(Math.min(st.size,plain.has(ext)?65536:8192))
  const {bytesRead}=await h.read(buf,0,buf.length,0)
  const head=buf.subarray(0,bytesRead)
  if(privateKeyHeader(head))return fail('请勿在工作台中处理私钥。')
  const pdf=head.subarray(0,1024).includes('%PDF-')
  let text='',partial=false
  if(plain.has(ext)){
   partial=bytesRead<st.size
   text=decode(head,partial)
  }else if(office.has(ext)){
   const out=await readOffice(file,ext)
   text=out.text;partial=!!out.partial
  }else if(ext==='ai'||ext==='pdf'){
   if(!pdf)return fail(ext==='ai'?'AI 原件没有 PDF 兼容层，暂时无法提取文字。':'未识别到有效的 PDF 文档。')
   if(process.platform==='win32'&&st.size>40*MB)return fail('本机 PDF 识别上限为 40 MB。')
   const result=process.platform==='win32'?await require('./windows-vision.cjs').read(await h.readFile(),'pdf'):JSON.parse(await cmd('osascript',['-l','JavaScript',path.join(__dirname,'attachment-pdf.js'),file,'--text-only'],MB))
   if(result.error)return fail('PDF 无法打开或已加密。')
   text=result.text;partial=!!result.partial
  }else if(spotlight.has(ext)){
   if(ext==='key'&&head.subarray(0,2).toString()!=='PK')return fail('无法识别为 Keynote 文稿。')
   text=await metadata(file)
   partial=true
  }else text=await cmd('textutil',['-convert','txt','-noload','-nostore','-format',ext,'-stdout','--',file],2*MB)
  if(!matches(g,await h.stat())||!matches(g,await fs.lstat(file))||await fs.realpath(file)!==file)return fail(unavailable)
  text=clean(text)
  const sensitive=Privacy.reason(text)
  if(sensitive)return {text:'',sensitive:true,error:'检测到可能的'+sensitive+'，已阻止提取和引用。'}
  if(!text)return fail(pdf?'未发现可提取文字。扫描件或已转曲文字需要另行识别。':spotlight.has(ext)?'系统暂未提取到正文，请尝试导出为 PDF 或 Office 文档。':'未发现可提取的正文。')
  return {text:text.slice(0,maxText).replace(/[\ud800-\udbff]$/,''),partial:partial||text.length>maxText}
 }catch(err){
  if(['ENOENT','EACCES','EPERM','ENOTDIR','ELOOP'].includes(err.code))return fail(unavailable)
  if(err.killed||err.code==='ERR_CHILD_PROCESS_STDIO_MAXBUFFER')return fail('文档内容过大或提取时间较长，本次预览已停止。')
  return fail(plain.has(ext)?'无法读取文字，请确认文件为 UTF-8 或带 BOM 的 UTF-16。':'无法读取文档正文，请检查文件格式、加密状态和权限。')
 }finally{if(h)await h.close().catch(()=>{})}
}
module.exports={extract,canExtract,privateKeyHeader,readOffice,decode}
