'use strict'
// Import only an export chosen in the native dialog or a file in a small
// known export location. No shell, extraction, credentials or history API.
const Privacy=require('./privacy.js')
const fs=require('node:fs')
const fsp=fs.promises
const path=require('node:path')
const {promisify,TextDecoder}=require('node:util')
const {crc32,inflateRaw}=require('node:zlib')
const inflate=promisify(inflateRaw)
const MB=1024*1024
const maxBytes=96*MB,maxParts=160,maxIndex=12*MB
const part=/^conversations(?:[-_]\d{1,6})?\.json$/i
// Names of the standard archive and its same-named decompressed folder.
const known={
 test(value){
  if(/^(?:(?:聊天|对话)(?:记录|数据)?导出|[0-9a-f]{24,128}[-_]20\d\d[-\dT:Z_. ()a-f]+)$/i.test(value))return true
  if(!/^(?:chatgpt|openai)/i.test(value))return false
  return /^[0-9a-f\s_().:tz-]*$/i.test(value.replace(/chatgpt|openai|data|export|history|chats?|conversations?|archive|backup|导出|对话|记录|聊天|数据|历史|备份/gi,''))
 }
}
const blocked=/银行卡|账单|付款|收款|汇款|流水|交易|支付|发票|税务|密码|口令|凭据|私钥|身份证|banking|password|credential|secret|payment|wallet/i
const recent=new Map()
let busy=false
const invalid='导出包结构不完整，请选择原始 ChatGPT 导出包或分卷 JSON。'
const tooBig='这批聊天超过轻量导入上限，请另选较小的 JSON 分卷。'
function fail(message){throw Object.assign(new Error(message),{publicMsg:message})}
const pause=()=>new Promise(r=>setImmediate(r))
async function read(fd,offset,n,size){
 if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(n)||n<0||offset+n>size||n>maxBytes)fail(invalid)
 const buf=Buffer.allocUnsafe(n)
 for(let i=0;i<n;){
  const result=await fd.read(buf,i,n-i,offset+i)
  if(!result.bytesRead)fail(invalid)
  i+=result.bytesRead
 }
 return buf
}
async function openFile(file,fn){
 const fd=await fsp.open(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK)
 try{
  const st=await fd.stat()
  if(!st.isFile()||st.size<2)fail(invalid)
  return await fn(fd,st.size)
 }finally{await fd.close()}
}
async function centralDirectory(fd,size){
 const n=Math.min(size,65557),tail=await read(fd,size-n,n,size)
 let pos=n-22
 for(;pos>=0;pos--)if(tail.readUInt32LE(pos)===0x06054b50&&tail.readUInt16LE(pos+20)===n-pos-22)break
 if(pos<0||tail.readUInt16LE(pos+4)||tail.readUInt16LE(pos+6))fail(invalid)
 let count=tail.readUInt16LE(pos+10),len=tail.readUInt32LE(pos+12),at=tail.readUInt32LE(pos+16)
 if(at===0xffffffff||len===0xffffffff||count===0xffff){
  const loc=await read(fd,size-n+pos-20,20,size)
  if(loc.readUInt32LE(0)!==0x07064b50||loc.readUInt32LE(4)!==0||loc.readUInt32LE(16)!==1)fail(invalid)
  const zip64=await read(fd,Number(loc.readBigUInt64LE(8)),56,size)
  if(zip64.readUInt32LE(0)!==0x06064b50||zip64.readUInt32LE(16)||zip64.readUInt32LE(20))fail(invalid)
  count=Number(zip64.readBigUInt64LE(32))
  len=Number(zip64.readBigUInt64LE(40))
  at=Number(zip64.readBigUInt64LE(48))
 }
 if(count>90000||len>maxIndex)fail('ZIP 文件目录过大，请单独选择对话 JSON 分卷。')
 const index=await read(fd,at,len,size),entries=[]
 let i=0,used=0
 for(let j=0;j<count;j++){
  if(i+46>len||index.readUInt32LE(i)!==0x02014b50)fail(invalid)
  const nameLen=index.readUInt16LE(i+28),extraLen=index.readUInt16LE(i+30),comment=index.readUInt16LE(i+32)
  const start=i+46,end=start+nameLen,after=end+extraLen+comment
  if(after>len)fail(invalid)
  const name=index.toString('utf8',start,end)
  const fields=name.split('/')
  if(part.test(fields.at(-1))&&fields.length<=3&&!fields.some(x=>!x||x.startsWith('.')||x==='__MACOSX'||/[:\\\0]/.test(x)||blocked.test(x))){
   if(entries.length>=maxParts)fail(tooBig)
   const flags=index.readUInt16LE(i+8),method=index.readUInt16LE(i+10)
   if(flags&1||![0,8].includes(method))fail('请先解开加密或特殊压缩的导出包，再选择对话 JSON。')
   if((index.readUInt32LE(i+38)>>>28)===10)fail(invalid)
   const sizes=[index.readUInt32LE(i+24),index.readUInt32LE(i+20),index.readUInt32LE(i+42)]
   if(sizes.includes(0xffffffff)){
    for(let x=end;x+4<=end+extraLen;){
     const type=index.readUInt16LE(x),length=index.readUInt16LE(x+2)
     if(x+4+length>end+extraLen)fail(invalid)
     if(type===1){
      let at64=x+4
      for(let b=0;b<3;b++)if(sizes[b]===0xffffffff){
       if(at64+8>x+4+length)fail(invalid)
       sizes[b]=Number(index.readBigUInt64LE(at64))
       at64+=8
      }
      break
     }
     x+=4+length
    }
   }
   const [plain,packed,offset]=sizes
   if(!plain||!packed||offset+30+packed>at)fail(invalid)
   used+=plain
   if(used>maxBytes||packed>maxBytes||plain/packed>500)fail(tooBig)
   entries.push({name,plain,packed,offset,method,crc:index.readUInt32LE(i+16),limit:at})
  }
  i=after
 }
 if(new Set(entries.map(e=>path.posix.dirname(e.name))).size>1)fail('压缩包里有多组聊天记录，请单独选择需要的一组。')
 return entries.sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}))
}
async function unpack(fd,size,e){
 const header=await read(fd,e.offset,30,size)
 if(header.readUInt32LE(0)!==0x04034b50||header.readUInt16LE(8)!==e.method||header.readUInt16LE(6)&1)fail(invalid)
 const n=header.readUInt16LE(26),start=e.offset+30+n+header.readUInt16LE(28)
 if((await read(fd,e.offset+30,n,size)).toString('utf8')!==e.name||start+e.packed>e.limit)fail(invalid)
 const buf=await read(fd,start,e.packed,size)
 const bytes=e.method===0?buf:await inflate(buf,{maxOutputLength:e.plain})
 if(bytes.length!==e.plain||crc32(bytes)!==e.crc)fail(invalid)
 return bytes
}
async function listed(dir,max){
 const result=[]
 try{
  if(!(await fsp.lstat(dir)).isDirectory())return result
  const handle=await fsp.opendir(dir)
  for await(const entry of handle){
   result.push(entry)
   if(result.length>=max)break
  }
 }catch{/* inaccessible locations are not searched further */}
 return result
}
async function locate(profilePath){
 // Reuse only selections made by the native dialog in this space in this
 // process. Do not restore paths from a user-supplied backup.
 const before=recent.get(profilePath)
 if(before&&await Promise.all(before.map(f=>fsp.lstat(f).then(s=>s.isFile(),()=>false))).then(v=>v.every(Boolean)))return before
 const {app}=require('electron')
 const roots=['downloads','desktop'].map(k=>app.getPath(k))
 const candidates=[]
 for(const root of roots){
  const entries=await listed(root,1400)
  const dirs=entries.filter(e=>e.isDirectory()&&known.test(e.name)&&!blocked.test(e.name)).slice(0,12)
  for(const child of [null,...dirs]){
   const base=child?path.join(root,child.name):root
   const list=child?await listed(base,700):entries
   const files=list.filter(e=>e.isFile()&&part.test(e.name)).map(e=>path.join(base,e.name)).sort()
   if(files.length)candidates.push(files)
   for(const entry of list.filter(e=>e.isFile()&&/\.zip$/i.test(e.name)&&known.test(e.name.slice(0,-4))&&!blocked.test(e.name)).slice(0,10)){
    candidates.push([path.join(base,entry.name)])
   }
  }
 }
 const dated=await Promise.all(candidates.slice(0,42).map(async files=>({files,time:await fsp.lstat(files.at(-1)).then(s=>s.mtimeMs,()=>0)})))
 for(const {files} of dated.sort((a,b)=>b.time-a.time)){
  if(/\.json$/i.test(files[0]))return files
  try{if(await openFile(files[0],async(fd,n)=>(await centralDirectory(fd,n)).length>0))return files}catch{/* try the next matching export metadata */}
 }
}
async function collect(files,readConversations){
 if(files.length>maxParts)fail(tooBig)
 const chats=new Map()
 let bytes=0,characters=0,parts=0,skipped=0,partial=0,repeated=0
 const consume=async data=>{
  bytes+=data.length
  if(bytes>maxBytes||++parts>maxParts)fail(tooBig)
  let group
  try{group=readConversations(new TextDecoder('utf-8',{fatal:true}).decode(data))}
  catch(e){fail(e.message?.includes('轻量导入')?tooBig:'对话格式不匹配，请选择 ChatGPT 导出的 conversations 文件。')}
  skipped+=group.skipped||0
  partial+=group.partial||0
  for(const original of group.chats){
   const c=Privacy.clean(original)
   if(chats.has(c.id)){
    repeated++
    if(chats.get(c.id).updated<c.updated){
     characters+=JSON.stringify(c).length-JSON.stringify(chats.get(c.id)).length
     if(characters>16000000)fail(tooBig)
     chats.set(c.id,c)
    }
   }else{
    characters+=JSON.stringify(c).length
    if(characters>16000000||chats.size>=3000)fail(tooBig)
    chats.set(c.id,c)
   }
  }
  await pause()
 }
 for(const file of files){
  if(Privacy.blockedPath(file))fail('请使用不含支付资料和凭据的导出包。')
  await openFile(file,async(fd,size)=>{
   if(/\.zip$/i.test(file)){
    const entries=await centralDirectory(fd,size)
    if(!entries.length)fail('这个压缩包没有 ChatGPT 对话记录，请选择原始导出包。')
    for(const e of entries){
     if(bytes+e.plain>maxBytes)fail(tooBig)
     await consume(await unpack(fd,size,e))
    }
   }else if(/\.json$/i.test(file)){
    if(bytes+size>maxBytes)fail(tooBig)
    await consume(await read(fd,0,size,size))
   }else fail(invalid)
  })
 }
 return {ok:true,chats:[...chats.values()],skipped,partial,repeated,parts}
}
async function run(x,{win,readConversations,testing,profilePath}){
 if(testing)return {ok:false,error:'测试空间不读取真实聊天。'}
 if(busy)return {ok:false,error:'导入正在进行，请稍候。'}
 busy=true
 try{
  let files=x?.pick?null:await locate(profilePath)
  const manual=!files?.length
  if(manual){
   const {dialog}=require('electron')
   const result=await dialog.showOpenDialog(win,{title:'选择 ChatGPT 导出 ZIP 或对话 JSON 分卷',properties:['openFile','multiSelections'],filters:[{name:'聊天记录',extensions:['zip','json']}]})
   if(result.canceled||!result.filePaths.length)return {canceled:true}
   files=result.filePaths
  }
  const report=await collect(files,readConversations)
  if(manual&&report.chats.length)recent.set(profilePath,files.slice())
  return report
 }catch(e){return {ok:false,error:e.publicMsg||'未能安全读取聊天记录，请检查导出包是否完整。'}}
 finally{busy=false}
}
module.exports={run}
