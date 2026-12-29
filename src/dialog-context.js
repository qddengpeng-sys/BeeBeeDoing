'use strict'
// One decision for the disclosure, authorized prompt, history seed and transport.
// The original conversation and project preferences never change here.
;((factory)=>{
 const api=Object.freeze(factory())
 if(typeof module==='object'&&module.exports)module.exports=api
 else globalThis.dialogContext=api
})(()=>{
 const prefix='请用当前消息的语言直接回答这一条简短对话，不执行其他任务。\n【本次要求】\n'
 const greeting=/^(?:你好(?:呀|啊|哇|哦|吗|嗎)?|您好(?:呀|啊|吗|嗎)?|哈[啰喽囉]|嗨|嘿|早(?:安|上好)?|上午好|中午好|下午好|晚上好|晚安|好久不见|好久不見|你?在(?:吗|嗎|嘛|不在)|在的?不|hi|hey|hello(?: there)?|good (?:morning|afternoon|evening)|how are you|are you there|こんにちは|こんばんは|おはよう(?:ございます)?|hola|olá|привет|здравствуйте|👋(?:🏻|🏼|🏽|🏾|🏿)?)$/iu
 const check=/^(?:测试(?:一下)?(?:对话|聊天|连接|回复)|对话测试|聊天测试|(?:现在|你|我们|还|能|可以|正常|收到|看见|看到|听到|我的|这条|我|信息|消息|说话|回复|聊天|对话|回答|了吗|吗|嘛|呢|么|吧|了){1,12})$/
 function simple(raw){
  if(typeof raw!=='string'||raw.length>100)return false
  const s=raw.normalize('NFKC').toLowerCase().trim().replace(/[ \t]+/g,' ').replace(/[!?。，,.~…、\s]+$/u,'')
  if(!s||s.includes('\n'))return false
  const parts=s.split(/[!?,。~…、]+/).map(v=>v.trim()).filter(Boolean)
  return parts.length>0&&parts.length<=3&&parts.every(v=>greeting.test(v)||(
    /(?:对话|聊天|说话|消息|信息|回复|回答|测试连接|测试一下连接)/.test(v)&&check.test(v)&&
    /(?:测试|吗|呢|嘛|么|收到|能否|能不能)/.test(v)))
 }
 const follow=/^(?:请|帮我|直接|麻烦你|现在|那就|好[的吧]?[，, ]*)*(?:(?:继续|接着|重试|再试|重新执行|重做|接上|接续)(?:上次|上轮|之前|刚才|做|工作|处理|制作|生成|执行|完成|这个|前面|任务|一下|吧|下去|往下|未完成|[。！!，, ]|$)|(?:为什么|怎么|为何)?(?:上次|上轮|刚才|之前|上一条|前面).{0,30}(?:失败|中断|错误|没完成|未完成|任务|问题)|(?:please )?(?:continue|retry|resume)\b)/i
 const unavailable=m=>!m||m.removed||m.local||m.localOnly
 const failed=m=>!!m?.error||['error','stopped','cancelled','failed'].includes(m?.kind)
 function history(messages,raw=''){
  const list=[]
  // A failed reply used to disappear alone, leaving its user request looking
  // like unfinished work. Filter the pair before applying the history limit.
  const resume=follow.test(raw.trim().slice(0,160))
  let last=-1
  if(resume){
   for(let i=messages.length-1;i>0;i--){
    const a=messages[i],q=messages[i-1]
    if(unavailable(a)||unavailable(q))continue
    if(a.role!=='assistant'||q.role!=='user')continue
    if(simple(q.text)&&!q.attachments?.length)continue
    if(failed(a)&&!a.generate&&q.topic===a.topic)last=i-1
    break
   }
  }
  for(let i=0;i<messages.length;i++){
   const m=messages[i],after=messages[i+1]
   if(unavailable(m)||failed(m)||!m.text)continue
   if(m.role==='user'&&after?.role==='assistant'&&(failed(after)||unavailable(after))){
    if(i===last)list.push({...m,text:'上次未完成的问题（仅供本轮明确追问或续做时参考）\n'+m.text})
    continue
   }
   list.push(m)
  }
  return list
 }
 function scope(c,raw,attachments,project,file=false){
  const plainReply=!file&&!attachments?.length&&simple(raw)
  // The image shown by the composer is also the authorization boundary.
  // A troubleshooting reply (possibly with a screenshot) must never become
  // the new creative brief. Use only the matching user-authored request.
  const page=globalThis.htmlReference
  if(file&&(!c||c.provider==='workbuddy')&&page?.attached(raw,attachments)&&(page.design(raw)||page.multi?.(raw,attachments.length))){
   // Each explicitly supplied mockup is a fresh source. Carry earlier copy or
   // requirements only on an explicit follow-up, never the last failed tool run.
   const carry=/(?:上[一轮次]|之前|刚才|沿用|前面|以上|前文|上文|上述|接着|继续|earlier|previous|above|continue)/i.test(raw)
   const messages=carry&&c?.history!==false?history(c?.messages||[]):[]
   return {plainReply:false,project:!!project,messages,designPage:true,multiPage:!!page.multi?.(raw,attachments.length)}
  }
  if(file&&attachments?.length===1&&attachments[0]?.image&&page?.request(raw)){
   const previous=page.resume(c,raw)
   if(previous&&previous.image.id===attachments[0].id){
    const messages=previous.brief&&previous.brief!==raw?[{role:'user',text:previous.brief,provider:c.provider}]:[]
    return {plainReply:false,project:!!project,messages,posterResume:true}
   }
  }
  const messages=plainReply||c?.history===false?[]:history(c?.messages||[],raw)
  return {plainReply,project:!plainReply&&!!project,messages}
 }
 function prompt(raw){return prefix+raw}
 function isolated(x){
  return !x.file&&!x.generate&&!x.project&&!x.history?.length&&!x.attachmentIds?.length&&!x.expectRef&&
   typeof x.prompt==='string'&&x.prompt.startsWith(prefix)&&simple(x.prompt.slice(prefix.length))
 }
 return {simple,scope,history,prompt,isolated}
})
