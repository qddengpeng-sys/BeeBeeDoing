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
