'use strict'
// Local selection only. No search term or unselected result is sent to a provider.
function insertReference(input,c){
 const m=modal('引用本机资料','<div class="refbox"><input type="search" id="match" aria-label="搜索本机资料" placeholder="搜索名称、标签、客户、正文或对话"><div class="cats" id="refTypes"></div><div id="res" class="basiclist"></div><p class="model-tip">只把所选内容添加到草稿。可以编辑或移除，发送时才会交给所选 AI。</p></div>',645)
 const list=$('#res',m),q=$('#match',m),d=composeData(c),active=db,t=beeI18n.t
 const projectId=c?c.projectId:d.homePid
 const groups=['全部',...(projectId?['本项目']:[]),'对话','项目','素材','灵感','知识','案例']
 let cat='全部',pending=false,limit=80
 const allowed=t=>!t.local&&!t.error&&t.text
 const history=x=>x.messages.filter(allowed)
 const ids=(first,others)=>[...new Set([first,...(Array.isArray(others)?others:[])].filter(Boolean))]
 const pool=[
  ...chatUpdated().filter(x=>x.id!==c?.id&&x.messages.some(allowed)).map(x=>({title:x.title,cats:['对话'],pids:[x.projectId],chat:x,icon:'chat'})),
  ...db.projects.filter(p=>!p.removed&&!p.archived).map(p=>({title:projectLabel(p),cats:['项目'],pids:[p.id],body:quoteProject(p.id),icon:'folder'})),
  ...db.assets.filter(a=>!a.removed).map(a=>({asset:a,title:a.name,alias:a.sourceName,cats:ids(a.category,a.categories),pids:ids(a.projectId,a.projectIds),
   body:[a.tags?.join?.(' '),a.note,a.url].filter(Boolean).join('\n'),client:a.client,file:a.key,ext:a.ext,
   text:String(a.excerpt||'').trim(),partial:a.partial,hasPreview:!!a.thumb,icon:a.key?'file':'book'}))
 ]
 const here=r=>r.pids.includes(projectId)
 if(projectId)pool.sort((a,b)=>Number(here(b))-Number(here(a)))
 const excerpt=r=>r.chat?history(r.chat).slice(-12).map(t=>(t.role==='user'?'本人':'助理')+'　'+t.text).join('\n'):r.file?r.text:String(r.body||r.text||'')
 const context=r=>[...r.cats,...r.cats.map(t),...r.pids.map(id=>projectLabel(project(id))),r.client,r.ext,r.body,r.text,
  r.chat&&history(r.chat).map(t=>t.text).join(' ')].filter(Boolean).join(' ')
 function row(r,i){
  const hit=r.asset&&window.library?.findHit?.(r.asset,q.value)
  const action=r.chat?'最近 12 条非本机消息':r.file?'添加为附件':'引用文字'
  const details=[...r.cats.map(t),...r.pids.map(id=>project(id)?.name),r.file&&!r.text?t(r.hasPreview?'有预览':'仅索引'):null,t(action)].filter(Boolean).join(' · ')
  const textButton=hit?'<button type="button" class="btn" data-ref-text data-ref-hit data-i="'+i+'">引用命中段</button>':r.file&&r.text?'<button type="button" class="btn" data-ref-text data-i="'+i+'">'+t(r.partial?'引用节选':'引用正文')+'</button>':''
  return '<div class="ref-item"><button type="button" class="pick" data-i="'+i+'">'+ic(r.icon,16)+'<span translate="no" class="grow cut" title="'+esc(r.title)+'">'+esc(r.title)+'<span class="tiny">'+esc(details)+'</span>'+(hit?library.showHit(hit):'')+'</span>'+ic('plus',15)+'</button>'+textButton+'</div>'
 }
 function refresh(more=false){
  if(!more){limit=80;list.scrollTop=0}
  const rank=window.assetSearch.matcher(q.value),search=!!q.value.trim()
  const filtered=[]
  for(const r of pool){
   if(cat!=='全部'&&!(cat==='本项目'?here(r):r.cats.includes(cat)))continue
   let score=search?rank(r.title,'',r.alias):0
   if(score<0)score=rank(r.title,context(r),r.alias)
   if(score>=0)filtered.push({r,score})
  }
  if(search)filtered.sort((a,b)=>a.score-b.score)
  $('#refTypes',m).innerHTML=groups.map(v=>'<button type="button" data-refcat="'+v+'" aria-pressed="'+(v===cat)+'">'+esc(t(v))+'</button>').join('')
  list.innerHTML=filtered.slice(0,limit).map(({r},i)=>row(r,i)).join('')||'<p class="empty">未找到已收录的内容，可用回形针添加本机文件。</p>'
  if(filtered.length>limit)list.insertAdjacentHTML('beforeend','<button type="button" class="btn" data-ref-more>显示更多</button>')
  list.onclick=async e=>{
   if(pending)return
   if(e.target.closest('[data-ref-more]')){limit+=80;refresh(true);return}
   const b=e.target.closest('[data-i]');if(!b||b.disabled)return
   const r=filtered[Number(b.dataset.i)]?.r
   if(!r||!input.isConnected||db!==active)return
   if(r.file&&!b.hasAttribute('data-ref-text')){
    if(d.attachments?.length>=10)return toast('一次最多 10 份附件。')
    b.disabled=pending=true
    try{
     const result=await native.lib('chat-attachment',{key:r.file})
     if(db!==active||!m.isConnected||!$('#modal').open||!input.isConnected)return
     if(result?.error||!Array.isArray(result)||!result.length)return toast(result?.error||'请检查磁盘连接。')
     d.attachments??=[]
     if(d.attachments.length+result.length>10)return toast('一次最多 10 份附件。')
     d.attachments.push(...result.map(a=>({...a,libraryKey:r.file})))
     if(!save()){d.attachments.splice(-result.length);return}
     closeBox();render();$('#query')?.focus()
     if(result.some(a=>a.localOnly))toast(t('已添加到草稿，AI 只能看到文件名。'))
    }catch(err){if(m.isConnected)toast(err?.message||'请检查磁盘连接。')}
    finally{b.disabled=pending=false}
    return
   }
   const payload=excerpt(r)
   if(!payload.trim())return toast('没有可以引用的正文。')
   const hit=b.hasAttribute('data-ref-hit')&&r.asset&&library.findHit(r.asset,q.value)
   if(b.hasAttribute('data-ref-hit')&&!hit)return toast('正文已变更，请重新检索。')
   try{appendLocalReference(input,r.title,payload,hit?library.citeHit(r.asset,hit):'',true)}
   catch(e){toast(e.message)}
  }
 }
 $('#refTypes',m).onclick=e=>{const b=e.target.closest('[data-refcat]');if(b){cat=b.dataset.refcat;refresh()}}
 q.oninput=()=>refresh();refresh();q.focus()
}

