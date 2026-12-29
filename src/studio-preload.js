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

;
'use strict'
// One decision for the send affordance and the submitted job in both windows.
// Only an instruction from the user can start a paid operation.
const workIntent=(()=>{
 // Recognition runs on a copy. Leave the original brief unchanged for the model.
 const chars=Object.fromEntries([...'設計畫張圖報簡體繼續請幫這裡幾動製視覺來處調選擇語檔換問產'].map((k,i)=>[k,'设计画张图报简体继续请帮这里几动制视觉来处调选择语档换问产'[i]]))
 const prepare=value=>String(value||'').replace(/【本机参考 · [\s\S]*?(?:【以上为参考资料】|$)/g,' ').replace(/```[\s\S]*?(?:```|$)/g,' ').replace(/^\s*>.*$/gm,' ').trim().replace(/[設計畫張圖報簡體繼續請幫這裡幾動製視覺來處調選擇語檔換問產]/g,c=>chars[c]).replace(/产生一张图片/g,'生成一张图片').replace(/[。！!吧呀啊～~\s]+$/,'')
 const next=/^(?:请|帮我|麻烦你|那就|可以了|好的?|行|[,，\s])*(?:(?:接着|继续)(?:做|画|操作|工作|执行|完成|制作|吧|往下做)?|开始(?:做|执行|制作|工作)|就按(?:这|第?[一二三四123ABC])(?:版|个|个方案|套)做|按(?:上面|刚才)(?:的方案)?执行|直接做|执行)$/i
 const again=/^(?:请|帮我|麻烦|直接|给我|继续|按这个风格|再|重新|换|做|来|出|画|生成|试|[，,\s])+(?:一|1|个|另一个)(?:张|版|幅|个版本|套)(?:$|[，,\s]|看看|试试)/
 const noDraw=/(?:^|[\s，,。;；])(?:请|帮我|麻烦)?(?:别|不要|先不|无需|不需要|不必|不用|禁止|暂停|停止|不想|暂不).{0,12}(?:生图|出图|生成|绘制|画图|改图|重画|设计海报)|(?:画|生成|做|设计|制作)[^，,。；\n]{0,14}(?:表格|数据表|工作表|日程|任务清单|标题|PPT|幻灯片|表单|电子表)|(?:翻译|这段话|这句话|这段文字|这段文案|提醒我|改成(?:英|法|俄|西班牙|日|葡萄牙|汉)语)|(?:\b(?:don't|don’t|do not|never|no|not|não|sin|sem|prompt|tutorial|instructions?|explain|how to|idea|ideas|remind|describe|analy[sz]e|draft|advice|caption|slogan|title|text only|только)\b|(?:^|\s)не\s|промпт|только текст|説明|方法|相談|プロンプト|しないで|作らないで|生成しない)/i
 const restricted=s=>!s||/[?？]|(?:吗|么|呢)$|(?:不必|不需要|不想|不要|不许|不用|别|不再|不准|暂不|先不|还不|禁止|不可以|不应)(?:再|去|给我|现在|直接|帮我|急着|用工具|在画布上|马上|自动|实际|继续|开始|真的|立即|进行|调用工具|调用|做|执行|任何|重新|先|\s){0,5}(?:画|出图|生成|制作|生图|动手|做图|做海报|做设计|执行|继续|改图|开工|操作|提交|绘制|设计)|^(?:等一下|先不|别动|暂停|算了|取消|停止|撤销|假设|如果|例如|举例|比如|测试一下识别|分析|讨论|提醒我|安排|添加日程|请提醒我)|(?:怎么|如何|为什么|是否|可否|能否|能不能|可以吗|有没有|什么情况|注意事项|需要多久|多少钱|失败原因|什么意思|收费|消耗多少|帮我分析|帮我看看|改进建议|发票)|(?:只|先|仅)(?:需要?|要|帮我|给我|用|做|提供|给出|写|输出|讨论|说|生成|看|整理|起草|想|确认|给|[一份个下点两三版]){0,7}(?:文字|建议|提示词|思路|分析|文案|方案|规划|讲解|步骤|描述|报价)|(?:解释|翻译|润色|改写|优化|整理|编写|撰写|写出).{0,14}(?:要求|这句话|提示词|指令|文案|需求)|(?:帮我|请)?(?:添加|新建|创建|设置).{0,12}(?:提醒|任务|日程|计划)/i.test(s)
 const blocked=s=>restricted(s)||noDraw.test(s)
 const design=/海报|样机|主视觉|效果图|生图|出图|图片|壁纸|画面|封面|插画|背景图|视觉稿|生成图|图标|图像|宣传图|画一|绘制|设计稿|配图|做图|写真|logo|包装设计|图案/i
 function direct(s){
   if(blocked(s))return false
   if(/(?:提示词|建议|方案|分析|思路|文案|步骤|操作指南|教程|流程|报价|费用|清单|计划|需求|能力|工具|说明|参考|模型|报错|没反应|不流畅|权限|参数|功能)$/.test(s))return false
   if(countIn(textOnly(s))>1)return true
   if(/^(?:please\s+)?(?:design|draw|generate|create|make|paint)\s+[^.!?\n]{0,74}\b(?:image|artwork|illustration|picture|poster|logo|icon|wallpaper|photograph|mockup|photo)\b|^(?:crea|diseña|genera|dibuja|crie|gere|desenhe)\s+[^.!?\n]{0,70}\b(?:cartel|póster|cartaz|imagen|imagem|foto|ilustración|ilustração|logo)\b|^(?:создай|сгенерируй|нарисуй|сделай)\s+.{0,50}(?:плакат|постер|изображение|картин|логотип|иллюстраци)|^.{0,70}(?:ポスター|画像|イラスト|絵|ロゴ)を(?:作って|作成|生成|描いて)/iu.test(s))return true
   if(/(?:^|[，,。\n])\s*(?:请|帮我|现在|立即|直接|给我|按(?:照)?(?:之前|上面|前面|刚才|此|这个|这版|原来|这一版)(?:的)?(?:方向|方案|文案|说明|要求)?|在(?:无限)?画布[上中里]?)*(?:做|制作|生成|设计|画|绘制)(?:一|1|两|三|2|3)?[张幅版][^，,。；\n]{0,36}?(?:海报|效果图|主视觉|插画|图像|背景图|宣传图|图片|样机|封面|图标|壁纸|图)(?:[，,：:。\n！]|$)/m.test(s))return true
   if(/(?:提示词|prompt|教程|方案|文案|建议|需求|报价|说明|工具|流程|思路|代码|策略|成本|费用|指令|步骤|权限|开关|功能|按钮|选项|额度|能力|排期|计划|模型|清单|参考图分析|设计规范|参数|报错|失败|没反应|无法|不支持|有问题|不流畅)/i.test(s)&&!/(?:^|[\s，。；,])(?:请|帮我|直接|开始|再|马上|继续|立刻|按此|现在|进行|去|就|先|用|在这[里儿]?)*(?:出图|生图|生成一张(?:图|海报|效果图))(?:$|[，。！\s：:])/m.test(s))return false
   if(/(?:生图|出图|生成|设计|制作).{0,32}(?:的?提示词|prompt|的?方法|的?方案|的?教程|的?费用|的?文案|的?价格|的?流程|的?工具|的?功能|的?指令|的?建议|的?步骤|的?报告|的?计划)$/i.test(s))return false
   const phrases=s.split(/[\n。！；;，,]/).map(t=>t.trim()).filter(Boolean)
   return phrases.some(t=>{
    if(/^[「“《"‘]|^.{0,15}(?:是指|说到|比如|示例|有时|想问|能不能|如果|是否|不能|找|下载|打开图片|看到|需要确认|告诉我|完成了|再说)/.test(t))return false
    const lead=/^(?:小哔|麻烦你?|劳烦|请你?|帮我|给我|为我|替我|现在|立刻|马上|立即|直接|就|先|在这(?:里|儿)|这里|在对话里|(?:去|到|进|在|打开|用|放到)(?:无限)?画布(?:里|中|上)?|继续|重新|开始|再|我想要?|我需要|希望你?|要|[：:\s])+/
    const a=t.replace(lead,'').replace(/^(?:按(?:照)?|沿用|根据|用|参考|依照|基于|照着|把|将).{1,140}?(?=生图|出图|生成|绘制|画一|制作|设计|做一|直接|画成|做成|改成|改为)/,'').replace(lead,'')
    return /^(?:(?:生图|出图|做图|画图|生成图片|生成图像|生成海报)(?:[ ：:一1]|$)|(?:画|绘制)(?:一[张幅个只]|个|只)|(?:生成|制作|设计|绘制|做|画|出|改成|改为|绘制成).{0,64}?(?:图片|图像|海报|效果图|插画|样机|主视觉|封面|图标|配图|壁纸|照片|名片|背景图|摄影图|渲染图|宣传图|成图|设计稿|样图|张图|幅图|图$|logo|图案|头像|包装设计))|^(?:please )?(?:draw|generate|create) (?:an? )?(?:image|poster|picture|illustration)\b/i.test(a)
   })
 }
 const revision=s=>again.test(s)||/(?:改成|改为|换成|调成|改下|调亮|调暗|调大|调小|去掉|删掉|移除|换个|修改|放大|缩小|往左|往右|左移|右移|居中|重绘|再画|重画|再出|再来|改一下|向上移|向下移|换一下|再亮|再暗|再小|再大|加上|加一个|去除|再简洁|再高级|再试一版|改一版|改个|改个颜色)/.test(s)
 const editing=s=>revision(s)&&!/(?:提醒|任务|项目名|标题名|日程|代码|设置|权限|电脑|文件名|按钮|提示词|文档|功能|模式|流程|选项|UI|文案建议|思路|教程|分析|解释|如何|可不可以|不要改|别改|不修改|不改|先别|暂不|不需要|不想|不必|别再|不做|只说|文字回复|不动|不重画|不出图|不生成|不生图)/i.test(s)
 const legacyFile=s=>!restricted(s)&&!/不要|无需|不用|别|禁止|先不|示例|比如|仅讨论|暂不|不生成|不导出|样例代码/.test(s)&&/^(?:请|帮我|麻烦|给我|为我|直接|把|将|按|现在|制作|生成|保存|导出|做成|整理|创建|输出|写成|新建|转成)/.test(s)&&/(?:制作|生成|保存|导出|做成|整理成|整理为|创建|输出|写成|新建|转成).{0,54}(?:文字文件|文本文件|Markdown(?:文档|文件)?|(?:^|[^a-z])\.?\b(?:md|txt|json|csv)\b(?:文件|文档|格式|表格)?)(?:$|[，。\s：:])/i.test(s)
 // A constraint on a deliverable (e.g. “不要动画”) is not a request
 // to stop file production. Only match instructions, never quoted material.
 const fileType=/(?:\b(?:html?5?|docx?|pptx?|xlsx?|pdf|keynote|powerpoint|word|excel|markdown|csv|txt|web(?:site|page)|landing page)\b|网页|网站|落地页|首页和详情页|演示文稿|幻灯片|电子表格|工作簿|演示文件|文字文档|文档文件|小程序|桌面应用|桌面工具|可运行的工具|脚本文件|源代码文件|可编辑的?文档)/i
 const produce=/(?:新建|搭建|开发|改写成|转(?:换)?[成为]|整理[成为]|制作|做[成出]?|生成|另存|导出|输出|交付|写[出成]?|撰写|创建|保存[成到为]?|更新|改好|修改|修复|改成|还原|复刻|直接给我|给我一(?:个|套|份)|\b(?:create|make|generate|export|build|develop|save|write|convert|update|fix|implement|produce|turn)\b)/i
 const noDelivery=/(?:不要|无需|暂不|暂时不|先不|不必|不需要|不用|不想|禁止|不许|别|不准|不再|不做|不生成|取消|暂停|不)(?:再|帮我|现在|先|实际|给我|立即|直接|真的|用|去|任何|\s){0,5}(?:动手|执行|开工|做成|制作|做|写入|保存|下载|导出|生成|交付|修改|创建|输出|写文件|文件|实物|文档|演示稿|幻灯片|表格|网页|网站|落地页|程序|\b(?:html?5?|docx?|pptx?|xlsx?|pdf|word|excel|powerpoint|markdown|csv|txt)\b)|(?:只|仅)(?:要|需|需要|做|写|给我|输出|生成|讨论|分析|看|说|讲|整理|提供|列出|告诉我){1,3}(?:文字|建议|方案|大纲|思路|文案|步骤|方法|分析|示例代码|代码示例|提示词)|(?:不做|不生成|不导出|别做|不要做|不要生成|先不|取消|暂停|停止|等一下)[！!，,。.；;\s]*$|\b(?:don['’]t|do not|never|how to|outline only|not going to|explain how)\b/i
 const advisory=/(?:[?？]|[吗么呢]$|(?:如何|怎么|怎样|为什么|能否|能不能|是否|多少钱|需要多久|什么意思|改进建议|操作指南|失败原因|只讨论|只分析|解释一下|先分析|帮我看看|举例|比如|例如|测试一下识别)|^(?:请问|告诉我|分析|解释|提醒|请提醒|帮我提醒|想了解|如果|假设|[「“《"‘])|(?:搜索|查找|归档|找一下|翻译|润色).{0,18}(?:文档|网站|网页|文件|知识库|素材库|图片|这句话|这段话|这段文字|这段文案)|\b(?:how|why|can you|could you|explain|tutorial|prompt|example)\b)/i
 function makesFile(s){
  if(/^请修改已有交付「[^「」\r\n]+」(?:第 \d+ 页)?，另存新版本。/.test(s))return true
  if(!s||advisory.test(s)||noDelivery.test(s))return false
  if(legacyFile(s))return true
  const normalized=s.replace(/\s+/g,' ')
  if(/(?:以|用|按)\s*html5?\s*(?:形式|格式|文件|页面)\s*(?:给到?我|发给我|提供|输出|交付|返回|呈现|导出|保存)/i.test(normalized))return true
  for(const clause of normalized.split(/[。，,；;！!]/)){
   if(/^(?:\s|请|请你|麻烦|先)*(?:不要|无需|暂不|先不|不必|不需要|不用|不想|禁止|不许|别|不准|忽略|取消)/.test(clause))continue
   const out=fileType.exec(clause),verb=produce.exec(clause)
   if(!out||!verb)continue
   const tail=clause.slice(out.index+out[0].length).trim()
   if(/^(?:页面|的|文件|网站|文档|内容|方案|主题|制作|开发|制作的|规划|设计|展示|\s){0,5}(?:大纲|文案|教程|建议|思路|方法|步骤|提示词|示例代码|代码示例|说明书|标题|设计稿|效果图|布局建议|说明|提纲|\b(?:outline|tutorial|prompt|idea|ideas)\b)/i.test(tail))continue
   if(/(?:教我|介绍|解读|说明|示范|讨论|建议|思路|翻译|如何|写一段|写一个提示词|提纲|提醒|日程).{0,14}(?:做|制作|开发|生成|导出|创建|写|交付|输出)/.test(clause))continue
   if(verb.index>out.index&&!/(?:改|修改|更新|修复|导出|交付|输出|转(?:换)?[成为]|保存|写入|搭建|开发|制作|生成|创建|做成|另存|还原|复刻|做一份)/.test(tail))continue
   if(/(?:不|别|不需要|不要|暂不|禁止|不用|不必|先不).{0,5}(?:做|生成|制作|导出|交付|修改|开发|创建|执行|动手|保存|写入)/.test(clause))continue
   return true
  }
  return false
 }
 // Only user-authored text can select a paid operation or a batch size.
 // The quoted design reply may itself contain a request for several versions.
 const textOnly=value=>String(value||'').split(/(?:^|\n)\s*参考以下回复中的设计要求/)[0]
 const instruction=raw=>prepare(textOnly(raw))
 function countIn(text){
   const s=text.replace(/[\s，,、]+/g,'').replace(/^(?:请|帮我|为我|给我|我要|我需要|按此|直接|现在|全部|麻烦你?)+/,'')
   const m=s.match(/^(?:ABC)?([三3二两2])(?:张|版|套|个版本)(?:海报|图片|效果图|设计稿|方案)?(?:(?:生图|出图)(?:我)?(?:都要|全部要|全要)?|(?:全部|都|分别|全)(?:生成|生图|出图|画出来)(?:图片|海报|效果图)?)$/i)
       ||s.match(/^(?:生成|制作|设计|做|画|绘制|生图|出图)([三3二两2])(?:张|版|套)(?:独立的?)?(?:[\u4e00-\u9fff]{0,18})?(?:海报|图片|图像|插画|效果图|成图|图)$/)
   return m?(/[三3]/.test(m[1])?3:2):1
 }
 function requestedCount(raw){
   const text=instruction(raw)
   return blocked(text)?1:countIn(text)
 }
 const followUp=s=>next.test(s)||/^(?:continue|continuar|продолжить|作業を続ける)$/i.test(s)
 const original=s=>/(?:原始?|最初|第一张|一开始|起初|上传的?)的?(?:背景|底图|原图|图|附件)|附件[1一]|图[1一]/.test(s)
 const omit=s=>/(?:不要|不用|不再|不带|不沿用|不使用|不参考|别用|忽略|禁止|别|无需)(?:再|用|带|使用|传|上传|发送|沿用|参考|本次|之前的?|原来的?|上次的?|这张|任何|已有的?|我的?|原始的?){0,5}(?:图|参考|底图|原图|附件|原背景|背景|上张|旧图)|去掉参考|去掉附件|不要参考|不沿用|不用参考|不带图|不用原|别用原/.test(s)
 const reset=s=>omit(s)||/全新|另一个(?:任务|项目|话题)|(?:新|更换|另开|切换|换个|换一个)(?:任务|项目|话题|主题)|从零开始|重新开始|new (?:project|task)|without (?:the )?reference/i.test(s)
 const checkIn=s=>/不操作电脑|咨询模式|边界设置|调用工具|本机.{0,8}(?:资料|权限|内容)|读取.{0,10}本机|生图(?:能力|工具|失败)|能.{0,5}(?:生图|出图|生成图片)|(?:怎么|为什么).{0,12}(?:没图|生不了图|不出图)|连接中断|没收到成图/.test(s)
 // These questions can connect two design turns, but are never a request
 // for a new image themselves. Do not infer a task from quoted replies.
 const designQuestion=s=>/(?:[?？]|吗|呢|么)$/.test(s)&&(
   /^(?:那|你|现在|已经|还|可以|能|能否|能不能|可否|是否|请问|帮我|为我|给我|继续|直接|开始|在这里|\s)+(?:设计|制作|生成|画)(?:这张|该|这个|之前的|我的)?(?:海报|效果图|主视觉|图片|图像|设计稿)(?:了|了吗|吗|呢|么|[？?])+$/.test(s)||
   /(?:读取|访问|使用|查看|看见|看到|打开).{0,10}(?:附件|原图|底图|背景图)|(?:附件|原图|底图|背景图).{0,12}(?:读取|访问|权限|可见|能用)/.test(s)||
   /^(?:(?:这|那|第|方案|[ABC一二三四五六七八九十0-9]|张|版|处|个|上|下|的|海报|\s)){0,24}(?:标题|副标题|字体|间距|行距|配色|排版|版式|构图|字距|字号|留白|对齐|色调|对比度|光束|边距|比例|背景).{0,30}(?:合理|合适|恰当|正确|怎么样|协调|统一|太[大小宽窄挤亮暗]|够[大小宽窄亮暗]|清晰|清楚|需要调整|需要修改|可以)(?:吗|呢|么|[？?])+$/.test(s))
 const version=s=>/^(?:请|就|先|要|按|用|选|选择|我|方案|第|这|这次|\s)*(?:[ABC一二三123两][版张]?|全部|都|三版|两版|这版|那版)(?:[ABC一二三123版张，、,\s/]|都|我|要|全部|生图|出图|生成|做|吧|可以|就好|分别|各|独立|成图|海报|图片|方案|方向)*$/i.test(s)
 const reuse=s=>followUp(s)||editing(s)||original(s)||version(s)||/上(?:一)?[张版幅图]|按(?:这个|此|原图|上面|之前|刚才|前面|这版)|基于原|沿用|根据(?:上|原)|参考(?:上|原)|参考图|重试|重新生图/.test(s)||
   /^(?:请|帮我|给我|再|继续|直接|在这[里儿]?|在(?:无限)?画布[上里中]?|现在|马上|就|\s)*(?:生图|出图|生成图片|生成一张图|画图)$/.test(s)
 const visual=a=>a&&typeof a.id==='string'&&a.id&&!a.error&&!a.localOnly
 function historyState(text,messages,provider,history,hasImage){
   let picture,source,brief=false,uncertain=false
   const use=history&&!hasImage&&!reset(text)&&reuse(text)
   const fromOriginal=original(text),topic=messages.at(-1)?.topic
   // Look beyond the text budget but stop at any unrelated user request.
   // A local permission question misclassified as a calendar event in old
   // versions may be skipped as a pair; never use local text or local refs.
   for(let i=messages.length-1;history&&i>=Math.max(0,messages.length-96);i--){
     const m=messages[i]
     if(!m||m.provider&&m.provider!==provider||m.topic!==topic)break
     if(m.local){
       const q=messages[i-1]
       if(m.role==='assistant'&&q?.local&&q.role==='user'&&q.topic===topic&&(!q.provider||q.provider===provider)&&checkIn(prepare(q.text))&&!reset(prepare(q.text))){i--;continue}
       break
     }
     if(m.role==='assistant'){
       if(m.error||m.kind==='error'||m.kind==='stopped'){if(m.generate&&!picture)uncertain=true;continue}
       const image=m.images?.[0]||m.picture
       if(image){
         if(!visual(image))break
         picture??=image
         if(!fromOriginal)break
       }
       continue
     }
     if(m.role!=='user'||m.error||m.localOnly)break
     const prior=instruction(m.text)
     const request=m.generate||direct(prior)
     if(!picture&&request&&!blocked(prior))brief=true
     const refs=m.attachments||m.refs||[]
     if(refs.length){
       if(!Array.isArray(refs)||omit(prior)||m.omitRef)break
       const images=refs.filter(a=>visual(a)&&a.image)
       // A previous edit can echo a generated image as a user attachment.
       // For an explicit original, look past that echo to the actual upload.
       if(fromOriginal&&images.length===1&&reuse(prior)&&messages.slice(Math.max(0,i-96),i).some(a=>a?.role==='assistant'&&(a.images?.[0]||a.picture)?.id===images[0].id))continue
       if(use&&(request||design.test(prior)||reuse(prior)||/背景|底图/.test(prior))){
         if(images.length===1)source=images[0]
         else if(/附件[1一]|图[1一]/.test(text)&&images[0]===refs[0])source=images[0]
       }
       // Never substitute an older upload for an inaccessible or ambiguous one.
       break
     }
     const quoted=m.generate&&!prior&&/^\s*参考以下回复中的设计要求/.test(m.text)
     if(reset(prior)||m.omitRef||!(reuse(prior)||checkIn(prior)||designQuestion(prior)||quoted))break
   }
   return {brief,uncertain,ref:use?(fromOriginal?source:picture||source):undefined}
 }
 function reference(raw,messages=[],provider='codex',history=true,hasImage=false){
   const text=instruction(raw)
   if(!['codex','workbuddy'].includes(provider)||blocked(text))return
   return historyState(text,messages,provider,history,hasImage).ref
 }
 function decide(raw,messages=[],provider='codex',history=true,hasImage=false){
   const text=instruction(raw)
   if(makesFile(text))return {file:true}
   if(blocked(text))return {}
   if(!['codex','workbuddy'].includes(provider))return {}
   const explicit=direct(text),follow=followUp(text),edit=editing(text)
   if(!explicit&&!follow&&!edit)return {}
   const {brief,uncertain,ref}=historyState(text,messages,provider,history,hasImage)
   if(!explicit&&!(follow&&brief)&&!(edit&&(ref||hasImage)))return {}
   const count=countIn(text)
   return {draw:true,canvas:/(?:去|到|在|进|用|打开|放到)(?:无限)?画布/.test(text)&&!/(?:不要|不用|不去|别|不在).{0,8}画布/.test(text),ref,uncertain,...(count>1?{count}:{})}
 }
 return {decide,direct,prepare,blocked,requestedCount,reference,fileRequest:raw=>makesFile(instruction(raw))}
})()
if(typeof module!=='undefined'&&module.exports&&typeof window==='undefined')module.exports=workIntent

;
;(()=>{
 const pack=Object.create(null)
 const data=`工作台|工作臺|Workspace|Рабочая область|Área de trabajo|Área de trabalho|ワークスペース
日历|日曆|Calendar|Календарь|Calendario|Calendário|カレンダー
项目|專案|Projects|Проекты|Proyectos|Projetos|プロジェクト
AI 对话|AI 對話|AI chats|Чаты с ИИ|Chats con IA|Chats com IA|AI チャット
资源库|資源庫|Library|Библиотека|Biblioteca|Biblioteca|ライブラリ
设计工具|設計工具|Design tools|Дизайн|Diseño|Design|デザインツール
个人助理|個人助理|Assistant|Ассистент|Asistente|Assistente|アシスタント
专家与技能|專家與技能|Experts & skills|Эксперты и навыки|Expertos y habilidades|Especialistas e habilidades|専門家とスキル
新建对话|新增對話|New chat|Новый чат|Nuevo chat|Novo chat|新規チャット
进行中的项目|進行中的專案|Active projects|Активные проекты|Proyectos activos|Projetos ativos|進行中のプロジェクト
最近对话|最近對話|Recent chats|Недавние чаты|Chats recientes|Chats recentes|最近のチャット
回收站|資源回收筒|Trash|Корзина|Papelera|Lixeira|ゴミ箱
新建项目|新增專案|New project|Новый проект|Nuevo proyecto|Novo projeto|新規プロジェクト
收起边栏|收合側欄|Collapse sidebar|Свернуть панель|Ocultar barra lateral|Recolher barra lateral|サイドバーを閉じる
展开边栏|展開側欄|Expand sidebar|Развернуть панель|Mostrar barra lateral|Expandir barra lateral|サイドバーを開く
搜索|搜尋|Search|Поиск|Buscar|Pesquisar|検索
新建|新增|New|Создать|Crear|Criar|新規
消息与提醒|訊息與提醒|Notifications|Уведомления|Notificaciones|Notificações|通知とリマインダー
账户与设置|帳號與設定|Account & settings|Аккаунт и настройки|Cuenta y ajustes|Conta e configurações|アカウントと設定
本机空间|本機空間|Local workspace|Локальное пространство|Espacio local|Espaço local|ローカル
个人账户|個人帳號|Personal account|Личный аккаунт|Cuenta personal|Conta pessoal|個人アカウント
资料仅在这台 Mac 保存。|資料只儲存在這台 Mac 上。|Data stays on this Mac.|Данные хранятся только на этом Mac.|Los datos se guardan solo en este Mac.|Os dados ficam neste Mac.|データはこの Mac のみに保存されます。
免费用户|免費使用者|Free|Бесплатно|Gratis|Grátis|無料
已登录|已登入|Signed in|Вход выполнен|Sesión iniciada|Sessão iniciada|ログイン済み
个人资料|個人資料|Profile|Профиль|Perfil|Perfil|プロフィール
恢复会话|恢復工作階段|Resume session|Восстановить сеанс|Recuperar sesión|Retomar sessão|セッションを再開
登录|登入|Sign in|Войти|Iniciar sesión|Entrar|ログイン
注册|註冊|Sign up|Регистрация|Registrarse|Cadastrar-se|新規登録
退出账户|登出|Sign out|Выйти|Cerrar sesión|Sair|ログアウト
免登录使用。已有 BeeBeeDoing 账户也可登录独立工作区。|免登入使用。已有 BeeBeeDoing 帳號也可登入獨立工作區。|Work locally without signing in, or sign in to your BeeBeeDoing workspace.|Работайте без входа или войдите в свою рабочую область BeeBeeDoing.|Trabaja sin iniciar sesión o accede a tu espacio de BeeBeeDoing.|Trabalhe sem entrar ou acesse seu espaço no BeeBeeDoing.|ログインせずに利用できます。BeeBeeDoing アカウントで専用のスペースにもログインできます。
界面语言|介面語言|Language|Язык интерфейса|Idioma|Idioma|表示言語
按 IP 自动设置|依 IP 自動設定|Detect via IP|Определить по IP|Detectar por IP|Detectar por IP|IP で自動設定
点击检测会向 Cloudflare 查询 IP 所在地区，仅用于推荐界面语言。不会发送工作资料。|點擊偵測會向 Cloudflare 查詢 IP 所在地區，僅用於選擇介面語言。不會傳送工作資料。|Detection asks Cloudflare for your IP region to set the language. No work data is sent.|Для выбора языка Cloudflare определит регион по IP. Рабочие данные не передаются.|Cloudflare consultará la región de tu IP para elegir el idioma. No se enviarán datos de trabajo.|O Cloudflare identifica a região do IP para definir o idioma. Nenhum dado de trabalho é enviado.|言語の設定にのみ Cloudflare で IP の地域を確認します。作業データは送信しません。
正在检测地区…|正在偵測地區…|Detecting region…|Определение региона…|Detectando región…|Detectando região…|地域を確認中…
正在保存…|正在儲存…|Saving…|Сохранение…|Guardando…|Salvando…|保存中…
已根据 IP 设置语言|已依 IP 設定語言|Language set by IP|Язык выбран по IP|Idioma elegido por IP|Idioma definido por IP|IP に基づき言語を設定しました
未匹配地区，已使用系统语言|未符合地區，已使用系統語言|No region match. Using the system language.|Регион не найден. Выбран язык системы.|Sin coincidencias. Se usa el idioma del sistema.|Região não encontrada. Usando o idioma do sistema.|地域が一致しないためシステム言語を使用します。
未匹配地区，已使用简体中文|未符合地區，已使用簡體中文|No region match. Using Simplified Chinese.|Регион не найден. Выбран упрощённый китайский.|Sin coincidencias. Se usa chino simplificado.|Região não encontrada. Usando chinês simplificado.|地域が一致しないため簡体字中国語を使用します。
语言已保存|語言已儲存|Language saved|Язык сохранён|Idioma guardado|Idioma salvo|言語を保存しました
未能设置语言，已保留原设置。|無法設定語言，已保留原設定。|Could not change the language. Previous settings retained.|Не удалось изменить язык. Настройки сохранены.|No se pudo cambiar el idioma. Se conservó el ajuste anterior.|Não foi possível trocar o idioma. A opção anterior foi mantida.|言語を変更できなかったため、元の設定を維持しています。
首页称呼|首頁稱呼|Your name|Ваше имя|Tu nombre|Seu nome|表示名
助理称呼|助理稱呼|Assistant name|Имя ассистента|Nombre del asistente|Nome do assistente|アシスタント名
保存称呼|儲存稱呼|Save names|Сохранить имена|Guardar nombres|Salvar nomes|名前を保存
提醒与日结|提醒與日結|Reminders & daily review|Напоминания и итоги дня|Avisos y resumen diario|Lembretes e resumo diário|リマインダーと日報
菜单栏运行时提醒，每天 01:00 整理本机任务和执行记录，错过后补做。|於選單列執行時提醒，每日 01:00 彙整本機任務與執行記錄，錯過後補做。|Get reminders while the app runs in the menu bar. Local tasks and runs are summarized at 01:00 or at the next opportunity.|Напоминания работают из строки меню. Итоги местных задач и действий подводятся в 01:00 либо при следующей возможности.|Recibe avisos desde la barra de menús. Las tareas y la actividad se resumen a la 01:00 o cuando sea posible.|Receba lembretes na barra de menus. O resumo local é feito à 01:00 ou assim que possível.|メニューバーで実行中に通知します。毎日 01:00 にタスクと履歴をまとめ、未実行時は次回に処理します。
到期提醒|到期提醒|Due reminders|Напоминания о сроках|Avisos de vencimiento|Lembretes de prazo|期限通知
AI 渠道|AI 服務|AI services|Сервисы ИИ|Servicios de IA|Serviços de IA|AI サービス
切换渠道总会经过确认，登录方式和可用额度以原客户端为准。|切換服務會先確認，登入方式與可用額度以原用戶端為準。|Confirm before switching. Sign-in and allowances depend on the provider.|Смена сервиса требует подтверждения. Способ входа и лимиты зависят от сервиса.|Cada cambio requiere confirmación. El acceso y los límites dependen del proveedor.|Cada troca pede confirmação. O acesso e os limites dependem do provedor.|切り替えは確認後に行います。ログイン方法と利用枠は提供元によって異なります。
已找到本机组件|已找到本機元件|Installed|Установлено|Instalado|Instalado|インストール済み
本机未找到组件|找不到本機元件|Not installed|Не установлено|Sin instalar|Não instalado|未インストール
使用 ChatGPT 订阅|使用 ChatGPT 訂閱|ChatGPT subscription|Подписка ChatGPT|Suscripción a ChatGPT|Assinatura do ChatGPT|ChatGPT サブスクリプション
使用原账户积分|使用原帳號點數|Account credits|Кредиты аккаунта|Créditos de la cuenta|Créditos da conta|アカウントのポイント
检查登录方式|檢查登入方式|Check sign-in|Проверить вход|Ver acceso|Verificar acesso|ログイン方法を確認
腾讯账号登录|騰訊帳號登入|Sign in with Tencent|Войти через Tencent|Acceder con Tencent|Entrar com Tencent|Tencent でログイン
默认|預設|Default|По умолчанию|Predeterminado|Padrão|既定
数据与备份|資料與備份|Data & backups|Данные и резервные копии|Datos y copias de seguridad|Dados e backups|データとバックアップ
自动保留最近一周的本机快照。手动导出为明文 JSON，含对话、画板和索引，不含源文件、凭据与成果文件。请妥善保管。|自動保留最近一週的本機快照。手動匯出的明文 JSON 含對話、畫板和索引，不含原始檔、憑證和成果檔。請妥善保管。|Local snapshots are kept for one week. Unencrypted JSON exports include chats, boards and indexes, excluding originals, credentials and output files. Store securely.|Локальные копии хранятся неделю. Незашифрованный JSON содержит чаты, доски и индексы без исходников, учётных данных и результатов. Храните в защищённом месте.|Se guarda una semana de copias locales. El JSON sin cifrar incluye chats, tableros e índices, sin originales, credenciales ni resultados. Guárdalo de forma segura.|Cópias locais são mantidas por uma semana. O JSON sem criptografia contém conversas, quadros e índices, sem originais, credenciais ou arquivos gerados. Guarde com segurança.|ローカルの履歴は 1 週間保持されます。暗号化されていない JSON には会話、ボード、索引が含まれます。原本、認証情報、成果物は含みません。安全に保管してください。
打开目录|開啟目錄|Open folder|Открыть папку|Abrir carpeta|Abrir pasta|フォルダを開く
还原|還原|Restore|Восстановить|Restaurar|Restaurar|復元
导出|匯出|Export|Экспорт|Exportar|Exportar|書き出し
聊天记录|聊天記錄|Chat history|История чатов|Historial de chats|Histórico de conversas|チャット履歴
自动查找下载和桌面上的 ChatGPT 导出 ZIP 或 JSON，仅导入对话文字，跳过相同编号。|自動搜尋下載與桌面的 ChatGPT 匯出 ZIP 或 JSON，僅匯入對話文字，略過相同編號。|Find ChatGPT ZIP or JSON exports in Downloads and Desktop. Import text only and skip duplicate IDs.|Искать ZIP и JSON из ChatGPT в загрузках и на рабочем столе. Импортируется только текст без повторных ID.|Busca archivos ZIP o JSON de ChatGPT en Descargas y Escritorio. Importa solo texto y omite duplicados.|Busca ZIP ou JSON do ChatGPT em Downloads e na Mesa. Importa apenas texto e ignora duplicatas.|ダウンロードとデスクトップで ChatGPT の ZIP または JSON を検索します。会話のテキストだけを取り込み、同じ ID はスキップします。
另选文件|另選檔案|Choose file|Выбрать файл|Elegir archivo|Escolher arquivo|ファイルを選択
一键导入|一鍵匯入|Import|Импорт|Importar|Importar|インポート
第三方许可|第三方授權|Third-party licenses|Лицензии третьих сторон|Licencias de terceros|Licenças de terceiros|サードパーティライセンス
个人工作台|個人工作臺|Personal workspace|Личная рабочая область|Espacio personal|Espaço pessoal|個人ワークスペース
本机版。关闭主窗口后留在菜单栏，按 ⌘ Q 完全退出。|本機版。關閉主視窗後留在選單列，按 ⌘ Q 完全結束。|Local edition. Closing the window keeps the app in the menu bar. Press ⌘ Q to quit.|Локальная версия. После закрытия окна приложение остаётся в строке меню. Для выхода нажмите ⌘ Q.|Versión local. Al cerrar la ventana sigue en la barra de menús. Pulsa ⌘ Q para salir.|Versão local. Fechar a janela mantém o app na barra de menus. Pressione ⌘ Q para sair.|ローカル版。ウィンドウを閉じてもメニューバーに残ります。⌘ Q で終了します。
取消|取消|Cancel|Отмена|Cancelar|Cancelar|キャンセル
确认|確認|Confirm|Подтвердить|Confirmar|Confirmar|確認
确定|確定|OK|ОК|Aceptar|OK|OK
关闭|關閉|Close|Закрыть|Cerrar|Fechar|閉じる
保存|儲存|Save|Сохранить|Guardar|Salvar|保存
已保存|已儲存|Saved|Сохранено|Guardado|Salvo|保存済み
保存修改|儲存變更|Save changes|Сохранить изменения|Guardar cambios|Salvar alterações|変更を保存
删除|刪除|Delete|Удалить|Eliminar|Excluir|削除
恢复|還原|Restore|Восстановить|Restaurar|Restaurar|復元
归档|封存|Archive|В архив|Archivar|Arquivar|アーカイブ
取消归档|取消封存|Unarchive|Из архива|Desarchivar|Desarquivar|アーカイブ解除
置顶|置頂|Pin|Закрепить|Fijar|Fixar|固定
取消置顶|取消置頂|Unpin|Открепить|Desfijar|Desafixar|固定解除
移到回收站|移到資源回收筒|Move to Trash|В корзину|Mover a la papelera|Mover para a lixeira|ゴミ箱に移動
编辑|編輯|Edit|Изменить|Editar|Editar|編集
复制|複製|Copy|Копировать|Copiar|Copiar|コピー
打开|開啟|Open|Открыть|Abrir|Abrir|開く
返回|返回|Back|Назад|Volver|Voltar|戻る
下一步|下一步|Next|Далее|Siguiente|Avançar|次へ
继续|繼續|Continue|Продолжить|Continuar|Continuar|続行
全部|全部|All|Все|Todo|Tudo|すべて
更多操作|更多操作|More actions|Другие действия|Más acciones|Mais ações|その他の操作
全局搜索|全域搜尋|Search workspace|Общий поиск|Búsqueda global|Pesquisa global|全体検索
搜索客户、项目、任务、对话与资源|搜尋客戶、專案、任務、對話與資源|Search clients, projects, tasks, chats and assets|Поиск клиентов, проектов, задач, чатов и ресурсов|Buscar clientes, proyectos, tareas, chats y recursos|Pesquisar clientes, projetos, tarefas, conversas e recursos|顧客、プロジェクト、タスク、チャット、素材を検索
对话|對話|Chats|Чаты|Chats|Conversas|チャット
任务|任務|Tasks|Задачи|Tareas|Tarefas|タスク
产物|成果|Outputs|Результаты|Resultados|Resultados|成果物
夜深了|夜深了|Hello|Доброй ночи|Buenas noches|Boa noite|こんばんは
早上好|早安|Good morning|Доброе утро|Buenos días|Bom dia|おはようございます
中午好|午安|Hello|Добрый день|Hola|Olá|こんにちは
下午好|午安|Good afternoon|Добрый день|Buenas tardes|Boa tarde|こんにちは
晚上好|晚安|Good evening|Добрый вечер|Buenas noches|Boa noite|こんばんは
当前事项|目前事項|Current work|Текущие дела|Trabajo actual|Trabalho atual|現在の作業
筛选|篩選|Filter|Фильтр|Filtrar|Filtrar|絞り込み
筛选当前事项|篩選目前事項|Filter work|Фильтр дел|Filtrar tareas|Filtrar tarefas|作業を絞り込む
工作状态|工作狀態|Status|Статус|Estado|Estado|ステータス
更新时间|更新時間|Updated|Обновление|Actualización|Atualização|更新日時
全部时间|全部時間|Any time|За всё время|Cualquier fecha|Qualquer data|全期間
最近 7 天|最近 7 天|Last 7 days|За 7 дней|Últimos 7 días|Últimos 7 dias|過去 7 日間
最近 30 天|最近 30 天|Last 30 days|За 30 дней|Últimos 30 días|Últimos 30 dias|過去 30 日間
重置筛选|重設篩選|Reset filters|Сбросить фильтры|Restablecer filtros|Redefinir filtros|絞り込みを解除
查看事项|查看事項|Show items|Показать|Ver elementos|Ver itens|項目を表示
返回当前事项|返回目前事項|Current work|Текущие дела|Trabajo actual|Trabalho atual|現在の作業
查看全部工作|查看全部工作|View all|Все дела|Ver todo|Ver tudo|すべて表示
全部状态|全部狀態|All statuses|Все статусы|Todos los estados|Todos os estados|全ステータス
进行中|進行中|In progress|В работе|En curso|Em andamento|進行中
待处理|待處理|Pending|К выполнению|Pendiente|Pendente|未処理
已完成|已完成|Done|Готово|Hecho|Concluído|完了
待验收|待驗收|To review|На проверке|Por revisar|Para revisão|確認待ち
已逾期|已逾期|Overdue|Просрочено|Vencido|Atrasado|期限切れ
已归档|已封存|Archived|В архиве|Archivado|Arquivado|アーカイブ済み
未排期|未排程|Unscheduled|Без даты|Sin fecha|Sem data|日程未定
计划中|計畫中|Planned|В планах|Planificado|Planejado|計画中
失败|失敗|Failed|Ошибка|Error|Falha|失敗
设计出图|設計出圖|Design|Дизайн|Diseño|Design|デザイン
跟单|跟單|Follow-up|Заказы|Seguimiento|Pedidos|受注管理
联系客户|聯絡客戶|Outreach|Связь|Contactos|Contatos|顧客対応
约见客户|約見客戶|Meetings|Встречи|Reuniones|Reuniões|商談
自媒体运营|社群媒體營運|Social media|Соцсети|Redes|Redes sociais|SNS 運用
其他|其他|Other|Прочее|Otros|Outros|その他
今天|今天|Today|Сегодня|Hoy|Hoje|今日
全天|全天|All day|Весь день|Todo el día|Dia inteiro|終日
今日待办|今日待辦|Due today|На сегодня|Para hoy|Para hoje|今日の予定
上月|上月|Previous month|Предыдущий месяц|Mes anterior|Mês anterior|前月
下月|下月|Next month|Следующий месяц|Mes siguiente|Próximo mês|翌月
当日重点|當日重點|Priority|В приоритете|Prioridad|Prioridade|今日の重要事項
下一项|下一項|Up next|Далее|Siguiente|Próximo|次の予定
完整日历|完整日曆|Full calendar|Весь календарь|Calendario completo|Calendário completo|カレンダーを開く
本月财务|本月財務|This month|За месяц|Este mes|Este mês|今月の収支
明细|明細|Details|Детали|Detalles|Detalhes|詳細
收款|收款|Income|Доход|Ingresos|Receita|入金
支出|支出|Expenses|Расход|Gastos|Despesas|支出
利润|利潤|Profit|Прибыль|Beneficio|Lucro|利益
建议|建議|Suggestions|Советы|Sugerencias|Sugestões|提案
工作回顾|工作回顧|Review|Обзор|Resumen|Resumo|振り返り
上下文洞察|脈絡分析|Insights|Обзор|Indicadores|Indicadores|統計
连接与用量|連線與用量|Usage|Лимиты|Uso|Uso|利用状況
无限画布|無限畫布|Canvas|Холст|Lienzo|Tela|キャンバス
今天没有到期事项。可以从最近的工作继续。|今天沒有到期事項。可以繼續最近的工作。|Nothing due today. Pick up where you left off.|На сегодня дел нет. Можно продолжить недавнюю работу.|Nada vence hoy. Retoma tu último trabajo.|Nada vence hoje. Continue seu último trabalho.|本日期限の予定はありません。前回の作業を続けられます。
没有符合条件的工作。|沒有符合條件的工作。|No matching work.|Совпадений нет.|No hay coincidencias.|Nenhum resultado.|該当する作業はありません。
查看所有当前事项|查看所有目前事項|Show current work|Показать текущие дела|Ver trabajo actual|Ver trabalho atual|現在の作業をすべて表示
管理事项|管理事項|Manage item|Управление|Administrar|Gerenciar|項目を管理
标为已交付|標為已交付|Mark delivered|Сдано|Marcar entregado|Marcar como entregue|納品済みにする
重新打开|重新開啟|Reopen|Открыть заново|Reabrir|Reabrir|再開
重命名与分类|重新命名與分類|Rename & categorize|Имя и категория|Nombre y categoría|Nome e categoria|名前と分類
修改日程和提醒|修改行程與提醒|Edit schedule & reminders|Изменить план и напоминания|Editar agenda y avisos|Editar agenda e lembretes|予定と通知を編集
会话设置|對話設定|Chat settings|Настройки чата|Ajustes de chat|Configuração do chat|チャット設定
恢复到当前事项|還原到目前事項|Restore to current work|Вернуть в работу|Restaurar al trabajo actual|Restaurar ao trabalho atual|現在の作業に戻す`
 for(const row of data.split('\n')){
   const [key,...languages]=row.split('|')
   pack[key]=languages
 }
 ;(globalThis.beeLangPacks??=[]).push(pack)
})()

;
// Static UI only. zh-Hant, en, ru, es, pt, ja
;(globalThis.beeLangPacks??=[]).push({
  "AI 对话": ["AI 對話","AI chats","Чаты с ИИ","Chats con IA","Conversas com IA","AI チャット"],
  "AI 渠道": ["AI 管道","AI providers","Сервисы ИИ","Proveedores de IA","Provedores de IA","AI サービス"],
  "新建对话": ["新增對話","New chat","Новый чат","Nuevo chat","Nova conversa","新しいチャット"],
  "新对话": ["新對話","New chat","Новый чат","Nuevo chat","Nova conversa","新規チャット"],
  "当前对话": ["目前對話","Active chats","Активные чаты","Chats activos","Conversas ativas","現在のチャット"],
  "最近对话": ["最近對話","Recent chats","Недавние чаты","Chats recientes","Conversas recentes","最近のチャット"],
  "任务对话": ["任務對話","Task chats","Чаты задач","Chats de tareas","Conversas de tarefas","タスクのチャット"],
  "所有对话": ["所有對話","All chats","Все чаты","Todos los chats","Todas as conversas","すべてのチャット"],
  "编辑对话": ["編輯對話","Edit chat","Изменить чат","Editar chat","Editar conversa","チャットを編集"],
  "开始对话": ["開始對話","Start chat","Начать чат","Iniciar chat","Iniciar conversa","チャットを開始"],
  "查看对话": ["查看對話","View chat","Посмотреть чат","Ver chat","Ver conversa","チャットを表示"],
  "导入聊天": ["匯入聊天","Import chats","Импорт чатов","Importar chats","Importar conversas","チャットを読み込む"],
  "执行记录": ["執行紀錄","Run history","Журнал запусков","Historial de ejecución","Histórico de execuções","実行履歴"],
  "关联任务": ["關聯任務","Link task","Связать с задачей","Vincular tarea","Vincular tarefa","タスクを関連付ける"],
  "解除关联": ["解除關聯","Unlink","Отвязать","Desvincular","Desvincular","関連付けを解除"],
  "关联": ["關聯","Link","Связать","Vincular","Vincular","関連付け"],
  "已关联": ["已關聯","Linked","Связано","Vinculados","Vinculados","関連付け済み"],
  "可关联": ["可關聯","Available to link","Можно связать","Disponibles para vincular","Disponíveis para vincular","関連付け可能"],
  "新建关联任务": ["新增關聯任務","Create linked task","Создать связанную задачу","Crear tarea vinculada","Criar tarefa vinculada","関連タスクを作成"],
  "新建任务对话": ["新增任務對話","New task chat","Новый чат задачи","Nuevo chat de tarea","Nova conversa de tarefa","タスクのチャットを作成"],
  "搜索同项目的任务": ["搜尋同一專案的任務","Search tasks in this project","Найти задачи проекта","Buscar tareas de este proyecto","Buscar tarefas neste projeto","このプロジェクトのタスクを検索"],
  "搜索同项目的对话": ["搜尋同一專案的對話","Search chats in this project","Найти чаты проекта","Buscar chats de este proyecto","Buscar conversas neste projeto","このプロジェクトのチャットを検索"],
  "没有其他匹配项": ["沒有其他相符項目","No other matches","Других совпадений нет","No hay más coincidencias","Nenhum outro resultado","ほかに一致する項目はありません"],
  "请先等待对话结束": ["請等候對話結束","Wait for the reply to finish","Дождитесь ответа","Espera a que termine la respuesta","Aguarde o fim da resposta","応答が終わるまでお待ちください"],
  "清理空对话": ["清理空白對話","Clear empty chats","Убрать пустые чаты","Limpiar chats vacíos","Limpar conversas vazias","空のチャットを整理"],
  "搜索任务、项目、对话标题或正文": ["搜尋任務、專案、對話標題或內文","Search tasks, projects, chat titles or messages","Поиск по задачам, проектам, названиям и сообщениям","Buscar tareas, proyectos, títulos o mensajes","Buscar tarefas, projetos, títulos ou mensagens","タスク、プロジェクト、チャット名、本文を検索"],
  "置顶": ["置頂","Pin","Закрепить","Fijar","Fixar","固定"],
  "已置顶": ["已置頂","Pinned","Закреплено","Fijados","Fixados","固定済み"],
  "取消置顶": ["取消置頂","Unpin","Открепить","Desfijar","Desafixar","固定を解除"],
  "已取消置顶": ["已取消置頂","Unpinned","Откреплено","Desfijado","Desafixado","固定を解除しました"],
  "归档": ["封存","Archive","В архив","Archivar","Arquivar","アーカイブ"],
  "已归档": ["已封存","Archived","Архив","Archivados","Arquivadas","アーカイブ済み"],
  "取消归档": ["取消封存","Unarchive","Из архива","Desarchivar","Desarquivar","アーカイブを解除"],
  "已移入「已归档」": ["已移至「已封存」","Chat archived","Чат в архиве","Chat archivado","Conversa arquivada","アーカイブしました"],
  "已恢复到当前对话": ["已還原至目前對話","Restored to active chats","Возвращено в активные чаты","Restaurado en los chats activos","Restaurada nas conversas ativas","現在のチャットに復元しました"],
  "已删除任务": ["已刪除任務","Deleted tasks","Удалённые задачи","Tareas eliminadas","Tarefas excluídas","削除したタスク"],
  "彻底删除": ["永久刪除","Delete permanently","Удалить навсегда","Eliminar definitivamente","Excluir permanentemente","完全に削除"],
  "彻底删除这条对话？": ["永久刪除此對話？","Permanently delete this chat?","Удалить чат навсегда?","¿Eliminar este chat definitivamente?","Excluir esta conversa permanentemente?","このチャットを完全に削除しますか？"],
  "确认彻底删除": ["確認永久刪除","Confirm deletion","Подтвердить удаление","Confirmar eliminación","Confirmar exclusão","完全に削除する"],
  "移到回收站": ["移到資源回收筒","Move to trash","В корзину","Mover a la papelera","Mover para a lixeira","ゴミ箱に移動"],
  "移到回收站？": ["移到資源回收筒？","Move to trash?","Переместить в корзину?","¿Mover a la papelera?","Mover para a lixeira?","ゴミ箱に移動しますか？"],
  "已从本机对话列表彻底删除": ["已從本機對話清單永久刪除","Permanently deleted from local chats","Чат навсегда удалён с устройства","Eliminado de los chats locales","Excluída das conversas locais","ローカルのチャットから完全に削除しました"],
  "有草稿": ["有草稿","Draft saved","Есть черновик","Hay un borrador","Rascunho salvo","下書きあり"],
  "继续加载": ["繼續載入","Load more","Загрузить ещё","Cargar más","Carregar mais","さらに読み込む"],
  "没有匹配的对话": ["沒有符合的對話","No matching chats","Чаты не найдены","No se encontraron chats","Nenhuma conversa encontrada","該当するチャットはありません"],
  "回收站是空的": ["資源回收筒是空的","Trash is empty","Корзина пуста","La papelera está vacía","A lixeira está vazia","ゴミ箱は空です"],
  "暂无已归档对话": ["尚無封存對話","No archived chats","Архив пуст","Sin chats archivados","Nenhuma conversa arquivada","アーカイブはありません"],
  "还没有对话": ["還沒有對話","No chats yet","Чатов пока нет","Aún no hay chats","Ainda não há conversas","チャットはまだありません"],
  "暂无消息": ["尚無訊息","No messages","Нет сообщений","Sin mensajes","Sem mensagens","メッセージはありません"],
  "草稿": ["草稿","Draft","Черновик","Borrador","Rascunho","下書き"],
  "对话": ["對話","Chat","Чат","Chat","Conversa","チャット"],
  "助理": ["助理","Assistant","Ассистент","Asistente","Assistente","アシスタント"],
  "你": ["你","You","Вы","Tú","Você","あなた"],
  "我": ["我","Me","Я","Yo","Eu","自分"],
  "一起开始吧": ["一起開始吧","Let’s get started","Начнём","Empecemos","Vamos começar","始めましょう"],
  "当前项目": ["目前專案","Current project","Текущий проект","Proyecto actual","Projeto atual","現在のプロジェクト"],
  "先提问，或在下方关联已有项目。": ["先提問，或在下方關聯現有專案。","Ask a question or link a project below.","Задайте вопрос или выберите проект ниже.","Pregunta o vincula un proyecto abajo.","Faça uma pergunta ou vincule um projeto abaixo.","質問するか、下でプロジェクトを関連付けてください。"],
  "梳理项目下一步": ["整理專案下一步","Plan next steps","Определить следующие шаги","Planear los próximos pasos","Planejar próximas etapas","次のステップを整理"],
  "制定一周计划": ["制定一週計畫","Plan the week","План на неделю","Planificar la semana","Planejar a semana","週間計画を立てる"],
  "起草客户沟通稿": ["草擬客戶訊息","Draft a client message","Написать клиенту","Redactar mensaje al cliente","Redigir mensagem ao cliente","顧客への連絡文を作成"],
  "继续对话，按 ⇧ Enter 换行": ["繼續對話，按 ⇧ Enter 換行","Reply… ⇧ Enter for a new line","Ответьте… ⇧ Enter для новой строки","Responde… ⇧ Enter para un salto de línea","Responda… ⇧ Enter para uma nova linha","返信を入力、⇧ Enter で改行"],
  "直接告诉我，例如明天下午两点提醒我联系客户": ["直接告訴我，例如明天下午兩點提醒我聯絡客戶","Ask me anything, e.g. remind me to call a client tomorrow at 2 pm","Например, напомни связаться с клиентом завтра в 14:00","Por ejemplo, recuérdame contactar al cliente mañana a las 14:00","Por exemplo, lembre-me de falar com o cliente amanhã às 14h","例　明日の午後2時に顧客への連絡をリマインドして"],
  "回车发送": ["Enter 傳送","Enter to send","Enter для отправки","Enter para enviar","Enter para enviar","Enter で送信"],
  "回车换行": ["Enter 換行","Enter for a new line","Enter для новой строки","Enter para nueva línea","Enter para nova linha","Enter で改行"],
  "模型": ["模型","Model","Модель","Modelo","Modelo","モデル"],
  "选择 AI 渠道": ["選擇 AI 管道","Choose AI provider","Выбрать сервис ИИ","Elegir proveedor de IA","Escolher provedor de IA","AI サービスを選択"],
  "关联项目": ["關聯專案","Link project","Связать с проектом","Vincular proyecto","Vincular projeto","プロジェクトを関連付ける"],
  "独立会话": ["獨立對話","Standalone chat","Отдельный чат","Chat independiente","Conversa independente","独立したチャット"],
  "选择附件，也可以粘贴或拖入": ["選擇附件，也可貼上或拖入","Choose, paste or drag files","Выберите, вставьте или перетащите файлы","Elige, pega o arrastra archivos","Escolha, cole ou arraste arquivos","添付ファイルを選択、貼り付け、またはドラッグ"],
  "引用本机对话、项目、灵感或素材": ["引用本機對話、專案、靈感或素材","Reference local chats, projects, ideas or assets","Использовать чаты, проекты, идеи или материалы с устройства","Usar chats, proyectos, ideas o recursos locales","Usar conversas, projetos, ideias ou materiais locais","ローカルのチャット、プロジェクト、アイデア、素材を参照"],
  "引用": ["引用","Reference","Добавить","Usar referencia","Referenciar","参照"],
  "新建日程草稿，确认后保存": ["新增行程草稿，確認後儲存","Draft an event and confirm to save","Создать черновик события с подтверждением","Crear un borrador de evento y confirmar para guardar","Criar rascunho de evento e confirmar para salvar","予定を下書きし、確認してから保存"],
  "停止": ["停止","Stop","Остановить","Detener","Parar","停止"],
  "发送": ["傳送","Send","Отправить","Enviar","Enviar","送信"],
  "引用上次附件": ["引用上次附件","Reuse last attachments","Взять прошлые вложения","Reutilizar adjuntos","Reutilizar anexos","前回の添付を参照"],
  "请等待附件就绪": ["請等候附件備妥","Wait for attachments to load","Дождитесь загрузки вложений","Espera a que carguen los adjuntos","Aguarde o carregamento dos anexos","添付の読み込みをお待ちください"],
  "复制": ["複製","Copy","Копировать","Copiar","Copiar","コピー"],
  "已复制": ["已複製","Copied","Скопировано","Copiado","Copiado","コピーしました"],
  "编辑后重发": ["編輯後重送","Edit and resend","Изменить и отправить","Editar y reenviar","Editar e reenviar","編集して再送"],
  "有帮助": ["有幫助","Helpful","Полезно","Útil","Útil","役に立った"],
  "需要改进": ["需要改進","Needs improvement","Нужно улучшить","Necesita mejoras","Precisa melhorar","改善が必要"],
  "朗读或停止": ["朗讀或停止","Read aloud or stop","Прочитать или остановить","Leer en voz alta o detener","Ler em voz alta ou parar","読み上げまたは停止"],
  "恢复问题和附件到草稿": ["還原問題和附件至草稿","Restore question and files to draft","Вернуть вопрос и файлы в черновик","Restaurar pregunta y adjuntos en el borrador","Restaurar pergunta e anexos no rascunho","質問と添付を下書きに戻す"],
  "更多操作": ["更多操作","More actions","Другие действия","Más acciones","Mais ações","その他の操作"],
  "保存到知识库": ["儲存至知識庫","Save to knowledge base","В базу знаний","Guardar en la base de conocimientos","Salvar na base de conhecimento","ナレッジに保存"],
  "作为日程草稿": ["作為行程草稿","Draft an event","Черновик события","Borrador de evento","Rascunho de evento","予定の下書きにする"],
  "交接到新对话": ["交接至新對話","Hand off to a new chat","Передать в новый чат","Pasar a un chat nuevo","Transferir para nova conversa","新規チャットに引き継ぐ"],
  "交接": ["交接","Hand off","Передать","Transferir","Transferir","引き継ぎ"],
  "工作交接": ["工作交接","Handoff","Передача работы","Traspaso de trabajo","Transferência de trabalho","作業の引き継ぎ"],
  "创建交接草稿": ["建立交接草稿","Draft handoff","Создать черновик передачи","Preparar traspaso","Preparar transferência","引き継ぎの下書きを作成"],
  "正在生成图片…": ["正在產生圖片…","Generating image…","Создаём изображение…","Generando imagen…","Gerando imagem…","画像を生成中…"],
  "正在等待回复…": ["正在等候回覆…","Waiting for reply…","Ждём ответа…","Esperando respuesta…","Aguardando resposta…","応答待ち…"],
  "上下文": ["上下文","Context","Контекст","Contexto","Contexto","コンテキスト"],
  "随消息发送的内容": ["隨訊息傳送的內容","Included with the message","Вместе с сообщением","Contenido del mensaje","Incluído na mensagem","メッセージと共に送信"],
  "关联项目与任务要求": ["關聯專案與任務需求","Include project and task requirements","Добавить требования проекта и задачи","Incluir requisitos del proyecto y tarea","Incluir requisitos do projeto e da tarefa","プロジェクトとタスクの要件を含める"],
  "成果": ["成果","Outputs","Результаты","Resultados","Resultados","成果物"],
  "浏览器、文件与产物": ["瀏覽器、檔案與成果","Browser, files and outputs","Браузер, файлы и результаты","Navegador, archivos y resultados","Navegador, arquivos e resultados","ブラウザ、ファイル、成果物"],
  "成果目录": ["成果目錄","Output folder","Папка результатов","Carpeta de resultados","Pasta de resultados","成果物のフォルダ"],
  "全部停止": ["全部停止","Stop all","Остановить все","Detener todo","Parar tudo","すべて停止"],
  "已停止": ["已停止","Stopped","Остановлено","Detenido","Interrompido","停止済み"],
  "需核对": ["需核對","Check required","Нужна проверка","Por verificar","Verificação necessária","要確認"],
  "待验收": ["待驗收","For review","На проверке","Por revisar","Em revisão","確認待ち"],
  "已验收": ["已驗收","Approved","Принято","Aprobado","Aprovado","承認済み"],
  "退回": ["退回","Return","Вернуть","Devolver","Devolver","差し戻す"],
  "验收通过": ["驗收通過","Approve","Принять","Aprobar","Aprovar","承認する"],
  "目前没有执行记录": ["目前沒有執行紀錄","No runs yet","Пока нет запусков","No hay ejecuciones","Nenhuma execução","実行履歴はありません"],
  "去画布": ["前往畫布","Go to canvas","На холст","Ir al lienzo","Ir à tela","キャンバスへ"],
  "生图": ["生圖","Create image","Создать изображение","Crear imagen","Criar imagem","画像生成"],
  "生成": ["產生","Generate","Создать","Generar","Gerar","生成"],
  "已引用上张图": ["已引用上一張圖","Using previous image","Добавлено прошлое изображение","Imagen anterior adjunta","Imagem anterior anexada","前の画像を参照中"],
  "继续出图": ["繼續出圖","Continue generating","Продолжить генерацию","Seguir generando","Continuar gerando","生成を続ける"],
  "在画布生成": ["在畫布產生","Generate on canvas","Создать на холсте","Generar en el lienzo","Gerar na tela","キャンバスで生成"],
  "生成图片": ["產生圖片","Generate image","Создать изображение","Generar imagen","Gerar imagem","画像を生成"],
  "画布生图": ["畫布生圖","Create on canvas","Создать на холсте","Crear en el lienzo","Criar na tela","キャンバスで生成"],
  "恢复生图草稿": ["還原生圖草稿","Restore image draft","Вернуть черновик","Restaurar borrador de imagen","Restaurar rascunho de imagem","画像生成の下書きを復元"],
  "按此生图": ["依此生圖","Use for image","Создать по описанию","Crear imagen con esto","Criar imagem com isto","この内容で生成"],
  "生成图": ["產生的圖片","Generated image","Созданное изображение","Imagen generada","Imagem gerada","生成画像"],
  "正在生图": ["正在生圖","Generating image","Создаём изображение","Generando imagen","Gerando imagem","画像を生成中"],
  "在无限画布继续同一条对话": ["在無限畫布繼續同一個對話","Continue this chat on the infinite canvas","Продолжить чат на бесконечном холсте","Continuar este chat en el lienzo infinito","Continuar esta conversa na tela infinita","無限キャンバスでこのチャットを続ける"],
  "画布同步": ["畫布同步","Canvas synced","Холст синхронизирован","Lienzo sincronizado","Tela sincronizada","キャンバス同期済み"],
  "送入画布": ["送至畫布","Send to canvas","На холст","Enviar al lienzo","Enviar à tela","キャンバスに送る"],
  "描述画面、风格与比例，可添加参考图…": ["描述畫面、風格與比例，可加入參考圖…","Describe the image, style and aspect ratio. Add a reference…","Опишите картинку, стиль и пропорции. Добавьте образец…","Describe la imagen, el estilo y la proporción. Añade una referencia…","Descreva a imagem, o estilo e a proporção. Adicione uma referência…","内容、スタイル、縦横比を入力。参考画像も追加できます…"],
  "无限画布": ["無限畫布","Infinite canvas","Бесконечный холст","Lienzo infinito","Tela infinita","無限キャンバス"],
  "画布": ["畫布","Canvas","Холст","Lienzo","Tela","キャンバス"],
  "本机编辑": ["本機編輯","Local editing","На устройстве","Edición local","Edição local","ローカル編集"],
  "返回得悟工作台": ["返回得悟工作臺","Back to BeeBeeDoing","В BeeBeeDoing","Volver a BeeBeeDoing","Voltar ao BeeBeeDoing","BeeBeeDoing に戻る"],
  "回工作台": ["回工作臺","Back to workspace","К работе","Volver al espacio","Voltar ao espaço","ワークスペースに戻る"],
  "存入工作台": ["存入工作臺","Save to workspace","В рабочее пространство","Guardar en el espacio","Salvar no espaço","ワークスペースに保存"],
  "开启独立对话": ["開啟獨立對話","Start independent chat","Начать отдельный чат","Abrir chat independiente","Abrir conversa independente","独立したチャットを開始"],
  "收起": ["收合","Collapse","Свернуть","Contraer","Recolher","閉じる"],
  "新建画布": ["建立畫布","New canvas","Новый холст","Nuevo lienzo","Nova tela","新規キャンバス"],
  "本画布的对话": ["這張畫布的對話","Chats on this canvas","Чаты этого холста","Chats de este lienzo","Conversas desta tela","このキャンバスのチャット"],
  "打开一张画布，即可在这里开始对话。": ["開啟一張畫布，即可在此對話。","Open a canvas to start chatting here.","Откройте холст, чтобы начать чат.","Abre un lienzo para empezar a chatear aquí.","Abra uma tela para conversar aqui.","キャンバスを開いてチャットを始めてください。"],
  "从工作台选择关联对话": ["從工作臺選擇關聯對話","Link a workspace chat","Связать чат из рабочего пространства","Vincular chat del espacio de trabajo","Vincular conversa do espaço de trabalho","ワークスペースのチャットを選択"],
  "关联对话": ["關聯對話","Link chat","Связать чат","Vincular chat","Vincular conversa","チャットを関連付ける"],
  "关联旧对话": ["關聯舊對話","Link old chat","Связать старый чат","Vincular chat anterior","Vincular conversa anterior","過去のチャットを関連付ける"],
  "关联旧画布对话": ["關聯舊畫布對話","Link previous canvas chat","Связать прежний чат холста","Vincular chat anterior del lienzo","Vincular conversa anterior da tela","以前のキャンバスのチャットを関連付ける"],
  "选择工作台对话": ["選擇工作臺對話","Choose workspace chat","Выберите чат","Elegir chat del espacio","Escolher conversa do espaço","ワークスペースのチャットを選択"],
  "搜索项目、任务或对话": ["搜尋專案、任務或對話","Search projects, tasks or chats","Поиск проектов, задач и чатов","Buscar proyectos, tareas o chats","Buscar projetos, tarefas ou conversas","プロジェクト、タスク、チャットを検索"],
  "对话记录": ["對話紀錄","Chat history","История чата","Historial de chat","Histórico da conversa","チャット履歴"],
  "画布操作": ["畫布操作","Canvas actions","Действия с холстом","Acciones del lienzo","Ações da tela","キャンバス操作"],
  "画布对话": ["畫布對話","Canvas chat","Чат холста","Chat del lienzo","Conversa da tela","キャンバスチャット"],
  "描述你的想法，或引用选中的图片…": ["描述你的想法，或引用選取的圖片…","Describe your idea or reference a selected image…","Опишите идею или добавьте выбранное изображение…","Describe tu idea o usa la imagen seleccionada…","Descreva sua ideia ou use a imagem selecionada…","アイデアを入力するか、選択した画像を参照…"],
  "添加附件": ["新增附件","Attach file","Прикрепить файл","Adjuntar archivo","Anexar arquivo","ファイルを添付"],
  "引用选中的图片或文本": ["引用選取的圖片或文字","Use selected images or text","Взять выделенные изображения или текст","Usar imágenes o texto seleccionados","Usar imagens ou texto selecionados","選択した画像やテキストを参照"],
  "引用选区": ["引用選取範圍","Use selection","Взять выделение","Usar selección","Usar seleção","選択範囲を参照"],
  "上次附件": ["上次附件","Last files","Прошлые файлы","Últimos adjuntos","Anexos anteriores","前回の添付"],
  "对话模型": ["對話模型","Chat model","Модель чата","Modelo de chat","Modelo da conversa","チャットモデル"],
  "刷新模型": ["重新整理模型","Refresh models","Обновить модели","Actualizar modelos","Atualizar modelos","モデルを更新"],
  "刷新可用模型": ["重新整理可用模型","Refresh available models","Обновить доступные модели","Actualizar modelos disponibles","Atualizar modelos disponíveis","利用可能なモデルを更新"],
  "使用客户端模型": ["使用用戶端模型","Use client model","Модель клиента","Usar modelo del cliente","Usar modelo do cliente","クライアントのモデルを使用"],
  "已同步": ["已同步","Synced","Синхронизировано","Sincronizado","Sincronizado","同期済み"],
  "旧画布记录": ["舊畫布紀錄","Previous canvas history","История холста","Historial anterior del lienzo","Histórico anterior da tela","過去のキャンバス履歴"],
  "已引用项目要求": ["已引用專案需求","Project requirements included","Требования добавлены","Requisitos incluidos","Requisitos incluídos","要件を参照中"],
  "项目要求未引用": ["未引用專案需求","Project requirements excluded","Требования не добавлены","Requisitos no incluidos","Requisitos não incluídos","要件を参照していません"],
  "附件": ["附件","Attachments","Вложения","Adjuntos","Anexos","添付"],
  "移除": ["移除","Remove","Убрать","Quitar","Remover","外す"],
  "插入画布": ["插入畫布","Insert on canvas","На холст","Insertar en lienzo","Inserir na tela","キャンバスに挿入"],
  "引用此图": ["引用此圖","Use this image","Взять это изображение","Usar esta imagen","Usar esta imagem","この画像を参照"],
  "创建可编辑的文字节点": ["建立可編輯的文字節點","Create editable text","Создать текстовый блок","Crear texto editable","Criar texto editável","編集できるテキストを作成"],
  "已添加可编辑的文本节点": ["已新增可編輯的文字節點","Editable text added","Текст добавлен","Texto editable añadido","Texto editável adicionado","テキストを追加しました"],
  "从这张画布开始": ["從這張畫布開始","Start with this canvas","Начать с этого холста","Empezar con este lienzo","Começar com esta tela","このキャンバスから始める"],
  "评审画面": ["審閱畫面","Review design","Оценить дизайн","Revisar diseño","Revisar design","デザインを確認"],
  "整理文案": ["整理文案","Refine copy","Доработать текст","Mejorar texto","Revisar texto","コピーを整理"],
  "查看更早的消息": ["查看更早的訊息","Earlier messages","Предыдущие сообщения","Mensajes anteriores","Mensagens anteriores","以前のメッセージ"],
  "正在生成图片，完成后会插入画布…": ["正在產生圖片，完成後會插入畫布…","Generating an image for the canvas…","Создаём изображение для холста…","Generando una imagen para el lienzo…","Gerando uma imagem para a tela…","生成した画像をキャンバスに追加します…"],
  "正在更新模型…": ["正在更新模型…","Updating models…","Обновляем модели…","Actualizando modelos…","Atualizando modelos…","モデルを更新中…"],
  "正在打开画布对话…": ["正在開啟畫布對話…","Opening canvas chat…","Открываем чат холста…","Abriendo chat del lienzo…","Abrindo conversa da tela…","チャットを開いています…"],
  "生成图已插入画布": ["產生的圖片已插入畫布","Image added to canvas","Изображение на холсте","Imagen añadida al lienzo","Imagem inserida na tela","画像をキャンバスに追加しました"],
  "再次插入": ["再次插入","Insert again","Вставить снова","Insertar de nuevo","Inserir novamente","再挿入"],
  "已选": ["已選","Selected","Выбрано","Seleccionado","Selecionado","選択済み"],
  "画布选图": ["畫布選圖","Canvas selection","Выбор на холсте","Selección del lienzo","Seleção da tela","キャンバスの選択画像"],
  "选中图片": ["選取圖片","Selected image","Выбранное изображение","Imagen seleccionada","Imagem selecionada","選択画像"],
  "交给 Agent": ["交給 Agent","Send to Agent","Передать агенту","Enviar al agente","Enviar ao agente","エージェントに送る"],
  "画布 Agent · 正在回复": ["畫布 Agent · 正在回覆","Canvas Agent · Replying","Агент холста · Отвечает","Agente del lienzo · Respondiendo","Agente da tela · Respondendo","キャンバスエージェント · 応答中"],
  "画布 Agent · 使用工作台渠道": ["畫布 Agent · 使用工作臺管道","Canvas Agent · Workspace provider","Агент холста · Сервис рабочего пространства","Agente del lienzo · Proveedor del espacio","Agente da tela · Provedor do espaço","キャンバスエージェント · ワークスペースと同期"],
  "工作台有另一份草稿，两份内容均已保留。": ["工作臺有另一份草稿，兩份內容均已保留。","Both drafts have been kept.","Оба черновика сохранены.","Se conservaron los dos borradores.","Os dois rascunhos foram mantidos.","両方の下書きを保持しました。"],
  "草稿已带回工作台，尚未发送。": ["草稿已帶回工作臺，尚未傳送。","Draft returned to workspace, not sent.","Черновик возвращён в рабочее пространство без отправки.","Borrador devuelto al espacio sin enviar.","Rascunho devolvido ao espaço sem enviar.","下書きを未送信のままワークスペースに戻しました。"],
  "设计工具": ["設計工具","Design tools","Дизайн","Diseño","Design","デザインツール"],
  "设计工具箱": ["設計工具箱","Design toolkit","Инструменты дизайна","Herramientas de diseño","Ferramentas de design","デザインツール"],
  "本机处理 · 独立窗口": ["本機處理 · 獨立視窗","On device · Separate windows","Локально · В отдельном окне","Local · Ventana independiente","Local · Janela separada","ローカル処理 · 別ウィンドウ"],
  "原版 BeeBeeDoing · 设计画布与图片处理": ["原版 BeeBeeDoing · 設計畫布與圖片處理","BeeBeeDoing · Canvas and image editing","BeeBeeDoing · Холст и обработка изображений","BeeBeeDoing · Lienzo y edición de imágenes","BeeBeeDoing · Tela e edição de imagens","BeeBeeDoing · キャンバスと画像編集"],
  "进入画布": ["進入畫布","Open canvas","Открыть холст","Abrir lienzo","Abrir tela","キャンバスを開く"],
  "图片与实用工具": ["圖片與實用工具","Image tools and utilities","Работа с изображениями","Imágenes y utilidades","Imagens e utilitários","画像とユーティリティ"],
  "打开旧版轻量画板": ["開啟舊版輕量畫板","Open classic drawing board","Открыть прежнюю доску","Abrir tablero clásico","Abrir quadro clássico","旧版のボードを開く"],
  "哔哔矢量": ["嗶嗶向量","Bee Vector","Bee Вектор","Bee Vector","Bee Vetor","Bee ベクター"],
  "哔哔美图": ["嗶嗶美圖","Bee Retouch","Bee Ретушь","Bee Retoque","Bee Retoque","Bee レタッチ"],
  "哔哔格式": ["嗶嗶格式","Bee Convert","Bee Формат","Bee Conversión","Bee Conversão","Bee 形式変換"],
  "哔哔水印": ["嗶嗶浮水印","Bee Watermark","Bee Водяной знак","Bee Marca de agua","Bee Marca d’água","Bee 透かし"],
  "哔哔压图": ["嗶嗶壓圖","Bee Compress","Bee Сжатие","Bee Compresión","Bee Compressão","Bee 画像圧縮"],
  "哔哔拼接": ["嗶嗶拼接","Bee Stitch","Bee Склейка","Bee Mosaico","Bee Junção","Bee 画像結合"],
  "哔哔抠图": ["嗶嗶去背","Bee Cutout","Bee Вырезание","Bee Recorte","Bee Recorte","Bee 背景除去"],
  "哔哔高清": ["嗶嗶高清","Bee Upscale","Bee Увеличение","Bee Ampliación","Bee Ampliação","Bee 高解像度化"],
  "哔哔换色": ["嗶嗶換色","Bee Recolor","Bee Замена цвета","Bee Recoloración","Bee Troca de cor","Bee 色置換"],
  "哔哔取色": ["嗶嗶取色","Bee Color picker","Bee Пипетка","Bee Selector de color","Bee Seletor de cor","Bee スポイト"],
  "哔哔裁剪": ["嗶嗶裁切","Bee Crop","Bee Кадрирование","Bee Encuadre","Bee Corte","Bee トリミング"],
  "色彩转换": ["色彩轉換","Color converter","Конвертер цвета","Conversor de color","Conversor de cores","色変換"],
  "像素换算": ["像素換算","Pixel converter","Пересчёт пикселей","Conversor de píxeles","Conversor de pixels","ピクセル換算"],
  "尺寸指南": ["尺寸指南","Size guide","Размеры","Guía de tamaños","Guia de tamanhos","サイズガイド"],
  "位图转可编辑矢量图": ["點陣圖轉可編輯向量圖","Convert bitmaps to editable vectors","Из растра в редактируемый вектор","Convertir mapas de bits a vectores editables","Converter bitmaps em vetores editáveis","ビットマップを編集可能なベクターに変換"],
  "调色、修图与导出": ["調色、修圖與匯出","Adjust color, retouch and export","Цвет, ретушь и экспорт","Ajustar color, retocar y exportar","Ajustar cores, retocar e exportar","色調整、レタッチ、書き出し"],
  "图片和 PDF 格式转换": ["圖片與 PDF 格式轉換","Convert images and PDFs","Конвертация изображений и PDF","Convertir imágenes y PDF","Converter imagens e PDFs","画像と PDF の形式変換"],
  "批量文字与图片水印": ["批次加入文字與圖片浮水印","Batch text and image watermarks","Пакетные водяные знаки","Marcas de agua por lotes","Marcas d’água em lote","文字や画像の透かしを一括追加"],
  "批量压缩与尺寸调整": ["批次壓縮與調整尺寸","Batch compression and resizing","Пакетное сжатие и масштабирование","Comprimir y redimensionar por lotes","Comprimir e redimensionar em lote","一括圧縮とサイズ変更"],
  "长图与网格拼接": ["長圖與網格拼接","Stitch strips or grids","Склейка в полосу или сетку","Unir en tira o cuadrícula","Combinar em faixa ou grade","縦長またはグリッドに結合"],
  "纯色与本地模型抠像": ["純色與本機模型去背","Remove backgrounds by color or local AI","Удаление фона по цвету или локальной моделью","Quitar fondo por color o IA local","Remover fundo por cor ou IA local","単色またはローカルモデルで背景除去"],
  "放大与细节增强": ["放大與細節增強","Upscale and enhance detail","Увеличение и детализация","Ampliar y mejorar detalles","Ampliar e realçar detalhes","拡大とディテール強調"],
  "替换画面颜色": ["替換畫面顏色","Replace image colors","Замена цветов","Sustituir colores","Substituir cores","画像の色を置換"],
  "提取主色与色板": ["擷取主色與色票","Extract key colors and palettes","Извлечение цветов и палитр","Extraer colores y paletas","Extrair cores e paletas","主要色とパレットを抽出"],
  "裁剪与画幅预设": ["裁切與比例預設","Crop and aspect ratio presets","Обрезка и пропорции","Recorte y proporciones","Corte e proporções","切り抜きと縦横比設定"],
  "HEX 与 RGB 等颜色转换": ["HEX 與 RGB 等色彩轉換","Convert HEX, RGB and more","HEX, RGB и другие форматы","Convertir HEX, RGB y más","Converter HEX, RGB e mais","HEX・RGB などの色変換"],
  "像素与物理尺寸": ["像素與實體尺寸","Pixels and physical dimensions","Пиксели и физические размеры","Píxeles y medidas físicas","Pixels e dimensões físicas","ピクセルと実寸"],
  "常用画面与印刷尺寸": ["常用畫面與印刷尺寸","Common screen and print sizes","Размеры экрана и печати","Tamaños de pantalla e impresión","Tamanhos de tela e impressão","画面と印刷の標準サイズ"],
  "个人助理": ["個人助理","Personal assistant","Личный помощник","Asistente personal","Assistente pessoal","パーソナルアシスタント"],
  "工作回顾": ["工作回顧","Work review","Итоги работы","Resumen de trabajo","Resumo do trabalho","作業の振り返り"],
  "起草工作计划": ["草擬工作計畫","Draft a work plan","Составить план","Preparar plan de trabajo","Criar plano de trabalho","作業計画を作成"],
  "根据当前空间的任务与 AI 请求整理。日结在本机生成，不额外消耗积分。": ["依目前空間的任務與 AI 請求整理。每日摘要在本機產生，不額外消耗點數。","Based on tasks and AI requests in this workspace. Daily summaries run locally at no extra credit cost.","По задачам и запросам ИИ в этом пространстве. Ежедневные итоги создаются на устройстве без расхода баллов.","Basado en tareas y solicitudes de IA de este espacio. El resumen diario se crea localmente sin gastar créditos.","Baseado em tarefas e solicitações de IA deste espaço. O resumo diário é gerado localmente sem gastar créditos.","このスペースのタスクと AI リクエストを集計します。日次レポートは端末で生成され、追加のクレジットは消費しません。"],
  "接下来要做的事": ["接下來要做的事","Up next","Что дальше","Próximos pasos","Próximas tarefas","次にやること"],
  "暂无待办": ["暫無待辦","Nothing pending","Нет дел","Sin pendientes","Sem pendências","やることはありません"],
  "待跟进": ["待跟進","Follow up","К исполнению","Por seguir","Acompanhar","要フォロー"],
  "暂无待确认事项": ["暫無待確認事項","Nothing to confirm","Нет ожидающих подтверждения","Nada por confirmar","Nada a confirmar","確認事項はありません"],
  "查看日历": ["查看行事曆","View calendar","Календарь","Ver calendario","Ver calendário","カレンダーを見る"],
  "查看或改期": ["查看或改期","View or reschedule","Просмотр или перенос","Ver o reprogramar","Ver ou reagendar","表示・日程変更"],
  "重新打开": ["重新開啟","Reopen","Открыть снова","Reabrir","Reabrir","再開"],
  "项目详情": ["專案詳情","Project details","О проекте","Detalles del proyecto","Detalhes do projeto","プロジェクトの詳細"],
  "查看资源库": ["查看資源庫","View library","Библиотека","Ver biblioteca","Ver biblioteca","ライブラリを見る"],
  "收支明细": ["收支明細","Income and expenses","Доходы и расходы","Ingresos y gastos","Receitas e despesas","収支明細"],
  "打开日历": ["開啟行事曆","Open calendar","Открыть календарь","Abrir calendario","Abrir calendário","カレンダーを開く"],
  "专家与技能": ["專家與技能","Experts and skills","Эксперты и навыки","Expertos y habilidades","Especialistas e habilidades","エキスパートとスキル"],
  "专家": ["專家","Experts","Эксперты","Expertos","Especialistas","エキスパート"],
  "技能": ["技能","Skills","Навыки","Habilidades","Habilidades","スキル"],
  "连接器": ["連接器","Connectors","Коннекторы","Conectores","Conectores","コネクター"],
  "品牌与印刷": ["品牌與印刷","Brand and print","Бренд и печать","Marca e impresión","Marca e impressão","ブランド・印刷"],
  "影像与动效": ["影像與動態效果","Images and motion","Изображения и анимация","Imagen y animación","Imagem e animação","映像・アニメーション"],
  "界面与网站": ["介面與網站","UI and websites","Интерфейсы и сайты","Interfaces y sitios web","Interfaces e sites","UI・ウェブサイト"],
  "文档与办公": ["文件與辦公","Documents and office","Документы и офис","Documentos y oficina","Documentos e escritório","文書・オフィス"],
  "知识与协作": ["知識與協作","Knowledge and teamwork","Знания и совместная работа","Conocimiento y colaboración","Conhecimento e colaboração","知識・共同作業"],
  "内容与运营": ["內容與營運","Content and operations","Контент и управление","Contenido y operaciones","Conteúdo e operações","コンテンツ・運営"],
  "我的工作台": ["我的工作臺","My workspace","Моё пространство","Mi espacio de trabajo","Meu espaço de trabalho","マイワークスペース"],
  "已配置": ["已設定","Configured","Настроено","Configurado","Configurado","設定済み"],
  "已找到本机组件": ["已找到本機元件","Local component found","Компонент найден","Componente local encontrado","Componente local encontrado","ローカル機能が見つかりました"],
  "未找到组件": ["找不到元件","Component not found","Компонент не найден","Componente no encontrado","Componente não encontrado","コンポーネントが見つかりません"],
  "启用": ["啟用","Enable","Включить","Activar","Ativar","有効にする"],
  "停用": ["停用","Disable","Отключить","Desactivar","Desativar","無効にする"],
  "编辑专家": ["編輯專家","Edit expert","Изменить эксперта","Editar experto","Editar especialista","エキスパートを編集"],
  "创建专家": ["建立專家","Create expert","Создать эксперта","Crear experto","Criar especialista","エキスパートを作成"],
  "专家名称": ["專家名稱","Expert name","Имя эксперта","Nombre del experto","Nome do especialista","エキスパート名"],
  "包装设计顾问": ["包裝設計顧問","Packaging design advisor","Консультант по упаковке","Asesor de diseño de envases","Consultor de embalagens","パッケージデザイン顧問"],
  "用途": ["用途","Purpose","Назначение","Uso","Finalidade","用途"],
  "简要说明适合处理的工作": ["簡述適合處理的工作","Briefly describe suitable tasks","Кратко опишите задачи","Describe las tareas adecuadas","Descreva as tarefas indicadas","対応できる作業を簡単に説明"],
  "工作说明": ["工作說明","Instructions","Инструкции","Instrucciones","Instruções","作業指示"],
  "写下工作方法、输出要求和需要你确认的环节": ["寫下工作方法、輸出要求和需確認的環節","Describe the process, deliverables and review steps","Опишите метод, результат и этапы согласования","Describe el proceso, entregables y revisiones","Descreva o processo, as entregas e as revisões","作業方法、成果物の要件、確認が必要な手順を入力"],
  "保存专家": ["儲存專家","Save expert","Сохранить эксперта","Guardar experto","Salvar especialista","エキスパートを保存"],
  "连接设置": ["連線設定","Connection settings","Настройки подключения","Ajustes de conexión","Configurações de conexão","接続設定"],
  "独立对话": ["獨立對話","Standalone chat","Отдельный чат","Chat independiente","Conversa independente","独立したチャット"],
  "带入新对话": ["帶入新對話","Use in new chat","В новый чат","Usar en chat nuevo","Usar em nova conversa","新規チャットで使用"],
  "搜索名称、用途或来源": ["搜尋名稱、用途或來源","Search by name, purpose or source","Поиск по имени, назначению или источнику","Buscar por nombre, uso u origen","Buscar por nome, uso ou origem","名前、用途、提供元で検索"],
  "筛选来源": ["篩選來源","Filter by source","Фильтр по источнику","Filtrar por origen","Filtrar por origem","提供元で絞り込み"],
  "全部来源": ["全部來源","All sources","Все источники","Todos los orígenes","Todas as origens","すべての提供元"],
  "筛选状态": ["篩選狀態","Filter by status","Фильтр по статусу","Filtrar por estado","Filtrar por status","状態で絞り込み"],
  "全部状态": ["全部狀態","All statuses","Все статусы","Todos los estados","Todos os status","すべての状態"],
  "已启用": ["已啟用","Enabled","Включено","Activado","Ativado","有効"],
  "已停用": ["已停用","Disabled","Отключено","Desactivado","Desativado","無効"],
  "没有匹配的内容": ["沒有符合的內容","No matches","Нет совпадений","Sin coincidencias","Nenhum resultado","該当なし"],
  "清除筛选": ["清除篩選","Clear filters","Снять фильтры","Quitar filtros","Limpar filtros","絞り込みを解除"],
  "本机技能": ["本機技能","Local skills","Локальные навыки","Habilidades locales","Habilidades locais","ローカルスキル"],
  "我的专家": ["我的專家","My experts","Мои эксперты","Mis expertos","Meus especialistas","マイエキスパート"],
  "常用": ["常用","Frequently used","Частые","Frecuentes","Frequentes","よく使う項目"],
  "设计工作推荐": ["設計工作推薦","Recommended for design","Для дизайна","Para diseño","Para design","デザイン向け"],
  "显示更多": ["顯示更多","Show more","Показать ещё","Mostrar más","Mostrar mais","さらに表示"],
  "正在整理本机专家和技能…": ["正在整理本機專家與技能…","Loading local experts and skills…","Загружаем экспертов и навыки…","Cargando expertos y habilidades…","Carregando especialistas e habilidades…","エキスパートとスキルを読み込み中…"],
  "客户端默认": ["用戶端預設","Client default","По умолчанию","Predeterminado del cliente","Padrão do cliente","クライアントの既定"],
  "选择 Codex 模型": ["選擇 Codex 模型","Choose Codex model","Выбрать модель Codex","Elegir modelo de Codex","Escolher modelo do Codex","Codex モデルを選択"],
  "这轮完成后可以切换模型": ["本輪完成後可切換模型","Switch models when this reply finishes","Смените модель после ответа","Cambia de modelo al terminar la respuesta","Troque de modelo após a resposta","応答後にモデルを切り替えられます"],
  "用于此对话的下一条消息，历史记录保留。": ["用於此對話的下一則訊息，保留歷史紀錄。","Applies to the next message. Chat history is kept.","Действует со следующего сообщения. История сохранится.","Se aplica al próximo mensaje y conserva el historial.","Vale para a próxima mensagem. O histórico será mantido.","次のメッセージから適用し、履歴は保持します。"],
  "作为首页和新对话的默认模型。": ["作為首頁和新對話的預設模型。","Default for home and new chats.","По умолчанию на главной и в новых чатах.","Modelo predeterminado de inicio y chats nuevos.","Modelo padrão da página inicial e de novas conversas.","ホームと新規チャットの既定モデルです。"],
  "刷新列表": ["重新整理清單","Refresh list","Обновить список","Actualizar lista","Atualizar lista","一覧を更新"],
  "来自本机 Codex": ["來自本機 Codex","From local Codex","Из локального Codex","De Codex local","Do Codex local","ローカルの Codex"],
  "文字与图片": ["文字與圖片","Text and images","Текст и изображения","Texto e imágenes","Texto e imagens","テキストと画像"],
  "文字": ["文字","Text","Текст","Texto","Texto","テキスト"],
  "Codex 默认": ["Codex 預設","Codex default","По умолчанию в Codex","Predeterminado de Codex","Padrão do Codex","Codex の既定"],
  "新对话默认": ["新對話預設","New chat default","Для новых чатов","Por defecto en chats nuevos","Padrão de novas conversas","新規チャットの既定"],
  "正在从本机 Codex 读取模型…": ["正在從本機 Codex 讀取模型…","Loading local Codex models…","Читаем модели Codex…","Cargando modelos locales de Codex…","Carregando modelos locais do Codex…","Codex モデルを読み込み中…"],
  "请先选择支持图片的模型": ["請先選擇支援圖片的模型","Choose a model that supports images","Выберите модель с поддержкой изображений","Elige un modelo que admita imágenes","Escolha um modelo compatível com imagens","画像対応モデルを選択してください"],
  "5 小时": ["5 小時","5 hours","5 часов","5 horas","5 horas","5 時間"],
  "每周": ["每週","Weekly","За неделю","Semanal","Semanal","毎週"],
  "当前周期": ["目前週期","Current period","Текущий период","Período actual","Período atual","現在の期間"],
  "工作台内尚无已完成回复": ["工作臺內尚無已完成的回覆","No completed replies yet","Ответов пока нет","Aún no hay respuestas completas","Ainda não há respostas completas","応答履歴はありません"],
  "积分": ["點數","Credits","Баллы","Créditos","Créditos","クレジット"],
  "未找到本机组件": ["找不到本機元件","Local component not found","Компонент не найден","Componente local no encontrado","Componente local não encontrado","ローカル機能が見つかりません"],
  "发送时核验 ChatGPT 登录方式": ["傳送時確認 ChatGPT 登入方式","Verify ChatGPT sign-in when sending","Проверка входа ChatGPT при отправке","Verificar acceso a ChatGPT al enviar","Verificar login do ChatGPT ao enviar","送信時に ChatGPT のログイン方法を確認"],
  "会话已连接": ["工作階段已連線","Connected","Подключено","Conectado","Conectado","接続済み"],
  "当前无法读取用量": ["目前無法讀取用量","Usage unavailable","Расход недоступен","Uso no disponible","Uso indisponível","使用量を取得できません"],
  "剩余额度": ["剩餘額度","Remaining allowance","Остаток лимита","Cuota restante","Cota restante","残りの利用枠"],
  "自定义 API": ["自訂 API","Custom API","Свой API","API personalizada","API personalizada","カスタム API"],
  "服务地址": ["服務位址","Service URL","Адрес сервиса","URL del servicio","URL do serviço","サービス URL"],
  "模型 ID": ["模型 ID","Model ID","ID модели","ID de modelo","ID do modelo","モデル ID"],
  "服务商提供的模型名称": ["服務商提供的模型名稱","Model name from your provider","Имя модели у провайдера","Nombre del modelo del proveedor","Nome do modelo do provedor","提供元のモデル名"],
  "API 密钥": ["API 金鑰","API key","Ключ API","Clave de API","Chave da API","API キー"],
  "本机服务可留空": ["本機服務可留空","Optional for local services","Для локальных служб необязательно","Opcional para servicios locales","Opcional para serviços locais","ローカルサービスは省略可"],
  "允许在对话中手动选择此 API": ["允許在對話中手動選擇此 API","Allow manual API selection in chats","Разрешить выбор этого API в чате","Permitir elegir esta API en el chat","Permitir escolher esta API na conversa","チャットでこの API を選択できるようにする"],
  "移除配置": ["移除設定","Remove settings","Удалить настройки","Quitar configuración","Remover configuração","設定を削除"],
  "连接与用量": ["連線與用量","Connections and usage","Подключения и расход","Conexiones y uso","Conexões e uso","接続と使用量"],
  "仅在点击核对时查询账号状态，不发送对话。": ["僅在按下核對時查詢帳號狀態，不傳送對話。","Account checks run on demand without sending chats.","Статус проверяется по запросу без передачи чатов.","La cuenta solo se verifica a petición, sin enviar chats.","A conta só é verificada sob demanda, sem enviar conversas.","確認時にのみアカウント状態を取得し、会話は送信しません。"],
  "核对": ["核對","Check","Проверить","Verificar","Verificar","確認"],
  "刷新订阅额度": ["更新訂閱額度","Refresh subscription limits","Обновить лимиты подписки","Actualizar cuota del plan","Atualizar cota da assinatura","サブスクリプション残量を更新"],
  "核对腾讯连接": ["核對騰訊連線","Check Tencent connection","Проверить связь с Tencent","Verificar conexión a Tencent","Verificar conexão com Tencent","Tencent 接続を確認"],
  "打开积分客户端": ["開啟點數用戶端","Open credits app","Открыть приложение баллов","Abrir app de créditos","Abrir app de créditos","クレジットアプリを開く"],
  "可选用": ["可選用","Available","Доступно","Disponible","Disponível","利用可能"],
  "未启用": ["未啟用","Off","Отключено","Desactivado","Desativado","無効"],
  "兼容 OpenAI 格式，按服务商单独计费。订阅额度不足时不会自动调用。": ["相容 OpenAI 格式，由服務商另行計費。訂閱額度不足時不會自動呼叫。","OpenAI compatible. Billed separately by the provider. Never used automatically when your subscription runs out.","Формат OpenAI. Оплачивается отдельно. Не включается автоматически при исчерпании лимита подписки.","Compatible con OpenAI. El proveedor cobra por separado. No se activa automáticamente al agotar la cuota.","Compatível com OpenAI. O provedor cobra à parte. Sem ativação automática ao esgotar a cota.","OpenAI 互換。提供元が別途請求します。契約枠を使い切っても自動では使用しません。"],
  "编辑配置": ["編輯設定","Edit settings","Изменить настройки","Editar configuración","Editar configuração","設定を編集"],
  "配置 API": ["設定 API","Set up API","Настроить API","Configurar API","Configurar API","API 設定"],
  "正在核对…": ["正在核對…","Checking…","Проверяем…","Verificando…","Verificando…","確認中…"],
  "读取本机渠道设置…": ["讀取本機管道設定…","Loading provider settings…","Читаем настройки сервисов…","Cargando proveedores…","Carregando provedores…","サービス設定を読み込み中…"]
})

;
;(globalThis.beeLangPacks??=[]).push({
 '重新生图':['重新生圖','Generate again','Создать снова','Generar de nuevo','Gerar novamente','再生成'],
 '点击版本立即生成一张独立图片。':['點擊版本立即產生一張獨立圖片。','Select a version to generate one image immediately.','Выберите вариант для создания одного изображения.','Elige una versión para generar una imagen al instante.','Selecione uma versão para gerar uma imagem agora.','版を選ぶと画像を1枚すぐに生成します。'],
 '说说要做什么，按 ⇧ Enter 换行':['說說要做什麼，按 ⇧ Enter 換行','What would you like to do? Shift + Enter for a new line','Опишите задачу. ⇧ Enter для новой строки','¿Qué quieres hacer? ⇧ Enter para saltar de línea','O que quer fazer? ⇧ Enter para uma nova linha','作業内容を入力。⇧ Enter で改行'],
 '直接说要做什么，例如设计一张春茶海报':['直接說要做什麼，例如設計一張春茶海報','What are you working on? Try “Design a spring tea poster”','Опишите задачу, например «Создай плакат о весеннем чае»','Prueba con «Diseña un cartel de té de primavera»','Experimente “Crie um cartaz de chá da primavera”','「春のお茶のポスターを作って」など、作業内容を入力'],
 '沿用上张图 ×':['沿用上一張圖 ×','Use last image ×','Прошлое изображение ×','Usar imagen anterior ×','Usar última imagem ×','前の画像を参照 ×'],
 '在画布生成':['在畫布產生','Create on canvas','На холсте','Crear en lienzo','Criar na tela','キャンバスで生成'],
 '生成文件':['產生檔案','Create file','Создать файл','Crear archivo','Criar arquivo','ファイルを作成'],
 '去画布':['前往畫布','Open canvas','На холст','Abrir lienzo','Abrir tela','キャンバスへ'],
 '继续工作':['繼續工作','Continue','Продолжить','Continuar','Continuar','作業を続ける'],
 '按当前要求直接生成一张图片':['依目前要求直接產生一張圖片','Create one image from your instructions','Создать изображение по вашему запросу','Crear una imagen con tu descripción','Criar uma imagem com seu pedido','入力した内容で画像を1枚生成'],
 '带着当前对话和草稿打开无限画布':['將目前對話與草稿帶入無限畫布','Open the conversation and draft on the canvas','Открыть чат и черновик на холсте','Abrir el chat y el borrador en el lienzo','Abrir conversa e rascunho na tela','この会話と下書きをキャンバスで開く'],
 '每次 1 张 · 订阅额度':['每次 1 張 · 訂閱額度','1 image · Subscription','1 изображение · Подписка','1 imagen · Suscripción','1 imagem · Assinatura','1枚 · サブスクリプション'],
 '每次 1 张 · 消耗积分':['每次 1 張 · 消耗點數','1 image · Uses credits','1 изображение · Спишутся баллы','1 imagen · Usa créditos','1 imagem · Usa créditos','1枚 · ポイントを使用'],
 'Codex · 使用 ChatGPT 订阅 · 1 张':['Codex · 使用 ChatGPT 訂閱 · 1 張','Codex · ChatGPT subscription · 1 image','Codex · Подписка ChatGPT · 1 изображение','Codex · Suscripción a ChatGPT · 1 imagen','Codex · Assinatura do ChatGPT · 1 imagem','Codex · ChatGPT サブスクリプション · 1枚'],
 'WorkBuddy · 消耗积分 · 1 张':['WorkBuddy · 消耗點數 · 1 張','WorkBuddy · Credits · 1 image','WorkBuddy · Баллы · 1 изображение','WorkBuddy · Créditos · 1 imagen','WorkBuddy · Créditos · 1 imagem','WorkBuddy · ポイント使用 · 1枚'],
 '回车发送 · ⇧ 回车换行':['Enter 傳送 · ⇧ Enter 換行','Enter to send · ⇧ Enter for a new line','Enter — отправить · ⇧ Enter — новая строка','Enter para enviar · ⇧ Enter para salto de línea','Enter para enviar · ⇧ Enter para nova linha','Enter で送信 · ⇧ Enter で改行'],
 '选择 AI 渠道':['選擇 AI 服務','Choose AI service','Выбрать ИИ','Elegir servicio de IA','Escolher serviço de IA','AI サービスを選択'],
 '上次结果待核对':['上次結果待核對','Check previous result','Проверьте прошлый результат','Comprueba el último resultado','Confira o resultado anterior','前の結果を確認'],
 '切换语言':['切換語言','Switch language','Сменить язык','Cambiar idioma','Mudar idioma','言語を切り替え']
})

;(globalThis.beeLangPacks??=[]).push({
 "清空回收站": [
  "清空資源回收筒",
  "Empty trash",
  "Очистить корзину",
  "Vaciar papelera",
  "Esvaziar lixeira",
  "ゴミ箱を空にする"
 ],
 "清空回收站？": [
  "清空資源回收筒？",
  "Empty trash?",
  "Очистить корзину?",
  "¿Vaciar la papelera?",
  "Esvaziar a lixeira?",
  "ゴミ箱を空にしますか？"
 ],
 "确认清空": [
  "確認清空",
  "Empty trash",
  "Очистить",
  "Vaciar",
  "Esvaziar",
  "空にする"
 ],
 "已删除对话": [
  "已刪除對話",
  "Deleted chats",
  "Удалённые чаты",
  "Chats eliminados",
  "Conversas excluídas",
  "削除したチャット"
 ],
 "暂无已删除的对话": [
  "尚無已刪除的對話",
  "No deleted chats",
  "Нет удалённых чатов",
  "No hay chats eliminados",
  "Nenhuma conversa excluída",
  "削除したチャットはありません"
 ],
 "已清空回收站": [
  "已清空資源回收筒",
  "Trash emptied",
  "Корзина очищена",
  "Papelera vaciada",
  "Lixeira esvaziada",
  "ゴミ箱を空にしました"
 ],
 "回收站内容有变，请重新确认。": [
  "資源回收筒內容已變更，請重新確認。",
  "Trash has changed. Please review again.",
  "Содержимое корзины изменилось. Проверьте ещё раз.",
  "El contenido ha cambiado. Compruébalo de nuevo.",
  "O conteúdo mudou. Confira de novo.",
  "ゴミ箱の内容が変わりました。もう一度確認してください。"
 ],
 "将永久删除回收站中的所有对话、对应执行记录和任务，包括搜索未显示的内容。此操作无法撤销。": [
  "將永久移除全部已刪除的對話、相關執行記錄和已刪除的任務，包含搜尋未顯示的內容。此操作無法復原。",
  "All chats in trash, their run history and all deleted tasks will be permanently removed, including hidden results. This cannot be undone.",
  "Все чаты в корзине, их журналы и удалённые задачи будут удалены навсегда, включая скрытые результаты. Это нельзя отменить.",
  "Se borrarán todos los chats de la papelera, su historial de ejecución y las tareas eliminadas, incluso los resultados ocultos. No se puede deshacer.",
  "Todas as conversas na lixeira, seu histórico de execução e as tarefas excluídas serão apagados, inclusive os resultados ocultos. Não é possível desfazer.",
  "非表示の項目も含め、ゴミ箱内の全チャット、その実行履歴と削除済みのタスクを完全に削除します。元に戻せません。"
 ],
 "保留原始文件、画布作品、备份和外部平台记录。": [
  "保留原始檔案、畫布作品、備份和外部平台記錄。",
  "Original files, canvas artwork, backups and external records are kept.",
  "Исходные файлы, работы на холсте, резервные копии и внешние записи сохранятся.",
  "Se conservarán los originales, los diseños del lienzo, las copias y los registros externos.",
  "Os arquivos originais, as artes na tela, os backups e os registros externos serão preservados.",
  "元ファイル、キャンバス作品、バックアップと外部サービスの記録は残ります。"
 ],
 "生成一张图，": [
  "產生一張圖片，",
  "Create an image: ",
  "Создай изображение: ",
  "Crea una imagen: ",
  "Crie uma imagem: ",
  "画像を生成して、"
 ],
 "请明确描述要生成的图片。": [
  "請明確描述要產生的圖片。",
  "Describe the image you want to create.",
  "Опишите нужное изображение.",
  "Describe la imagen que deseas crear.",
  "Descreva a imagem que você deseja criar.",
  "作成する画像の内容を入力してください。"
 ]
})

;
;(()=>{
 'use strict'
 const codes=['zh-CN','zh-TW','en','ru','es','pt','ja']
 const names={'zh-CN':'简体中文','zh-TW':'繁體中文',en:'English',ru:'Русский',es:'Español',pt:'Português',ja:'日本語'}
 const labels=Object.assign(Object.create(null),...(globalThis.beeLangPacks||[]))
 let code=codes[0],index=-1,active=false
 const original=new WeakMap()
 const canvas=location.protocol==='beecanvas:',canvasScope='#bcc-agent,#beedesk-canvas-title'
 function t(value){
   if(index<0||typeof value!=='string')return value
   const key=value.trim(), translated=labels[key]?.[index]
   return translated?value.replace(key,()=>translated):value
 }
 // Only translate complete, known UI labels. Never translate substrings of
 // documents, project names, drafts, conversation text or editable content.
 const exempt=[
   'script','style','svg','pre','code','[contenteditable]','[translate=no]','[data-no-i18n]',
   '.bubbletext','.chat-tabs','.session-name','.session-open','.session-review','.task-memo','.attachmentsList',
   '.jobtitle','.metadata .cut','.me b','.me .avatar','.recentlist [data-id]','#top .muted',
   '.v-chip strong','.v-caption b','.v-image','.v-asset img','.link-choice .pick','.link-owner',
   '.slab [data-place=chat] .cut','.pl-project-row[data-val]', '.pl-tr-main .pl-caption:not(:has(b))',
   '#glob + .cats button:not([data-tab])','#glob ~ .basiclist','.pick[data-id]','.pick[data-val]',
   '.lb-label','.lb-tags','.lb-folder','.lb-path','.lb-disk-detail strong','.lb-trail [data-disk-crumb]:not(.iconbtn)',
   '.lb-entry','.lb-family [data-family]:not([data-family=""])','.lb-members label span','.lb-members label small',
   '.pl-tr-title','.pl-project-name','.pl-chip','.pl-link','.pl-notes','.pl-children','.pl-summary h2',
   '.pl-summary .pl-caption','.pl-decision p','.pl-bin strong','.pl-project-list [data-val]','.mini-note .cut','.ledgerline .cut',
   '.ex-title','.ex-description','.threadbar .cut',
   '#bcc-topic option:not([value=""])','.bcc-request','.bcc-answer','#bcc-attachments'
 ].join(',')
 const attrs=['title','aria-label','placeholder','alt']
 function format(s,el){
   if(el.matches('#bcc-project')&&index>=0)return s.replace(/^(已归档|已同步|旧画布记录|新对话)(?= · |$)/,x=>t(x))
   const exact=t(s)
   if(exact!==s||index<0)return exact
   if(el.matches('.bcc-label'))return s.replace(' · 已选 ',' · '+t('已选')+' ')
   if(el.matches('#bcc-new,.bcc-home'))return s.replace(/新对话|工作台/,x=>t(x))
   if(el.matches('.hero-copy h1'))return s.replace(/^(夜深了|早上好|中午好|下午好|晚上好)，/,(_,g)=>t(g)+(index===0||index===5?'，':', '))
   if(el.matches('.hero-copy p')){
     const m=s.match(/^(.*?)　(?:逾期 (\d+) 项　)?今日 (\d+) 项待办$/)
     if(m)return [new Intl.DateTimeFormat(code,{month:'long',day:'numeric',weekday:'long'}).format(new Date()),m[2]?t('已逾期')+' '+m[2]:'',t('今日待办')+' '+m[3]].filter(Boolean).join(' · ')
   }
   if(el.matches('.mini-grid span')){
     const day='一二三四五六日'.indexOf(s)
     if(day>=0)return new Intl.DateTimeFormat(code,{weekday:'short'}).format(new Date(2024,0,day+1))
   }
   if(el.matches('.rightpanel .row b')){
     const m=s.match(/^(\d{4}) 年 (\d{1,2}) 月$/)
     if(m)return new Intl.DateTimeFormat(code,{year:'numeric',month:'long'}).format(new Date(+m[1],+m[2]-1,1))
   }
   if(el.matches('.rightpanel h3')&&s.endsWith('的建议'))return s.slice(0,-3)+' · '+t('建议')
   if(el.matches('.advice')){
     const m=s.match(/^(已逾期|今天有) (\d+) 项，(?:优先跟进|先处理)(「[\s\S]+」)$/)
     if(m)return t(m[1]==='已逾期'?'已逾期':'今日待办')+' '+m[2]+' · '+m[3]
     if(/^有 \d+ 份成果等你验收。$/.test(s))return t('待验收')+' '+s.match(/\d+/)[0]
     if(/^有 \d+ 项工作还没有安排日期。$/.test(s))return t('未排期')+' '+s.match(/\d+/)[0]
   }
   if(el.matches('#sideBin'))return t('回收站')+' · '+(s.match(/\d+/)?.[0]||'0')
   if(el.matches('.settingsbox .status-note,.me .tiny,#defaultAI,.task-chats,.mini-note .tiny')){
     const account=s.match(/^个人账户 · (.*?)。资料仅在这台 Mac 保存。$/)
     if(account)return t('个人账户')+' · '+t(account[1])+' · '+t('资料仅在这台 Mac 保存。')
     return s.replace(/^个人工作台 ([\d.]+) · /,(_,v)=>t('个人工作台')+' '+v+' · ').split(' · ').map(x=>t(x)).join(' · ')
   }
   if(el.matches('button,.tiny,.tag,.minor,.btn'))return s.replace(/^([^\d]+?)(\s+(?:·\s*)?\d+)$/,(_,v,n)=>t(v)+n)
   return s
 }
 function apply(node,key,value,el){
   if(!value||(!original.has(node)&&!/[\u3400-\u9fff]/.test(value)))return
   const prev=original.get(node)?.[key]
   const raw=prev?.out===value?prev.raw:value
   const out=format(raw,el)
   if(out===value)return
   if(!original.has(node))original.set(node,Object.create(null))
   original.get(node)[key]={raw,out}
   if(key==='text')node.data=out
   else el.setAttribute(key,out)
 }
 function visit(node){
   const text=node.nodeType===3, el=text?node.parentElement:node
   if(!el?.closest||(canvas&&!el.closest(canvasScope))||el.closest(exempt))return
   if(text){
     if(el.matches('textarea,input,option,datalist,select'))return
     apply(node,'text',node.data,el)
   }else{
     for(const k of attrs)if(el.hasAttribute(k))apply(el,k,el.getAttribute(k),el)
     // option labels preserve the original option text and submitted value.
     if(el.tagName==='OPTION'&&!el.closest('datalist,#uiLanguage')&&
        (!el.value||!el.closest('#scope,#cp,.pl-filter,[name=projectId],[name=chatId],[name=parentId],[data-filter=pid]'))&&
        (!el.hasAttribute('value')||!el.value||/^[A-Za-z-]{1,12}$/.test(el.value)||el.value===el.textContent||/^\d+$/.test(el.value))){
       apply(el,'label',el.label,el)
     }
   }
 }
 function walk(node){
   if(!node?.isConnected)return
   if(canvas){
     const el=node.nodeType===3?node.parentElement:node
     if(!el?.closest?.(canvasScope)){
       const agent=el?.querySelector?.(canvasScope)
       if(!agent)return
       node=agent
     }
   }
   visit(node)
   if(node.nodeType!==1)return
   const tree=document.createTreeWalker(node,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT)
   while(tree.nextNode())visit(tree.currentNode)
 }
 const observer=new MutationObserver(records=>{
   const roots=new Set()
   for(const m of records){
     if(m.type==='childList'){for(const n of m.addedNodes)roots.add(n)}
     else if(m.target.isConnected)visit(m.target)
   }
   for(const n of roots)if(!roots.has(n.parentNode))walk(n)
 })
 function init(next){
   code=codes.includes(next)?next:codes[0];index=codes.indexOf(code)-1
   observer.disconnect()
   document.documentElement.lang=code
   if(active||index>=0){
     if(canvas)document.querySelectorAll(canvasScope).forEach(walk)
     else walk(document.body)
   }
   active=index>=0
   if(active)observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs})
   const select=document.getElementById('uiLanguage')
   if(select)select.value=code
   return code
 }
 function settingsHTML(){
   return '<section class="slab"><div class="row" style="flex-wrap:wrap"><h3 class="grow"><label for="uiLanguage">界面语言</label></h3><select style="width:190px" id="uiLanguage" translate="no">'+codes.map(k=>'<option lang="'+k+'" value="'+k+'" '+(code===k?'selected':'')+'>'+names[k]+'</option>').join('')+'</select></div>'+
    '<div class="row" style="flex-wrap:wrap"><div class="grow" style="flex-basis:260px"><p id="languagePrivacy" class="status-note">点击检测会向 Cloudflare 查询 IP 所在地区，仅用于推荐界面语言。不会发送工作资料。</p><p id="languageStatus" role="status" class="status-note"></p></div><button type="button" class="btn" id="detectLanguage" aria-describedby="languagePrivacy">按 IP 自动设置</button></div></section>'
 }
 function bindSettings(root,api){
   const select=root.querySelector('#uiLanguage'),detect=root.querySelector('#detectLanguage'),status=root.querySelector('#languageStatus')
   let busy=false
   async function change(automatic){
     if(busy)return
     busy=select.disabled=detect.disabled=true
     status.textContent=automatic?'正在检测地区…':'正在保存…'
     try{
       const r=automatic?await api('regionLanguage'):{code:select.value}
       if(!select.isConnected)return
       if(!codes.includes(r?.code))throw Error()
       const saved=await api('language',r.code)
       if(saved===false||saved?.error||saved?.ok===false)throw Error()
       init(r.code)
       status.textContent=automatic?({ip:'已根据 IP 设置语言',system:'未匹配地区，已使用系统语言',default:'未匹配地区，已使用简体中文'}[r.via]||'语言已保存'):'语言已保存'
     }catch{status.textContent='未能设置语言，已保留原设置。'}
     finally{busy=select.disabled=detect.disabled=false;select.value=code}
   }
   select.onchange=()=>change(false)
   detect.onclick=()=>change(true)
 }
 window.beeI18n={init,t,get code(){return code},codes,names,settingsHTML,bindSettings}
})()

;
'use strict'
const {ipcRenderer,contextBridge}=require('electron')
if(process.isMainFrame&&location.protocol==='beecanvas:'&&location.host==='local'){
 ipcRenderer.on('beedesk:language',(_,code)=>window.beeI18n?.init(code))
 const openTool=(id,input)=>ipcRenderer.invoke('beedesk:studio-tool',id,input)
 contextBridge.exposeInMainWorld('beeDesktop',{openTool})
 try{
  if(!localStorage.getItem('infinite-canvas:theme_store')){
   localStorage.setItem('infinite-canvas:theme_store',JSON.stringify({state:{theme:'light'},version:0}))
  }
 }catch{}
 window.addEventListener('DOMContentLoaded',()=>{
  const top=document.createElement('div')
  top.id='beedesk-canvas-title'
  top.innerHTML='<button class="bcc-home" type="button" title="返回得悟工作台">‹　工作台</button><strong>无限画布</strong><span class="bcc-note">本机编辑</span><span role="status" class="bcc-status"></span><div class="bcc-chosen" hidden><span>选中图片</span><button type="button" data-tool="bibi-vector">哔哔矢量</button><button type="button" data-tool="image-cutout">哔哔抠图</button><button type="button" data-tool="image-upscale">哔哔高清</button></div>'
  document.body.prepend(top)
  const status=top.querySelector('.bcc-status'), actions=top.querySelector('.bcc-chosen')
  top.querySelector('.bcc-home').onclick=()=>openTool('workbench')
  let timer=0,queued=false
  const report=msg=>{
   status.textContent=msg
   clearTimeout(timer)
   timer=setTimeout(()=>{status.textContent=''},3600)
  }
  function selected(){
   const nodes=document.querySelectorAll('.node-element.z-50[data-node-id]')
   if(nodes.length!==1)return null
   const candidates=[...nodes[0].querySelectorAll('img')].filter(o=>o.currentSrc||o.src)
   return candidates.sort((a,b)=>b.naturalWidth*b.naturalHeight-a.naturalWidth*a.naturalHeight)[0]
  }
  function refresh(){
   if(queued)return
   queued=true
   requestAnimationFrame(()=>{queued=false;actions.hidden=!selected();refreshAgent()})
  }
  const root=document.querySelector('#root')
  const refreshAgent=mountCanvasAgent({root,report})
  if(root)new MutationObserver(refresh).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class','src']})
  refresh()
  async function exportNode(img,id){
   if(!img)return report('先选中一张图片')
   if(actions.hasAttribute('aria-busy'))return
   actions.setAttribute('aria-busy','true')
   try{
    const source=img.currentSrc||img.src
    if(!/^(blob:|data:image\/|beecanvas:\/\/local\/)/.test(source))throw Error()
    const blob=await (await fetch(source)).blob()
    if(blob.size>24*1024*1024)return report('图片超过 24 MB')
    const dataUrl=await new Promise((resolve,reject)=>{
     const reader=new FileReader()
     reader.onload=()=>resolve(reader.result)
     reader.onerror=reject
     reader.readAsDataURL(blob)
    })
    await openTool(id,{name:img.alt||'画布图片',dataUrl})
    report('图片已送入工具')
   }catch{report('暂时无法传入，请先导出图片')}
   finally{actions.removeAttribute('aria-busy')}
  }
  actions.addEventListener('click',e=>{
   const id=e.target.closest('button')?.dataset.tool
   if(id)exportNode(selected(),id)
  })
  document.addEventListener('click',ev=>{
   const b=ev.target.closest?.('button')
   if(!b||!b.closest('[data-node-toolbar]'))return
   if(!['AI 超分','超分'].includes((b.title||b.textContent).trim()))return
   const id=b.closest('[data-node-toolbar]').dataset.nodeToolbar
   const img=document.querySelector('[data-node-id="'+CSS.escape(id)+'"] img')
   if(!img)return
   ev.preventDefault();ev.stopImmediatePropagation()
   exportNode(img,'image-upscale')
  },true)
 })
}


// Runs in Electron's isolated preload, not in the page's JavaScript world.
// Reuse the existing Agent drawer, its resize handle and its open/close state.
function mountCanvasAgent({root,report}){
 const panel=document.createElement('section')
 panel.id='bcc-agent'
 panel.setAttribute('aria-label','画布 Agent')
 panel.setAttribute('data-canvas-shortcuts-ignore','')
 panel.setAttribute('data-canvas-no-zoom','')
 panel.innerHTML=`
  <div class="bcc-head">
   <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 3h3v4M2 13v3m20-3v3M9 13v2m6-2v2"/><rect x="5" y="7" width="14" height="13" rx="3"/></svg>
   <strong>Agent</strong>
   <button id="bcc-versions" title="保存画布版本或恢复为副本">版本</button>
   <button id="bcc-new" title="开启独立对话">＋ 新对话</button>
   <button id="bcc-close" title="收起 Agent">收起</button>
  </div>
  <div id="bcc-intro" hidden>打开一张画布，即可在这里开始对话。<button id="bcc-create">新建画布</button></div>
  <div id="bcc-live">
   <div class="bcc-topic"><select id="bcc-topic" aria-label="本画布的对话"></select></div>
   <div class="bcc-link"><span id="bcc-project"></span><button id="bcc-choose" title="从工作台选择关联对话">关联对话</button><button id="bcc-desk">回工作台</button></div>
   <div id="bcc-feed" role="log" aria-label="对话记录"></div>
   <div id="bcc-notice" role="status"></div>
   <div class="bcc-modes" role="group" aria-label="画布操作">
    <button id="bcc-image-mode" title="按当前要求直接生成一张图片"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m3 17 4-4 4 4 5-7 5 7"/></svg>生图</button>
    <button hidden id="bcc-version-A">A 版</button><button hidden id="bcc-version-B">B 版</button><button hidden id="bcc-version-C">C 版</button>
    <button id="bcc-omit" hidden>沿用上张图 ×</button><span id="bcc-image-info" role="status"></span>
   </div>
   <div class="bcc-compose">
    <div id="bcc-attachments"></div>
    <textarea id="bcc-input" rows="3" aria-label="画布对话" placeholder="描述你的想法，或引用选中的图片…" maxlength="28000"></textarea>
    <div class="bcc-row">
     <button id="bcc-files" title="添加附件" aria-label="添加附件"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M20 12 12 20a6 6 0 0 1-8-8L13 3a4 4 0 0 1 6 6l-9 9a2 2 0 0 1-3-3l8-8"/></svg></button>
     <button id="bcc-ref" title="引用选中的图片或文本">引用选区</button>
     <button id="bcc-reuse" hidden title="引用当前话题上次发送的附件">上次附件</button>
    <label title="同步原对话的历史引用开关。项目资料沿用工作台设置，旧附件须主动引用"><input type="checkbox" id="bcc-context" checked>上下文</label>
     <button id="bcc-send" class="bcc-primary">发送</button>
    </div>
   </div>
   <div class="bcc-choices">
    <select id="bcc-provider" aria-label="AI 渠道"><option value="codex">Codex</option><option value="workbuddy">WorkBuddy</option></select>
    <label for="bcc-model" id="bcc-model-label">模型</label>
    <select id="bcc-model" aria-label="Codex 对话模型"></select>
    <button id="bcc-reload" aria-label="刷新模型" title="刷新可用模型"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10a9 9 0 1 0-2 8M21 4v6h-6"/></svg></button>
    <span id="bcc-buddy" hidden>使用客户端模型</span>
   </div>
  </div>`
 const q=id=>panel.querySelector('#bcc-'+id)
 const feed=q('feed'), input=q('input'), topic=q('topic'), provider=q('provider'), model=q('model')
 const drafts=new Map(),pendingPictures=new Set()
 const catalogs=new Map()
 let canvas=null, session=null, quick='', catalog=null, pendingSelection=false
 const trusted=ev=>ev?.isTrusted||session?.testing===true
 const canvasId=()=>/^\/canvas\/([A-Za-z0-9_-]{1,160})\/?$/.exec(location.pathname)?.[1]||''
 const invoke=async(action,args={})=>{
  try{return await ipcRenderer.invoke('beedesk:canvas-agent',action,{...args,canvas})}
  catch{return {ok:false,error:'画布服务未响应，请核对当前对话。'}}
 }
 function note(text=''){q('notice').textContent=text}
 function element(tag,text,cls){
  const e=document.createElement(tag)
  if(cls)e.className=cls
  if(text)e.textContent=text
  return e
 }
 function resize(){
  input.style.height='auto'
  input.style.height=Math.max(78,Math.min(174,input.scrollHeight+2))+'px'
 }
 function remember(){
  if(!session)return
  const key=canvas+'|'+session.topic
  if(input.value||session.refs.length)drafts.set(key,{text:input.value,refs:session.refs,omitRef:session.omitRef,provider:provider.value,model:session.model,draft:session.draft})
  else drafts.delete(key)
 }
 function info(s,key=s.topic){return s.entries.find(e=>e.topic===key)}
 function applySettings(s){
  const linked=info(s)
  const last=s.rows.findLast(r=>r.topic===s.topic&&r.role==='user')
  if(linked){
   provider.value=linked.provider
   s.model=linked.model
   q('context').checked=linked.history
  }
  s.id=linked?.pending?.id||''
  s.partial=linked?.pending?.text||''
  s.generating=linked?.pending?.generate===true
  const hint=linked?[linked.archived?'已归档':'已同步',linked.project,linked.task!==linked.title&&linked.task].filter(Boolean).join(' · '):last?'旧画布记录':'新对话'
  q('project').textContent=hint
  q('project').title=hint+(linked?.project?(linked.context?' · 已引用项目要求':' · 项目要求未引用'):'')
  q('choose').textContent=!linked&&last?'关联旧对话':'关联对话'
  q('desk').textContent=!linked&&last?'存入工作台':'回工作台'
  drawModels()
 }
 function step(to){
  session.topic=to
  session.recalled=false
  const draft=drafts.get(canvas+'|'+to)
  session.draft=draft?.draft||''
  input.value=draft?.text||quick
  quick=''
  session.refs=draft?.refs||[]
  const last=session.rows.findLast(r=>r.topic===to&&r.role==='user')
  provider.value=draft?.provider||last?.provider||session.provider
  session.model=draft?.model??last?.requested??session.defaultModel
  q('context').checked=!last
  session.omitRef=draft?.omitRef||''
  note()
  applySettings(session)
  draw()
  resize()
 }
 function jobPreview(text=input.value){
  const s=session
  const plan=workIntent.decide(text,s.rows.filter(r=>r.topic===s.topic),provider.value,q('context').checked,s.refs.some(r=>r.image||r.imageURL))
  if(s.refs.some(r=>r.image||r.imageURL)||s.omitRef===plan.ref?.id)delete plan.ref
  return plan
 }
 function imageMode(){return !!jobPreview().draw}
 function modeButtons(){
  const p=jobPreview(),image=!!p.draw,buddy=provider.value==='workbuddy'
  q('image-mode').hidden=image||!!p.file
  q('omit').hidden=!p.ref
  if(p.ref){
   const name=p.ref.name||'参考图'
   q('omit').translate=false;q('omit').textContent='已引用 '+name+' ×';q('omit').title='移除「'+name+'」'
  }
  for(const [i,k] of ['A','B','C'].entries())q('version-'+k).hidden=!(p.count>1&&i<p.count)
  const label=window.beeI18n.t(image?(buddy?'每次 1 张 · 消耗积分':'每次 1 张 · 订阅额度'):p.file&&!buddy?'生成文件':'')
  if(q('image-info').textContent!==label)q('image-info').textContent=label
  input.placeholder='描述你的想法，或引用选中的图片…'
  return image
 }
 function buttons(){
  reflectNodeModel()
  if(!session)return
  const waiting=!!session.id, busy=waiting||session.sending||session.picking||session.binding
  q('reuse').hidden=!session.rows.some(r=>r.topic===session.topic&&r.role==='user'&&r.refs?.length)
  q('reuse').disabled=busy
  q('desk').disabled=session.sending||session.picking
  q('choose').disabled=busy
  for(const id of ['files','ref','new','topic','provider','model','context','reload','omit','image-mode','version-A','version-B','version-C'])q(id).disabled=busy
  const generate=modeButtons()
  input.readOnly=busy
  q('send').disabled=session.sending||session.picking||(!waiting&&!input.value.trim())
  q('send').textContent=waiting?'停止':generate?'生成':'发送'
  q('send').classList.toggle('stopping',waiting)
 }
 q('reuse').onclick=ev=>{
  if(!trusted(ev)||!session||session.id||session.picking||session.sending)return
  const last=session.rows.findLast(r=>r.topic===session.topic&&r.role==='user'&&r.refs?.length)
  if(!last)return
  const extra=last.refs.filter(a=>!session.refs.some(v=>v.id===a.id))
  if(session.refs.length+extra.length>10)return note('附件过多，请先移除部分附件。')
  session.refs.push(...extra);refs();remember();buttons()
 }
 function refs(){
  const area=q('attachments')
  area.replaceChildren()
  session.refs.forEach((r,i)=>{
   const block=element('div','','bcc-chip')
   if(r.thumb||r.imageURL){
    const img=element('img')
    img.src=r.thumb||r.imageURL
    img.alt=''
    block.append(img)
   }
   const body=element('div')
   body.append(element('strong',r.name))
   body.append(element('small',r.scope||r.reason||(r.imageURL?'画布选图':r.image?'图片':'附件')))
   body.title=[r.name,r.scope,r.reason].filter(Boolean).join(' · ')
   const rm=element('button','×')
   rm.setAttribute('aria-label','移除 '+r.name)
   rm.onclick=()=>{if(session.id||session.sending)return;session.refs.splice(i,1);session.omitRef=jobPreview().ref?.id;refs();remember();buttons()}
   block.append(body,rm)
   area.append(block)
  })
  area.scrollTop=area.scrollHeight
 }
 function imageActions(m){
  const group=element('div','','bcc-tools bcc-images')
  for(const {op,label,version} of m.actions||[]){
   const name=(label?window.beeI18n.t(label):'')+(version?(label?' · ':'')+version+' 版':'')
   const button=element('button',name)
   button.dataset.replyImage=op
   button.title=op==='regenerate'?'重新提交一次，可能再次消耗额度':'直接生成并插入画布'
   button.onclick=async ev=>{
    const s=session
    if(!trusted(ev)||ev.detail>1||!button.isConnected||!s||s.topic!==m.topic||s.id||s.binding||s.sending||s.picking)return
    s.sending=true;buttons();note()
    const response=await invoke('replyImage',{topic:s.topic,index:m.index,run:m.run,time:m.time,op,provider:provider.value,model:model.value,history:q('context').checked})
    if(s!==session)return
    if(!response.ok){release(s);note(response.error);return}
    s.auto=response.id
    await update(s)
    release(s)
   }
   group.append(button)
  }
  return group
 }
 function rowItem(m){
  const user=m.role==='user'
  const item=element('article','',user?'bcc-question':'bcc-reply')
  const desc=user?'你':(m.local?'工作台':m.provider==='workbuddy'?'WorkBuddy':'Codex')+(m.model?' · '+m.model:m.requested?' · 已选 '+m.requested:'')
  const head=element('div',desc,'bcc-label')
  if(m.time)head.append(element('time',new Date(m.time).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})))
  const content=element('div',m.text||'正在等待回复…',user?'bcc-request':'bcc-answer')
  if(['error','stopped'].includes(m.kind))content.classList.add('bcc-alert')
  item.append(head)
  if(!user&&m.steps?.length){
   const flow=element('details','','bcc-flow')
   flow.append(element('summary','执行过程 · '+m.steps.length+' 步'))
   for(const step of m.steps)flow.append(element('div',[step.name,step.note||({done:'已结束',error:'需核对',stopped:'已停止',running:'处理中'})[step.state]].filter(Boolean).join(' · ')))
   item.append(flow)
  }
  item.append(content)
  if(!user&&m.deliveries?.length){
   const group=element('div','','bcc-deliveries')
   group.append(element('b','交付结果 · '+m.deliveries.length+' 份文件'))
   m.deliveries.forEach((f,index)=>{
    const b=element('button',(f.ext||'文件').toUpperCase()+'  '+f.name+' · '+(f.status||'已生成'))
    b.title='在工作台预览 '+f.name
    b.onclick=async ev=>{
     if(!trusted(ev)||!b.isConnected||!session||m.topic!==session.topic)return
     const result=await invoke('openResult',{topic:m.topic,run:m.run,index})
     if(!result.ok)note(result.error)
    }
    group.append(b)
   })
   item.append(group)
  }
  if(user)for(const ref of m.refs||[]){
   if(!ref.image||!ref.thumb)continue
   const thumb=element('img','','bcc-created')
   thumb.src=ref.thumb;thumb.alt=ref.name||'参考图';thumb.loading='lazy'
   thumb.style.maxWidth='68px';thumb.style.display='inline-block';thumb.style.marginRight='5px'
   item.append(thumb)
  }
  if(user&&(m.files||m.photos))item.append(element('small',[m.photos?m.photos+' 张选图':'',m.files?m.files+' 份附件':''].filter(Boolean).join(' · ')))
  if(!user&&m.actions?.length)item.append(imageActions(m))
  if(!user&&m.generate&&m.kind==='error'){
   const restore=element('button','恢复生图草稿','bcc-recover')
   restore.dataset.restore=m.run||''
   restore.onclick=ev=>{
    if(!trusted(ev)||session.id||session.sending)return
    const rows=session.rows.filter(r=>r.topic===session.topic),question=rows[rows.indexOf(m)-1]
    if(!question||question.role!=='user')return
    if((input.value.trim()||session.refs.length)&&!confirm('用原问题和附件替换当前画布草稿？'))return
    session.refs=[...(question.refs||[])];session.draft='';session.omitRef=question.omitRef||''
    input.value=question.text
    if(!imageMode()&&!workIntent.blocked(workIntent.prepare(input.value)))input.value=window.beeI18n.t('生成一张图，')+input.value
    resize();refs();remember();buttons();input.focus()
    note('已恢复，尚未发送。请先核对原渠道，避免重复生成。')
   }
   item.append(restore)
  }
  if(!user&&m.kind==='done'){
   const tools=element('div','','bcc-tools')
   if(m.picture){
    for(const picture of [m.picture,...(m.otherPictures||[])]){
     const img=element('img','','bcc-created')
     img.src=picture.thumb;img.alt=picture.name||'画布生成图'
     if(picture.final)item.append(element('strong','已定稿'))
     item.append(img)
     const group=element('div','','bcc-tools')
     const insert=element('button','插入画布'),use=element('button','引用此图')
     insert.setAttribute('data-bcc-image-insert',picture.id)
     insert.disabled=pendingPictures.has(picture.id)
     insert.onclick=ev=>{if(trusted(ev))void placePicture({...m,picture})}
     use.onclick=ev=>{if(trusted(ev)&&session?.topic===m.topic)void attach(async()=>{
      if(session.refs.some(a=>a.id===picture.id))return {error:'此图已在附件中。'}
      if(m.run&&m.provider===provider.value)return {ok:true,items:[{...picture,scope:'生成图',image:true}]}
      const data=await invoke('picture',{id:picture.id,topic:m.topic})
      return data.ok?{ok:true,items:[{name:picture.name,scope:'生成图',imageURL:data.image}]}:data
     })}
     group.append(insert,use)
     item.append(group)
    }
    return item
   }
   const add=element('button','插入画布'),copy=element('button','复制')
   add.setAttribute('data-bcc-insert','')
   add.title='创建可编辑的文字节点'
   add.onclick=async()=>{
    if(add.disabled)return
    add.disabled=true
    try{await insertText(m.text);report('已添加可编辑的文本节点')}
    catch{report('未确认文本节点，请先检查画布，再决定是否复制。')}
    finally{add.disabled=false}
   }
   copy.onclick=()=>{
    const area=element('textarea')
    area.value=m.text
    area.className='bcc-copy'
    panel.append(area)
    area.select()
    let done=false
    try{done=document.execCommand('copy')}finally{area.remove()}
    report(done?'已复制':'请选中文字后按 ⌘ C 复制')
   }
   tools.append(add,copy)
   item.append(tools)
  }
  return item
 }
 function draw(){
  const s=session, topics=new Map()
  for(const row of s.rows)if(row.role==='user'){
   const label=topics.get(row.topic)||row.text.slice(0,48)
   topics.delete(row.topic)
   topics.set(row.topic,label)
  }
  for(const [key,draft] of drafts){
   if(key.startsWith(canvas+'|draft-'))topics.set(key.slice(canvas.length+1),'草稿 · '+(draft.text.trim().slice(0,42)||'生图'))
  }
  for(const e of s.entries)topics.set(e.topic,(e.archived?'已归档 · ':'')+e.title)
  const list=[...topics].reverse()
  topic.replaceChildren(new Option('新对话',''),...list.map(([id,title])=>new Option(title,id)))
  topic.value=s.topic
  const selected=s.rows.filter(row=>row.topic===s.topic)
  feed.replaceChildren()
  if(!selected.length){
   const empty=element('div','','bcc-empty')
   empty.append(element('strong','从这张画布开始'),element('p','选中图片或文本，点击「引用选区」后再发送。未引用的画布内容不会传给 AI。'))
   for(const [name,value] of [['评审画面','请从信息层级、构图和可读性评审附图，并给出三条具体修改建议。'],['整理文案','把以下内容整理成适合放入画布的标题、副标题和正文。\n']]){
    const b=element('button',name)
    b.onclick=()=>{if(!s.sending){input.value+=value;input.focus();resize();buttons()}}
    empty.append(b)
   }
   feed.append(empty)
  }
  const show=n=>{
   const old=feed.scrollHeight
   feed.replaceChildren()
   if(selected.length>n){
    const more=element('button','查看更早的消息')
    more.onclick=()=>{show(n+40);feed.scrollTop=feed.scrollHeight-old}
    feed.append(more)
   }
   for(const row of selected.slice(-n))feed.append(rowItem(row))
  }
  if(selected.length)show(40)
  const recover=feed.querySelectorAll('[data-restore]')
  if(recover.length)recover[recover.length-1].id='bcc-restore'
  if(s.id)feed.append(rowItem({role:'assistant',text:s.partial||(s.generating?'正在生成图片，完成后会插入画布…':''),provider:provider.value,requested:s.model||''}))
  feed.scrollTop=feed.scrollHeight
  refs()
  buttons()
 }
 function drawModels(){
  const codex=provider.value==='codex'
  model.hidden=q('model-label').hidden=q('reload').hidden=false
  q('buddy').hidden=true
  if(!session)return
  catalog=catalogs.get(provider.value)
  model.setAttribute('aria-label',codex?'Codex 对话模型':'WorkBuddy 对话模型')
  const rows=catalog?.models||[], fallback=catalog?.defaultModel||rows.find(r=>r.isDefault)?.id
  model.replaceChildren(new Option(fallback?'默认 · '+fallback:'客户端默认',''))
  for(const item of rows)model.add(new Option(item.name||item.id,item.id))
  if(session.model&&!rows.some(r=>r.id===session.model))model.add(new Option(session.model+' · 待核对',session.model))
  model.value=session.model||''
  model.title=catalog?.error||(codex?'选择 Codex 对话模型':'选择 WorkBuddy 对话模型。刷新将连接当前账户查询列表。')
 }
 async function models(refresh=false){
  const s=session
  q('reload').disabled=true
  if(refresh)note('正在更新模型…')
  const key=provider.value
  const data=await invoke('models',{provider:key,refresh})
  if(s!==session||!s||key!==provider.value)return
  if(data.ok||!catalog){catalog=data;catalogs.set(key,data)}
  drawModels()
  buttons()
  if(refresh)note(data.error||'')
 }
 let version=0,changeTimer
 function populate(s,data){
  const follow=!s.topic&&!s.localChoice&&!drafts.has(canvas+'|')&&!s.sending
  if(follow){provider.value=data.provider;s.model=data.model}
  s.provider=data.provider;s.defaultModel=data.model
  s.entries=data.entries
  s.rows=[...data.rows,...data.entries.flatMap(e=>e.rows)]
 }
 async function load(id){
  if(nodeJob)endNode(nodeJob,{error:'画布已切换，请到原工作台对话查看结果。'})
  remember();version++
  canvas=id;session=null
  q('intro').hidden=!!id;q('live').hidden=!id;q('new').disabled=true
  feed.replaceChildren();q('attachments').replaceChildren()
  input.value='';input.disabled=true;q('send').disabled=true;topic.replaceChildren()
  if(!id)return
  note('正在打开画布对话…')
  const data=await invoke('load')
  if(canvas!==id)return
  if(!data.ok)return note(data.error)
  input.disabled=false
  session={testing:data.testing,model:data.model,defaultModel:data.model,provider:data.provider,refs:[],sending:false,picking:false,topic:'',auto:''}
  populate(session,data)
  step(data.entries.at(-1)?.topic||data.rows.at(-1)?.topic||'')
  if(data.warning)note(data.warning)
  if(!catalogs.has(provider.value))void models()
  if(pendingSelection){pendingSelection=false;void reference()}
 }
 async function update(s,forceTopic){
  if(!s||s!==session)return false
  const ticket=++version
  const data=await invoke('load')
  if(ticket!==version||s!==session||canvas!==canvasId())return false
  if(!data.ok){if(nodeJob)endNode(nodeJob,{error:data.error});note(data.error);return false}
  const oldLength=s.rows.filter(r=>r.topic===s.topic).length
  populate(s,data)
  if(forceTopic===undefined&&s.draft&&!s.sending){
   const sent=s.rows.filter(r=>r.topic===s.topic).slice(oldLength).find(r=>r.role==='user')
   if(sent&&sent.text===input.value.trim()&&JSON.stringify(sent.refs?.map(r=>r.id)||[])===JSON.stringify(s.refs.map(r=>r.id))){
    input.value='';s.refs=[];s.draft='';s.omitRef='';remember();resize()
   }
  }
  if(forceTopic!==undefined){
   if(!info(s,forceTopic))return false
   step(forceTopic)
  }else if(s.topic&&!info(s)&&!s.rows.some(r=>r.topic===s.topic)){
   remember();step('');note('原对话已移除或切换渠道，可在工作台核对。')
  }else{
   const distance=feed.scrollHeight-feed.clientHeight-feed.scrollTop
   applySettings(s);draw()
   if(distance>80)feed.scrollTop=feed.scrollHeight-feed.clientHeight-distance
  }
  if(nodeJob?.id)void receiveNode(s,nodeJob)
  if(s.auto&&!s.id){
   const answer=s.rows.find(r=>r.run===s.auto&&r.topic===s.topic)
   if(answer){
    s.auto=''
    if(answer.picture&&answer.kind==='done')void placePicture(answer)
   }
  }
  return true
 }
 function changed(id){
  if(!session||id!==canvas)return
  clearTimeout(changeTimer)
  const s=session
  if(s.sending||s.picking||s.binding){s.needsUpdate=true;return}
  changeTimer=setTimeout(()=>{if(s===session){if(s.sending||s.picking||s.binding)s.needsUpdate=true;else void update(s)}},45)
 }
 ipcRenderer.on('beedesk:sync',(_,id)=>changed(id))
 ipcRenderer.on('beedesk:canvas-reply',(_,m)=>{
  const s=session
  if(!s||m.canvas!==canvas||s.id!==m.id)return
  const view=feed.lastElementChild?.querySelector('.bcc-answer')
  const follow=feed.scrollHeight-feed.clientHeight-feed.scrollTop<90
  if(m.kind==='progress'){
   if(view&&!s.partial)view.textContent=m.step.name+'…'
   return
  }
  if(m.kind==='reset')s.partial=''
  else if(m.kind==='delta')s.partial+=m.text
  else return
  if(view)view.textContent=s.partial
  if(follow)feed.scrollTop=feed.scrollHeight
 })
 function release(s){
   if(s!==session)return
   s.sending=s.picking=s.binding=false;buttons()
   if(s.needsUpdate){s.needsUpdate=false;changed(canvas)}
 }
 async function placePicture(row){
  const s=session,id=row.picture.id
  if(!s||s.topic!==row.topic||pendingPictures.has(id))return
  const stillHere=()=>session===s&&canvasId()===canvas&&s.topic===row.topic
  const button=()=>[...feed.querySelectorAll('[data-bcc-image-insert]')].find(b=>b.dataset.bccImageInsert===id)
  pendingPictures.add(id)
  if(button())button().disabled=true
  try{
   const result=await invoke('picture',{id,topic:row.topic})
   if(!stillHere())return
   if(!result.ok)throw Error(result.error)
   const target=root.querySelector('div.relative.h-full.w-full.select-none.overflow-hidden:has(> .origin-top-left)')
   if(!target?.clientWidth||!target.clientHeight)throw Error()
   const blob=await (await fetch(result.image)).blob()
   if(!target.isConnected||!stillHere())return
   const dt=new DataTransfer()
   dt.items.add(new File([blob],row.picture.name,{type:blob.type}))
   const nodeIds=()=>[...target.querySelectorAll('.node-element[data-node-id]')].map(e=>e.dataset.nodeId)
   const old=new Set(nodeIds())
   const rect=target.getBoundingClientRect()
   const x=rect.left+rect.width*(.30+old.size%3*.19)
   const y=rect.top+rect.height*(.36+Math.floor(old.size/3)%2*.28)
   const drop=new DragEvent('drop',{bubbles:true,cancelable:true,clientX:x,clientY:y,dataTransfer:dt})
   target.dispatchEvent(drop)
   if(!drop.defaultPrevented)throw Error()
   for(let n=0;n<90&&stillHere();n++){
    if(nodeIds().some(k=>!old.has(k))){
     report('生成图已插入画布')
     if(button())button().textContent='再次插入'
     return
    }
    await new Promise(r=>setTimeout(r,65))
   }
   if(stillHere())note('生成图已保存，暂未确认新增节点，请先检查画布，避免重复插入。')
  }catch{
   if(stillHere())note('未能插入生成图。可在这条消息下点击「插入画布」，无需重新生图。')
  }finally{
   pendingPictures.delete(id)
   if(button())button().disabled=false
  }
 }
 async function send(ev,force=false){
  if(!trusted(ev)||ev.detail>1)return
  return submit(force)
 }
 async function submit(force=false,versionText=''){
  const s=session
  if(!s||s.sending||s.picking||s.binding||q('send').disabled)return
  if(s.id){
   if(versionText)return
   const out=await invoke('stop',{id:s.id,topic:s.topic})
   if(s===session&&s.id&&!out.ok)note(out.error)
   return
  }
  const text=versionText||input.value
  if(!text.trim())return
  if(Privacy.reason(text))return note('检测到可能的敏感信息，未发送。请移除后再试。')
  if(force&&workIntent.blocked(workIntent.prepare(text)))return note('请明确描述要生成的图片。')
  const plan=jobPreview(text),generate=force||!!plan.draw,tail=s.rows.filter(r=>r.topic===s.topic).slice(-2)
  if(generate&&plan.count>1)return note('请选择本次要生成的版本，每次只提交一张。')
  if(generate&&!versionText&&(plan.uncertain||tail[1]?.generate&&tail[1].kind==='error')&&!confirm('上次未确认成图。请先核对用量，仍要重新提交吗？'))return
  if(generate&&provider.value==='codex'&&model.value&&catalog?.models?.length&&!catalog.models.some(r=>r.id===model.value))return note('请选择当前可用的 Codex 模型。')
  note();s.sending=true;buttons()
  const response=await invoke('start',{provider:provider.value,model:model.value,generate,context:q('context').checked,topic:s.topic,text,draft:s.draft,omitRef:s.omitRef,
   ids:s.refs.filter(r=>r.id).map(r=>r.id).concat(plan.ref?[plan.ref.id]:[]),images:s.refs.filter(r=>r.imageURL).map(r=>r.imageURL)})
  if(s!==session)return
  if(!response.ok){release(s);note(response.error);return}
  drafts.delete(canvas+'|'+s.topic)
  s.topic=response.topic;s.draft='';s.auto=generate?response.id:''
  s.omitRef='';s.refs=[];input.value='';resize()
  await update(s,s.topic)
  release(s)
 }
 async function attach(fn){
  const s=session
  if(!s||s.picking||s.sending||s.id)return
  if(s.refs.length>=10)return note('一次最多添加 10 份附件。')
  s.picking=true
  buttons()
  note()
  try{
   const result=await fn(10-s.refs.length)
   if(session!==s)return
   if(!result.ok)return note(result.error)
   s.refs.push(...result.items)
   refs()
   remember()
   input.focus()
  }catch{note('未能添加选区，请检查是否为当前画布上的图片。')}
  finally{release(s)}
 }
 function reference(){
  return attach(async remaining=>{
   const items=[], texts=[]
   for(const node of root.querySelectorAll('.node-element.z-50[data-node-id]')){
    const img=[...node.querySelectorAll('img')].sort((a,b)=>b.naturalWidth*b.naturalHeight-a.naturalWidth*a.naturalHeight)[0]
    if(img&&/^(blob:|data:image\/|beecanvas:\/\/local\/)/.test(img.currentSrc||img.src)){
     if(items.length>=remaining||items.length>=6)return {error:'选图数量超出限制，请分批添加。'}
     if(!img.naturalWidth)throw Error()
     const visual=document.createElement('canvas')
     const scale=Math.min(1,2048/Math.max(img.naturalWidth,img.naturalHeight))
     visual.width=Math.max(1,Math.round(img.naturalWidth*scale))
     visual.height=Math.max(1,Math.round(img.naturalHeight*scale))
     visual.getContext('2d').drawImage(img,0,0,visual.width,visual.height)
     items.push({imageURL:visual.toDataURL('image/png'),name:img.alt||'画布选图',scope:'画布预览 · '+visual.width+' × '+visual.height})
    }else{
     const text=node.querySelector('textarea')?.value||node.querySelector('.font-mono.whitespace-pre-wrap')?.textContent
     if(text?.trim())texts.push(text.trim())
    }
   }
   if(!items.length&&!texts.length)return {error:'请先在画布中选中图片或文本节点。'}
   if(texts.length){
    const value=(input.value.trimEnd()+'\n\n【选区文字】\n'+texts.join('\n\n')).trimStart()
    if(value.length>28000)return {error:'选区文字过长，请减少选区。'}
    input.value=value
    resize()
   }
   return {ok:true,items}
  })
 }
 function createCanvas(ev){
  const b=root.querySelector('header button.ant-btn-primary')
  if(!b||b.disabled)return
  ev?.preventDefault()
  ev?.stopImmediatePropagation()
  quick=root.querySelector('#canvas-design-request')?.value.trim()||''
  b.click()
 }
 root.addEventListener('submit',ev=>{if(ev.target.querySelector?.('#canvas-design-request'))createCanvas(ev)},true)
 root.addEventListener('keydown',ev=>{if(ev.target.id==='canvas-design-request'&&ev.key==='Enter'&&!ev.shiftKey&&!ev.isComposing)createCanvas(ev)},true)
 q('create').onclick=()=>createCanvas()
 q('close').onclick=()=>[...panel.parentNode.querySelectorAll('button')].find(b=>!panel.contains(b)&&b.textContent.trim()==='收起')?.click()
 q('files').onclick=ev=>trusted(ev)&&attach(remaining=>invoke('pick',{remaining,topic:session.topic}))
 for(const k of ['A','B','C'])q('version-'+k).onclick=ev=>{
  if(!trusted(ev)||!session||session.id||session.sending||!jobPreview().count)return
  const text='按此生图，单独生成 '+k+' 版，输出一张独立成图。\n'+input.value
  if(text.length>28000)return note('要求过长，请精简后再选择版本。')
  void submit(true,text)
 }
 q('omit').onclick=ev=>{
  if(!trusted(ev)||!session)return
  session.omitRef=jobPreview().ref?.id
  remember();buttons()
 }
 q('image-mode').onclick=ev=>{
  if(!trusted(ev)||!session||session.id||session.sending||session.picking)return
  if(!input.value.trim()){input.value=window.beeI18n.t('生成一张图，');input.focus();resize();buttons();return}
  void send(ev,true)
 }
 async function settings(patch){
  const s=session
  if(!s)return
  if(!info(s)){if(patch.provider)s.provider=patch.provider;s.localChoice=true;reflectNodeModel();return}
  s.picking=true;buttons()
  const result=await invoke('settings',{topic:s.topic,...patch})
  if(s!==session)return
  await update(s)
  release(s)
  if(!result.ok)note(result.error)
 }
 q('context').onchange=()=>{void settings({history:q('context').checked})}
 q('versions').onclick=e=>{if(e.isTrusted)showCanvasCopies(canvasId,note,()=>!!session?.sending||!!session?.picking||!!drafts.size&&[...drafts.values()].some(d=>d?.text?.trim()&&d?.dirty))}
 q('ref').onclick=reference
 q('send').onclick=send
 q('new').onclick=()=>{if(!session)return;remember();step('');input.focus()}
 q('reload').onclick=ev=>trusted(ev)&&models(true)
 topic.onchange=()=>{if(!session)return;remember();step(topic.value)}
 model.onchange=()=>{if(session)session.model=model.value||(provider.value==='codex'?catalog?.defaultModel:'')||'';drawModels();note();void settings({model:session.model})}
 provider.onchange=()=>{
  if(!session)return
  const linked=info(session)
  if((linked?.provider||session.provider)!==provider.value&&!confirm('更换这条对话的渠道？工作台也会同步切换。若开启上下文，下一次提交会带入对话历史。')){provider.value=linked?.provider||session.provider;return}
  session.refs=session.refs.filter(r=>!r.reused)
  session.recalled=false
  session.model=''
  refs();buttons();drawModels()
  if(!catalogs.has(provider.value))void models()
  void settings({provider:provider.value})
  note('渠道变更会同步到工作台。')
 }
 async function toDesk(choose=false){
  const s=session
  if(!s||!s.topic&&!choose)return ipcRenderer.invoke('beedesk:studio-tool','workbench')
  if(s.sending||s.picking)return
  remember()
  const move=!choose&&info(s)&&!s.id&&(input.value.trim()||s.refs.length)
  s.picking=true;buttons()
  const data=move?await invoke('returnDraft',{topic:s.topic,provider:provider.value,model:model.value,draft:s.draft,text:input.value,
   generate:imageMode(),context:q('context').checked,omitRef:s.omitRef,ids:s.refs.filter(r=>r.id).map(r=>r.id),images:s.refs.filter(r=>r.imageURL).map(r=>r.imageURL)}):
   await invoke(choose?'choose':'desk',{topic:s.topic,provider:provider.value})
  if(s!==session)return
  if(!data.ok)note(data.error)
  else if(data.conflict)note('工作台有另一份草稿，两份内容均已保留。')
  else if(move){s.refs=[];s.draft='';s.omitRef='';input.value='';remember();refs();resize();note('草稿已带回工作台，尚未发送。')}
  release(s)
  if(data.topic)changed(canvas)
 }
 q('desk').onclick=ev=>trusted(ev)&&toDesk()
 q('choose').onclick=ev=>trusted(ev)&&toDesk(true)
 document.querySelector('#beedesk-canvas-title .bcc-home').onclick=ev=>{
  if(!trusted(ev))return
  if(session&&info(session))return toDesk()
  ipcRenderer.invoke('beedesk:studio-tool','workbench')
 }
 input.oninput=()=>{if(!input.value.trim())session.omitRef='';resize();buttons()}
 input.onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229&&!e.shiftKey&&!e.repeat){
   e.preventDefault()
   if(!session?.id)void send(e)
  }
 }
 // The native image panel owns node placement. Only a user gesture in that panel
 // can request one delivery; the page never gets the Agent IPC or conversation.
 let gesture=null,nodeJob=null
 function reflectNodeModel(){
  const label=!session?'工作台':provider.value==='workbuddy'?'WorkBuddy · '+(model.value||catalog?.defaultModel||'默认'):'Codex · '+(model.value||catalog?.defaultModel||'默认')
  for(const el of root.querySelectorAll('[data-bee-image-model]')){
   if(el.textContent!==label)el.textContent=label
   const title=label+' · 在画布 Agent 中切换，和工作台同步'
   if(el.title!==title)el.title=title
  }
 }
 function markNode(ev){
  if(!trusted(ev)||ev.isComposing||ev.repeat)return
  const el=ev.target
  if(ev.type==='click'&&el.closest?.('[data-bee-image-model]')){
   const host=agentHost()
   if(!host||host.inert){
    const fab=root.querySelector('[data-agent-fab]')||[...root.querySelectorAll('button')].find(b=>b.textContent.trim()==='Agent'&&b.querySelector('svg.lucide-bot')&&!b.closest('aside'))
    fab?.click()
   }
   requestAnimationFrame(()=>{model.focus()})
   return
  }
  if(ev.type==='keydown'&&(ev.key!=='Enter'||ev.shiftKey||ev.metaKey||ev.ctrlKey||ev.altKey||!el.closest?.('[contenteditable=true]')))return
  const origin=el.closest?.(ev.type==='click'?'[data-bee-image-submit],[data-bee-image-retry]':'[data-bee-image-panel]')
  if(ev.detail>1&&ev.type==='click'&&(origin||el.closest?.('[data-bee-image-panel] button:has(.lucide-square)'))){
   ev.preventDefault();ev.stopImmediatePropagation();return
  }
  if(!origin||!root.contains(origin)||!session)return
  const permit={id:origin.dataset.beeImageSubmit||origin.dataset.beeImagePanel||'',session}
  gesture=permit
  setTimeout(()=>{if(gesture===permit)gesture=null},0)
 }
 window.addEventListener('click',markNode,true)
 window.addEventListener('keydown',markNode,true)
 function endNode(job,result){
  if(nodeJob!==job)return
  nodeJob=null
  job.finish(result)
 }
 async function receiveNode(s,job){
  if(job.s!==s||job.reading||!job.id)return
  const linked=info(s,job.topic)
  if(linked?.pending?.id===job.id)return
  const answer=linked?.rows.find(r=>r.run===job.id&&r.role==='assistant')
  if(!answer?.picture||answer.kind!=='done'){
   endNode(job,{error:answer?.text||'对话已变化，请在工作台检查生成记录。'})
   return
  }
  job.reading=true
  const res=await invoke('picture',{topic:job.topic,id:answer.picture.id})
  if(nodeJob===job)endNode(job,res.ok&&session===s&&canvasId()===canvas?{image:res.image}:{error:res.error||'图片已保存在原对话，请回工作台查看。'})
 }
 function claimNode(id){
  const permit=gesture,s=session
  gesture=null
  if(!permit||!s||s!==permit.session||permit.id&&permit.id!==id||canvasId()!==canvas)return {error:'请在当前画布点击生图。'}
  const topic=s.topic, channel=provider.value, selected=model.value, history=q('context').checked
  const busy=()=>nodeJob||s.id||s.sending||s.picking||s.binding
  if(busy())return {error:'当前对话正在处理，请等待完成。'}
  if(channel==='codex'&&selected&&catalog?.models?.length&&!catalog.models.some(r=>r.id===selected))return {error:'请在画布 Agent 中选择可用的 Codex 模型。'}
  let used=false,stopped=false
  const job={s,topic,id:'',created:Date.now()}
  function stop(){
   if(stopped)return
   stopped=true
   if(nodeJob===job&&job.id)void invoke('stop',{id:job.id,topic:job.topic})
  }
  async function send(text,images){
   if(used||stopped||busy()||session!==s||canvasId()!==canvas||Date.now()-job.created>60000||
      topic!==s.topic||channel!==provider.value||selected!==model.value||history!==q('context').checked)
    return {error:'画布、任务或模型已变化，未提交生图。'}
   used=true
   if(typeof text!=='string'||!text.trim()||!Array.isArray(images))return {error:'请输入画面要求。'}
   const result=new Promise(resolve=>{job.finish=resolve})
   nodeJob=job
   s.sending=true;buttons()
   try{
    const response=await invoke('start',{topic,provider:channel,model:selected,context:history,generate:true,nodeImage:true,text,ids:[],images})
    if(!response.ok){endNode(job,{error:response.error});return result}
    if(session!==s||canvas!==canvasId()||nodeJob!==job){
     endNode(job,{error:'已切换画布，请在原对话查看结果。'});return result
    }
    job.id=response.id;job.topic=response.topic
    if(stopped)void invoke('stop',{id:job.id,topic:job.topic})
    // Keep both the independent Agent draft and workbench draft intact.
    if(s.topic!==job.topic){
     drafts.delete(canvas+'|'+s.topic)
     s.topic=job.topic;remember()
    }
    if(!await update(s)&&nodeJob===job)endNode(job,{error:'工作台已收到请求，请在原对话查看结果。'})
   }catch{
    endNode(job,{error:'未确认本轮结果，请查看工作台记录，未自动重发。'})
   }finally{release(s)}
   return result
  }
  return {model:channel==='codex'?selected||'Codex':'WorkBuddy',send,stop}
 }
 contextBridge.exposeInMainWorld('beeNode',{claim:claimNode})
 const agentHost=()=>root.querySelector('aside[data-canvas-shortcuts-ignore]:has([aria-label="切换对话来源"])')
 ipcRenderer.on('beedesk:canvas-task',async(_,task)=>{
  if(!task||task.canvas!==canvasId())return
  let opened=false
  const start=performance.now()
  while(task.canvas===canvasId()&&performance.now()-start<6000){
   const host=agentHost()
   if((!host||host.inert)&&!opened){
    const fab=root.querySelector('[data-agent-fab]')||[...root.querySelectorAll('button')].find(b=>b.textContent.trim()==='Agent'&&b.querySelector('svg.lucide-bot')&&!b.closest('aside'))
    if(fab){opened=true;fab.click()}
   }
   if(canvas===task.canvas&&session&&host&&!host.inert&&panel.isConnected&&panel.offsetWidth>180){
    if(session.picking||session.sending)break
    const s=session
    remember()
    const key=canvas+'|'+task.topic,previous=drafts.get(key)
    const direct=task.mode==='generate'
    if(!direct){
     if(previous&&(task.text||task.refs.length)&&(previous.text!==task.text||previous.refs.map(r=>r.id).join()!==task.refs.map(r=>r.id).join())){
      note('画布中有未发送的草稿，请先处理。工作台的草稿仍保留。')
      await invoke('drafted',{id:task.id,ok:false,error:'画布草稿已保留，请先处理原草稿。'})
      return
     }
     if(!previous||task.text||task.refs.length)drafts.set(key,{text:task.text,omitRef:task.omitRef||'',draft:task.id,refs:task.refs})
    }
    s.binding=true;clearTimeout(changeTimer)
    const ok=await update(s,task.topic)
    if(!ok){release(s);break}
    if(!catalogs.has(provider.value))void models()
    if(direct){
     // The workbench dispatches once after our acknowledgement. A separate
     // canvas draft is never part of the request and remains editable later.
     const ready=!!task.jobId&&s===session&&canvasId()===task.canvas&&s.topic===task.topic&&!s.id&&!s.sending&&
       task.provider===provider.value&&task.model===model.value&&q('context').checked===task.history
     if(ready)s.auto=task.jobId
     const ack=await invoke('drafted',{id:task.id,ok:ready,error:'画布或对话已变化，未提交生图。'})
     if(!ready||!ack.ok){
      if(s.auto===task.jobId)s.auto=''
      note(ack.error||'画布或对话已变化，未提交生图。')
     }
    }else{
     input.focus();input.setSelectionRange(0,0);input.scrollTop=0
     await invoke('drafted',{id:task.id,ok:true})
    }
    release(s)
    return
   }
   await new Promise(r=>setTimeout(r,45))
  }
  if(task.canvas===canvas)await invoke('drafted',{id:task.id,ok:false})
 })
 document.addEventListener('click',ev=>{
  const button=ev.target.closest?.('button')
  if(!button||button.textContent.trim()!=='交给 Agent')return
  ev.preventDefault()
  ev.stopImmediatePropagation()
  if(!agentHost()||agentHost().inert)root.querySelector('[data-agent-fab]')?.click()
  if(session)void reference()
  else pendingSelection=true
 },true)
 return ()=>{
  const host=agentHost()
  const id=canvasId()
  if(id!==canvas)void load(id)
  reflectNodeModel()
  if(host&&panel.parentNode!==host){
   host.append(panel)
   resize()
   feed.scrollTop=feed.scrollHeight
  }
  const status=root.querySelector('[data-canvas-no-zoom] button:has(svg.lucide-bot)')
  if(status&&status.textContent.trim()==='Agent'){
   status.title=session?.id?'画布 Agent · 正在回复':'画布 Agent · 使用工作台渠道'
   status.setAttribute('aria-label',status.title)
   const dot=status.querySelector('span[aria-hidden].rounded-full')
   if(dot)dot.style.background=session?.id?'#ffbd00':'transparent'
  }
  if(!host||host.inert||!session)return
  const count=root.querySelectorAll('.node-element.z-50[data-node-id]').length
  const label=window.beeI18n.t('引用选区')+(count?' · '+count:'')
  if(q('ref').textContent!==label)q('ref').textContent=label
 }
}

// Add an editable node via the canvas's own toolbar and editor. Only a newly
// created node is eligible. No existing artwork or system clipboard is touched.
async function insertText(text){
 const project=location.pathname
 const nodes=()=>[...document.querySelectorAll('.node-element[data-node-id]')]
 const old=new Set(nodes().map(e=>e.dataset.nodeId))
 const button=[...document.querySelectorAll('[data-canvas-bottom-toolbar] button')].find(b=>/^(文本|文字|Text)$/i.test(b.getAttribute('aria-label')||'')||b.querySelector('.lucide-type'))
 if(!button||button.disabled)throw Error()
 const ready=async find=>{
  for(let i=0;i<35;i++){
   if(project!==location.pathname)throw Error()
   const value=find()
   if(value)return value
   await new Promise(r=>setTimeout(r,30))
  }
  throw Error()
 }
 button.click()
 const node=await ready(()=>nodes().find(n=>n.dataset.nodeId.startsWith('text-')&&!old.has(n.dataset.nodeId)&&n.classList.contains('z-50')&&n.querySelector('.font-mono')))
 const body=node.querySelector('.rounded-3xl.border-2')
 if(!body)throw Error()
 body.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true}))
 const area=await ready(()=>node.querySelector('textarea.font-mono'))
 if(area.value)throw Error()
 Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(area,text)
 area.dispatchEvent(new Event('input',{bubbles:true}))
 await new Promise(r=>requestAnimationFrame(r))
 area.blur()
 const normalized=s=>s.replace(/\r\n?/g,'\n').trim()
 const expected=normalized(text),id=node.dataset.nodeId
 // The canvas may replace its editor element when committing the text.
 await ready(()=>{
   const current=nodes().find(n=>n.dataset.nodeId===id)
   if(!current||!expected)return false
   const editor=current.querySelector('textarea')
   if(editor&&normalized(editor.value)===expected)return true
   return [...current.querySelectorAll('.font-mono,[contenteditable],.whitespace-pre-wrap')]
     .some(el=>normalized(el.textContent||'')===expected)||normalized(current.innerText||'').includes(expected)
 })
}

