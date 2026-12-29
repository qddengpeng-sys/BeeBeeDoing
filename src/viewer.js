'use strict';
(()=>{
 const call=(action,rest={})=>api('files',{action,...rest})
 const me=c=>c||db.prefs
 const busy=new WeakSet()
 const waiting=new WeakMap(),soundSources=new WeakMap(),videoSources=new WeakMap()
 function transfer(from,to){
  if(waiting.has(from)){waiting.set(to,waiting.get(from));waiting.delete(from)}
 }
 const fail=e=>toast(String(e?.message||e).replace(/^Error invoking remote method.*?Error: /,''))
 const execute=async fn=>{try{return await fn()}catch(e){fail(e)}}
 const mini=(name,title,attr)=>'<button type="button" class="iconbtn" '+attr+' aria-label="'+esc(title)+'" title="'+esc(title)+'">'+ic(name,16)+'</button>'
 const human=b=>b>=1048576?(b/1048576).toFixed(1)+' MB':Math.max(1,Math.round(b/1024))+' KB'
 const kind=m=>esc((m.ext||m.name?.split('.').pop()||'文件').toUpperCase().slice(0,8))
 const img=s=>typeof s==='string'&&/^data:image\/(?:png|jpeg|webp|gif);base64,[a-zA-Z\d+/]+=*$/.test(s)
 // A drop or a model response may be a legacy data URL. Only a verified local
 // attachment ID ever crosses into the resource library.
 const storeButton=i=>'<button type="button" class="btn v-store" data-v-library data-i="'+i+'">'+ic('layers',14)+'<span>'+esc(beeI18n.t('存入资源库'))+'</span></button>'
 async function collect(m,c,btn){
  if(!m||btn.disabled||!btn.isConnected)return
  btn.disabled=true
  const active=db,pid=(c?c.projectId:db.prefs.homePid)||''
  try{
   let id=m.id
   if(!id){
    const url=typeof m==='string'?m:m.dataUrl
    if(!img(url))throw Error('未找到附件副本，请重新选择原文件。')
    const result=await call('store',{items:[{name:m.name||'生成图.png',dataUrl:url}]})
    id=result?.[0]?.id
   }
   if(db!==active||!btn.isConnected)return
   if(!id)throw Error('未找到附件副本，请重新选择原文件。')
   if(!save())return
   await window.library.fromAttachment(id,pid,m.libraryKey)
  }finally{btn.disabled=false}
 }
 const actions=(i,store=false)=>'<div class="v-send"><button class="btn" data-v-send="canvas" data-i="'+i+'">'+ic('grid',14)+'无限画布</button><button class="btn" data-v-send="vector" data-i="'+i+'">'+ic('image',14)+'哔哔矢量</button>'+(store?storeButton(i):'')+'</div>'
 let current
 function chip(m,i,del=false){
  const type=kind(m)
  const tone=/^(PDF|PPTX?|KEY)$/.test(type)?'warm':/^(XLSX?|CSV|NUMBERS)$/.test(type)?'green':/^(HTM[L]?|JSX?|TSX?|CSS|JSON|PY)$/.test(type)?'code':'doc'
  const hint=m.scope||m.error||(m.image?'图片':m.chars?'正文 '+Math.min(m.chars,24000)+' 字'+(m.chars>24000?'节选':''):kind(m))
  return '<div class="v-chip'+(m.error?' v-warn':'')+'"><button type="button" data-v-index="'+i+'" title="'+esc(m.name+' · '+hint)+'">'+
   (img(m.thumb)?'<img src="'+esc(m.thumb)+'" alt="">':'<b class="v-ext" data-tone="'+tone+'">'+type+'</b>')+'<span><strong class="cut">'+esc(m.name)+'</strong><small class="cut">'+(hint!==type?type+' · ':'')+esc(hint)+' · '+human(m.size||0)+'</small></span></button>'+
   (m.id||img(m.dataUrl)?storeButton(i):'')+(del?mini('x','移除附件','data-v-remove="'+i+'"'):'')+'</div>'
 }
 function media(m,i,gen){
  if(!m)return ''
  const data=typeof m==='string'?m:m.dataUrl
  if(!img(data)&&!m.id)return ''
  const show=gen||m.image&&!m.preview
  if(!show)return chip(m,i)
  const src=img(data)?data:img(m.thumb)?m.thumb:''
  const tools=m.id?'<div class="v-send"><button type="button" class="btn" data-v-use data-i="'+i+'">引用此图</button>'+(gen?'<button type="button" class="btn" data-v-download data-i="'+i+'">'+ic('download',14)+'下载</button><button type="button" class="btn" data-v-versions data-i="'+i+'">对比与定稿</button>':'')+'</div>':''
  return '<div class="v-asset"'+(gen&&m.id?' data-v-generated="'+esc(m.id)+'"':'')+'><button data-v-index="'+i+'" class="v-shot" title="预览图片">'+(src?'<img src="'+esc(src)+'" loading="lazy" alt="'+esc(m.name||'生成图')+'">':ic('image'))+'</button>'+actions(i,true)+tools+'</div>'
 }
 const medias=m=>[...(m.attachments||[]),...(m.images||[])]
 function message(m){
  const items=medias(m)
  return !items.length?'':'<div class="v-media" data-media-time="'+esc(m.time)+'" data-media-id="'+esc(m.run||'')+'">'+items.map((x,i)=>media(x,i,i>=(m.attachments||[]).length)).join('')+'</div>'
 }
 async function send(m,target,btn){
  if(!m||btn.disabled)return
  btn.disabled=true
  try{
   const url=typeof m==='string'?m:m.dataUrl
   const res=img(url)?await api('studio',{target,name:m.name||'生成图.png',dataUrl:url}):await call('send',{id:m.id,target})
   if(res?.ok)toast(target==='vector'?'图片已送入哔哔矢量':'图片已送入无限画布')
   else toast(res?.error||'未能打开设计工具')
  }finally{btn.disabled=false}
 }
 function bodyHtml(d,meta){
  const visual=img(d.image)
  const cues=d.text&&(/\.(srt|vtt)$/i.test(d.name)||/^音轨分析.*\.txt$/i.test(d.name))
  return '<div class="v-doc"><div class="v-caption"><b class="grow">'+esc(d.name)+'</b>'+(meta?.id?mini('download','另存附件','data-v-save')+mini('folder','打开附件所在文件夹','data-v-locate'):'')+'</div>'+
   (meta?'<div class="v-doc-actions">'+storeButton(0)+(meta.libraryKey?'<button type="button" class="btn" data-v-original>'+ic('folder',14)+'定位原件</button>':'')+'</div>':'')+
   (d.scope?'<p class="light">'+esc([d.reason,d.scope].filter(Boolean).join(' · '))+(d.localOnly?'。可从右上角另存原件或打开所在文件夹。':'')+'</p>':'')+
   (d.error?'<p class="err">'+esc(d.error)+'</p>':'')+
   (d.svg?'<img class="v-image" src="'+esc(d.svg)+'" alt="'+esc(d.name)+'">':'')+
   (visual?'<img class="v-image" src="'+esc(d.image)+'" alt="'+esc(d.name)+'">'+actions(0):'')+
   (cues?'<label class="field">本机检索<input type="search" maxlength="120" data-v-cues placeholder="查关键词、时间或近静音"></label><small class="tiny" role="status" data-v-count></small>':'')+
   (d.text?'<pre class="v-raw">'+esc(d.text)+'</pre>':'')+'</div>'
 }
 async function preview(m){
  const url=typeof m==='string'?m:m.dataUrl
  return img(url)?{image:url,name:m.name||'生成图.png'}:call('preview',{id:m.id})
 }
 function bindDoc(node,m,c){
  const filter=node.querySelector('[data-v-cues]')
  if(filter){
   const pre=node.querySelector('.v-raw'),original=pre.textContent,info=node.querySelector('[data-v-count]')
   filter.oninput=()=>{
    const rows=videoFrames.findCues(original,filter.value)
    pre.textContent=filter.value.trim()?rows.join('\n'):original
    info.textContent=filter.value.trim()?'匹配 '+rows.length+' 行 · 清空搜索可查看全部':''
    pre.scrollTop=0
   }
  }
  const store=node.querySelector('[data-v-library]')
  if(store)store.onclick=()=>execute(()=>collect(m,c,store))
  const original=node.querySelector('[data-v-original]')
  if(original)original.onclick=()=>execute(async()=>{
   const r=await native.lib('show',{key:m.libraryKey})
   if(r?.error)toast(r.error)
  })
  node.querySelectorAll('[data-v-send]').forEach(btn=>btn.onclick=()=>execute(()=>send(m,btn.dataset.vSend,btn)))
  const locate=node.querySelector('[data-v-locate]')
  if(locate)locate.onclick=()=>execute(()=>call('locate',{id:m.id}))
  const keep=node.querySelector('[data-v-save]')
  if(keep)keep.onclick=()=>execute(async()=>{if(await call('saveCopy',{id:m.id}))toast('副本已另存')})
 }
 async function showLocal(m,c){
  const d=await preview(m)
  const box=modal('附件预览',bodyHtml(d,m),710)
  bindDoc(box,m,c)
 }
 function bind(el,c){
  const root=el.matches('.compose')?el:el.querySelector('.compose')
  const field=el.querySelector('#query'),pick=el.querySelector('#attachBtn'),list=el.querySelector('.attachmentsList')
  if(!root||!field||!list||!pick)return
  const state=me(c),disabled=field.disabled
  state.attachments??=[]
  const held=()=>busy.has(state)
  const room=f=>videoFrames.capacity(state.attachments,f,!!state.drawOnce)
  // Keep the File object only while its draft frames remain available in this window.
  async function makeFrames(file,available,options={},valid=()=>true){
   const active=db
   let plan
   const items=await videoFrames.sample(file,available,{...options,onInfo:info=>{plan=info}})
   if(db!==active||!valid())return
   const copy=await call('videoFrames',{items,mode:plan.mode})
   if(db!==active||!valid())return
   if(copy?.length!==items.length)throw Error('视频抽帧失败，请重新选择。')
   const source={file,plan}
   for(const m of copy)videoSources.set(m,source)
   return copy
  }
  function chooseRange(source){
   if(!source||held()||disabled)return
   const {file,plan}=source,active=db,previous=state.attachments.slice()
   const keep=m=>videoSources.get(m)!==source
   const max=videoFrames.capacity(previous.filter(keep),file,!!state.drawOnce)
   if(!max)return toast('请先移除部分图片以腾出附件位置。')
   const box=modal('选取视频片段','<form><p class="status-note">'+esc(file.name)+' · 全长 '+videoFrames.clock(plan.duration)+'</p>'+
    '<div class="row"><label class="field grow">开始时间<input name="startAt" maxlength="16" value="'+videoFrames.clock(plan.start)+'" required></label>'+
    '<label class="field grow">结束时间<input name="stopAt" maxlength="16" value="'+videoFrames.clock(plan.end)+'" required></label></div>'+
    '<p class="tiny">可以输入秒数或分:秒，例如 35 或 01:20.5。</p>'+
    '<div class="row"><label class="field grow">方式<select name="sampling"><option value="scene">场景 · 每段选代表画面</option><option value="uniform">等距 · 每段取中间画面</option></select></label>'+
    '<label class="field">数量<select name="frames">'+Array.from({length:max},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+' 帧</option>').join('')+'</select></label></div>'+
    '<p class="status-note">仅替换草稿中这段视频的画面。已添加的音轨分析和字幕会保留，原片不上传。</p>'+
    '<div class="foot"><button type="button" class="btn" data-all>选择全片</button><span class="spacer"></span><button class="btn" type="button" data-cancel>取消</button><button class="btn primary" type="submit">更新画面</button></div></form>',500)
   const form=box.querySelector('form'),f=form.elements,submit=form.querySelector('[type=submit]')
   const same=()=>db===active&&field.isConnected&&box.isConnected&&box.closest('dialog')?.open&&
    previous.length===state.attachments.length&&previous.every((m,i)=>m===state.attachments[i])
   f.sampling.value=plan.mode;f.frames.value=String(Math.min(max,plan.count))
   form.querySelector('[data-all]').onclick=()=>{f.startAt.value='0';f.stopAt.value=videoFrames.clock(plan.duration)}
   form.querySelector('[data-cancel]').onclick=closeBox
   form.onsubmit=e=>{
    e.preventDefault()
    if(held()||!same())return
    execute(async()=>{
     const options=videoFrames.range(plan.duration,max,{start:f.startAt.value,end:f.stopAt.value,count:Number(f.frames.value),mode:f.sampling.value})
     busy.add(state);submit.disabled=true;submit.textContent='正在抽帧…';draw()
     try{
      const items=await makeFrames(file,max,options,same)
      if(!items||!same())return
      const next=previous.filter(keep)
      next.splice(previous.findIndex(m=>!keep(m)),0,...items)
      state.attachments=next
      if(!save()){state.attachments=previous;return}
      closeBox()
      toast('已更新 '+items.length+' 张画面')
     }finally{
      busy.delete(state);submit.disabled=false;submit.textContent='更新画面';draw()
     }
    })
   }
  }
  async function soundCopy(file,transcribe,selection){
   const active=db
   const summary=await videoFrames.sound(file,transcribe,selection)
   if(db!==active)throw Error('已切换工作区，未加入音轨分析。')
   Privacy.assert(summary.text)
   const name=summary.transcript?'音轨分析与本机转写.txt':'音轨分析（未转写）.txt'
   const items=await call('store',{items:[{name,buffer:new TextEncoder().encode(summary.text).buffer}]})
   if(transcribe&&!summary.transcript)toast('此设备未完成离线转写。可另附 SRT 或 VTT 字幕。')
   return items
  }
  function draw(){
   if(!el.isConnected)return
   const seen=new Set(),tools=[]
   if(!disabled&&!held())state.attachments.forEach((m,i)=>{
    const src=videoSources.get(m)
    if(!src||seen.has(src))return
    seen.add(src)
    const {file,plan}=src,title=esc(file.name.slice(0,32))
    tools.push('<div class="v-hint"><button type="button" class="minor" data-v-range="'+i+'">选取时段 · '+title+' · '+(plan.mode==='uniform'?'等距':'场景')+' '+videoFrames.clock(plan.start)+'–'+videoFrames.clock(plan.end)+'</button>'+
     (!state.attachments.includes(src.analysis)?'<button type="button" class="minor" data-v-sound="'+i+'" title="分析可解码的原片，限 24 MB 和 5 分钟以内。转写限所选片段 90 秒内。">分析片段声音与本机转写</button>':'')+'</div>')
   })
   list.innerHTML=tools.join('')+state.attachments.map((m,i)=>chip(m,i,true)).join('')+(held()?'<div class="v-hint">正在读取附件…</div>':'')
   const n=state.attachments.filter(m=>m.chars).length
   const partial=state.attachments.some(m=>m.chars>24000/Math.max(1,n))
   const local=state.attachments.filter(m=>m.localOnly||m.error).length
   if(state.attachments.length){
    const notes=[local?local+' 份仅在本机保存，AI 仅收到文件名。':'',state.attachments.some(m=>m.preview)?'设计稿发送预览，保留原文件。':'',n?(partial?'文字仅发送节选。':'发送可提取的正文。'):'',state.attachments.some(m=>m.image&&!m.preview)?'发送图片。':'']
    const frames=state.attachments.filter(m=>m.videoFrame).length
    if(frames)notes.push('已按时段选取 '+frames+' 张代表帧，可能略过短暂镜头。可另附 SRT / VTT 字幕。')
    if(frames||state.attachments.some(m=>soundSources.has(m)))notes.push('原片与声音不上传。')
    list.insertAdjacentHTML('beforeend','<div class="v-hint">'+notes.join('')+'</div>')
    state.attachments.forEach((m,i)=>{
     const source=soundSources.get(m)
     if(!source||held()||disabled)return
     const label=videoFrames.audio(source)?'本机转写':'分析声音与本机转写'
     list.insertAdjacentHTML('beforeend','<button class="minor" data-v-sound="'+i+'" title="仅使用本机已有的语音引擎，支持 90 秒内的片段。未安装时仅分析音量。">'+label+' · '+esc(source.name.slice(0,32))+'</button>')
    })
   }
   const q=waiting.get(state)
   if(q?.length&&!held())list.insertAdjacentHTML('beforeend','<div class="v-hint">另有 '+q.length+' 份待添加，关闭工作台后清除。每批单独发送。<button type="button" class="minor" data-v-batch '+(disabled||!room(q[0])?'disabled':'')+'>添加下一批</button><button type="button" class="minor" data-v-discard>取消排队</button></div>')
   pick.disabled=disabled||held()
   const submit=el.querySelector('#send')
   if(submit&&!disabled)submit.disabled=held()
  }
  function replaceText(value){
   if(!value||!field.isConnected)return
   field.setRangeText(value,field.selectionStart,field.selectionEnd,'end')
   field.dispatchEvent(new Event('input',{bubbles:true}))
  }
  async function add(kind,files=[],fallback=''){
   if(disabled||held())return
   busy.add(state);draw()
   try{
    let fresh=[]
    if(files.length){
     const active=db
     for(const [i,file] of files.entries()){
      if(db!==active)throw Error('已切换工作区，请重新添加附件。')
      const capacity=room(file)
      if(!capacity){waiting.set(state,[...files.slice(i),...(waiting.get(state)||[])]);break}
      if(file.size>512*1024*1024)throw Error('单份文件不能超过 512 MB。')
      const name=file.name||'粘贴图片.png'
      let copy
      if(Privacy.blockedPath(name)||Privacy.blockedPath(native.pathForFile(file)||name))throw Error('请移除包含敏感信息的文件。')
      if(videoFrames.accepts(file)){
       copy=await makeFrames(file,capacity)
       if(!copy)throw Error('已切换工作区，请重新添加视频。')
      }else if(videoFrames.audio(file)){
       copy=await soundCopy(file,false)
       soundSources.set(copy[0],file)
      }else copy=await native.addFile(file)
      if(db!==active)throw Error('已切换工作区，请重新添加附件。')
      if(!copy&&file.size>24*1024*1024)throw Error('较大的附件请点回形针选择本机文件。')
      if(!copy)copy=await call('store',{items:[{name,buffer:await file.arrayBuffer()}]})
      if(copy?.length){state.attachments.push(...copy);save();draw()}
     }
    }else{
     fresh=await call(kind,{remaining:10-state.attachments.length})
     if(!fresh?.length)return replaceText(fallback)
     if(fresh.length+state.attachments.length>10)throw Error('一次最多添加 10 份附件。')
     state.attachments.push(...fresh)
     save()
    }
    field.focus()
   }finally{busy.delete(state);draw()}
  }
  pick.title="批量添加 · 每批最多 10 份，读图至多 6 张 · 视频默认 4 帧，可选时段及 1–6 帧 · 声音分析可另选"
  pick.onclick=()=>{
   if(disabled||held())return
   const input=document.createElement('input')
   input.type='file';input.multiple=true
   input.onchange=()=>{if(input.files?.length&&field.isConnected)execute(()=>add('store',Array.from(input.files)))}
   input.click()
  }
  list.onclick=e=>{
   const btn=e.target.closest('button')
   if(!btn)return
   e.stopPropagation()
   if(btn.hasAttribute('data-v-batch')){
    if(disabled||held())return
    const files=waiting.get(state)
    if(!files?.length)return
    waiting.delete(state);execute(()=>add('store',files))
   }else if(btn.hasAttribute('data-v-discard')){
    waiting.delete(state);draw()
   }else if(btn.hasAttribute('data-v-range')){
    chooseRange(videoSources.get(state.attachments[+btn.dataset.vRange]))
   }else if(btn.hasAttribute('data-v-sound')){
    if(disabled||held())return
    const m=state.attachments[+btn.dataset.vSound],source=videoSources.get(m),file=source?.file||soundSources.get(m),active=db
    if(!file)return
    const replace=videoFrames.audio(file)
    if(!replace&&state.attachments.length>=10)return toast('请先移除一份附件。')
    execute(async()=>{
     busy.add(state);draw()
     try{
      const items=await soundCopy(file,true,source?.plan),pos=state.attachments.indexOf(m)
      if(pos<0||db!==active)return
      const prev=state.attachments.slice()
      if(replace)state.attachments.splice(pos,1,...items)
      else state.attachments.push(...items)
      if(!save()){state.attachments=prev;return}
      if(source)source.analysis=items[0]
      soundSources.delete(m)
     }finally{busy.delete(state);draw()}
    })
   }else if(btn.hasAttribute('data-v-library')){
    if(!held())execute(()=>collect(state.attachments[+btn.dataset.i],c,btn))
   }else if(btn.dataset.vRemove!==undefined){
    if(held())return
    state.attachments.splice(+btn.dataset.vRemove,1);save();draw();field.focus()
   }else if(btn.dataset.vIndex!==undefined){
    const m=state.attachments[+btn.dataset.vIndex]
    execute(()=>c&&current?.id===c.id?current.file(m):showLocal(m,c))
   }
  }
  root.addEventListener('paste',e=>{
   const clip=e.clipboardData
   if(!clip||disabled)return
   const files=[...clip.files]
   if(files.length){e.preventDefault();execute(()=>add('store',files));return}
   const raw=clip.getData('text/plain')||''
   if(e.isTrusted&&(/(?:^file:\/\/|[^\n]{1,255}\.[a-z0-9_+-]{1,32})\s*$/i.test(raw)||clip.types.includes('text/uri-list')||clip.types.includes('Files'))){
    e.preventDefault();execute(()=>add('paste',[],raw))
   }
  })
  root.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();root.classList.add('v-hover')}})
  root.addEventListener('dragleave',e=>{if(!root.contains(e.relatedTarget))root.classList.remove('v-hover')})
  root.addEventListener('drop',e=>{
   root.classList.remove('v-hover')
   const files=[...e.dataTransfer.files]
   if(files.length){e.preventDefault();execute(()=>add('store',files))}
  })
  draw()
 }
 async function attachDelivery(c,frame,{chat,rel,size,mtime}){
  const active=db
  const available=()=>db===active&&c.id===chat&&frame.isConnected&&byChat(chat)===c&&
    !c.removed&&!running(c)&&!c._submitting&&c.provider!=='snapshot'
  const source=JSON.stringify([chat,rel,mtime,size])
  const duplicate=()=>c.attachments?.some(a=>a.deliveryKey===source)
  if(!available()||busy.has(c))throw Error('请在当前对话空闲时添加文件。')
  if(duplicate()){toast('文件已在输入框中');return}
  if(!videoFrames.capacity(c.attachments||[],{name:rel,size},!!c.drawOnce))throw Error('附件已达本批上限，请先移除一份附件。')
  busy.add(c)
  try{
   const item=await call('fromDelivery',{chat,rel,size,mtime})
   if(!available()||!item?.id||duplicate())return
   if(!videoFrames.capacity(c.attachments||[],item,!!c.drawOnce))throw Error('附件已达本批上限。')
   const prev=c.attachments
   c.attachments=[...(prev||[]),{...item,deliveryKey:source}]
   if(!save()){c.attachments=prev;return}
  }finally{busy.delete(c)}
  render()
  $('#query')?.focus()
 }
 function useImage(c,m){
  if(!m?.id||!m.image||m.error||m.localOnly)throw Error('无法引用这张图片，请重新选择原件。')
  if(byChat(c.id)!==c||c.removed||c.provider==='snapshot'||c._submitting||running(c)||busy.has(c))throw Error('当前对话只读或正在处理。')
  if(c.attachments?.some(a=>a.id===m.id))throw Error('这张图已在输入框中。')
  if(!videoFrames.capacity(c.attachments||[],m,!!c.drawOnce))throw Error('本批图片已满，请先分批处理。')
  const previous={attachments:c.attachments,omitRef:c.omitRef}
  c.attachments=[...(c.attachments||[]),m];delete c.omitRef
  if(!save()){Object.assign(c,previous);return}
  if($('#modal').open)closeBox()
  render();$('#query')?.focus()
 }
 function showFinal(c,root=document){
  for(const asset of root.querySelectorAll('[data-v-generated]')){
   const pick=asset.querySelector('[data-v-versions]')
   if(pick)pick.textContent=asset.dataset.vGenerated===c.finalImage?.id?'已定稿 · 查看版本':'对比与定稿'
  }
 }
 function versions(c,selected){
  const rows=[]
  c.messages.forEach((msg,i)=>{
   if(msg.role!=='assistant')return
   const previous=c.messages[(msg.recoveredRun?c.messages.findIndex(x=>x.run===msg.recoveredRun):i)-1]
   const brief=previous?.role==='user'?previous.text||'':''
   const v=brief.match(/\b([ABC])\s*版/i)?.[1]?.toUpperCase()
   for(const item of msg.images||[]){
    if(!item.id||rows.some(x=>x.item.id===item.id))continue
    rows.push({item,brief,title:'V'+(rows.length+1)+(v?' · '+v+' 版':''),when:msg.time})
   }
  })
  if(!rows.length)throw Error('当前对话没有可对比的本机图片。')
  const recent=rows.slice(-3)
  const chosen=rows.find(r=>r.item.id===selected.id)
  if(chosen&&!recent.includes(chosen))recent[0]=chosen
  const box=modal('版本对比与定稿','<p class="status-note">可在各栏切换版本。定稿仅在当前对话标记，保留全部原图。</p><div class="v-compare"></div>',1000)
  const grid=box.querySelector('.v-compare')
  function paint(){
   grid.replaceChildren()
   for(const [slot,row] of recent.entries()){
    const card=document.createElement('section'),{item,brief,when}=row
    const final=c.finalImage?.id===item.id
    card.innerHTML='<select aria-label="版本 '+(slot+1)+'">'+rows.map((r,j)=>'<option value="'+j+'"'+(r===row?' selected':'')+'>'+r.title+(c.finalImage?.id===r.item.id?' · 已定稿':'')+'</option>').join('')+'</select>'+
     '<button class="v-compare-shot" title="放大查看"><img alt="'+esc(row.title)+'"></button>'+
     '<small>'+esc(when?pretty(when):'')+'</small><p>'+esc(brief||item.name)+'</p>'+
     '<div class="v-send"><button class="btn '+(final?'':'primary')+'" data-final>'+(final?'取消定稿':'设为定稿')+'</button><button class="btn" data-ref>引用</button><button class="btn" data-canvas>无限画布</button></div>'
    grid.append(card)
    const pic=card.querySelector('img')
    if(c.provider==='snapshot')card.querySelectorAll('[data-final],[data-ref]').forEach(button=>button.remove())
    if(img(item.thumb))pic.src=item.thumb
    preview(item).then(p=>{if(card.isConnected&&img(p.image))pic.src=p.image}).catch(()=>{pic.alt='本机图片不可用'})
    card.querySelector('.v-compare-shot').onclick=()=>{closeBox();execute(()=>current.file(item))}
    card.querySelector('select').onchange=e=>{recent[slot]=rows[+e.target.value];paint()}
    card.querySelector('[data-canvas]').onclick=e=>execute(()=>send(item,'canvas',e.currentTarget))
    if(c.provider==='snapshot')continue
    card.querySelector('[data-ref]').onclick=()=>execute(()=>useImage(c,item))
    card.querySelector('[data-final]').onclick=()=>{
     if(byChat(c.id)!==c||c.removed||!c.messages.some(m=>m.images?.some(x=>x.id===item.id)))return toast('对话已变化，请重新打开。')
     const before={updated:c.updated,finalImage:c.finalImage}
     c.updated=Date.now()
     if(final)delete c.finalImage
     else c.finalImage={id:item.id,label:row.title,at:c.updated}
     if(!save()){Object.assign(c,before);return}
     showFinal(c);paint()
    }
   }
  }
  paint()
 }
 async function status(c,index){
  const msg=c.messages[index]
  if(!msg?.run||!msg.generate||msg.role!=='assistant')return
  const run=db.runs.find(r=>r.id===msg.run&&r.chat===c.id)
  const body=modal('本机生成记录','<p>'+esc(channel(msg.provider||c.provider)+(run?' · '+run.state+imageRunLabel(run.imageStatus):' · 未找到运行记录'))+'</p><p class="status-note">仅检查本机已保存的成图，不重发请求。渠道端进度和扣费请在原渠道核对。</p><div class="v-recall" role="status">正在核对本机回执…</div>')
  const box=body.querySelector('.v-recall')
  let found
  try{found=await call('recoverImage',{chat:c.id,run:msg.run})}
  catch{box.textContent='无法读取本机成图，请核对原渠道和本机附件。';return}
  if(!body.isConnected||byChat(c.id)!==c||c.messages[index]!==msg)return
  const missing=found.filter(m=>!c.messages.some(row=>row.images?.some(x=>x.id===m.id)))
  box.textContent=!found.length?'未找到本机回执，无法据此判断远端是否已完成。':!missing.length?'图片已在当前对话中。':'找到 '+missing.length+' 张本机成图。'
  if(!missing.length)return
  const restore=document.createElement('button')
  restore.className='btn primary';restore.textContent='找回到对话'
  restore.onclick=()=>{
   if(c.removed||byChat(c.id)!==c||c.messages[index]!==msg||running(c)||c._submitting)return toast('当前对话有变化，请稍后重新检查。')
   const before={messages:c.messages,updated:c.updated}
   c.updated=Date.now()
   c.messages=[...c.messages,{role:'assistant',local:true,provider:msg.provider,time:c.updated,recoveredRun:msg.run,images:missing,text:'已从本机找回成图，保留原失败记录。'}]
   if(!save()){Object.assign(c,before);return}
   closeBox();render()
  }
  box.append(restore)
 }
 function side(root,c){
  const resume=current?.id===c.id?current.resume():null
  if(current)current.dispose()
  const frame=root.querySelector('.threadLayout')||(root.matches('.threadLayout')?root:null),pane=root.querySelector('.rightPreview'),button=root.querySelector('#openPreview')
  if(!frame||!pane)return
  let tab='',active=false,web=false,ticket=0,box,disposeState=false,opened=null
  const results=Deliveries.run
  const detachCases=window.Casebook?.bind(frame,c)
  const detach=Deliveries.connect({frame,chat:c.id,attach:item=>attachDelivery(c,frame,item),show:(...args)=>execute(()=>showResult(...args)),overview:()=>execute(()=>overview('output'))})
  const nodes=[...frame.querySelectorAll('.v-media')],slots=c.messages.filter(m=>medias(m).length)
  const messages=new Map(nodes.map((node,i)=>[node,slots[i]]))
  if(c.provider==='snapshot')frame.querySelectorAll('[data-v-use],[data-v-status]').forEach(button=>button.remove())
  showFinal(c,frame)
  const thumbLoad=new IntersectionObserver(entries=>{
   for(const x of entries)if(x.isIntersecting){
    const pic=x.target,info=mediaFor(pic)
    thumbLoad.unobserve(pic)
    if(info?.id&&info.size<=12*1024*1024)call('preview',{id:info.id}).then(d=>{if(pic.isConnected&&img(d.image))pic.src=d.image}).catch(()=>{})
   }
  })
  function mediaFor(el){
   const node=el.closest('.v-media'),idx=el.closest('[data-v-index],[data-v-send],[data-v-library],[data-v-use],[data-v-versions],[data-v-download]')
   if(!node||!idx)return
   const msg=messages.get(node)
   return msg&&medias(msg)[+(idx.dataset.vIndex??idx.dataset.i)]
  }
  root.querySelectorAll('.v-media .v-shot img').forEach(img=>thumbLoad.observe(img))
  const all=slots.flatMap(medias).reverse()
  const links=Array.from(new Set(c.messages.flatMap(m=>[...(m.text||'').matchAll(/https?:\/\/[^\s<>"“”\]\[()，。！？、）]+/g)].map(x=>x[0])))).slice(-24).reverse()
  function closeWeb(){
   if(web==='site')results('hide').catch(()=>{})
   else if(web)call('webClose').catch(()=>{})
   web=false;opened=null
  }
  function hide(){
   ++ticket;closeWeb();active=false
   frame.classList.remove('v-open');button?.classList.remove('v-sel')
   pane.replaceChildren()
  }
  function dispose(){
   if(disposeState)return
   disposeState=true
   detach();detachCases?.()
   frame.removeEventListener('click',mediaClick)
   hide();resize.disconnect();watch.disconnect();thumbLoad.disconnect()
   if(current?.id===c.id)current=null
  }
  let deviceWidth=0
  function rect(){
   const node=pane.querySelector('.v-browser')
   if(!node||document.querySelector('dialog[open]')||!active)return null
   const r=node.getBoundingClientRect()
   const width=web==='site'&&deviceWidth?Math.min(deviceWidth,r.width):r.width
   return {x:r.x+(r.width-width)/2,y:r.y,width,height:r.height,previewWidth:web==='site'?deviceWidth:0}
  }
  let updatedFrame=0
  function sync(){
   if(!web||updatedFrame)return
   updatedFrame=requestAnimationFrame(()=>{updatedFrame=0;if(web)(web==='site'?results:call)('bounds',{bounds:rect()}).catch(()=>{})})
  }
  const resize=new ResizeObserver(sync)
  resize.observe(pane)
  const watch=new MutationObserver(()=>{if(!pane.isConnected)dispose();else sync()})
  watch.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']})
  function open(next){
   closeWeb();tab=next;active=true
   frame.classList.add('v-open');button?.classList.add('v-sel')
   pane.innerHTML='<div class="v-top">'+[['list','概览'],['assets','附件'],['output','成果'],['web','网页']].map(([k,n])=>'<button class="v-tab '+(k===tab?'v-tab-on':'')+'" data-v-tab="'+k+'">'+n+'</button>').join('')+'<span class="spacer"></span>'+mini('x','收起右栏','data-v-hide')+'</div><section class="v-content"></section>'
   box=pane.querySelector('.v-content')
   pane.querySelector('[data-v-hide]').onclick=hide
   for(const b of pane.querySelectorAll('[data-v-tab]'))b.onclick=()=>execute(()=>overview(b.dataset.vTab))
   return ++ticket
  }
  async function file(m){
   const seq=open('assets')
   box.textContent='载入中…'
   const info=await preview(m)
   if(seq!==ticket)return
   box.innerHTML=bodyHtml(info,m)
   bindDoc(box,m,c)
  }
  function mountReview(toolbar,content,rel,seq){
   const controls=document.createElement('div')
   controls.className='site-review'
   const refs=c.messages.flatMap(m=>m.deliveries||[]).findLast(it=>it.rel===rel)?.designRefs||[]
   controls.innerHTML='<select aria-label="网页预览宽度">'+[[0,'适应窗口'],[1440,'桌面 · 1440'],[768,'平板 · 768'],[390,'手机 · 390']].map(([w,title])=>'<option value="'+w+'">'+title+'</option>').join('')+'</select>'+
    '<button class="minor" type="button" data-pick>选区修改</button>'+
    (refs.length?'<select aria-label="对照设计稿"><option value="">对照原稿</option>'+refs.map((r,i)=>'<option value="'+esc(r)+'">设计稿 '+(i+1)+'</option>').join('')+'</select><input type="range" value="50" min="0" max="100" step="5" hidden aria-label="原稿透明度">':'')
   toolbar.after(controls)
   const [width,ref]=controls.querySelectorAll('select'),pick=controls.querySelector('[data-pick]'),range=controls.querySelector('input')
   width.value=String(deviceWidth)
   width.onchange=()=>{deviceWidth=Number(width.value);sync()}
   const live=()=>ticket===seq&&web==='site'&&content.isConnected
   const warn=err=>{if(live())toast(err.message||'当前页面已变化，请刷新预览')}
   if(ref){
    let pending=false,again=false
    const change=async()=>{
     range.hidden=!ref.value;range.title='原稿透明度 '+range.value+'%'
     if(pending){again=true;return}
     pending=true
     try{await results('compare',{chat:c.id,rel:ref.value||rel,opacity:ref.value?Number(range.value)/100:0})}
     catch(e){warn(e)}finally{pending=false;if(again&&live()){again=false;void change()}}
    }
    ref.onchange=()=>{sync();void change()}
    range.oninput=change
   }
   pick.onclick=async()=>{
    pick.disabled=true;pick.textContent='点选网页 · Esc 取消';sync()
    try{
     const area=await results('region',{chat:c.id,rel})
     if(!live()||!area)return
     const q=frame.querySelector('#query')
     if(!q||q.disabled)return toast('请等待回复结束，再添加选区。')
     const label=String(area.text||area.tag||'').replace(/[\r\n]/g,' ').slice(0,100)
     const location='区域 '+area.x+','+area.y+'，大小 '+area.width+'×'+area.height
     const change='请修改已有交付「'+rel+'」，另存新版本。\n'+(deviceWidth?'预览宽度 '+deviceWidth+' 像素，':'')+location+'。选区参考文字「'+label+'」。\n'
     const draft=change+q.value.replace(/^请修改已有交付「[^「」\r\n]+」(?:第 \d+ 页)?，另存新版本。\n/,'')
     if(draft.length>28000||Privacy.reason(draft))return toast('选区内容需精简，已保留原草稿。')
     q.value=draft;q.dispatchEvent(new Event('input',{bubbles:true}));q.focus()
     q.setSelectionRange(q.value.length,q.value.length)
     toast('已标记选区，在输入框补充改动要求即可。')
    }catch(e){warn(e)}finally{pick.disabled=false;pick.textContent='选区修改';sync()}
   }
   resize.observe(controls)
  }
  async function showResult(rel,source=false,page=1,resumed=false){
   const seq=open('output')
   opened={rel,source,page}
   box.classList.add('v-web')
   box.innerHTML=Deliveries.toolbar(rel,source)+'<div class="result-sheet">载入中…</div>'
   const toolbar=box.querySelector('.result-tools')
   toolbar.dataset.page=page
   const content=box.querySelector('.result-sheet')
   try{
    if(Deliveries.page(rel)&&!source){
     content.className='v-browser';content.textContent=''
     web='site'
     box.insertAdjacentHTML('beforeend','<p class="result-note">本地预览 · 仅载入此目录的网页资源，外部请求已关闭。</p>')
     const started=await results('site',{chat:c.id,rel,bounds:rect()})
     if(!started&&seq===ticket){
      web=false
      content.className='result-sheet'
      content.textContent='未获确认，网页没有运行。可以点上方刷新重新预览。'
      return
     }
     if(seq===ticket){mountReview(toolbar,content,rel,seq);sync()}
     return
    }
    const data=await results(source?'source':'preview',{chat:c.id,rel,page})
    if(seq!==ticket)return
    toolbar.dataset.page=data.page||1
    content.outerHTML=Deliveries.previewBody(data)
   }catch(e){
    if(seq!==ticket)return
    closeWeb()
    content.className='result-sheet'
    content.textContent=String(e.message||e).replace(/^Error invoking remote method.*?Error: /,'')
   }
  }
  async function browse(s=''){
   const seq=open('web')
   box.classList.add('v-web')
   box.innerHTML='<form class="v-address">'+mini('chevron-left','后退','data-nav="back"')+mini('chevron-right','前进','data-nav="forward"')+'<input aria-label="网页地址" placeholder="输入网页地址" autocomplete="off" required>'+mini('undo','刷新','data-nav="reload"')+'<button class="iconbtn" title="打开">'+ic('arrow-right',16)+'</button>'+mini('external','在独立只读窗口打开','data-external')+'</form><div class="v-browser"></div><p class="result-note">只读预览 · 不携带登录信息，不执行网页脚本或自动跳转。</p>'
   const field=box.querySelector('input'),form=box.querySelector('form')
   const go=async src=>{
    const url=/^https?:\/\//i.test(src)?src:'https://'+src
    const dest=new URL(url)
    if(!['http:','https:'].includes(dest.protocol)||dest.username||dest.password)throw Error('仅支持普通网页链接。')
    window.Privacy?.assertURL(dest.href)
    field.value=dest.href
    web=true
    const result=await call('web',{url:dest.href,bounds:rect()})
    if(seq!==ticket)return
    if(result?.canceled)toast('已取消访问。')
    sync()
   }
   box.querySelector('[data-external]').onclick=()=>execute(async()=>{
    const src=field.value.trim()
    if(!src)return field.focus()
    const url=/^https?:\/\//i.test(src)?src:'https://'+src
    window.Privacy?.assertURL(url)
    await results('url',{url})
   })
   form.onsubmit=e=>{e.preventDefault();execute(()=>go(field.value.trim()))}
   box.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>execute(()=>call('nav',{where:b.dataset.nav})))
   if(s)await go(s);else field.focus()
  }
  async function overview(mode='list'){
   if(mode==='web')return browse()
   const seq=open(mode)
   let html='',catalog=[]
   if(mode==='list'){
    html+='<div class="v-tools"><button class="btn" data-v-url="">'+ic('external',16)+'打开网页</button><button class="btn" data-w="out" data-id="'+esc(c.id)+'">'+ic('folder',16)+'成果目录</button></div>'
    if(links.length)html+='<h3>对话链接</h3>'+links.map(u=>'<button class="v-line" data-v-url="'+esc(u)+'">'+ic('link',16)+'<span class="cut">'+esc(u)+'</span></button>').join('')
   }
   if(mode!=='output')html+='<h3>附件与图片</h3>'+(all.length?'<div class="v-stack">'+all.map((m,i)=>typeof m==='string'?'<div class="v-chip"><button class="v-line" data-v-index="'+i+'">生成图 '+(i+1)+'</button>'+storeButton(i)+'</div>':chip(m,i)).join('')+'</div>':'<p class="tiny">当前对话还没有附件</p>')
   if(mode!=='assets'){
    box.textContent='正在读取成果目录…'
    const items=catalog=await results('list',{chat:c.id})
    if(seq!==ticket)return
    if(mode==='output'&&items.length){
     html+='<details class="site-tree"><summary>查看文件目录 · '+items.length+'</summary><input type="search" aria-label="筛选成果路径" placeholder="按文件名或目录查找"><div></div></details>'
    }
    html+='<h3>成果文件 · '+items.length+'</h3>'+Deliveries.cards(items,c.id,true)
    if(!items.length)html+='<p class="tiny">当前对话还没有生成文件</p>'
    if(mode==='output')html+='<button class="btn v-folder" data-w="out" data-id="'+esc(c.id)+'">打开成果目录</button>'
   }
   box.innerHTML=html
   const tree=box.querySelector('.site-tree')
   if(tree){
    const input=tree.querySelector('input'),body=tree.querySelector('div')
    const sorted=catalog.map(v=>v.rel).sort((a,b)=>a.localeCompare(b,'zh-CN',{numeric:true}))
    const list=()=>{
     const results=sorted.filter(name=>name.toLowerCase().includes(input.value.trim().toLowerCase()))
     body.textContent=results.length?'':'没有匹配的文件'
     let offset=0
     function more(){
      body.querySelector('[data-more]')?.remove()
      for(const name of results.slice(offset,offset+100)){
       const b=document.createElement('button');b.textContent=name;b.title=name
       b.onclick=()=>execute(()=>showResult(name));body.append(b)
      }
      offset+=100
      if(offset<results.length){
       const button=document.createElement('button');button.dataset.more='1';button.textContent='再看 100 项';button.onclick=more;body.append(button)
      }
     }
     more()
    }
    input.oninput=list;tree.ontoggle=()=>{if(tree.open)list()}
   }
   for(const btn of box.querySelectorAll('[data-v-library]'))btn.onclick=()=>execute(()=>collect(all[+btn.dataset.i],c,btn))
   for(const btn of box.querySelectorAll('[data-v-index]'))btn.onclick=()=>execute(()=>file(all[+btn.dataset.vIndex]))
   for(const btn of box.querySelectorAll('[data-v-url]'))btn.onclick=()=>execute(()=>browse(btn.dataset.vUrl))
  }
  if(button)button.onclick=()=>active?hide():execute(overview)
  function mediaClick(e){
   const state=e.target.closest('[data-v-status]')
   if(state){execute(()=>status(c,+state.dataset.vStatus));return}
   const link=e.target.closest('a[href]')
   if(link&&!link.dataset.result){e.preventDefault();execute(()=>browse(link.getAttribute('href')));return}
   const btn=e.target.closest('.v-media button')
   if(!btn)return
   const m=mediaFor(btn)
   if(!m)return
   if(btn.hasAttribute('data-v-use'))execute(()=>useImage(c,m))
   else if(btn.hasAttribute('data-v-download'))execute(()=>call('saveCopy',{id:m.id}))
   else if(btn.hasAttribute('data-v-versions'))execute(()=>versions(c,m))
   else if(btn.hasAttribute('data-v-library'))execute(()=>collect(m,c,btn))
   else if(btn.dataset.vSend)execute(()=>send(m,btn.dataset.vSend,btn))
   else execute(()=>file(m))
  }
  frame.addEventListener('click',mediaClick)
  current={id:c.id,dispose,file,showResult,resume:()=>opened,notify(data){
   if(!web||web==='site'||!active)return
   if(data.error){toast(data.error);closeWeb();return}
   const input=box.querySelector('input')
   if(input&&data.url)input.value=data.url
  }}
  if(resume)execute(()=>showResult(resume.rel,resume.source,resume.page,true))
 }
 native.listen((event,data)=>{if(event==='viewer')current?.notify(data)})
 window.viewer={bind,side,message,transfer,showCase:(chat,rel,image)=>current?.id===chat?(rel?current.showResult(rel):current.file(image)):null,pending:c=>busy.has(me(c))}
})();