// Keep the full note by default. If it cannot fit, select a labelled part
// explicitly. Never silently drop the tail of a brief or split a surrogate pair.
function appendLocalReference(input,title,text,hit='',close=false){
 const dbAtClick=db,before=input.value,base=before?before+'\n\n':''
 const payload=String(text||'').replace(/【以上为参考资料】/g,'［以上为参考资料］')
 const prefix='【本机参考 · '+String(title).replace(/[\r\n【】]/g,' ') 
 const wrap=(body,range='')=>prefix+range+'】\n'+body+'\n【以上为参考资料】\n'
 const complete=base+(hit||wrap(payload))
 const limit=Math.min(28000,input.maxLength>0?input.maxLength:28000)
 function put(value,part){
  if(db!==dbAtClick||!input.isConnected||input.disabled||input.value!==before)throw Error('草稿已变化，请重新引用。')
  if(value.length>limit)throw Error('草稿空间不足，请先精简内容。')
  window.Privacy?.assert(value)
  input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}))
  if(close||part)closeBox()
  input.focus();toast(part?'已引用第 '+part+' 段，尚未发送。':'已添加到当前草稿，尚未发送。')
 }
 if(complete.length<=limit||hit)return put(complete,0)
 const step=limit-base.length-wrap('').length-48
 if(step<100)throw Error('草稿剩余不足 100 字，请精简后分段引用。')
 window.Privacy?.assert(payload)
 const parts=[]
 for(let i=0;i<payload.length;){
  let end=Math.min(i+step,payload.length)
  if(end<payload.length&&/[\ud800-\udbff]/.test(payload[end-1]))end--
  parts.push([i,end]);i=end
 }
 const el=modal('选择要引用的段落','<p class="status-note">正文共 '+payload.length+' 字，超过草稿剩余空间。可分段引用，不会自动发送。</p><div class="basiclist">'+parts.map(([i,j],k)=>'<button type="button" class="pick" data-part="'+k+'"><span class="grow cut">第 '+(k+1)+' 段 · 第 '+(i+1)+' 至 '+j+' 字<small class="cut">'+esc(payload.slice(i,Math.min(i+70,j)))+'</small></span></button>').join('')+'</div>',520)
 el.addEventListener('click',e=>{
  const b=e.target.closest('[data-part]');if(!b)return
  const k=Number(b.dataset.part),[i,j]=parts[k]
  try{put(base+wrap(payload.slice(i,j),' · 第 '+(k+1)+'/'+parts.length+' 段 · 第 '+(i+1)+'–'+j+' 字'),k+1)}
  catch(err){toast(err.message)}
 })
}
