'use strict';
(()=>{
 // Restrict changes to explicit, standalone completion statements. Questions,
 // quotations and instructions to draft a message remain an ordinary AI turn.
 const completed=/^(?:这(?:一)?(?:项工作|份作品|个任务|次设计|次交付|个设计)|当前(?:任务|作品)|该任务|本次(?:任务|工作|设计|交付)|任务|作品)?\s*已(?:经)?完成(?:了)?(?:[，,。 ]*(?:请|帮我)?(?:收录|收入|归入|加入|保存|存放|放)(?:到|进|入)?案例库)?[。！!]*$/
 const fileCase=/^(?:请|帮我)?(?:把|将)?(?:本次|当前|这次|这个)?(?:成品|成果|作品|交付物|交付文件)?(?:收录|收入|归入|加入|保存|存放|放)(?:到|进|入)?案例库[。！!]*$/
 const finalized=/^(?:(?:本次|这次|当前|这个|这份)?(?:任务|作品|项目|设计|成品|方案|稿件))?(?:已(?:经)?)(定稿|交付)(?:了)?(?:[，,。 ]*(?:请|帮我)?(?:收录|加入|归档|归入|保存|存入)(?:到|进|入)?案例库)?[。！!]*$/
 const archive=/^(?:请|帮我)?(?:把|将)?(?:这次|当前|本次)?(?:定稿|终稿|交付成果|交付文件)(?:归档|收录|加入|保存|存入)(?:到|进|入)?案例库[。！!]*$/
 const finalName=/(?:终稿|定稿|最终版|交付版|印刷版|\bfinal\b)/i
 const phase=(s)=>/已(?:经)?定稿|终稿|定稿/.test(s)?'已定稿':/已(?:经)?交付/.test(s)?'已交付':completed.test(s)?'已完成':''
 const targets='知识库|素材库|资源库|灵感库|案例库|本机资料|本地资料|本机素材|素材|资料|案例|笔记'
 const command='(?:搜索|检索|搜一搜|搜|找一找|查找|找|查一下|列出|看看)(?:一下|下|一批|几张|几份|我)?'
 const prefix='^(?:(?:请(?:你)?|帮我|给我|麻烦你?|在|从|我的|本地|本机|电脑(?:里|上)?|本地的)\\s*)*'
 const rules=[
  [new RegExp(prefix+command+'(?:我的|本机的?|本地的?|我电脑上(?:的)?)?\\s*('+targets+')(?:里|中|内)?[的：: ]*(.{0,94})$'),1,2],
  [new RegExp(prefix+'('+targets+')(?:里|中|内)?(?:帮我)?'+command+'[：: ]*(.{0,94})$'),1,2],
  [new RegExp(prefix+command+'(?:我的|本机的?|本地的?|我电脑上(?:的)?)?\\s*(.{1,90}?)(?:的)?('+targets+')$'),2,1],
  [new RegExp(prefix+'('+targets+')[：:]\\s*(.{1,94})$'),1,2]
 ]
 function parse(raw){
  const s=raw.trim().replace(/[！!。？?]+$/,'')
  if(!s||s.length>128||/[\n，,；;。]/.test(s)||/(?:怎么|为什么|如何|能不能|是否|并且|并(?:设计|制作|做|写|绘|改)|然后|帮我做|做一|生成|写一|帮我写|请设计|再设计|推荐|总结|解释|翻译|分析|回复)/.test(s))return
  for(const [pattern,idx,val] of rules){
   const m=s.match(pattern)
   if(!m)continue
   const cat=m[idx].includes('素材')?'素材':m[idx].includes('案例')?'案例':m[idx]==='笔记'||m[idx]==='知识库'?'知识':m[idx]==='灵感库'?'灵感':''
   const query=m[val].trim().replace(/^(?:与|和)(?=.+(?:相关|有关))\s*/,'').replace(/^(?:关于|有关的|名为|名称为|关键词为|包含|几份|几张|一些|一批)\s*/,'').replace(/(?:相关的?|有关的?|吧|一下)\s*$/,'').replace(/[《》「」“”"]/g,'').trim()
   return {cat,query}
  }
 }
 function fieldsOf(query){
  const fields=[]
  const rest=query.replace(/(?:^|\s+)(客户名?|行业|案例属性|项目名?|属性|内容|标签|状态)(?:是|为|[：: ])+\s*([^\s]+)/g,(_,key,value)=>{
   fields.push([key,window.assetSearch.norm(value)])
   return ' '
  }).trim()
  function matches(a){
   return fields.every(([key,value])=>{
    const p=project(a.projectId)
    const tag=/标签|内容/.test(key)
    const vals=key.startsWith('客户')?[a.client||p?.client]:key.startsWith('项目')?[p?.name]:key==='行业'?[a.industry]:tag?[...(a.tags||[]),...(key==='内容'?[a.name,a.note]:[])]:[a.attribute]
    return vals.some(v=>window.assetSearch.norm(v).includes(value))
   })
  }
  return {rest,matches,active:!!fields.length}
 }
 function search(req){
  const {cat,query:original}=req
  const fields=cat==='案例'?fieldsOf(req.query):null
  if(fields?.active)req={...req,query:fields.rest}
  const fallback=req.query.replace(/(红色|黄色|蓝色|绿色|白色|黑色|粉色|棕色|灰色|橙色|紫色|金色|青色|包装|海报|背景|贴图|矢量|图片|样机|画册|排版|品牌|标志|标识|网站|礼盒|图标|设计|地图|字体|照片|教程|合同|提案|科技|地产|餐饮|教育|食品|医疗|汽车|[.](?:ai|psd|png|jpg))/gi,' $1 ').replace(/(\s+的\s+|\s+)/g,' ').trim()
  const q=window.assetSearch.norm(req.query),q2=window.assetSearch.norm(fallback.replace(/(横版|竖版|方形|已定稿|终稿|已交付|源文件|报价表|动效|视频|交付版)/g,' $1 '))
  const rank=window.assetSearch.matcher(q),second=q2!==q?window.assetSearch.matcher(q2):null
  const candidates=[]
  for(const a of db.assets){
   if(a.removed||cat&&a.category!==cat&&!a.categories?.includes(cat))continue
   if(fields?.active&&!fields.matches(a))continue
   const context=library.searchText(a)
   let score=rank(a.name,context,a.sourceName)
   if(score<0&&second){
    score=second(a.name,context,a.sourceName)
    if(score>=0)score+=5
   }
   if(score>=0)candidates.push({a,score})
  }
  candidates.sort((l,r)=>l.score-r.score||(r.a.mtime||r.a.updated||0)-(l.a.mtime||l.a.updated||0))
  return {items:candidates.map(r=>r.a),query:fields?.active?original:candidates.some(r=>r.score>=5)?q2:q}
 }
 const industries=[['餐饮','餐饮|餐馆|火锅|饭店|咖啡|茶饮'],['食品','烘焙|食品|糕点|生鲜|茶叶|水果'],['科技','互联网|科技|智能|人工智能|机器人|软件|AIFDE'],['医疗','药品|医药|医疗|医院|护理|健康'],['美妆','美妆|护肤|化妆品|美容'],['地产','房产|地产|楼盘'],['教育','培训|学校|教育|学院'],['文旅','旅游|文旅|乐园|景区'],['工业','制造|机械|设备|工厂|重工'],['汽车','汽车|车企|汽配'],['家居','家居|家具|家装|建材']]
 const content=[['网站','网页|官网|网站|落地页|\\.html?\\b'],['提案','提案|汇报|演示|\\.(pptx?|key)\\b'],['文档','文档|报告|\\.(docx?|pdf)\\b'],['画册','画册|手册'],['包装','包装|礼盒'],['海报','海报|招贴'],['标志','商标|logo|标志|标识'],['品牌','品牌|视觉识别'],['工具','工具|脚本|小程序|开发'],['运营','运营|社交媒体']]
 const matches=(groups,s)=>groups.filter(([,r])=>new RegExp(r,'i').test(s)).map(([t])=>t)
 const dedup=items=>[...new Set(items.filter(Boolean))]
 const filesOf=a=>a?.caseFiles||[]
 const imagesOf=a=>a?.caseImages||[]
 function cover(a){
  const im=imagesOf(a).find(i=>!i.excluded)
  const chosen=filesOf(a).find(f=>!f.excluded&&/\.(png|jpe?g|webp|psd|ai|pdf|docx|pptx|key|tif|bmp|avif)$/i.test(f.rel))
  if(im||chosen)return {im,chosen}
  return {}
 }
 async function thumbnail(a){
  const {im,chosen}=cover(a)
  if(im?.id){
   const source=db.chats.find(c=>c.id===a.caseChat)
   const m=source?.messages?.find(x=>x.images?.some(y=>y.id===im.id))
   const url=m?.images.find(y=>y.id===im.id)?.thumb
   if(url)return url
  }
  if(chosen)return (await Deliveries.run('thumb',{chat:a.caseChat,rel:chosen.rel})).image
  return ''
 }
 async function gather(c,raw,now){
  const active=db
  const outcomes=c.messages.filter(m=>m.role==='assistant'&&!m.error&&!m.local).reverse()
  const last=outcomes.find(m=>m.deliveries?.length||m.images?.some(i=>i?.id))
  const refs=(last?.deliveries||[]).map(f=>f.rel).filter(Boolean)
  const result=await Deliveries.run('caseFiles',{chat:c.id,refs:last?refs:undefined})
  function current(){
   if(active!==db||c.removed||!db.chats.includes(c))throw Error('对话已切换，请在原工作区重新操作。')
  }
  current()
  const images=[],seen=new Set()
  for(const im of last?.images||[]){
   if(!im?.id||seen.has(im.id))continue
   seen.add(im.id)
   images.push({id:im.id,name:im.name||'生成图',ext:im.ext||'png',size:im.size||0})
  }
  const checked=(result.files||[]).filter(f=>{
   if(/(?:^|\/)(?:assets-[^/]+\/reference-\d+\.|网页源码-[a-z0-9-]+\.txt$)/i.test(f.rel))return false
   if(!last)return true
   const original=last.deliveries?.find(x=>x.rel===f.rel)
   return original&&(!Number.isFinite(original.mtime)||original.mtime===f.mtime)&&(!Number.isFinite(original.size)||original.size===f.size)
  })
  let skipped=result.skipped||0
  if(last)skipped+=Math.max(0,refs.length-result.files.length-skipped)
  // Legacy conversations without turn metadata use the newest final file.
  const files=!last&&checked.some(f=>Number.isFinite(f.mtime))?[checked.find(f=>finalName.test(f.name))||checked[0]]:checked
  const revision=last?.run||String(last?.time||'')||files[0]?.mtime&&String(files[0].mtime)||'legacy'
  const existing=db.assets.find(a=>a.kind==='case'&&a.caseChat===c.id&&a.caseRevision===revision)
  const task=db.tasks.find(t=>!t.removed&&t.id===c.taskId)
  const p=project(c.projectId)||project(task?.projectId)
  if(!existing&&!images.length&&!files.length){
   return {text:skipped?'没有可归集的成品。'+skipped+' 份文件未通过本机隐私检查，未加入案例库。':'这段对话暂时没有可归集的图片或交付文件。生成成品后再说「已完成」，也可以在案例库手动关联作品。',ref:{library:true}}
  }
  const backup=existing&&{...existing}
  const title=task?.title||p?.name||c.title||files[0]?.name||images[0]?.name
  const words=[title,p?.name,p?.client,c.title,c.expertName,...files.map(f=>f.name),...images.map(i=>i.name)].filter(Boolean).join(' ')
  const kinds=matches(content,words)
  const industry=matches(industries,words)[0]||''
  const a={id:uid(),category:'案例',kind:'case',name:title,created:now,client:p?.client||'',projectId:p?.id||'',members:[],note:'',industry,attribute:'已完成',caseRevision:revision,...existing}
  const primary=files.filter(f=>/\.(html?|pptx?|key|docx?|xlsx?|pdf|psd|ai|pages|png|jpe?g|webp|mov|mp4|zip)$/i.test(f.rel)).sort((a,b)=>Number(finalName.test(b.name))-Number(finalName.test(a.name))||b.mtime-a.mtime)
  const arranged=[...new Set([...primary,...files])]
  let notes=[]
  if(!existing){
   const freeze=arranged.filter(f=>Number.isFinite(f.mtime)&&Number.isSafeInteger(f.size))
   let locked
   if(freeze.length){
    locked=await Deliveries.run('caseSnapshot',{chat:c.id,files:freeze.map(({rel,size,mtime})=>({rel,size,mtime}))})
    current()
   }
   const map=new Map((locked?.snapshots||[]).map(f=>[f.source,f.rel]))
   notes=locked?.notes||[]
   a.caseFiles=arranged.map(f=>({rel:map.get(f.rel)||f.rel,name:f.name,size:f.size,ext:f.ext,mtime:f.mtime,...(map.has(f.rel)?{sourceRel:f.rel}:{})}))
   a.caseImages=images
  }
  a.updated=now;a.caseChat=c.id
  const status=phase(raw)
  if(status)a.attribute=status
  const formats=files.map(f=>f.ext?.toLowerCase())
  const extras=[status,files.some(f=>finalName.test(f.name))&&'终稿',formats.some(v=>['psd','ai','indd','fig','sketch'].includes(v))&&'源文件',formats.some(v=>['mp4','mov','webm'].includes(v))&&'视频',formats.some(v=>['xls','xlsx','csv'].includes(v))&&'表格',/报价/.test(words)&&'报价表',/动效|动画/.test(words)&&'动效']
  a.tags=dedup([a.attribute,...(existing?.tags||[]).filter(t=>!['已完成','已定稿','已交付'].includes(t)),a.client,p?.name,a.industry,...extras,...kinds,...(images.length?['生成图']:[]),...files.map(i=>i.ext?.toUpperCase())]).slice(0,30)
  window.Privacy?.assertData(a)
  if(existing)Object.assign(existing,a)
  else db.assets.unshift(a)
  const locked=filesOf(a).filter(f=>f.sourceRel).length,loose=filesOf(a).length-locked
  return {text:[(existing?'已更新案例「':'已收录案例「')+a.name+'」 · '+a.attribute+'。',locked&&'已保存 '+locked+' 份文件的独立副本。',loose&&loose+' 份文件仅链接原件，请另存备份。',imagesOf(a).length&&'关联 '+imagesOf(a).length+' 张生成图。',skipped&&'另有 '+skipped+' 项已变化或未通过检查。',...notes,'可在案例详情勾选定稿。'].filter(Boolean).join(''),ref:{files:[a.id],caseQuery:{cat:'案例',query:''}},prior:existing?backup:null}

 }
 async function handle(c,s,raw){
  const req=parse(s),done=completed.test(s)||fileCase.test(s)||finalized.test(s)||archive.test(s)
  if(!req&&!done)return false
  window.Privacy?.assert(raw)
  const now=Date.now()
  let outcome
  if(done){
   if(typeof toast==='function')toast('正在本机核对成品并整理案例…')
   outcome=await gather(c,raw,now)
  }
  else{
   const {items,query}=search(req)
   const scope=req.cat?req.cat+'库':'资源库'
   const count=Math.min(items.length,9)
   outcome={text:items.length?'在本机已收录的'+scope+'中找到 '+items.length+' 项'+(items.length>count?'，先显示最相关的 '+count+' 项。':'。'):'已收录的'+scope+'里没有找到匹配项。可以更换关键词，或把尚未索引的文件夹收录到资源库。',ref:{files:items.slice(0,count).map(a=>a.id),caseQuery:{cat:req.cat,query}}}
  }
  const prior=outcome.prior;delete outcome.prior
  const previous={title:c.title,updated:c.updated,draft:c.draft}
  if(!c.messages.length)c.title=raw.slice(0,34)
  c.messages.push({role:'user',text:raw,time:now,local:true},{role:'assistant',...outcome,time:now+1,local:true})
  c.updated=now
  if((c.draft||'').trim()===raw)c.draft=''
  if(save()){
   // A large project can take a while to check. Avoid stealing focus when
   // the user has switched conversations or started editing another draft.
   if(typeof page==='undefined'||page==='chat'&&focusId===c.id)go('chat',c.id)
  }
  else{
   c.messages.splice(-2);Object.assign(c,previous)
   if(prior){const old=db.assets.find(a=>a.id===prior.id);if(old)Object.assign(old,prior)}
   else if(done&&outcome.ref.files)db.assets=db.assets.filter(a=>a.id!==outcome.ref.files[0])
   toast('没有保存成功，请检查资料空间。')
  }
  return true
 }
 function cards(m){
  if(!m.local||!m.ref?.caseQuery)return ''
  const rows=(m.ref.files||[]).map(id=>db.assets.find(a=>a.id===id)).filter(Boolean)
  const {cat,query}=m.ref.caseQuery
  return '<section class="cb-result">'+rows.map(a=>{
   const tags=dedup([a.ext,a.client,a.industry,...(a.tags||[]),project(a.projectId)?.name,a.category]).slice(0,5)
   const cover=library.thumbnailHTML(a,true)
   const hit=library.findHit?.(a,query)
   const attach=a.kind==='file'&&a.key?'附件':a.kind==='note'&&a.note?'正文':''
   return '<article class="cb-item"><button type="button" class="cb-link" data-place="library" data-id="'+esc(a.id)+'">'+cover+'<span class="cb-meta"><strong class="cut">'+esc(a.name)+'</strong><span class="cut">'+esc(tags.join(' · '))+'</span>'+(hit?library.showHit(hit):'')+'</span></button><div class="cb-choices">'+(hit?'<button type="button" class="btn" data-cb-attach="'+esc(a.id)+'" data-cb-hit="'+esc(query)+'">引用命中段</button>':'')+(attach?'<button type="button" class="btn" data-cb-attach="'+esc(a.id)+'">'+ic('plus',13)+'引用'+attach+'</button>':'')+'</div></article>'
  }).join('')+'<button type="button" class="minor" data-cb-cat="'+esc(cat)+'" data-cb-query="'+esc(query)+'">打开'+esc(cat||'资源')+'库'+ic('chevron-right',14)+'</button></section>'
 }
 function bind(frame,c){
  if(!frame.querySelector('.cb-result'))return ()=>{}
  const observer=new IntersectionObserver(entries=>{
   for(const x of entries)if(x.isIntersecting){observer.unobserve(x.target);library.loadThumb(x.target).catch(()=>{})}
  })
  frame.querySelectorAll('.cb-result [data-lb-thumb],.cb-result [data-case-thumb]').forEach(el=>observer.observe(el))
  async function click(event){
   const btn=event.target.closest('[data-cb-attach],[data-cb-cat]')
   if(!btn||btn.disabled)return
   event.stopPropagation()
   if(btn.dataset.cbCat!==undefined)return library.find(btn.dataset.cbCat,btn.dataset.cbQuery)
   const a=db.assets.find(x=>x.id===btn.dataset.cbAttach)
   const input=frame.querySelector('#query')
   if(!a||!input||input.disabled)return
   btn.disabled=true
   try{
    if(a.kind==='note'||btn.hasAttribute('data-cb-hit')){
     const hit=btn.hasAttribute('data-cb-hit')&&library.findHit(a,btn.dataset.cbHit)
     if(btn.hasAttribute('data-cb-hit')&&!hit)throw Error('正文已变更，请重新检索。')
     return appendLocalReference(input,a.name,a.note,hit?library.citeHit(a,hit):'')
    }else{
     const active=db
     const copied=await native.lib('chat-attachment',{key:a.key})
     if(!frame.isConnected||db!==active||input.disabled)return
     if(!Array.isArray(copied)||!copied.length)throw Error(copied?.error||'文件不可用，请检查原件。')
     c.attachments??=[]
     if(c.attachments.length+copied.length>10)throw Error('一次最多添加 10 份附件。')
     c.attachments.push(...copied.map(m=>({...m,libraryKey:a.key})))
     if(!save()){c.attachments.splice(-copied.length);return}
     render();document.querySelector('#query')?.focus()
    }
    toast('已添加到当前草稿，尚未发送。')
   }catch(e){toast(e.message)}
   finally{btn.disabled=false}
  }
  frame.addEventListener('click',click,true)
  return ()=>{observer.disconnect();frame.removeEventListener('click',click,true)}
 }
 function details(a){
  const files=filesOf(a),pics=imagesOf(a)
  const output=(kind,f,i)=>'<div class="row"><input aria-label="纳入定稿 · '+esc(f.name)+'" type="checkbox" data-cb-final="'+kind+'-'+i+'" '+(f.excluded?'':'checked')+'><button type="button" class="cb-out grow" data-cb-'+kind+'="'+i+'" title="'+esc(f.sourceRel||f.rel||f.name)+'">'+ic(kind==='file'?'file':'image',16)+'<span class="cut">'+esc(f.sourceRel||f.rel||f.name)+'</span>'+(kind==='file'?'<small>'+(f.sourceRel?'副本':'原件')+'</small>':'')+ic('chevron-right',13)+'</button></div>'
  const markup=files.map((f,i)=>output('file',f,i)).join('')+pics.map((f,i)=>output('picture',f,i)).join('')
  return '<div class="lb-sub"><label class="field">客户<input name="client" maxlength="120" value="'+esc(a.client||'')+'"></label><label class="field">行业<input name="industry" maxlength="80" placeholder="如食品、科技" value="'+esc(a.industry||'')+'"></label></div><label class="field">案例属性<input name="attribute" maxlength="120" placeholder="如已交付、内部样稿" value="'+esc(a.attribute||'')+'"></label>'+
   (markup?'<div class="cb-group"><div class="row"><strong>关联成品 · '+(files.length+pics.length)+'</strong><span class="spacer"></span><button type="button" class="minor" data-place="chat" data-id="'+esc(a.caseChat)+'">原对话'+ic('external',14)+'</button></div><div class="cb-outs">'+markup+'</div><div class="tiny">勾选项为定稿，取消勾选只作备选，均不删除。请先保存编辑再打开。</div></div>':'')
 }
 function bindCase(form,a){
  form.querySelector('.cb-outs')?.addEventListener('click',async ev=>{
   const btn=ev.target.closest('.cb-out')
   if(!btn)return
   const c=db.chats.find(x=>x.id===a.caseChat&&!x.removed)
   const image=imagesOf(a)[+btn.dataset.cbPicture],file=filesOf(a)[+btn.dataset.cbFile]
   try{
    if(c){
     go('chat',c.id)
     await viewer.showCase(c.id,file?.rel,image)
    }else if(file)await Deliveries.run('show',{chat:a.caseChat,rel:file.rel})
    else if(image)await api('files',{action:'locate',id:image.id})
   }catch(e){toast(e.message)}
  })
 }
 function selected(form,a){
  for(const [key,items] of [['file',filesOf(a)],['picture',imagesOf(a)]]){
   for(const [i,f] of items.entries()){
    const box=form.querySelector('[data-cb-final="'+key+'-'+i+'"]')
    if(box)f.excluded=!box.checked
   }
  }
  a.tags=dedup([a.attribute,...a.tags.filter(t=>!['已完成','已交付','已定稿'].includes(t))]).slice(0,30)
 }
 window.Casebook=Object.freeze({fieldsOf,selected,parse,handle,search,cards,bind,thumbnail,details,bindCase})
})()
