'use strict';
// Identical classifiers for the composer, the storage boundary and provider requests.
// No matched value or fragment of a matched value goes into an exception or a log.
;(function(root,factory){
 const api=factory()
 if(typeof module==='object'&&module.exports)module.exports=api
 if(typeof window!=='undefined'||typeof module!=='object')Object.defineProperty(root,'Privacy',{value:api})
})(globalThis,()=>{
 const placeholder='[敏感信息已拦截]'
 const normalize=s=>s.normalize('NFKC').replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g,'')
   .replace(/[٠-٩۰-۹]/g,n=>String(n.charCodeAt(0)&15))
 const rules=[
  ['私钥',/-----BEGIN (?:[A-Z0-9_-]+ ){0,6}PRIVATE KEY(?: BLOCK)?-----|openssh-key-v1|PuTTY-User-Key-File-\d+:|(?:助记词|mnemonic|seed phrase)[\s:="']{1,8}\S+/i],
  ['密钥',/(?<![a-z0-9])(?:sk-(?:proj-|svcacct-|ant-)?|gh[oprsu]_|github_pat_|xox[baprs]-|sk_live_|rk_live_|whsec_|npm_|hf_|AIza|glpat-|SG\.)[a-z\d_\-.]{12,}|\b(?:AKIA|ASIA)[A-Z\d]{16}\b|\beyJ[a-z\d_-]{8,}\.[a-z\d_-]{6,}\.[a-z\d_-]{5,}/i],
  ['密钥',/(?:\b(?:bearer|basic)\s+|(?:x-api-key|x-auth-token|(?:access[ _-]?key(?:[ _-]?id)?|private[ _-]?key|api[ _-]?key|api[ _-]?token|secret(?:[ _-]?key)?|(?:access|session|refresh|auth|id)[ _-]?token))["']?\s*[:=]\s*["']?)([a-z\d_.+\/=$~:-]{5,})|(?:\b(?:token|authorization|api[ _-]?key|client[ _-]?secret)\b|密钥|秘钥|私钥|令牌|密鑰|金鑰|密匙)["']?\s*(?:为|為|是|[:=]|\s)\s*["']?([a-z\d_.+\/=$~:-]{4,})/i],
  ['口令',/(?:密码|密碼|口令|口訣|口令码|パスワード|пароль|contrase(?:ñ|n)a|senha|pass(?:word|phrase)|passwd|\bpwd\b|\bpin\b)["']?\s*(?:为|為|是|[:=]|\s)\s*["']?([^\s,，。;；"'<>\[\]{}]{1,})|(?:密码|密碼|口令)([a-z\d_!@#$%^*+.-]{3,})/i],
  ['登录凭据',/(?:[a-z][\w+.-]{0,20}:\/\/)[^\s/?#@]+:[^\s/?#@]+@|(?:^|[\s"'])cookie["']?\s*:\s*[^\s;=]+=[^\s;]+/i],
  ['验证码',/(?:验证码|校验码|驗證碼|动态码|動態碼|动态口令|認証コード|認證碼|安全码|登录码|確認コード|\b(?:otp|totp|mfa|2fa|cvv2?|cvc2?)\b|one[ -]?time(?:\s+(?:pass(?:word|code)?|code))?|(?:verification|authentication|security|log[ -]?in)\s+code)\s*(?:是|为|為|is|code|码)?["'\s:=【〔(\[-]{0,12}([a-z\d](?:[ -]?[a-z\d]){2,9}(?![a-z\d]))|\b(\d{4,8})\s*(?:is (?:your|the) |为|是|為)?\s*(?:验证码|驗證碼|动态码|verification code|security code|otp|one[ -]?time)/i],
  ['银行账号',/(?:银行卡(?:卡号)?|银行账[户号]|银行帐号|銀行帳號|开户账号|收款账号|账户号码?|银行账户|收款卡号|收款账户|出款账户|卡号|账[号户]|帐[号户]|信用卡|借记卡|bank[ _-]?account(?:[ _-]?(?:no|number))?|card[ _-]?(?:num(?:ber)?|no)|routing[ _-]?number|iban|acct[ _-]?(?:no|number))["']?[\s:=为是號#-]{0,12}((?:[a-z]{2})?\d(?:[ -]?\d){5,})/i],
  ['支付凭据',/(?:付款码|收款码|支付凭据|支付凭证|支付令牌|收款凭证|支付寶帳號|支付宝账号|payment[ _-]?(?:token|credential|code|secret)|client[ _-]?secret)["']?\s*[:=是为]?\s*["']?([a-z\d_+\/@.~-]{4,})|(?:weixin:\/\/(?:wxpay|pay)|wxp:\/\/|alipays?:\/\/|upi:\/\/pay|qr\.alipay\.com\/|pay\.weixin\.qq\.com\/|pay\.apple\.com\/)/i]
 ]
 const sensitiveKey=/^(?:(?:bank_?)?(?:account_?number|account_?no|card_?(?:no|number)|routing_?number|iban)|pass(?:word|phrase|wd)|pwd|payment_?(?:code|token|credential)|verification_?code|(?:api|access|private|secret)_?key|(?:access|auth|refresh|session|api|id)_?token|otp|totp|cvv2?|cvc2?|密码|口令|验证码|卡号|银行账号|银行卡号|密钥|私钥|助记词|支付凭据)$/i
 const sensitivePath=/(?:^|[\\/])(?:\.env(?:\.[^\\/]*)?|\.npmrc|\.netrc|\.pypirc|\.ssh|\.gnupg|\.aws|\.kube|\.azure|\.git-credentials|\.docker\/config\.json|\.codex\/auth\.json|\.config\/gh\/hosts\.yml|keychains?|credentials?|cookies?|login data|local state|id_(?:rsa|ed25519|dsa|ecdsa)(?:\.pub)?|(?:auth|passwords?|secrets?|tokens?|credentials?|service[-_]account|client[-_]secret)[._-][^\\/]*|[^\\/]*\.(?:pem|pkcs12|p12|pfx|kdbx|keychain(?:-db)?|ppk|jks|mobileprovision))(?=[\\/]|$)|银行卡|银行账[号户]|银行帐号|支付凭[据证]|私钥|密码|口令|助记词|验证码|密钥|付款码|收款码/i
 function credentialField(name){
  const label=normalize(name).trim().toLowerCase()
  if(/^(?:password|current-password|new-password|pwd|pin|one-time-code|otp|totp|cvv2?|cvc2?)\b/.test(label)&&/^[a-z]+(?:-[a-z]+)*$/.test(label))return true
  const key=label.replace(/[ _-]/g,'')
  return /^(?:(?:bank)?account(?:no|number)?|iban|ccnumber|(?:bank)?card(?:no|number)|cc(?:csc|cvv)|(?:请)?(?:输入)?(?:银行卡号?|银行账[户号]|收款账号|信用卡号|卡号|密码|口令|验证码|密钥|支付凭据|付款码)|(?:account|user|login|current|new|old|confirm|reset|repeat|retype)?(?:password|passphrase|passwd|pwd|pin)(?:new|old|confirm|repeat)?|(?:onetime|verification|security|authentication|login|sms|otp|totp)code|[t]?otp|cvv2?|cvc2?|(?:api|secret|access|private)key|(?:access|auth|reset|refresh|session|api|payment|id)?token|payment(?:code|credential)|clientsecret)$/.test(key)
 }
 // Match real values, not a literal UI field type followed by another
 // HTML attribute. Only handle complete documents and fixed, empty UI labels.
 // Any non-empty field, prose, data attributes and scripts remain subject to
 // the full rules. The projection is never stored, returned or transmitted.
 function uiLabels(s,keepOffsets=false){
  if(!/<html\b/i.test(s)||!/<\/html\s*>/i.test(s))return s
  return s.replace(/<!--[\s\S]*?-->|<(script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>|<[a-z][^<>]{0,16000}>/gi,(tag,raw)=>{
   if(raw?.toLowerCase()==='script'){
    // Empty literals and reads of a DOM form control do not contain a
    // credential. Keep the rest of that script under the normal rules.
    return tag.replace(/\b(?:password|passphrase|passwd|pwd|pin|apiKey|accessToken|token|secret)\b["']?\s*[:=]\s*(?=(?:""|'')\s*[,;}\n<]|document\.(?:getElementById|querySelector)\(\s*["'][#.a-zA-Z_][a-zA-Z_.-]{0,60}["']\s*\)\.value\b)/ig,v=>'#'.repeat(v.length))
   }
   if(raw||tag.startsWith('<!--'))return tag
   const blank=/^<input\s/i.test(tag)&&!/\svalue\s*=\s*(?:"[^"]+"|'[^']+'|[^\s"'<>]+)/i.test(tag)
   return tag.replace(/\s([a-z][\w:.-]*)\s*=\s*("[^"]*"|'[^']*')/ig,(attr,name,lit)=>{
    const key=name.toLowerCase(),word=lit.slice(1,-1)
    if(blank&&(/^(?:type|name|id|autocomplete|aria-label|placeholder)$/.test(key)&&credentialField(word)||
       key==='autocomplete'&&/^(?:one-time-code|current-password|new-password)$/i.test(word)||
       key==='placeholder'&&/^(?:请)?(?:输入)?(?:密码|验证码|password|pin)$/i.test(word)))return keepOffsets?' '.repeat(attr.length):' '+name+'="#"'
    if(key==='class'&&/^(?:(?:icon|map|location|svg|marker)[ -]){0,3}pin(?:[ -](?:icon|marker|outline))?$/i.test(word))return keepOffsets?' '.repeat(attr.length):' class="#"'
    return attr
   })
  })
 }
 // Share the exact same matchers with the local HTML writer. Never put the
 // matched value in an event, an error, the local database or a diagnostic.
 function* ibanRanges(s){
  for(const m of s.matchAll(/\b[A-Z]{2}\d{2}(?:[ ]?[A-Z\d]){11,30}\b/g)){
   const iban=m[0].replace(/ /g,'')
   let n=0
   for(const c of iban.slice(4)+iban.slice(0,4)){
    const i=parseInt(c,36)
    n=(n*(i>=10?100:10)+i)%97
   }
   if(n===1)yield [m.index,m.index+m[0].length]
  }
 }
 function* longNumberRanges(s){
  for(const match of s.matchAll(/(?<![a-z\d])\d(?:[ \t\u00a0‐‑–—-]?\d){12,24}(?![a-z\d])/ig)){
   if(/^1[5-9]\d{11}$/.test(match[0]))continue
   yield [match.index,match.index+match[0].length]
  }
 }
 const bankLabel=rules.find(([type])=>type==='银行账号')[1]
 function* accountRanges(normalized){
  // Keep offsets stable in the original projection, including UUIDs.
  const s=normalized.replace(/\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b/gi,v=>'#'.repeat(v.length))
  yield* ibanRanges(s)
  for(const m of s.matchAll(new RegExp(bankLabel.source,'gi'))){
   const end=m.index+m[0].length
   yield [end-m[1].length,end]
  }
  yield* longNumberRanges(s)
 }
 // Returns offsets only. The usual request/storage gate still rejects
 // credentials. A generated web document can instead clear the exact field.
 function* credentialRanges(normalized,whole=false){
  const s=uiLabels(normalized,true)
  // A password or token in a quoted literal may contain spaces, escapes
  // or punctuation. Remove the entire value, not just its first word.
  const fields=/(?:\b(?:password|passphrase|passwd|pwd|pin|token|access[_-]?(?:token|key)|auth[_-]?token|api[_-]?(?:key|token)|client[_-]?secret|secret(?:[_-]?key)?|authorization|x-api-key|private[_-]?key|otp|totp|cvv2?|cvc2?|payment[_-]?(?:code|credential|token))\b|密码|口令|密钥|验证码|支付凭据|付款码|助记词)["']?\s*[:=]\s*(?:"((?:\\.|[^"\\])+)"|'((?:\\.|[^'\\])+)'|\x60((?:\\.|[^\x60\\])+)\x60)/dgi
  for(const m of s.matchAll(fields))yield m.indices.slice(1).find(Boolean)
  for(const m of s.matchAll(/\b(?:Bearer|Basic)\s+([a-z\d_.+\/=$~:-]{5,})/dgi))yield m.indices[1]
  // A labelled payment URI may otherwise match only its scheme.
  for(const m of s.matchAll(/(?:weixin:\/\/(?:wxpay|pay)|wxp:\/\/|alipays?:\/\/|upi:\/\/pay|qr\.alipay\.com\/|pay\.weixin\.qq\.com\/|pay\.apple\.com\/)[^\s<>"']*/dgi))yield m.indices[0]
  for(const [type,pattern] of rules){
   if(type==='银行账号')continue
   for(const m of s.matchAll(new RegExp(pattern.source,'dgi'))){
    const range=whole?m.indices[0]:m.indices.slice(1).find(Boolean)||m.indices[0]
    let [start,end]=range
    if(type==='私钥'&&m[0].startsWith('-----BEGIN')){
     const endKey=m[0].replace('BEGIN','END')
     const close=s.indexOf(endKey,end)
     end=close>=0?close+endKey.length:end+(s.slice(end).match(/^[\sA-Za-z0-9+/=]+/)?.[0].length||0)
    }
    if(type==='支付凭据'&&m[0].includes('/'))end+=s.slice(end).match(/^[^\s<>"']*/)[0].length
    if(type==='登录凭据'&&m[0].endsWith('@'))end+=s.slice(end).match(/^[^\s<>"']*/)[0].length
    yield [start,end]
   }
  }
 }
 function reason(value){
  if(typeof value!=='string'||!value||value===placeholder)return ''
  // Binary images must pass the dedicated image gate. Never match random base64 fragments.
  if(/^data:image\/(?:png|gif|jpeg|webp|bmp|avif|tiff|heic|heif);base64,/i.test(value))return ''
  const s=uiLabels(normalize(value))
   .replace(/\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b/gi,'#')
  if(!ibanRanges(s).next().done)return '银行账号'
  for(const [type,pattern] of rules)if(pattern.test(s))return type
  // Do not treat millisecond timestamps in filenames or split UUIDs as cards.
  if(!longNumberRanges(s).next().done)return '银行卡或账户号码'
  return ''
 }
 const blockedPath=name=>typeof name!=='string'||!name||sensitivePath.test(normalize(name).replaceAll('\\','/'))||!!reason(name)
 function error(type){
  const e=Error('检测到可能的'+type+'，已拦截。请移除敏感资料后再试。')
  e.privacy=true
  return e
 }
 function assert(value){
  const type=reason(value)
  if(type)throw error(type)
  return value
 }
 function assertURL(value){
  let current=String(value)
  for(let i=0;i<3;i++){
   assert(current)
   if(/(?:[?&#]|^)(?:key|code|token|api_key|auth|password|signature|access_token|session|otp|sig|secret)=[^&#\s]+/i.test(current))throw error('链接凭据')
   if(!current.includes('%'))break
   try{current=decodeURIComponent(current)}catch{throw error('异常编码的链接')}
  }
  return value
 }
 function redact(value){
  return reason(value)?placeholder:value
 }
 function visit(v,stop){
  if(typeof v==='string')return stop?assert(v):redact(v)
  if(typeof v==='number'&&Number.isInteger(v)&&Math.abs(v)>=1e13)return stop?assert(String(v))&&v:reason(String(v))?placeholder:v
  if(!v||typeof v!=='object')return v
  if(Array.isArray(v)){
   if(stop){for(const item of v)visit(item,true);return v}
   return v.map(item=>visit(item,false))
  }
  const result={}
  for(const key of Object.keys(v)){
   const value=v[key]
   if(key.length>=12&&reason(key)){
    if(stop)throw error('敏感字段')
    continue
   }
   const mask=sensitiveKey.test(key.replace(/[ -]/g,'_'))&&value!=null&&value!==''&&typeof value!=='boolean'&&value!==placeholder
   if(mask&&stop)throw error('凭据')
   const next=mask?placeholder:visit(value,stop)
   if(!stop)Object.defineProperty(result,key,{value:next,enumerable:true,writable:true,configurable:true})
  }
  return stop?v:result
 }
 return Object.freeze({reason,assert,assertURL,redact,blockedPath,credentialField,accountRanges,credentialRanges,normalize,clean:value=>visit(value,false),assertData:value=>visit(value,true)})
})
