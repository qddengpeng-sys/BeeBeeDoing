'use strict'
// model/list is read-only. Keep only user-facing fields and never return
// account, transport, error text, internal model notes, or pagination cursors.
function identifier(value){
  return typeof value==='string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,119}$/.test(value) ? value : ''
}
function summarize(items){
  const rows=new Map()
  for(const item of items){
    if(!item || item.hidden)continue
    // model is the slug accepted by CLI --model. id can be a different UI key.
    const id=identifier(item.model??item.id)
    if(!id)continue
    const label=typeof item.displayName==='string'?item.displayName.trim():''
    const name=label && label.length<=120 && !/[<>\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(label)?label:id
    const declared=Array.isArray(item.inputModalities)?['text','image','audio'].filter(s=>item.inputModalities.includes(s)):[]
    // Empty or missing metadata isn't evidence of vision support. Preserve
    // compatibility with older clients while marking it as unverified.
    const capabilityKnown=item.capabilityKnown!==false&&declared.length>0
    const inputModalities=declared.length?declared:['text','image']
    if(!rows.has(id)||item.isDefault===true)
      rows.set(id,{id,name,isDefault:item.isDefault===true,inputModalities,capabilityKnown})
  }
  const models=[...rows.values()]
  const defaults=models.filter(m=>m.isDefault)
  return {models,defaultModel:defaults.length===1?defaults[0].id:''}
}
const unavailable='未能读取 Codex 模型列表，请检查客户端连接后手动刷新。'
function list(run,{launch,codex,classify,statuses}){
  run.arm(18000)
  let seq=0,why=unavailable
  const rows=[],seen=new Set()
  const args=['app-server','--stdio','-c','mcp_servers={}','-c','model_provider="openai"',
    '-c','features.plugins=false','-c','features.hooks=false','-c','features.apps=false']
  const child=launch(run,codex,args,(line,err)=>{
    if(err){
      const s=classify(line,'codex')
      if(s!==statuses.unknown)why=s
      return
    }
    let m
    try{m=JSON.parse(line)}catch{return}
    if(!m||m.method||m.id!==seq||!seq)return
    if(m.error){
      const s=classify(String(m.error?.message||''),'codex')
      return run.finish('error',s===statuses.unknown?why:s)
    }
    if(seq===1){
      send(undefined,'initialized',{})
      return page()
    }
    const data=m.result?.data, cursor=m.result?.nextCursor
    if(!Array.isArray(data)||rows.length+data.length>1000)return run.finish('error',unavailable)
    rows.push(...data)
    if(cursor!=null&&cursor!==''){
      if(typeof cursor!=='string'||cursor.length>4096||seen.size>=20||seen.has(cursor))return run.finish('error',unavailable)
      seen.add(cursor)
      return page(cursor)
    }
    const catalog=summarize(rows)
    if(!catalog.models.length)return run.finish('error','Codex 未返回可选择的模型，请核对登录状态。')
    run.details=catalog
    run.finish('done','已读取 Codex 模型。')
  },()=>run.finish('error',why))
  function send(id,method,params){child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n')}
  function page(cursor){send(++seq,'model/list',{limit:100,includeHidden:false,modelProvider:'openai',cursor})}
  send(++seq,'initialize',{clientInfo:{name:'beedesk',title:'BeeDesk',version:require('./package.json').version},capabilities:{}})
}
module.exports={identifier,summarize,list,unavailable}
