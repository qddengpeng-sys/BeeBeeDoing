'use strict'
// A bounded reader for OOXML data, independent of unzip or Microsoft Office.
// Nothing is extracted to disk, and relationships are never dereferenced.
const fs=require('node:fs/promises')
const zlib=require('node:zlib')
const MB=1048576
const verify=ok=>{if(!ok)throw Error('Office 文件不完整、已加密或格式不受支持。')}
const decode=data=>new TextDecoder(data[0]===255&&data[1]===254?'utf-16le':data[0]===254&&data[1]===255?'utf-16be':'utf-8',{fatal:true}).decode(data)
async function xmlParts(file,{slides=false,images=[]}={}){
 const h=await fs.open(file,require('node:fs').constants.O_RDONLY|require('node:fs').constants.O_NOFOLLOW)
 try{
  const stat=await h.stat()
  const size=stat.size
  verify(stat.isFile()&&size>=22&&size<=192*MB)
  async function at(offset,n){
   verify(offset>=0&&n>=0&&offset+n<=size&&n<=20*MB)
   const bytes=Buffer.alloc(n)
   let done=0
   while(done<n){
    const {bytesRead}=await h.read(bytes,done,n-done,offset+done)
    verify(bytesRead>0)
    done+=bytesRead
   }
   return bytes
  }
  const tail=Math.min(size,65557),end=await at(size-tail,tail)
  let e=tail-22
  while(e>=0&&(end.readUInt32LE(e)!==0x06054b50||end.readUInt16LE(e+20)!==tail-e-22))e--
  verify(e>=0&&end.readUInt32LE(e+4)===0)
  const count=end.readUInt16LE(e+10),len=end.readUInt32LE(e+12),start=end.readUInt32LE(e+16)
  verify(count>0&&count<=10000&&count===end.readUInt16LE(e+8)&&len<=4*MB&&start+len===size-tail+e)
  const dir=await at(start,len),parts=new Map(),seen=new Set()
  let offset=0,total=0,compressed=0
  for(let i=0;i<count;i++){
   const c=dir.subarray(offset)
   verify(c.length>=46&&c.readUInt32LE(0)===0x02014b50)
   const n=c.readUInt16LE(28),extra=c.readUInt16LE(30),comment=c.readUInt16LE(32)
   verify(n>0&&n<=4096&&46+n+extra+comment<=c.length)
   const name=c.toString('utf8',46,46+n)
   offset+=46+n+extra+comment
   verify(!/[\x00-\x1f\\:]|(?:^|\/)\.\.?(?:\/|$)|^\//.test(name)&&!seen.has(name.toLowerCase()))
   seen.add(name.toLowerCase())
   const media=slides&&/^ppt\/media\/[^/]+\.(?:png|jpe?g)$/i.test(name)&&images.includes(name)
   const rels=slides&&/^ppt\/(?:slides\/)?_rels\/(?:slide\d+|presentation)\.xml\.rels$/i.test(name)
   if(!media&&!rels&&(!/^(?:word|xl|ppt|docProps)\/.+\.xml$/i.test(name)||images.length))continue
   const method=c.readUInt16LE(10),packed=c.readUInt32LE(20),unpacked=c.readUInt32LE(24),pos=c.readUInt32LE(42)
   total+=unpacked;compressed+=packed
   verify(parts.size<750&&total<=16*MB&&compressed<=20*MB&&!(c.readUInt16LE(8)&0x41)&&(method===8||method===0))
   const local=await at(pos,30+n)
   verify(local.readUInt32LE(0)===0x04034b50&&local.readUInt16LE(8)===method&&local.readUInt16LE(26)===n&&local.subarray(30).equals(c.subarray(46,46+n)))
   const begin=pos+30+n+local.readUInt16LE(28)
   verify(begin+packed<=start)
   const b=await at(begin,packed)
   const raw=method===0?b:zlib.inflateRawSync(b,{maxOutputLength:Math.max(1,unpacked)})
   verify(raw.length===unpacked&&zlib.crc32(raw)===c.readUInt32LE(16))
   if(media){parts.set(name,raw);continue}
   const xml=decode(raw)
   verify(!/<!DOCTYPE|<!ENTITY|\0/i.test(xml))
   parts.set(name,xml)
  }
  verify(offset===dir.length&&parts.size)
  const now=await h.stat()
  verify(now.size===size&&now.mtimeMs===stat.mtimeMs&&now.ctimeMs===stat.ctimeMs)
  return parts
 }finally{await h.close()}
}
module.exports={xmlParts}
