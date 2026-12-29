'use strict';
(()=>{
 const run=(action,params={})=>api('delivery',{...params,action})
 const size=b=>b>=1048576?(b/1048576).toFixed(1)+' MB':b>=1024?(b/1024).toFixed(1)+' KB':(Number(b)||0)+' B'
 const isPage=rel=>/\.html?$/i.test(rel)
 const href=(chat,rel)=>'#delivery/'+encodeURIComponent(chat)+'/'+encodeURIComponent(rel)
 const type=rel=>rel.match(/\.([a-z0-9_-]{1,15})$/i)?.[1].toUpperCase()||'文件'
 const tone=t=>/^(?:PNG|JPE?G|AVIF|WEBP|GIF|SVG|HEI[CF]|TIF[F]?|PSD|AI|BMP)$/.test(t)?'picture':
  /^(PDF|PPTX?|KEY)$/.test(t)?'warm':/^(XLSX?|CSV|NUMBERS)$/.test(t)?'green':
  /^(HTML?|[MC]?JSX?|TSX?|CSS|JSON|PY|VUE|SVELTE|SCSS|XML)$/.test(t)?'code':'doc'
 const shapes={
  code:'<path d="m9 14-3 3 3 3m6-6 3 3-3 3"/>',
  picture:'<circle cx="15.5" cy="14" r="1.7" fill="white" stroke="none"/><path d="m5 21 5-7 3.5 4.5 2.2-2L19 21Z" fill="white" stroke="none"/>',
  green:'<path d="M6 13h12v8H6zm0 4h12m-7-4v8"/>',
  warm:'<path d="M6 13h12v6H6zm6 6v3m-3 0h6"/>',
  doc:'<path d="M6 13h11M6 17h11M6 21h6"/>'
 }
 function fileIcon(kind){
  const key=tone(kind)
  return '<svg class="result-icon" data-tone="'+key+'" aria-hidden="true" width="24" height="28" viewBox="0 0 24 28">'+
   '<path fill="currentColor" d="M5 1h9l9 9v13q0 4-4 4H5q-4 0-4-4V5q0-4 4-4Z"/><path fill="#fff" opacity=".35" d="M14 1v6q0 3 3 3h6Z"/>'+
   '<g fill="none" stroke="white" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+shapes[key]+'</g></svg>'
 }
 const action=(key,title,icon,text='')=>'<button type="button" class="result-action" data-result="'+key+'" aria-label="'+esc(title)+'" title="'+esc(title)+'">'+ic(icon,15)+(text?'<span>'+esc(text)+'</span>':'')+'</button>'
 function keyFor(f){return f.rel||f.name}
 function row(f,chat){
  const rel=keyFor(f),name=rel.split('/').pop(),kind=type(name),html=isPage(rel),owner=chat||f.chat
  const meta=[kind,size(f.size),f.status||'已生成'].join(' · ')
  const more='<button type="button" class="result-action" data-result="menu" aria-haspopup="menu" aria-expanded="false" aria-label="更多操作 · '+esc(name)+'" title="更多操作">'+ic('more',16)+'</button>'
  return '<div class="result-file" data-chat="'+esc(owner)+'" data-rel="'+esc(rel)+'" data-mtime="'+esc(f.mtime)+'" data-size="'+esc(f.size)+'">'+
   '<a class="result-main" data-result="preview" href="'+esc(href(owner,rel))+'" title="右侧预览 · '+esc(rel)+'" aria-label="预览 '+esc(rel)+'">'+
   fileIcon(kind)+'<span><strong class="cut">'+esc(name)+'</strong><small class="cut">'+esc(meta)+'</small></span></a>'+
   '<div class="result-actions">'+action(html?'browser':'open',html?'在本机浏览器打开':'打开原文件','external')+
   action('save',html?'下载网页和配套资源 ZIP':'下载副本','download')+more+'</div></div>'
 }
 // The first paint is bounded even for a site with thousands of assets.
 // Keep the rest attached only to its own rendered group, never in the URL.
 const batch=48,groups=new WeakMap(),pending=new Map()
 let sequence=0
 function footer(total,first,start){
  if(total<=first)return ''
  if(start<0)return '<button type="button" data-result="expand" aria-expanded="false">查看全部产物 ('+total+') '+ic('chevron-right',14)+'</button>'
  return '<button type="button" data-result="collapse" aria-expanded="true">收起产物 '+ic('up',14)+'</button>'+
   (total>batch?'<span class="result-pager">'+(start?action('prev-batch','上一批','chevron-left'):'')+
   '<span role="status">'+(start+1)+'–'+Math.min(total,start+batch)+' / '+total+'</span>'+
   (start+batch<total?action('next-batch','下一批','chevron-right'):'')+'</span>':'')
 }
 function cards(files,chat,compact=false){
  const list=Array.isArray(files)?files.filter(f=>f&&typeof keyFor(f)==='string'&&keyFor(f)):[]
  if(!list.length)return ''
  const first=compact?batch:6,id='delivery-group-'+(++sequence)
  if(list.length>first){
   const data={list,chat,first,start:-1}
   pending.set(id,data)
   queueMicrotask(()=>{
    const el=document.getElementById(id)
    if(el)groups.set(el,data)
    pending.delete(id)
   })
  }
  return '<section class="result-files'+(compact?' result-catalog':'')+'" id="'+id+'" aria-label="交付结果">'+
   (compact?'':'<header>'+ic('box',16)+'交付结果 <small>'+list.length+' 份文件</small></header>')+
   '<div class="result-grid">'+list.slice(0,first).map(f=>row(f,chat)).join('')+'</div>'+
   (list.length>first?'<div class="result-footer">'+footer(list.length,first,-1)+'</div>':'')+'</section>'
 }
 function switchBatch(button,op){
  const block=button.closest('.result-files')
  const state=groups.get(block)||pending.get(block?.id)
  if(!state)return toast('请重新打开本条消息后查看。')
  const {list,first,chat}=state
  const start=op==='expand'?0:op==='collapse'?-1:state.start+(op==='next-batch'?batch:-batch)
  if(start< -1||start>=list.length)return
  state.start=start
  const grid=block.querySelector('.result-grid')
  grid.innerHTML=list.slice(Math.max(0,start),start<0?first:start+batch).map(f=>row(f,chat)).join('')
  block.querySelector('.result-footer').innerHTML=footer(list.length,first,start)
  const link=grid.querySelector('.result-main')
  link?.focus({preventScroll:true})
  if(start<0||op!=='expand'||link?.getBoundingClientRect().top<0)block.scrollIntoView({block:'start'})
 }
 function toolbar(rel,source){
  const html=isPage(rel)
  return '<div class="result-tools" data-rel="'+esc(rel)+'"><div class="result-name">'+action('more','返回成果列表','chevron-left')+'<b class="cut" title="'+esc(rel)+'">'+esc(rel.split('/').pop())+'</b>'+action(source?'source':'preview','重新载入','undo')+'</div><div class="result-actions">'+
    (html?action(source?'preview':'source',source?'预览网页':'查看源代码','file',source?'网页':'源码'):'')+
    action('revise','在当前对话中继续修改','pencil',/\.pptx$/i.test(rel)?'修改本页':'继续修改')+
    ((!html||source)&&/\.(?:html?|css|[cm]?jsx?|tsx?|json|py|vue|svelte|md|txt|rs|go|sh|java|swift)$/i.test(rel)?action('versions','比较历史版本','undo','历史'):'')+
    action(html?'browser':'open',html?'在本机浏览器打开':'打开原文件','external',html?'浏览器':'打开原件')+action('save',html?'另存网页与配套资源':'另存文件','download',html?'存 ZIP':'另存')+(html?action('single','另存带内嵌图片的独立网页','file','存单页'):'')+action('show','在文件夹中显示','folder')+'</div></div>'
 }
 function slideBody(slide){
  if(!slide?.boxes?.length)return ''
  const body=slide.boxes.map(b=>{
   const pos='left:'+b.x+'%;top:'+b.y+'%;width:'+b.width+'%;height:'+b.height+'%;'
   if(b.key){
    const url=slide.media[b.key]
    return url?'<img style="'+pos+'" alt="幻灯片配图" src="'+esc(url)+'">':''
   }
   return '<span style="'+pos+'font-size:'+b.font+'cqw;color:#'+b.ink+';'+(b.bold?'font-weight:700;':'')+(b.fill?'background:#'+b.fill:'')+'">'+esc(b.text)+'</span>'
  }).join('')
  return '<div class="result-slide" style="aspect-ratio:'+slide.ratio+';background:#'+slide.fill+'">'+body+'</div>'
 }
 function previewBody(d){
  const note=d.note?'<p class="result-note">'+esc(d.note)+'</p>':''
  const image=/^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/]+=*$/i.test(d.image||'')?'<img class="v-image" src="'+esc(d.image)+'" alt="'+esc(d.name)+'">':''
  const pages=d.pages>1?'<div class="result-pages">'+(d.page>1?action('prev','上一页','chevron-left'):'')+'<span>'+d.page+' / '+d.pages+'</span>'+(d.page<d.pages?action('next','下一页','chevron-right'):'')+'</div>':''
  const text=d.text?(/^(md|markdown)$/i.test(d.ext)&&typeof richText==='function'?'<div class="bubbletext result-markdown">'+richText(d.text)+'</div>':'<pre class="v-raw result-source">'+esc(d.text)+'</pre>'):''
  return '<div class="result-sheet">'+pages+slideBody(d.slide)+image+note+text+'</div>'
 }
 function connect({frame,chat,show,overview,attach}){
  let menu=null,trigger=null
  function dismiss(restore=false){
   if(!menu)return
   const old=trigger
   menu.remove();menu=trigger=null
   old.setAttribute('aria-expanded','false')
   if(restore&&old.isConnected)old.focus({preventScroll:true})
  }
  const outside=e=>{if(menu&&!menu.contains(e.target)&&!trigger.contains(e.target))dismiss()}
  const onScroll=e=>{if(menu&&(e.target===window||!menu.contains(e.target)))dismiss()}
  function openMenu(btn,row){
   if(trigger===btn)return dismiss(true)
   dismiss()
   const html=isPage(row.dataset.rel)
   menu=document.createElement('div')
   menu.className='result-menu';menu.popover='manual'
   menu.setAttribute('role','menu');menu.setAttribute('aria-label','文件操作')
   menu.innerHTML=action('save',html?'下载网页和配套资源 ZIP':'下载副本','download',html?'下载网页 ZIP':'下载')+
    (attach?action('attach','添加到对话框','chat','添加到对话框'):'')+
    '<hr role="separator">'+action('preview','右侧预览','panel','预览')+
    action(html?'browser':'open',html?'在本机浏览器打开':'打开原文件','external',html?'在浏览器打开':'打开原文件')+
    (html?action('single','另存独立网页','file','存单页'):'')+
    action('show','在文件夹中显示','folder','在文件夹中显示')
   for(const item of menu.querySelectorAll('button')){
    item.setAttribute('role','menuitem');item.tabIndex=-1
   }
   const {right,bottom,top}=btn.getBoundingClientRect()
   trigger=btn;trigger.setAttribute('aria-expanded','true')
   row.append(menu);menu.showPopover()
   const w=menu.offsetWidth,h=menu.offsetHeight
   menu.style.left=Math.max(6,Math.min(innerWidth-w-6,right-w))+'px'
   menu.style.top=Math.max(6,Math.min(innerHeight-h-6,bottom+h+10<=innerHeight?bottom+4:top-h-4))+'px'
   menu.querySelector('button').focus({preventScroll:true})
  }
  function key(e){
   if(!menu)return
   if(e.key==='Escape'||e.key==='Tab'){
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation()}
    dismiss(true);return
   }
   if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return
   e.preventDefault();e.stopPropagation()
   const buttons=[...menu.querySelectorAll('button')]
   const i=buttons.indexOf(document.activeElement)
   const j=e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length
   buttons[j].focus({preventScroll:true})
  }
  const click=e=>{
   const btn=e.target.closest('[data-result],.threadbar [data-w="out"]')
   if(!btn)return
   e.preventDefault();e.stopPropagation()
   if(btn.disabled)return
   const op=btn.dataset.result||'more'
   const row=btn.closest('[data-rel]')||frame.querySelector('.rightPreview .result-tools')
   if(op!=='menu')dismiss(menu?.contains(btn))
   if(['expand','collapse','prev-batch','next-batch'].includes(op))return switchBatch(btn,op)
   if(op==='more'){overview();return}
   if(!row||row.dataset.chat&&row.dataset.chat!==chat)return
   const rel=row.dataset.rel
   if(op==='menu')return openMenu(btn,row)
   if(op==='attach'&&typeof attach==='function'){
    if(row.hasAttribute('aria-busy'))return
    row.setAttribute('aria-busy','true')
    const {mtime,size}=row.dataset
    Promise.resolve().then(()=>attach({chat,rel,mtime:mtime?Number(mtime):undefined,size:size?Number(size):undefined}))
     .catch(err=>toast(err?.message||'未能添加这份文件。')).finally(()=>row.removeAttribute('aria-busy'))
    return
   }
   if(['preview','source','next','prev'].includes(op)){
    const next=op==='next'?1:op==='prev'?-1:0
    show(rel,op==='source',next?Number(row.dataset.page||1)+next:1)
    return
   }
   if(!['save','single','show','open','browser','versions','restore','revise'].includes(op))return
   btn.disabled=true
   const sheet=frame.querySelector('.rightPreview .result-sheet')
   const revision=op==='restore'?sheet?.querySelector('[data-revision]')?.value:undefined
   run(op,{chat,rel,revision}).then(ok=>{
    if(op==='revise'&&ok){
     const query=frame.querySelector('#query')
     if(!query||query.disabled||!row.isConnected)return toast('请等待当前操作结束后再修改。')
     const page=/\.pptx$/i.test(rel)?'第 '+(Number(row.dataset.page)||1)+' 页':''
     const prefix='请修改已有交付「'+rel+'」'+page+'，另存新版本。\n'
     query.value=prefix+query.value.replace(/^请修改已有交付「[^「」\r\n]+」(?:第 \d+ 页)?，另存新版本。\n/,'')
     query.dispatchEvent(new Event('input',{bubbles:true}))
     query.focus()
     query.setSelectionRange(query.value.length,query.value.length)
     return
    }
    if(op==='restore'&&ok?.rel){toast('已恢复为副本，原件保留');show(ok.rel,true,1);return}
    if(op==='versions'&&sheet?.isConnected){
     if(!ok.list.length)return toast('此文件暂无历史记录，后续交付时将自动保留版本。')
     sheet.innerHTML='<div class="result-pages"><select aria-label="历史版本" data-revision>'+ok.list.map(v=>'<option value="'+esc(v.id)+'" '+(v.id===ok.id?'selected':'')+'>'+esc(new Date(v.stamp).toLocaleString())+(v.same?' · 当前内容':'')+'</option>').join('')+'</select>'+action('restore','另存历史版本，不替换现有文件','undo','恢复为副本')+'</div><pre class="result-source"></pre>'
     const output=sheet.querySelector('pre'),select=sheet.querySelector('select')
     output.textContent=ok.text
     select.onchange=()=>{
      const revision=select.value
      run('versions',{chat,rel,revision}).then(d=>{if(select.value===revision)output.textContent=d.text}).catch(e=>toast(e.message))
     }
     return
    }
    if(ok==='revealed')toast('为避免直接运行脚本，已在访达中定位文件。')
    else if(ok&&(op==='save'||op==='single'))toast('已另存副本')
    else if(ok&&op==='browser')toast('已在默认浏览器打开，本机预览有效期 10 分钟。')
   }).catch(e=>toast(e.message)).finally(()=>{btn.disabled=false})
  }
  frame.addEventListener('click',click,true)
  frame.addEventListener('keydown',key,true)
  document.addEventListener('pointerdown',outside,true)
  document.addEventListener('focusin',outside,true)
  window.addEventListener('resize',onScroll)
  frame.addEventListener('scroll',onScroll,true)
  return ()=>{
   dismiss()
   frame.removeEventListener('click',click,true)
   frame.removeEventListener('keydown',key,true)
   document.removeEventListener('pointerdown',outside,true)
   document.removeEventListener('focusin',outside,true)
   window.removeEventListener('resize',onScroll)
   frame.removeEventListener('scroll',onScroll,true)
  }
 }
 window.Deliveries=Object.freeze({cards,run,page:isPage,href,toolbar,previewBody,connect})
})()
