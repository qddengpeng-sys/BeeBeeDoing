'use strict'
// The renderer, history, ZIP and preview all receive the same cleaned bytes.
// Map matches back to the input. Never write source code to temporary files.
const privacy=require('./privacy.js')
const decode=v=>/^&nbsp/i.test(v)?' ':String.fromCodePoint(Math.min(0x10ffff,parseInt(v.slice(v[2]==='x'||v[2]==='X'?3:2),/^&#x/i.test(v)?16:10)))
const content=/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<(?:"[^"<>]*"|'[^'<>]*'|[^'"<>])*>/ig
// Range mapping handles NFKC, zero-width characters, and HTML entities.
// Hidden markup has no source character in the visible-text projection.
function projection(original,visible,visit,whole=false){
 const chunks=[],map=[]
 let length=0
 function add(value,from,to){
  if(!value)return
  const i=length;length+=value.length;chunks.push(value)
  if(from>=0)map.push({i,end:length,from,to})
 }
 function text(start,end){
  if(end<=start)return
  const str=original.slice(start,end)
  let prev=0
  // Keep ordinary stretches intact. Only build individual mappings for
  // changed characters. HTML attributes can contain numeric entities too.
  const parts=/&(?:nbsp|#(?:x[\da-f]{1,6}|\d{1,7}));|[^\x00-\x7f]+/igu
  for(const m of str.matchAll(parts)){
   add(str.slice(prev,m.index),start+prev,start+m.index)
   const offset=start+m.index,v=m[0]
   if(v[0]==='&')add(privacy.normalize(decode(v)),offset,offset+v.length)
   else{
    const norm=privacy.normalize(v)
    if(norm===v)add(v,offset,offset+v.length)
    else{
     let at=offset
     for(const c of v){add(privacy.normalize(c),at,at+c.length);at+=c.length}
    }
   }
   prev=m.index+v.length
  }
  add(str.slice(prev),start+prev,end)
 }
 if(!visible)text(0,original.length)
 else{
  let pos=0
  for(const m of original.matchAll(content)){
   text(pos,m.index)
   // Inline tags can split a single account value. A block boundary
   // separates adjoining pieces of prose.
   if(/^<(?:input|select|textarea|button)\b/i.test(m[0]))add(' [] ',-1,-1)
   else if(visible===2||!/^<\/?(?:span|b|i|em|strong|small|a|u|wbr|code|mark|s|sup|sub)\b/i.test(m[0]))add(' ',-1,-1)
   pos=m.index+m[0].length
  }
  text(pos,original.length)
 }
 const flat=chunks.join('')
 if(!visit)return flat
 function detected(str){
  return [...privacy.accountRanges(str),...Array.from(privacy.credentialRanges(str,whole),([a,b])=>[a,b,true])]
 }
 const ranges=detected(flat)
 if(visible){
  // Several intervening tags, NBSPs and linebreaks can represent one gap.
  const spaces=/\s{2,}|[\n\r]/g
  if(spaces.test(flat)){
   const shifts=[]
   const normal=flat.replace(spaces,(s,k)=>{
    shifts.push([k,s.length-1])
    // A standalone calendar date and the following block's identifier
    // aren't one payment number. Keep that boundary in this extra view.
    return /(?:^|\D)(?:19|20)\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/.test(flat.slice(Math.max(0,k-11),k))?'|':' '
   })
   let cursor=0,delta=0
   for(const [start,end,secret] of detected(normal).sort((a,b)=>a[0]-b[0])){
    while(cursor<shifts.length&&shifts[cursor][0]<start+delta)delta+=shifts[cursor++][1]
    const a=start+delta
    let b=end+delta
    for(let i=cursor;i<shifts.length&&shifts[i][0]<b;i++)b+=shifts[i][1]
    ranges.push([a,b,secret])
   }
  }
 }
 let j=0
 for(const [start,end,secret] of ranges.sort((a,b)=>a[0]-b[0])){
  while(j<map.length&&map[j].end<=start)j++
  for(let k=j;k<map.length&&map[k].i<end;k++){
   const p=map[k],uniform=p.to-p.from===p.end-p.i
   visit(uniform?p.from+Math.max(0,start-p.i):p.from,uniform?p.to-Math.max(0,p.end-end):p.to,secret)
  }
 }
 return flat
}
// Clear pre-filled credentials before matching visible text. Do not
// remove the control or its data binding; leave generic inputs untouched.
function blankFields(source,report){
 // Look only at control attributes. An example in a comment or script
 // must not cause us to consume the next element's markup.
 const tags=/<!--[\s\S]*?-->|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<input\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi
 const attrs=/(\s([\w:.-]+)\s*=\s*)("([^"]*)"|'([^']*)'|[^\s"'<>]+)/gi
 return source.replace(tags,(tag,raw,at)=>{
  if(raw||tag.startsWith('<!--'))return tag
  const label=source.slice(Math.max(0,at-100),at).match(/<label\b[^<>]*>\s*([^<>:：]{1,36})\s*[:：]?\s*(?:<\/label>\s*)?$/i)
  let protect=label&&privacy.credentialField(label[1])
  const changes=[]
  for(const m of tag.matchAll(attrs)){
   const name=m[2].toLowerCase(),val=m[4]??m[5]??m[3]
   if(name==='value'&&val)changes.push([m.index,m[0].length,m[1]+'""'])
   if(/^(?:name|type|id|autocomplete|aria-label|placeholder)$/.test(name)&&(privacy.credentialField(val)||
      /^(?:name|type|autocomplete)$/.test(name)&&/^(?:password|current-password|new-password|pwd|pin|one-time-code|otp|totp|cvv2?|cvc2?)\b/i.test(val))){
    protect=true
    if(val===m[3]&&/^[\w-]+$/.test(val))changes.push([m.index,m[0].length,m[1]+'"'+val+'"'])
   }
  }
  if(protect){
   if(changes.some(([,n,v])=>v.endsWith('""')&&n>v.length))report('表单预填值',at)
   for(const [i,n,v] of changes.reverse())tag=tag.slice(0,i)+v+tag.slice(i+n)
  }
  return tag
 })
}
function cleanOnce(input,whole,report,bindings){
 const source=blankFields(input,report)
 const edits=[]
 const mark=(a,b,secret=false)=>{if(a<b)edits.push([a,b,secret])}
 // Inline tags can either split a number or separate two pieces of text.
 // Keep both views and validate them independently of the raw markup.
 for(const mode of [0,1,2])projection(source,mode,mark,whole)
 if(!edits.length)return {text:source,masked:source!==input}
 const merged=[]
 for(const [a,b,secret] of edits.sort((x,y)=>x[0]-y[0])){
  const prev=merged.at(-1)
  if(prev&&a<prev[1]){prev[1]=Math.max(prev[1],b);prev[2]||=secret}
  else merged.push([a,b,secret])
 }
 const tokens=source.matchAll(content)
 let token=tokens.next().value,cursor=0
 const output=[]
 for(const [a,b,secret] of merged){
  while(token&&token.index+token[0].length<=a)token=tokens.next().value
  const inside=!!token&&token.index<=a
  const prefix=inside?source.slice(Math.max(token.index,a-100),a):''
  const quoted=inside&&/["']$/.test(prefix)&&source[b]===prefix.at(-1)
  const script=inside&&/^<script\b/i.test(token[0])
  let substitute=inside?(quoted?'':(secret&&!script?'[已脱敏]':'0')):secret?'[已脱敏]':'••••'
  if(inside&&/\s(?:href|action)\s*=\s*["']?$/i.test(prefix))substitute='#'
  if(script&&!quoted&&/(?:password|passphrase|passwd|pwd|pin)\s*[:=]\s*$/i.test(prefix))substitute='""'
  if(script&&secret&&/["'\x60]$/.test(prefix)&&source[b]===prefix.at(-1))substitute=''
  if(inside&&/^<input\b/i.test(token[0])&&/\svalue\s*=\s*["']$/i.test(prefix)&&/["']/.test(source[b]||''))substitute=''
  // Maintain the arity of ambiguous SVG coordinate lists without storing
  // their digits. Comma-separated placeholders cannot join into a number.
  if(inside&&/^<(path|polygon|polyline)\s/i.test(token[0])&&
     /\s(?:d|points)\s*=\s*["'][\d\s,.a-z+-]*$/i.test(prefix)&&/^[\d -]+$/.test(source.slice(a,b)))
   substitute=source.slice(a,b).split(/[ -]+/).map(()=>0).join(',')
  // Preserve fractional geometry in style/script literals at display
  // precision. Do not modify text strings, keywords or unlabelled integers.
  if(inside&&/^\d{13,24}$/.test(source.slice(a,b))&&
     (/^<style\b/i.test(token[0])&&/\d\.$/.test(prefix)&&source[b]==='%'||
      /^<script\b/i.test(token[0])&&/\b(?:scale|ratio|zoom|opacity|offset|progress)\s*[:=]\s*\d{1,4}\.$/i.test(prefix)))
   substitute=source.slice(a,a+8)
  // Opaque IDs shared by data attributes and script literals must remain
  // distinct and addressable. Only the assigned ordinal is written.
  if(!secret&&inside){
   const raw=source.slice(a,b)
   const dom=/\s(?:data-(?:[\w-]+-)?id|id)\s*=\s*["']?$/i.test(prefix)
   const bound=dom||script&&(/\b(?:id|itemId|productId|dataId|orderId|sku)\s*[:=]\s*["']?$/i.test(prefix)||bindings.has(raw))||
    /^<style\b/i.test(token[0])&&bindings.has(raw)
   if(bound&&/^\d{13,24}$/.test(raw)){
    if(!bindings.has(raw))bindings.set(raw,String(970000000+bindings.size))
    substitute=bindings.get(raw)
   }
  }
  const area=script?'脚本':!inside?'正文':/^<style/i.test(token[0])?'样式':'标签'
  report(area+(secret?'凭据':bindings.has(source.slice(a,b))?'关联编号':'长号码'),a)
  // A numeric zero also works as a numeric literal in scripts and styles.
  // Visible text gets an explicit redaction rather than a fabricated number.
  output.push(source.slice(cursor,a),substitute)
  cursor=b
 }
 return {text:output.join('')+source.slice(cursor),masked:true}
}
function labels(input){
 // Only explicit public contact lines and printed business identifiers in
 // ordinary text. Never reformat an account field, a form, or a script.
 function card(n){
  let sum=0
  for(let i=n.length-1;i>=0;i--){
   const v=Number(n[i])*(i%2===n.length%2?2:1)
   sum+=v>9?v-9:v
  }
  return sum%10===0
 }
 return input.replace(/<!--[\s\S]*?-->|<(script|style|title|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>|<[^<>]+>|[^<>]+/gi,(token,raw,at)=>{
  if(raw||token.startsWith('<')||/(?:银行卡?|账户|账号|账单|信用卡|借记卡|持卡|开户|收款|支付|转账|口令|验证码|密钥|card|bank|account|token|passw|iban)/i.test(input.slice(Math.max(at-80,0),at)+token))return token
  return token.replace(/(^|[\s，。；|])((?:咨询电话|联系电话|服务热线|客服电话|手机号码?|电话|热线|tel(?:ephone)?|contact)\s*[:：]?\s*)\+86[- ]?(1[3-9]\d)[ -]?(\d{4})[ -]?(\d{4})(?![\d -]*\d)/gi,
    (_,sep,label,a,b,c)=>sep+label+'(+86) '+a+' '+b+' '+c)
   .replace(/(^|[\s，。；|])((?:产品编号|商品编号|产品编码|商品编码|订单号|订单编号|货品编码|SKU)\s*[:：]\s*)(\d{13,20})(?![\d -]*\d)/gi,
    (full,sep,label,n)=>card(n)?full:sep+label+n.replace(/(\d{4})(?=\d)/g,'$1·'))
 })
}
function clean(input){
 let text=labels(input)
 const bindings=new Map(),spots=new Set(),lines=[0]
 for(const match of text.matchAll(/\n/g))lines.push(match.index+1)
 for(const m of text.matchAll(/\s(?:data-(?:[\w-]+-)?id|id)\s*=\s*["'](\d{13,24})["']/ig)){
  if(!bindings.has(m[1]))bindings.set(m[1],String(970000000+bindings.size))
 }
 function report(label,offset){
  if(spots.size>=7)return
  let lo=0,hi=lines.length
  while(lo<hi){const mid=(hi+lo)>>1;if(lines[mid]<=offset)lo=mid+1;else hi=mid}
  spots.add(label+'（回复第 '+lo+' 行）')
 }
 // A replacement can expose a new match, for example a second label.
 // Verify the exact bytes and both rendered views before releasing them.
 for(let pass=0;pass<4;pass++){
  const result=cleanOnce(text,pass>1,report,bindings)
  if(!result.masked)break
  text=result.text
 }
 return {text,masked:spots.size>0,report:[...spots].slice(0,6).join('、')+(spots.size>6?' 等':'')}
}
function issue(text){
 for(const mode of [1,2]){
  const name=privacy.reason('\n'+projection(text,mode,null))
  if(name)return name
 }
 return privacy.reason('\n'+text)
}
module.exports={clean,issue}
