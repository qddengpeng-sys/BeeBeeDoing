(() => {
  'use strict'
  // A local document with positioned objects. Never retain originals or source paths.
  const MB=1024*1024, SINGLE=4*MB, TOTAL=10*MB
  const clean=x=>B.esc(String(x??'')).replaceAll('"','&quot;').replaceAll("'",'&#39;')
  const clamp=(x,min,max)=>Math.min(max,Math.max(min,x))
  const safeHex=x=>/^#[0-9a-fA-F]{6}$/.test(x)?x:'#202020'
  const icon=(n,s=16)=>B.icon(n,s)
  const bytes=x=>new Blob([JSON.stringify(x)]).size
  const create=(name,projectId='')=>({id:B.uid(),name,projectId,items:[],updated:Date.now()})
  const textFont=o=>(o.bold?'650 ':'400 ')+o.size+'px -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif'
  function measure(ctx,o){
    if(o.kind!=='text')return
    ctx.font=textFont(o)
    const lines=o.text.split('\n')
    o.w=Math.max(o.size*.4,...lines.map(line=>ctx.measureText(line).width))
    o.h=o.size*1.34*lines.length
  }
  const bounds=items=>{
    const l=Math.min(...items.map(o=>o.x)), t=Math.min(...items.map(o=>o.y))
    return {l,t,w:Math.max(...items.map(o=>o.x+o.w))-l,h:Math.max(...items.map(o=>o.y+o.h))-t}
  }
  let currentId='', requestedProject=''
  function render(root) {
    const db=B.db
    if(!Array.isArray(db.boards))db.boards=[]
    const docs=db.boards
    let doc=requestedProject?docs.find(d=>d.projectId===requestedProject)||create(db.projects.find(p=>p.id===requestedProject)?.name||'未命名画板',requestedProject):docs.find(d=>d.id===currentId)||docs[0]||create('未命名画板')
    requestedProject=''
    currentId=doc.id
    const boards=docs.includes(doc)?docs:[doc]
    const p=db.projects.find(x=>x.id===doc.projectId)
    const b=(key,text,ic='',css='btn')=>`<button class="${css}" type="button" data-bd="${key}">${ic?icon(ic):''}${text}</button>`
    root.innerHTML=`<div class="bd-wrap">
      <div class="bd-toolbar">
        <select aria-label="选择画板" id="bdDocs">${boards.map(d=>`<option value="${clean(d.id)}" ${d.id===doc.id?'selected':''}>${clean(d.name)}</option>`).join('')}</select>
        ${b('settings','画板设置','pencil','minor')}${b('create','新建','plus','minor')}
        <span class="spacer"></span>
        ${b('picture','导入图片','plus')}${b('text','添加文字')}${b('export','导出 PNG','','btn primary')}
        <input type="file" id="bdFile" accept="image/png,image/jpeg,image/webp,image/avif" multiple hidden>
      </div>
      <div class="bd-stage" id="bdStage">
        <canvas id="bdCanvas" aria-label="无限画布。拖动对象移动，拖右下角缩放，双击文字编辑。" tabindex="0"></canvas>
        <div class="bd-empty">
          ${icon('grid',27)}<strong>从一张图开始</strong>
          <span>拖入图片，或双击空白处添加文字</span>
          <span class="bd-small">PNG · JPEG · WebP · AVIF</span>
        </div>
        <div class="bd-ops" hidden>
          ${b('edit','编辑文字','pencil','minor')}${b('front','置顶','','minor')}${b('back','置底','','minor')}
          ${b('remove','删除','trash','minor')}
        </div>
        <div class="bd-tools">${b('undo','撤销','','minor')}${b('redo','重做','','minor')}<i></i>
          ${b('minus','−','','minor')}${b('reset','100%','','minor')}${b('plus','＋','','minor')}
          ${b('fit','适应画布','','minor')}</div>
      </div>
      <div class="bd-footer"><span id="bdInfo"></span><span class="spacer"></span><span>拖动空白处平移 · 滚轮缩放 · 拖右下角调整大小</span></div>
    </div>`
    const host=root.firstElementChild, $=s=>host.querySelector(s), control=key=>$('[data-bd="'+key+'"]')
    const here=()=>host.isConnected&&db===B.db&&doc.id===currentId
    const canvas=$('#bdCanvas'),stage=$('#bdStage'),ctx=canvas.getContext('2d')
    let sx=0,sy=0,scale=1,W=0,H=0,selected='',drag=null,busy=false
    const cache=new Map(),past=[],future=[]
    const item=()=>doc.items.find(o=>o.id===selected)
    const snapshot=()=>doc.items.map(o=>({...o}))
    const beforeSize=bytes(docs.filter(x=>x!==doc))
    const updateInfo=()=>{
      $('#bdInfo').textContent=(p?p.name+' · ':'')+doc.items.length+' 个对象 · '+(bytes(doc)/MB).toFixed(2)+' / 4 MB'
    }
    function commit(old,undoable=true){
      if(!here())return false
      const used=bytes(doc)
      if(used>SINGLE||beforeSize+used>TOTAL||doc.items.length>300){
        doc.items=old;selected='';paint();B.toast('每画板最多 300 个对象、4 MB，全部画板合计最多 10 MB');return false
      }
      if(undoable){
        past.push(old);if(past.length>25)past.shift()
        future.length=0
      }
      for(const [id] of cache)if(!doc.items.some(x=>x.id===id))cache.delete(id)
      for(const o of doc.items)if(o.kind==='image'&&!cache.has(o.id))loadImage(o)
      if(!docs.includes(doc))docs.unshift(doc)
      doc.updated=Date.now()
      B.save();updateInfo();paint();return true
    }
    function history(from,to){
      if(busy||!from.length)return
      const old=snapshot()
      to.push(old);doc.items=from.pop();selected=''
      commit(old,false)
    }
    function fit(){
      if(!doc.items.length){scale=1;sx=W/2;sy=H/2}
      else{
        const a=bounds(doc.items)
        scale=clamp(Math.min((W-100)/a.w,(H-150)/a.h,1.4),.02,5)
        sx=(W-a.w*scale)/2-a.l*scale;sy=(H-a.h*scale)/2-a.t*scale
      }
      paint()
    }
    function zoom(amt,x=W/2,y=H/2){
      const z=clamp(amt,.02,5)
      sx=x-(x-sx)*z/scale;sy=y-(y-sy)*z/scale;scale=z
      paint()
    }
    function draw(g,items){
      for(const o of items){
        if(o.kind==='text'){
          g.fillStyle=safeHex(o.color);g.font=textFont(o);g.textBaseline='top'
          o.text.split('\n').forEach((line,i)=>g.fillText(line,o.x,o.y+o.size*(.1+1.34*i)))
        }else if(o.kind==='image'){
          const img=cache.get(o.id)
          if(img?.naturalWidth)g.drawImage(img,o.x,o.y,o.w,o.h)
          else{g.fillStyle='#e7e7e5';g.fillRect(o.x,o.y,o.w,o.h)}
        }
      }
    }
    function paint(){
      if(!here())return
      ctx.clearRect(0,0,W,H)
      ctx.save();ctx.translate(sx,sy);ctx.scale(scale,scale)
      draw(ctx,doc.items)
      const o=item()
      if(o){
        ctx.strokeStyle='#3769cf';ctx.lineWidth=1.4/scale
        ctx.strokeRect(o.x,o.y,o.w,o.h)
        ctx.fillStyle='white';ctx.fillRect(o.x+o.w-5/scale,o.y+o.h-5/scale,10/scale,10/scale)
        ctx.strokeRect(o.x+o.w-5/scale,o.y+o.h-5/scale,10/scale,10/scale)
      }
      ctx.restore()
      $('.bd-empty').hidden=doc.items.length>0||busy
      $('.bd-ops').hidden=!o||busy
      control('edit').hidden=o?.kind!=='text'
      control('reset').textContent=Math.round(scale*100)+'%'
      control('undo').disabled=!past.length||busy
      control('redo').disabled=!future.length||busy
      control('export').disabled=busy||!doc.items.length
      control('picture').textContent=busy?'导入中…':'＋ 导入图片'
      control('picture').disabled=busy
      control('text').disabled=busy
      canvas.style.backgroundPosition=(sx%20)+'px '+(sy%20)+'px'
    }
    function loadImage(o) {
      if(o.kind!=='image'||!/^data:image\/(png|jpeg|webp);base64,/.test(o.src))return
      const img=new Image()
      cache.set(o.id,img);img.onload=paint;img.onerror=()=>{if(here())B.toast('个别图片载入失败，请检查画板数据')}
      img.src=o.src
    }
    doc.items.forEach(o=>{measure(ctx,o);loadImage(o)})
    const size=()=>{
      if(!here())return
      const first=!W
      const oldW=W,oldH=H
      W=stage.clientWidth;H=stage.clientHeight
      if(!W||!H)return
      const ratio=Math.min(2,window.devicePixelRatio||1)
      canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio)
      ctx.setTransform(ratio,0,0,ratio,0,0)
      if(first)fit()
      else{sx+=(W-oldW)/2;sy+=(H-oldH)/2;paint()}
    }
    const ro=new ResizeObserver(size)
    ro.observe(stage)
    const mo=new MutationObserver(()=>{if(!here()){ro.disconnect();mo.disconnect();cache.clear()}})
    mo.observe(root,{childList:true})
    if(root.parentElement)mo.observe(root.parentElement,{childList:true})
    size();updateInfo()
    const coords=e=>{
      const r=canvas.getBoundingClientRect()
      return {x:(e.clientX-r.left-sx)/scale,y:(e.clientY-r.top-sy)/scale}
    }
    const hit=({x,y})=>doc.items.findLast(o=>x>=o.x&&x<=o.x+o.w&&y>=o.y&&y<=o.y+o.h)
    const corner=(pt,o)=>o&&Math.abs(pt.x-o.x-o.w)*scale<11&&Math.abs(pt.y-o.y-o.h)*scale<11
    canvas.onpointerdown=e=>{
      if(busy||e.button!==0)return
      canvas.focus()
      const pt=coords(e),resize=corner(pt,item()),o=resize?item():hit(pt)
      selected=o?.id||''
      drag={id:e.pointerId,resize,pt,x:e.clientX,y:e.clientY,old:snapshot(),o:o&&{...o},sx,sy}
      canvas.setPointerCapture(e.pointerId);paint()
    }
    canvas.onpointermove=e=>{
      const pt=coords(e)
      if(!drag){canvas.style.cursor=corner(pt,item())?'nwse-resize':hit(pt)?'move':'grab';return}
      if(e.pointerId!==drag.id)return
      const o=item(), d=drag
      if(!o){sx=d.sx+e.clientX-d.x;sy=d.sy+e.clientY-d.y;canvas.style.cursor='grabbing'}
      else if(d.resize){
        const dx=pt.x-d.o.x,dy=pt.y-d.o.y
        const f=(dx*d.o.w+dy*d.o.h)/(d.o.w*d.o.w+d.o.h*d.o.h)
        if(o.kind==='text'){o.size=clamp(Math.round(d.o.size*f),8,960);measure(ctx,o)}
        else{const k=clamp(f,20/Math.max(d.o.w,d.o.h),24000/Math.max(d.o.w,d.o.h));o.w=d.o.w*k;o.h=d.o.h*k}
      }else{o.x=d.o.x+pt.x-d.pt.x;o.y=d.o.y+pt.y-d.pt.y}
      paint()
    }
    canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
      if(!drag||e.pointerId!==drag.id)return
      const d=drag,o=item();drag=null
      if(o&&['x','y','w','h'].some(k=>o[k]!==d.o[k]))commit(d.old)
    }
    canvas.ondblclick=e=>{const pt=coords(e),o=hit(pt);if(!busy&&(!o||o.kind==='text'))editText(o,pt)}
    canvas.addEventListener('wheel',e=>{
      e.preventDefault()
      if(drag||busy)return
      const r=canvas.getBoundingClientRect()
      zoom(scale*Math.exp(clamp(-e.deltaY*(e.ctrlKey?.012:.0022),-1,1)),e.clientX-r.left,e.clientY-r.top)
    },{passive:false})
    canvas.onkeydown=e=>{
      if(busy||drag)return
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){
        e.preventDefault();e.shiftKey?history(future,past):history(past,future)
      }else if(['Backspace','Delete'].includes(e.key)&&item()){e.preventDefault();ops.remove()}
      else if(e.key==='Enter'&&item()?.kind==='text')editText(item())
      else if(e.key==='Escape'){selected='';paint()}
    }
    function editText(o,pt){
      const base=o||{kind:'text',id:B.uid(),text:'',size:38,color:'#1a1a1a',bold:false}
      const m=B.modal(o?'编辑文字':'添加文字',`<form class="bd-dialog stack">
        <label class="field">文字内容<textarea name="body" rows="4" maxlength="800" required placeholder="输入标题或创意说明">${clean(base.text)}</textarea></label>
        <div class="row"><label class="field">字号<input type="number" min="8" max="960" required name="size" value="${Number(base.size)}"></label>
        <label class="field">文字颜色<input type="color" name="color" value="${safeHex(base.color)}"></label>
        <label class="row"><input name="bold" type="checkbox" ${base.bold?'checked':''}>加粗</label></div>
        <div class="foot"><button type="button" class="btn bd-close">取消</button><button class="btn primary" type="submit">保存文字</button></div></form>`,425)
      const f=m.querySelector('.bd-dialog')
      f.querySelector('.bd-close').onclick=()=>B.close()
      f.elements.namedItem('body').focus()
      f.onsubmit=e=>{
        e.preventDefault()
        const val=Object.fromEntries(new FormData(f))
        if(!val.body.trim()){B.toast('请填写文字内容');return}
        const old=snapshot()
        Object.assign(base,{text:val.body,size:Number(val.size),bold:!!val.bold,color:safeHex(val.color)})
        measure(ctx,base)
        if(!o){
          base.x=pt?.x??(W/2-sx)/scale-base.w/2
          base.y=pt?.y??(H/2-sy)/scale-base.h/2
          doc.items.push(base)
        }
        selected=base.id;B.close();commit(old);canvas.focus()
      }
    }
    function editDoc(isNew){
      const m=B.modal(isNew?'新建画板':'画板设置',`<form class="bd-dialog stack">
        <label class="field">画板名称<input name="name" required maxlength="80" value="${isNew?'':clean(doc.name)}" placeholder="例如 春季包装提案"></label>
        <label class="field">所属项目<select name="projectId"><option value="">不关联项目</option>${db.projects.map(x=>`<option value="${clean(x.id)}" ${x.id===doc.projectId?'selected':''}>${clean([x.client,x.name].filter(Boolean).join(' · '))}</option>`).join('')}</select></label>
        <div class="light">图片在本机压缩后保存在工作台。每块画板上限 4 MB，所有画板合计 10 MB。PNG 导出全部对象，白色背景，长边最多 4096 像素。</div>
        <div class="foot">${!isNew&&docs.includes(doc)?'<button type="button" class="btn danger bd-del">删除画板</button>':''}<span class="spacer"></span><button type="button" class="btn bd-close">取消</button><button class="btn primary" type="submit">${isNew?'创建画板':'保存'}</button></div>
      </form>`,456)
      const f=m.querySelector('.bd-dialog')
      f.querySelector('.bd-close').onclick=()=>B.close()
      f.querySelector('.bd-del')?.addEventListener('click',()=>{
        if(!confirm('删除「'+doc.name+'」和其中全部对象？此操作不会删除本地图片。'))return
        docs.splice(docs.indexOf(doc),1);B.close();B.save();render(root)
      })
      f.onsubmit=e=>{
        e.preventDefault()
        const data=Object.fromEntries(new FormData(f)),name=data.name.trim()
        if(!name){B.toast('请输入名称');return}
        const d=isNew?create(name,data.projectId):{...doc,name,projectId:data.projectId,updated:Date.now()}
        if(bytes(d)>SINGLE||bytes(docs.filter(x=>x!==d&&x.id!==d.id))+bytes(d)>TOTAL){B.toast('画板空间不足');return}
        if(isNew||!docs.includes(doc))docs.unshift(d)
        else Object.assign(doc,d)
        currentId=d.id;B.save();B.close();render(root)
      }
    }
    async function prepare(file){
      if(!/^image\/(jpeg|png|avif|webp)$/.test(file.type)||file.size>24*MB)throw Error('请选择不超过 24 MB 的 PNG、JPEG、WebP 或 AVIF')
      // Decode a single asset at a time and retain at most a preview-sized bitmap.
      const bmp=await createImageBitmap(file)
      const out=document.createElement('canvas')
      try{
        let ratio=Math.min(1,1900/Math.max(bmp.width,bmp.height))
        for(let attempt=0;attempt<5;attempt++){
          out.width=Math.max(1,Math.round(bmp.width*ratio));out.height=Math.max(1,Math.round(bmp.height*ratio))
          out.getContext('2d').drawImage(bmp,0,0,out.width,out.height)
          const src=out.toDataURL('image/webp',.88-attempt*.07)
          if(src.length<880000)return {kind:'image',id:B.uid(),w:out.width,h:out.height,pixels:out.width*out.height,src}
          ratio*=.75
        }
        throw Error('图片压缩后仍过大')
      }finally{bmp.close();out.width=out.height=1}
    }
    async function addImages(files){
      if(busy||!files.length)return
      if(files.length>8){B.toast('每次最多导入 8 张图片');return}
      const old=snapshot()
      busy=true;paint()
      let reason=''
      const batch=[]
      try{
        for(const file of files){
          const o=await prepare(file)
          if(doc.items.length+batch.length>=300){reason='对象数量已达上限';break}
          if([...doc.items,...batch,o].reduce((n,a)=>n+(a.pixels||0),0)>42000000){reason='画板图片像素过多，请分画板导入';break}
          if(!here())return
          const k=Math.min(1,W*.58/(scale*o.w),H*.6/(scale*o.h))
          o.w*=k;o.h*=k
          o.x=(W/2-sx+22*batch.length)/scale-o.w/2
          o.y=(H/2-sy+22*batch.length)/scale-o.h/2
          batch.push(o)
          if(bytes({...doc,items:[...doc.items,...batch]})>Math.min(SINGLE,TOTAL-beforeSize)){batch.pop();reason='画板容量不足';break}
        }
      }catch(e){reason=e.name==='InvalidStateError'?'无法解码图片':e.message}
      finally{busy=false}
      if(!here())return
      if(batch.length){
        batch.forEach(o=>{doc.items.push(o);loadImage(o)})
        selected=batch.at(-1).id;commit(old)
      }else paint()
      if(reason)B.toast('已导入 '+batch.length+' 张，后续未导入。'+reason)
    }
    const input=$('#bdFile')
    input.onchange=()=>{addImages([...input.files]);input.value=''}
    stage.ondragover=e=>{e.preventDefault();stage.classList.add('bd-over')}
    stage.ondragleave=()=>stage.classList.remove('bd-over')
    stage.ondrop=e=>{e.preventDefault();stage.classList.remove('bd-over');addImages([...e.dataTransfer.files])}
    function exportPng(){
      if(!doc.items.length||busy)return
      if(doc.items.some(o=>o.kind==='image'&&!cache.get(o.id)?.naturalWidth)){B.toast('画板图片尚未就绪，未执行导出');return}
      const a=bounds(doc.items), margin=30
      const ratio=Math.min(2,4096/(Math.max(a.w,a.h)+2*margin))
      const output=document.createElement('canvas')
      output.width=Math.ceil((a.w+margin*2)*ratio);output.height=Math.ceil((a.h+margin*2)*ratio)
      const g=output.getContext('2d')
      g.fillStyle='white';g.fillRect(0,0,output.width,output.height)
      g.scale(ratio,ratio);g.translate(margin-a.l,margin-a.t);draw(g,doc.items)
      output.toBlob(blob=>{
        if(!here())return
        if(!blob){B.toast('导出失败，请缩减画板');return}
        const a=document.createElement('a')
        a.href=URL.createObjectURL(blob);a.download=doc.name.replace(/[\\/:*?"<>|]/g,'-')+'.png'
        document.body.appendChild(a);a.click();a.remove()
        setTimeout(()=>URL.revokeObjectURL(a.href),60000)
      },'image/png')
    }
    const ops={
      create:()=>editDoc(true),settings:()=>editDoc(false),picture:()=>input.click(),text:()=>editText(),
      undo:()=>history(past,future),redo:()=>history(future,past),export:exportPng,
      plus:()=>zoom(scale*1.2),minus:()=>zoom(scale/1.2),reset:()=>zoom(1),fit,
      edit:()=>editText(item()),remove:()=>move('remove'),front:()=>move('front'),back:()=>move('back')
    }
    function move(op){
      const o=item()
      if(!o)return
      const old=snapshot();doc.items.splice(doc.items.indexOf(o),1)
      if(op==='front')doc.items.push(o)
      else if(op==='back')doc.items.unshift(o)
      else selected=''
      commit(old)
    }
    $('#bdDocs').onchange=e=>{currentId=e.target.value;render(root)}
    host.addEventListener('click',e=>{
      const key=e.target.closest('[data-bd]')?.dataset.bd
      if(key&&ops[key]&&!busy&&!drag)ops[key]()
    })
  }
  window.board={render,openProject(id){requestedProject=id;B.go('board')}}
})()
