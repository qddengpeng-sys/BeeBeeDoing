;((make)=>{
 const api=Object.freeze(make())
 if(typeof module==='object'&&module.exports)module.exports=api
 else globalThis.htmlReference=api
})(()=>{
 'use strict'
 // Only a direct conversion of the just-produced picture. Explanations,
 // quoted requests, alternate sources and unrelated HTML tasks are not consent.
 const direct=/^(?:请|麻烦|直接|帮我|为我|给我|再|重新|继续|现在)*(?:把|将|用|根据|按照|按|基于)?(?:(?:这|此|上|刚才|刚刚|刚生成|上面|上一轮|刚才生成|刚刚生成)(?:的)?(?:一)?(?:张|个|幅|版)?(?:海报|图片|图像|图|设计稿|效果图|画面)?|它)?(?:为我|帮我|给我|直接|重新|再)*(?:做成|制作成|转换成|转成|转换为|转为|还原成|做一个|生成一个|制作一个|做|生成|制作)(?:一个|一份|一版|可运行的|带动画的)?(?:html5?(?:页面|网页|文件)?|网页|网站|h5页面)(?:吧|即可)?$/i
 const source=/(?:这|此|上|刚才|刚刚|刚生成|它)/
 // Follow-up questions need both an explicit HTML action and a link to a
 // previous brief. Never promote a generic capability check to a file job.
 const format='(?:html5?(?:页面|网页|文件|形式|格式|版本|版)?|网页|h5页面)'
 const action='(?:做成|做|制作成|制作|转换成|转成|还原成|生成|输出|完成|交付)'
 const intro='(?:(?:测试一下|试一下|再试一下|试试看)[,。]?)?(?:那就|现在|请|麻烦|你能|能不能|可不可以|你可以|帮我|给我|再|直接|继续|接着|重新|再试一次)*'
 const last='(?:按(?:照)?|根据|照着|沿用|依照)(?:我|我们)?(?:刚才|刚刚|上面|之前|上次|前面|上一轮|原来|原先)(?:的)?(?:要求|需求|指示|方案|设定|说明|说的|思路|设计)?'
 const target='(?:(?:把|将)?(?:上|那|这|刚才的|之前的)(?:一)?(?:张|个|幅|版)?(?:海报|图片|图|设计稿)(?:的)?)'
 const follow=new RegExp('^'+intro+'(?:'+last+'[,。]?(?:继续|再|重新|帮我|直接)?(?:'+target+')?|(?:继续|接着|重新|重试|再试)(?:上次|刚才|之前)?(?:的)?)(?:'+action+')?(?:一下|一份|一个)?(?:'+target+')?'+format+'(?:了吗|可以吗|试试|一下|吗|了|吧|呀)?[?!。]*$','i')
 const explicit=new RegExp('^(?:请|麻烦|帮我|为我|给我|再|重新|继续|直接|现在)*(?:'+action+target+'|'+target+action+')'+format+'(?:吧|即可)?[!。]*$','i')
 const compact=value=>typeof value==='string'&&value.length<=512?value.normalize('NFKC').replace(/\s/g,''):''
 const continuation=value=>follow.test(compact(value))
 const specific=value=>explicit.test(compact(value))
 function request(value){
  if(continuation(value)||specific(value))return true
  if(typeof value!=='string'||value.length>512)return false
  const s=value.normalize('NFKC').replace(/\s/g,'').replace(/[。!]+$/,'')
  if(/(?:不|别|忽略|除外|无需|禁止|只要|只用|仅|纯文字|原图|背景图|附件|重新上传|换图|其他|另一|不同|第[一二三\d]|多张|几张|两张|这些|全部|代码示例|说明|教程|方法|方案|吗|如何|怎么|能否|[?「」“”"'<>]|https?:|www\.)/i.test(s))return false
  const [main,...notes]=s.split(/[,。;！!]/)
  if(notes.some(t=>/图|海报|素材|参考|链接|文件|文案|附件|上传|发送|转发|外发|网页|html|运行|命令|打包|部署|测试|安装|查看目录|读取|下载/i.test(t)))return false
  return direct.test(main)&&(source.test(main)||/(?:做成|制作成|转换成|转成|转换为|转为|还原成)/.test(main))
 }
 // A design brief may include layout and interaction notes. This broader
 // grammar is for images present in this turn ONLY. Never use it to pick or
 // resume a past image, or to turn a project edit into a single page.
 const project=/整站|全站|路由|跨页|项目|工程化|前后端|后端|数据库|部署|上线|安装依赖|分开(?:保存|写)|拆(?:成|分)|已有交付|另存新版本|现有(?:的)?(?:网站|网页|页面|代码)|修改|修复|修正|纠错|调试|重构|更新(?:网站|页面|网页|代码)|\b(?:full[- ]?stack|backend|database|deploy|project|existing|patch|fix|edit|update|refactor|react|typescript|vue|vite|angular|next\.?js|svelte|npm)\b/i
 const multiple=/多(?:个|张|套)?(?:页|网页|界面|文件)|(?:[二两三四五六七八九十]|(?<![a-z0-9])[2-9]|\d{2,})(?:个|张)?(?:网页|界面|页)|分别(?:做|生成|制作|还原)|子页|页(?:和|及|、|与|\+).{0,8}页|\b(?:multi[- ]?(?:page|file)|pages|files)\b/i
 const analysis=/[?]|^(?:如果|假如|例如|比如|请问|假设|测试一下|能不能|能否|是否|你能|可否)|(?:吗|么|呢)[。!]*$|怎么|如何|为什么|什么原因|报错|未授权|失败|解释|排查|诊断|评估|建议|分析|教程|示例代码|提示词|翻译|讨论|可行性|看看|评价|还原(?:程度|效果|得怎么样)|(?:只|仅).{0,8}(?:思路|文字|方案|规划|建议|步骤|代码片段)|\b(?:why|how|whether|explain|tutorial|analy[sz]e|diagnose|debug|error|advice|prompt|translate|review)\b/i
 const negative=/(?:先不|暂不|不要|不需要|不能|禁止|不用|无须|无需|不必|不想|别|不准|不)(?:再|用|去|帮我|给我|实际|直接|继续|开始|你|现在|真的|先| ){0,5}(?:作|做|生成|创建|输出|写|还原|复刻|转换|制作|交付|按图|按照|按设计稿|按截图|参考|根据|实现|动手|执行|提供|导出|开发|搭建|把|将)|\b(?:do not|don['’]t|never|not yet)\b/i
 const webpage=/(?:html5?(?![a-z])|网页|网站|落地页|首页|主页|页面|单页|移动页|界面|H5|(?:移动端|手机端|桌面端|网站|Web)\s*UI\b|web\s*页|\b(?:web\s*page|website|landing page|home\s*page|mobile page|single[- ]page)\b)/i
 const make=/(?:制作|作出|做|写|搭建|还原|复刻|重建|转换|转成|转为|变成|实现|输出|交付|导出|生成|创建|开发|切图|编码|仿制|仿写|复现|搭出|转\s*(?:html|网页|网站|H5)|\b(?:recreate|replicate|reproduce|convert|rebuild|build|turn|implement|code|make|create|generate)\b)/i
 const layout=/(?:设计稿|效果图|原型|截图|截屏|附图|长图|稿子|页面图|界面图|按图|图稿|高保真|还原|复刻|复现|交互|响应式|移动端|手机端|落地页|单页|首页|主页|静态网?页|\bUI\b|mockup|wireframe|screenshot|design|responsive|landing page|pixel[- ]perfect)/i
 function design(raw,site=false){
  if(typeof raw!=='string'||!raw||raw.length>28000)return false
  const s=raw.normalize('NFKC').trim().replace(/\s+/g,' ')
  if(!s||/^["'“‘「>]|【本机参考|参考以下回复中的设计要求|[<>\x60]|https?:\/\/|www\./i.test(s))return false
  // Exclusions about implementation details (no backend / no full-page
  // screenshot) are compatible with a request for an editable local page.
  const ask=s.replace(/(?:不要|不用|不需要|无需|不必)(?:使用|做|开发|搭建|接入|加)?(?:后端|数据库|部署|上线|外部链接|外链|框架)|(?:不要|别)(?:直接)?(?:把|将)(?:一整张|整张|整个|原始)?(?:设计稿|截图|图片|图)(?:直接)?(?:当|用作|作为|贴|铺|放)|\b(?:do not|don['’]t) use (?:the )?(?:full |entire )?(?:screenshot|image) as\b/gi,'')
  if(project.test(ask)||multiple.test(ask)!==site||analysis.test(ask)||negative.test(ask))return false
  if(/(?:做|制作|生成|画|写|输出|创建|还原成).{0,20}(?:一张.{0,8}(?:设计稿|图)|UI设计稿|网页设计稿|页面设计图|网页效果图|Figma|海报|插图|PPT|文档)(?:[!,。; ]|$)/i.test(s))return false
  // A poster still uses the original asset-preserving path.
  if(/海报|招贴|\bposter\b/i.test(s)&&!/设计稿|网页截图|UI稿/i.test(s))return false
  if(!make.test(s)||!webpage.test(s)&&!(site&&multiple.test(s)))return false
  return layout.test(s)||/(?:根据|按照|参考|参照|基于|照着|按|用|把|将).{0,16}(?:图|稿|附件)|(?:这张图|图片|附件).{0,10}转|\b(?:image|picture|photo)\b/i.test(s)
 }
 function multi(raw,count){
  return Number.isInteger(count)&&count>=1&&count<=6&&design(raw,true)
 }
 function directPage(raw,count){
  if(!Number.isInteger(count)||count<1||count>6)return false
  return design(raw)||count===1&&request(raw)&&!project.test(raw)&&!multiple.test(raw)&&!negative.test(raw)&&(!analysis.test(raw)||continuation(raw))
 }
 function attached(raw,items){
  return Array.isArray(items)&&(directPage(raw,items.length)||multi(raw,items.length))&&items.every(a=>a?.image===true&&!a.videoFrame&&!a.chars)
 }
 function adjacent(c,raw){
  if(!c||c.removed||c.history===false||c.omitRef||c.attachments?.length||
    (c.provider&&!['codex','workbuddy'].includes(c.provider))||!Array.isArray(c.messages)||!request(raw))return null
  const list=c.messages,topic=list.at(-1)?.topic
  // A failed conversion may be retried. Never jump over a different request,
  // an explicit attachment, a failed generation or a successful text turn.
  for(let i=list.length-1;i>=Math.max(0,list.length-16);i-=2){
   const m=list[i]
   if(m?.role!=='assistant'||m.local||m.localOnly||m.removed||m.topic!==topic||m.omitRef)return null
   if(m.error||m.kind==='error'||m.kind==='stopped'){
    const q=list[i-1]
    if(m.generate||m.images?.length||m.deliveries?.length||q?.role!=='user'||q.error||q.local||q.localOnly||q.removed||
      q.topic!==topic||q.omitRef||q.generate||q.attachments?.length||q.refs?.length||!request(q.text))return null
    continue
   }
   if(!Array.isArray(m.images)||m.images.length!==1)return null
   const img=m.images[0]
   if(!img||typeof img.id!=='string'||!/^[\w-]{1,128}$/.test(img.id)||img.image===false||img.localOnly||img.error||img.removed)return null
   return img
  }
  return null
 }
 const imageOK=v=>!!v&&typeof v.id==='string'&&/^[\w-]{1,128}$/.test(v.id)&&v.image===true&&!v.removed&&!v.error&&!v.localOnly&&!v.videoFrame
 const unavailable=m=>!m||m.removed||m.local||m.localOnly||m.omitRef||m.fromCanvas||m.refs?.length
 const failed=m=>!!m.error||['error','failed','cancelled','stopped'].includes(m.kind)
 const diagnostic=s=>/^(?:什么原因|怎么回事|为什么|怎么又?不行了?|为什么(?:又|还是)?(?:不行|失败了?|报错了?)|这是什么原因|怎么解决|哪里出错了)[?。!]*$/.test(compact(s))
 function resume(c,raw){
  if(!c||c.removed||c.history===false||c.omitRef||!['workbuddy','codex'].includes(c.provider)||
    !Array.isArray(c.messages)||!request(raw))return null
  const exactOnly=!continuation(raw)&&!specific(raw)
  const simple=(typeof module==='object'&&module.exports?require('./dialog-context.js'):globalThis.dialogContext)?.simple
  const list=c.messages,topic=list.at(-1)?.topic
  const limit=Math.max(0,list.length-([48,96].includes(c.historyCount)?c.historyCount:16))
  let brief='',image=null,found=false,matched=!exactOnly
  // Only walk an unbroken run of failed conversions, check-ins and their
  // diagnostics. Screenshots attached to an error question are never inputs.
  for(let i=list.length-1;i>=limit;i-=2){
   const a=list[i],q=list[i-1]
   if(unavailable(a)||a.topic!==topic||a.role!=='assistant'||a.deliveries?.length)return null
   if(a.images?.length){
    if(!matched||failed(a)||a.images.length!==1||!imageOK(a.images[0])||!found&&!specific(raw))return null
    if(image&&image.id!==a.images[0].id)return null
    return {image:a.images[0],brief}
   }
   if(i-1<limit||unavailable(q)||q.topic!==topic||q.role!=='user'||q.error||q.generate||a.generate||
      q.provider&&q.provider!==c.provider||a.provider&&a.provider!==c.provider)return null
   const refs=q.attachments||[]
   if(!Array.isArray(refs))return null
   if(!refs.length&&simple?.(q.text))continue
   if(diagnostic(q.text)&&refs.length<=1&&(!refs.length||imageOK(refs[0])))continue
   if(!failed(a)||!request(q.text)||refs.length>1)return null
   found=true
   if(compact(q.text)===compact(raw))matched=true
   if(refs.length){
    if(!imageOK(refs[0])||image&&image.id!==refs[0].id)return null
    image=refs[0]
   }
   if(!continuation(q.text)&&(!brief||specific(brief)&&!specific(q.text)))brief=q.text
   if(brief&&image&&!specific(brief))return matched?{image,brief}:null
  }
  return matched&&image&&brief?{image,brief}:null
 }
 function pick(c,raw){
  if(c?.attachments?.length)return null
  if(continuation(raw)||specific(raw))return resume(c,raw)?.image||null
  return adjacent(c,raw)||resume(c,raw)?.image||null
 }
 return {pick,request,resume,continuation,specific,design,multi,direct:directPage,attached}
})
