'use strict'
// Approximate OOXML page layout without executing embedded objects, macros,
// scripts or relationship URLs. Restrict media to the current slide.
const {xmlParts}=require('./office-parts.cjs')
const {posix}=require('node:path')
const privacy=require('./privacy.js')
const attr=(xml,name)=>new RegExp('\\s'+name+'="([^"]+)"').exec(xml)?.[1]||''
const rels=(parts,name)=>new Map([...(parts.get(name)||'').matchAll(/<Relationship\s[^>]*>/g)].filter(m=>!attr(m[0],'TargetMode')).map(m=>[attr(m[0],'Id'),attr(m[0],'Target')]))
const color=xml=>/<a:srgbClr val="([0-9a-f]{6})"/i.exec(xml)?.[1]
function text(xml){
 return [...xml.matchAll(/<a:p(?:\s[^>]*)?>([\s\S]*?)<\/a:p>/g)].map(m=>[...m[1].matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/g)].map(n=>n[1]).join('')).join('\n').replace(/&(?:lt|gt|amp|quot|apos);/g,k=>({'&lt;':'<','&gt;':'>','&amp;':'&','&quot;':'"','&apos;':"'"})[k])
}
async function preview(file,page=1,mask=x=>x){
 const parts=await xmlParts(file,{slides:true})
 const pres=parts.get('ppt/presentation.xml')
 const order=rels(parts,'ppt/_rels/presentation.xml.rels')
 const slides=[...pres.matchAll(/<p:sldId\s[^>]*>/g)].map(m=>posix.resolve('/ppt',order.get(attr(m[0],'r:id'))||'').slice(1)).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)&&parts.has(n))
 if(!slides.length)throw Error('未能读取幻灯片列表。')
 page=Math.min(slides.length,Math.max(1,Math.floor(page)||1))
 const name=slides[page-1],xml=parts.get(name)
 const refs=rels(parts,'ppt/slides/_rels/'+posix.basename(name)+'.rels')
 const size=pres.match(/<p:sldSz [^>]+>/)?.[0]
 const w=Number(attr(size,'cx')),h=Number(attr(size,'cy'))
 if(!w||!h||w/h<0.1||w/h>10)throw Error('幻灯片尺寸异常。')
 const boxes=[],images=new Set(),all=[]
 for(const m of xml.matchAll(/<p:(sp|pic)(?:\s[^>]*)?>([\s\S]*?)<\/p:\1>/g)){
  if(boxes.length>=120)break
  const s=m[2],loc=s.match(/<a:xfrm\b[^>]*>([\s\S]*?)<\/a:xfrm>/)?.[1]
  const label=mask(privacy.redact(text(s))).slice(0,2000)
  if(label)all.push(label)
  if(!loc)continue
  const [x,y,width,height]=['x','y','cx','cy'].map((a,i)=>100*Number(attr(loc,a))/(i%2?h:w))
  const box={x,y,width,height}
  if(Object.values(box).some(v=>!Number.isFinite(v)||Math.abs(v)>500)||box.width<=0||box.height<=0)continue
  if(m[1]==='pic'){
   const ref=refs.get(attr(s,'r:embed'))
   const key=ref&&posix.resolve('/ppt/slides',ref).slice(1)
   if(!/^ppt\/media\/[^/]+\.(?:png|jpe?g)$/i.test(key)||images.size>=8)continue
   images.add(key);box.key=key
  }else{
   const style=s.match(/<a:rPr\b[^>]*>[\s\S]*?<\/a:rPr>/)?.[0]||''
   box.text=label;box.bold=attr(style,'b')==='1';box.ink=color(style)||'1b2c3d'
   box.fill=color(s.match(/<p:spPr>[\s\S]*?<\/p:spPr>/)?.[0])
   box.font=Math.max(.8,Math.min(13,(Number(attr(style,'sz'))||1800)*12700/w))
  }
  boxes.push(box)
 }
 const media={}
 if(images.size){
  const pic=await xmlParts(file,{slides:true,images:[...images]}).catch(()=>null)
  for(const key of images){
   const bytes=pic?.get(key)
   if(bytes?.length<=4*1048576)media[key]='data:image/'+(/\.png$/i.test(key)?'png':'jpeg')+';base64,'+bytes.toString('base64')
  }
 }
 return {page,pages:slides.length,slide:{ratio:w/h,boxes,media,fill:color(xml.match(/<p:bg>[\s\S]*?<\/p:bg>/)?.[0])||'FFFFFF'},text:all.join('\n'),note:'本页简览 · 母版、图表、动画及复杂排版请用原件核对。'}
}
module.exports={preview}