// Read only the selected drawing and its referenced blobs, never the settings store.
async function showCanvasCopies(currentId,notify,busy){
 const current=currentId()
 if(!current||busy())return notify('打开一张画布，等本轮处理结束后再保存版本。')
 const ask=(action,props={})=>ipcRenderer.invoke('beedesk:canvas-version',{action,...props})
 const host=document.createElement('dialog')
 host.className='bee-copies'
 host.innerHTML='<header><strong>画布版本</strong><button data-x>关闭</button></header><p>将当前画布的节点、连线及可核对图片存入工作台。迁移备份会带上已存版本。视频、音频和账号设置不随版本迁移。</p><button data-save>保存当前版本</button><p role="status"></p><section></section>'
 document.body.append(host);host.showModal()
 const status=host.querySelector('[role=status]'),save=host.querySelector('[data-save]'),section=host.querySelector('section')
 let running=false
 const end=()=>{host.close();host.remove()}
 host.querySelector('[data-x]').onclick=()=>{if(!running)end()}
 host.oncancel=e=>{if(running)e.preventDefault();else host.remove()}
 const dbName='infinite-canvas',key='infinite-canvas:canvas_store'
 const validate=()=>{if(currentId()!==current||busy())throw Error('画布已变化，请回到原画布。')}
 const from=req=>new Promise((yes,no)=>{req.onsuccess=()=>yes(req.result);req.onerror=()=>no(req.error)})
 async function task(operation){
  if(running)return
  running=save.disabled=true;status.textContent='正在核对画布…'
  let db
  try{
   validate()
   // The canvas saves the document after 400 ms of inactivity.
   await new Promise(ok=>setTimeout(ok,650))
   const req=indexedDB.open(dbName)
   req.onupgradeneeded=()=>req.transaction.abort()
   db=await from(req)
   const present=name=>db.objectStoreNames.contains(name)
   const get=(name,id)=>present(name)?from(db.transaction(name).objectStore(name).get(id)):null
   const raw=await get('app_state',key)
   if(typeof raw!=='string')throw Error('请先保存这张画布。')
   const data=JSON.parse(raw),project=data.state.projects.find(p=>p.id===current)
   if(!project)throw Error('请等待自动保存完成。')
   validate()
   await operation({db,project,get,present,data,raw})
  }catch(err){status.textContent=String(err.message||'未能保存画布，原画布未改动。').replace(/^Error invoking remote method.*?Error: /,'')}
  finally{db?.close();running=save.disabled=false}
 }
 async function refresh(){
  const list=await ask('list')
  section.replaceChildren()
  if(!list.length)section.textContent='还没有保存过版本'
  for(const item of list){
   const btn=document.createElement('button')
   btn.textContent=item.title+' · '+new Date(item.time).toLocaleString()+' · 恢复副本'
   section.append(btn)
   btn.onclick=e=>{if(!e.isTrusted||running)return
    if(!confirm('将此版本恢复为新画布并切换。请先保存当前编辑和对话草稿。'))return
    task(async({db,data,raw,present})=>{
     const copy=await ask('read',{id:item.id})
     if(copy.missing&&!confirm('有 '+copy.missing+' 项媒体未能带入。仍要新建副本吗？')){status.textContent='已取消恢复';return}
     if(copy.images.length&&!present('image_files'))throw Error('请先在当前画布添加一张图片，初始化图库。')
     validate()
     const names=new Map(copy.images.map(it=>[it.key,'image:'+crypto.randomUUID()]))
     const project=JSON.parse(JSON.stringify(copy.project),(k,v)=>k==='storageKey'&&typeof v==='string'?(names.get(v)||''):v)
     project.id=crypto.randomUUID();project.updatedAt=new Date().toISOString();project.title=(project.title||'画布')+' · 恢复副本'
     data.state.projects.unshift(project)
     const tx=db.transaction(['app_state',...(copy.images.length?['image_files']:[])],'readwrite')
     const done=new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(Error('原画布已更新，未替换任何内容。请稍后恢复。'))})
     const store=tx.objectStore('app_state'),r=store.get(key)
     r.onsuccess=()=>{
      if(r.result!==raw||currentId()!==current||busy())return tx.abort()
      for(const img of copy.images)tx.objectStore('image_files').add(new Blob([img.buffer],{type:img.type}),names.get(img.key))
      store.put(JSON.stringify(data),key)
     }
     await done
     end();location.assign('/canvas/'+project.id)
    })
   }
  }
 }
 save.onclick=e=>{
  if(!e.isTrusted)return
  task(async({project,get})=>{
   const keys=new Set()
   let missing=0,total=0
   JSON.stringify(project,(k,v)=>{
    if(k==='storageKey'&&typeof v==='string'&&v)keys.add(v)
    if(typeof v==='string'&&/^data:(image|video|audio)\//.test(v))missing++
    return v
   })
   const images=[]
   for(const k of keys){
    const image=await get('image_files',k)
    if(!(image instanceof Blob)||!image.type.startsWith('image/')||image.size>40*1048576||images.length>=200||total+image.size>160*1048576){missing++;continue}
    images.push({key:k,type:image.type,buffer:await image.arrayBuffer()});total+=image.size
   }
   validate()
   const result=await ask('save',{project,images,missing})
   status.textContent='已新增版本，含 '+result.count+' 张图片。'+(result.missing?'有 '+result.missing+' 项媒体未包含，请单独保留。':'')
   await refresh()
  })
 }
 refresh().catch(()=>{status.textContent='未能读取历史版本，原件未改动。'})
}
