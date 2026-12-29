'use strict'
// Same signed-in ChatGPT provider as image generation. One provider per process.
// No endpoint, auth material, user settings, fallback provider or repeat sends.
function subscription(){
 const id='beedesk_chat_'+require('node:crypto').randomUUID().replaceAll('-','')
 return {id,options:['model_provider="'+id+'"',
  'model_providers.'+id+'={name="OpenAI",wire_api="responses",requires_openai_auth=true,supports_websockets=false,stream_max_retries=0,request_max_retries=0,stream_idle_timeout_ms=270000}']}
}
// Never display or retain provider messages, exception details, ids or full URLs.
const messages={
 auth:'Codex 登录状态需要核对。请在原客户端检查账号，再回工作台验证连接。',
 limit:'Codex 暂时限制了请求频率，请稍后再试。未自动重发。',
 model:'当前订阅未能使用所选模型，请核对模型列表。未切换模型或渠道。',
 context:'Codex 提示上下文过长。请缩短历史引用或减少本次资料。',
 policy:'Codex 未接受本次请求，请核对请求内容。未自动重发。',
 invalid:'Codex 未接受本轮参数，请核对模型和输入格式。未自动重发。',
 timeout:'等待 Codex 回复超时，本轮结果未确认。请先核对已有回复和用量，未自动重发。',
 connection:'与 Codex 的回复连接中断，结果未确认。请先核对已有回复和用量，未自动重发。',
 service:'Codex 服务暂时不可用，结果未确认。请先核对已有回复和用量，未自动重发。',
 cancelled:'Codex 已中断本轮处理，未自动重发。',
 unknown:'Codex 未能完成本轮，也没有提供可识别的原因。请先核对已有回复和用量，未自动重发。'
}
function fault(error,classify,statuses){
 const raw=error?.codexErrorInfo??error?.codex_error_info??error?.type??error?.code
 const key=typeof raw==='object'&&raw?Object.keys(raw)[0]:raw
 const detail=typeof raw==='object'&&raw?raw[key]:undefined
 const status=Number(detail?.httpStatusCode??detail?.http_status_code??error?.httpStatusCode??error?.http_status_code??error?.statusCode??error?.status??key)
 const words=(String(key??'')+' '+(typeof error==='string'?error:String(error?.message??''))).slice(0,4096)
 const known=(cause,text=messages[cause],hard=true)=>({cause,text,hard})
 if(/usageLimitExceeded|sessionBudgetExceeded|insufficient.quota|quota|credits? (?:exhausted|insufficient)|usage[ _]limit|额度|余额|积分不足/i.test(words))return known('quota',statuses.quota)
 if(status===401||/unauthorized|unauthenticated|invalid.authentication|token.expired|\b401\b|未登录/i.test(words))return known('auth')
 if(status===429||/rate.?limit|too many requests|\b429\b|限流/i.test(words))return known('limit',messages.limit,false)
 if(status===413||/context.?window.?exceeded|context.length.exceeded|too many input tokens|maximum context length|上下文过长/i.test(words))return known('context')
 if(/model.?not.?found|unsupported.?model|model.?unavailable|invalid.?model|model.?access.?denied/i.test(words))return known('model')
 if(status===403||/inferenceHookDenied|misalignmentPolicyViolation|policy.violation|access.denied|forbidden|\b403\b/i.test(words))return known('policy')
 if(status===400||/badRequest|invalidRequest|invalidParams|invalid request|\b400\b/i.test(words))return known('invalid')
 if(/turnInterrupted|turnAborted|request.cancelled/i.test(words))return known('cancelled')
 if([408,504,522,524].includes(status)||/timeout|timed out|time.limit|超时|\b(?:408|504|522|524)\b/i.test(words))return known('timeout',messages.timeout,false)
 if(status>=500&&status<600||/serverOverloaded|internalServerError|bad gateway|service.unavailable|\b50[023]\b/i.test(words))return known('service',messages.service,false)
 if(/connection|disconnected|stream(?:ing)?.?(?:closed|failed|response|connect)|network|broken pipe|ECONN|ENOTFOUND|网络中断|连接断开/i.test(words))return known('connection',messages.connection,false)
 const desc=classify(words,'codex')
 if(desc&&desc!==statuses.unknown)return known(desc===statuses.codex?'auth':desc===statuses.quota?'quota':'model',desc,false)
 return known('unknown',messages.unknown,false)
}
function waiting(p){
 // Explicit finality takes precedence over legacy aliases. Strings aren't flags.
 return (p.willRetry??p.will_retry??p.error?.willRetry??p.error?.will_retry)===true
}
function answer(turn){
 if(!Array.isArray(turn?.items))return ''
 const messages=turn.items.filter(v=>v?.type==='agentMessage'&&
  (v.phase==null||v.phase==='final_answer'||v.phase==='finalAnswer')&&typeof v.text==='string'&&v.text.trim())
 return (messages.findLast(v=>v.phase!=null)||messages.at(-1))?.text||''
}
module.exports={subscription,fault,waiting,answer}
