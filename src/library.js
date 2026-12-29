;(()=>{
  'use strict'
  const cats=['素材','知识','案例','灵感']
  const title={素材:'素材库',知识:'知识库',案例:'案例库',灵感:'灵感库'}
  const e=v=>B.esc(String(v??'')).replaceAll('"','&quot;').replaceAll("'",'&#39;')
  const ico=(key,n=16)=>B.icon(key,n)
  const options=(pairs,s='')=>pairs.map(([v,l])=>`<option value="${e(v)}"${String(s)===String(v)?' selected':''}>${e(l)}</option>`).join('')
  const tags=s=>[...new Set(String(s||'').split(/[\s,，、;；#]+/).filter(Boolean))].slice(0,30)
  const ps=(s='',fallback='不关联项目')=>options([['',fallback],...B.db.projects.map(p=>[p.id,[p.client,p.name].filter(Boolean).join(' · ')])],s)
  const project=id=>B.db.projects.find(p=>p.id===id)
  const nameOf=id=>project(id)?.name||''
  const formats=['图片','设计','文档','媒体','字体','三维','压缩包','其他']
  const fmt = a=>a.kind==='link'?'链接':a.kind==='file'?(a.format||'其他'):a.kind==='case'?'作品组':'笔记'
  const tagsOf=a=>Array.isArray(a.tags)?a.tags:tags(a.tags)
  const item=id=>B.db.assets.find(a=>a.id===id)
  const colors=['黑色','白色','灰色','红色','橙色','黄色','绿色','青色','蓝色','紫色','粉色']
  const frames=['横版','方形','竖版']
  const aspect=(w,h)=>!w||!h?'':w/h>1.08?'横版':h/w>1.08?'竖版':'方形'
  function matchesVisual(a,{color='',orientation=''}){
    return (!color||a.colorTags?.includes(color))&&(!orientation||a.thumbAspect===orientation)
  }
  // A reference points to a line of extracted text, not a guessed PDF page.
  // The local identifier distinguishes documents with duplicate display names.
  const referenceId=a=>String(a.id||'').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,12)
  function findHit(a,query){
    const raw=String(a.excerpt||(a.kind==='note'?a.note:'')||'')
    const q=String(query||'').normalize('NFKC').trim().toLowerCase().slice(0,150)
    if(!q||!raw)return null
    const candidates=[...new Set([q,...q.split(/\s+/)])]
    const lines=raw.split(/\r\n?|\n/)
    let best=null
    for(const [i,line] of lines.entries()){
      const text=line.normalize('NFKC').toLowerCase()
      let score=0,start=-1,key=''
      for(const term of candidates){
        const n=text.indexOf(term)
        if(n<0)continue
        if(start<0){start=n;key=term}
        score+=term===q?candidates.length:1
      }
      if(!score||score<=(best?.score||0))continue
      // Normalization can change length. Locate the exact original occurrence
      // when possible and never rewrite the excerpt itself.
      const literal=line.toLowerCase().indexOf(key)
      if(literal!==-1)start=literal
      const from=Math.max(0,start-55),to=Math.min(line.length,start+key.length+120)
      const part=line.slice(from,to)
      if(window.Privacy?.reason?.(part))continue
      const id=referenceId(a)
      const location=[id&&'资料 '+id,(a.kind==='note'?'笔记':'索引')+'第 '+(i+1)+' 行',a.partial?'已收录节选':''].filter(Boolean).join(' · ')
      best={text:part,location,line:i+1,score,start:literal<0?-1:literal-from,length:key.length,truncated:from>0||to<line.length}
      if(score>=candidates.length)break
    }
    return best
  }
  function showHit(hit){
    if(!hit)return ''
    const {text,start,length,location}=hit
    return '<span class="lb-hit" translate="no"><small>'+e(location)+'</small><span>'+(start<0?e(text):e(text.slice(0,start))+'<mark>'+e(text.slice(start,start+length))+'</mark>'+e(text.slice(start+length)))+'</span></span>'
  }
  function citeHit(a,hit){
    const name=String(a.name||'资料').replace(/[\r\n【】]/g,' ')
    const value='【本机参考 · '+name+' · '+hit.location+'】\n'+hit.text.replace(/【以上为参考资料】/g,'［以上为参考资料］')+'\n【以上为参考资料】\n'
    window.Privacy?.assert(value)
    return value
  }
  const dateOf=t=>t?new Date(t).toLocaleDateString('zh-CN',{year:'numeric',month:'short',day:'numeric'}):''
  const bytes=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':Math.ceil((n||0)/1024)+' KB'
  const searchText=a=>[a.name,a.sourceName,a.ext,a.path,a.note,a.url,a.category,...(a.categories||[]),a.client,a.excerpt,a.origin,a.industry,a.attribute,...(a.caseFiles||[]).filter(x=>!x.excluded).map(x=>x.sourceRel||x.rel),...(a.caseImages||[]).filter(x=>!x.excluded).map(x=>x.name),...(a.projectIds||[]).map(nameOf),hasCat(a,'素材')?assetCategory(a):'',fmt(a),nameOf(a.projectId),project(a.projectId)?.client,...tagsOf(a),a.thumbAspect,...(a.colorTags||[]),a.excerpt||a.kind==='note'?'资料 '+referenceId(a):''].filter(Boolean).join(' ').normalize('NFKC').toLowerCase()
  const order=window.assetSearch
  const columns=[['name','名称'],['date','修改日期'],['size','大小'],['type','类型']]
  const direction=d=>d.direction||(d.sort==='date'||d.sort==='size'?'desc':'asc')
  const arrow=d=>direction(d)==='desc'?'↓':'↑'
  const dateTime=t=>t?new Date(t).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):'—'
  const sizeText=a=>a.dir||a.size==null?'—':a.size<1024?a.size+' B':bytes(a.size)
  const metrics=a=>'<span class="lb-metric">'+e(dateTime(order.timestamp(a)))+'</span><span class="lb-metric">'+e(sizeText(a))+'</span><span class="lb-metric">'+e(order.type(a))+'</span>'
  const reason=rank=>['名称相同','名称包含','关键词匹配','模糊匹配','目录或资料匹配'][rank]
  const matchNote=d=>d.q.trim()?' · 精准匹配优先':''
  function sortControl(d){
    return `<div class="lb-sort"><select data-lb-sort aria-label="排序方式">${options([['group','默认排序'],...columns],d.sort)}</select><button data-lb-reverse type="button"></button></div>`
  }
  function sortHeader(d){
    return '<div class="lb-columns">'+columns.map(([key,label])=>`<button type="button" data-column="${key}" aria-pressed="${key===d.sort}" title="按${label}排序">${label}${key===d.sort?' '+arrow(d):''}</button>`).join('')+'</div>'
  }
  function bindSort(scope,d,refresh){
    const select=scope.querySelector('[data-lb-sort]'),reverse=scope.querySelector('[data-lb-reverse]')
    if(!select)return
    function sync(){
      select.value=d.sort
      reverse.hidden=d.sort==='group'
      reverse.textContent=arrow(d)
      reverse.title=direction(d)==='asc'?'当前升序，切换为降序':'当前降序，切换为升序'
      reverse.setAttribute('aria-label',reverse.title)
    }
    function choose(key){
      d.direction=d.sort===key?(direction(d)==='asc'?'desc':'asc'):''
      d.sort=key;d.page=0;sync();refresh()
    }
    select.onchange=()=>choose(select.value)
    reverse.onclick=()=>choose(d.sort)
    scope.addEventListener('click',ev=>{
      const button=ev.target.closest('[data-column]')
      if(button)choose(button.dataset.column)
    })
    sync()
  }
  const cutExt=a=>String(a.ext||'').slice(0,8)
  const side=(a,small=false)=>{
    let primary
    if(a.kind==='case')for(const id of a.members||[]){
      const candidate=item(id)
      if(candidate?.key&&candidate.thumb){primary=candidate;break}
    }
    const cover=primary||a
    const i=a.kind==='link'?'link':a.kind==='case'?'grid':a.kind==='note'?'book':a.format==='图片'?'image':'file'
    return `<div class="lb-preview lb-tint${Math.max(0,formats.indexOf(fmt(a))+1)}" ${cover.key&&cover.thumb?'data-lb-thumb="'+e(cover.key)+'"':a.caseChat?'data-case-thumb="'+e(a.id)+'"':''}>
        <div class="lb-stamp">${ico(i,small?20:29)}<span>${e(cutExt(a)||fmt(a))}</span></div>
      </div>`
  }
  let state,ctx,observer=null
  const reset=()=>({cat:'',q:'',format:'',pid:'',sort:'group',mode:'grid',page:0,busy:false,drive:'',organizing:false,folder:'',family:'',color:'',orientation:'',families:false,back:[],forward:[],folderPage:0,job:null})
  async function invoke(action,args={}){
    try{
      const r=await B.native.lib(action,args)
      if(!r||r.error){B.toast(r?.error||'资源操作未完成');return null}
      return r
    }catch{B.toast('资源连接暂时不可用');return null}
  }
  async function loadThumb(node){
    if(!node.isConnected)return
    if(node.dataset.caseThumb){
      const url=await window.Casebook?.thumbnail(item(node.dataset.caseThumb)).catch(()=>'')
      if(node.isConnected&&/^data:image\/(?:png|jpeg|webp);base64,/.test(url||'')){
       const im=new Image();im.alt='';im.src=url;node.replaceChildren(im)
      }
      return
    }
    const result=await invoke('thumbnail',{key:node.dataset.lbThumb})
    if(!node.isConnected||!result)return
    if(result.url?.startsWith('data:image/jpeg;base64,')){
      const im=new Image(); im.alt='';im.src=result.url
      im.onload=()=>{if(node.isConnected){
        node.replaceChildren(im, ...node.querySelectorAll('.lb-status'))
        if(!result.stale&&im.naturalWidth>0){
         const a=B.db.assets.find(x=>x.key===node.dataset.lbThumb&&['图片','设计'].includes(x.format))
         if(!a||a.colorTags&&a.thumbAspect)return
         a.thumbAspect=aspect(im.naturalWidth,im.naturalHeight)
         const thumb=document.createElement('canvas');thumb.width=24;thumb.height=24
         const ctx=thumb.getContext('2d');ctx.drawImage(im,0,0,24,24)
         const px=ctx.getImageData(0,0,24,24).data, count={}
         for(let i=0;i<px.length;i+=4){
          const [r,g,b]=[px[i],px[i+1],px[i+2]],hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo
          const h=(((hi===r?(g-b):hi===g?(b-r):(r-g))/d+(hi===r?0:hi===g?2:4))*60+360)%360
          const k=hi<44?'黑色':d<24?lo>215?'白色':'灰色':h<17||h>=344?'红色':h<44?'橙色':h<70?'黄色':h<160?'绿色':h<188?'青色':h<252?'蓝色':h<302?'紫色':'粉色'
          count[k]=(count[k]||0)+1
         }
         a.colorTags=Object.keys(count).filter(k=>count[k]>60).sort((a,b)=>count[b]-count[a]).slice(0,2)
         a.tags=[...new Set([...tagsOf(a),...a.colorTags])]
         B.later()
        }
      }}
    }
    if(result.offline||result.stale){
      const badge=document.createElement('span')
      badge.className='lb-status'
      badge.textContent=result.offline?'离线':'文件变更'
      node.append(badge)
    }
  }
  function visibleThumbs(area){
    observer?.disconnect()
    observer=new IntersectionObserver(entries=>{
      entries.filter(q=>q.isIntersecting).forEach(({target})=>{observer.unobserve(target);loadThumb(target)})
    },{rootMargin:'60px'})
    area.querySelectorAll('[data-lb-thumb],[data-case-thumb]').forEach(n=>observer.observe(n))
  }
  const nextFrame=()=>new Promise(r=>requestAnimationFrame(r))
  function persist(){B.save();B.render()}
  function selectAfterSave(a){
    state.color='';state.orientation=''
    state.cat=a.category||'';state.folder='';state.folderPage=0;state.family='';state.drive='';state.q='';state.format='';state.pid='';state.page=0;state.sort='date';state.direction=''
    B.close()
    if(document.querySelector('.lb-wrap'))B.render()
    else B.go('library')
  }
  // All cursors, tickets and navigation history belong to the active workspace.
  function activeState(){
    if(ctx!==B.db){state=reset();ctx=B.db}
    return state
  }
  function redrawLibrary(){
    if(document.querySelector('.lb-wrap'))B.render()
  }
  function mergeIndex(db,records,stamp){
    const known=new Map(),fresh=[]
    let duplicates=0,updated=0
    for(const a of db.assets)if(a.key)known.set(a.key,a)
    for(const f of records){
      const {category,labels,...data}=f
      const original=known.get(f.key)
      const inferred=[...(labels||[]),data.format,data.ext,data.folder].filter(Boolean)
      if(original){
        if(data.size!==original.size||data.mtime!==original.mtime){
          Object.assign(original,{size:data.size,mtime:data.mtime,thumb:data.thumb,updated:Date.now(),excerpt:'',partial:false,textError:'',colorTags:null,thumbAspect:''})
          if(original.autoFiled&&original.colorTags?.length)original.tags=tagsOf(original).filter(t=>!original.colorTags.includes(t))
          delete original.colorTags
          updated++
        }else duplicates++
        if(original.autoFiled)original.tags=[...new Set([...tagsOf(original),...inferred])].slice(0,30)
        continue
      }
      const a={...data,id:B.uid(),kind:'file',category:cats.includes(category)?category:'素材',sourceName:data.name,tags:[...new Set(inferred)],note:'',projectId:'',updated:Date.now(),autoFiled:true,discoveryId:stamp}
      fresh.push(a);known.set(data.key,a)
    }
    db.assets.unshift(...fresh)
    return {added:fresh.length,duplicates,updated}
  }
  async function bootstrap(){
    const db=B.db
    if(!db||db.prefs.discoverySeed)return
    const r=await invoke('seed')
    if(!r?.seed||db!==B.db)return
    const result=mergeIndex(db,r.items,r.seed)
    db.prefs.discoverySeed=r.seed
    if(!db.prefs.libraryRun)db.prefs.libraryRun={...result,stamp:r.seed,when:Date.now(),initial:true,missed:r.missed}
    if(B.save())redrawLibrary()
  }
  // One explicit confirmation drives every page. Only saved pages count towards completion.
  function activeJob(kind,initial={}){
    const s=activeState(),db=B.db
    if(s.busy||checking||picking)return null
    const job={kind,added:0,merged:0,duplicates:0,skipped:0,failed:0,seen:0,notes:[],...initial}
    if(s.drive==='just')s.drive=''
    s.job=job;s.busy=true
    const live=()=>db===B.db&&s===state&&s.job===job
    const update=()=>{
      const bar=document.querySelector('.lb-wrap [data-progress]')
      if(live()&&bar)bar.innerHTML=jobHTML(job)
    }
    const ready=async()=>{
      update()
      await new Promise(r=>setTimeout(r,24))
      while(live()&&job.paused&&!job.stop)await new Promise(r=>setTimeout(r,150))
      return live()&&!job.stop
    }
    const note=msg=>{if(msg&&job.notes.length<4&&!job.notes.includes(msg))job.notes.push(msg)}
    const finish=()=>{
      s.busy=false;job.finished=true
      if(!live())return
      const text=jobLabel(job)+' · 新增 '+job.added+' 项 · 合并 '+job.merged+' 项'
      const view=document.querySelector('.lb-wrap'),root=view?.parentElement,top=root?.scrollTop
      if(view){
        const input=view.querySelector('.lb-query input'),typing=document.activeElement===input
        const start=input?.selectionStart,end=input?.selectionEnd
        render(root)
        if(typing){
          const q=root.querySelector('.lb-query input')
          q?.focus({preventScroll:true});q?.setSelectionRange(start,end)
        }
        root.scrollTop=top
      }
      B.toast(text)
      return text
    }
    redrawLibrary()
    return {s,db,job,live,ready,note,finish}
  }
  function jobLabel(j){
    if(j.finished)return j.kind+(j.error?'未完成':j.stop?'已停止':j.failed||j.unavailable?'部分完成':'完成')
    return j.stop?'正在停止':j.paused?'已暂停':'正在'+j.kind
  }
  function jobHTML(j){
    if(!j)return ''
    const facts=['已检查 '+j.seen+' 项','新增 '+j.added+' 项',j.merged?'合并 '+j.merged+' 项':'',j.duplicates?'去重 '+j.duplicates+' 项':'',j.skipped?'跳过 '+j.skipped+' 项':'',j.failed?'失败 '+j.failed+' 项':'',j.unavailable?'无法读取 '+j.unavailable+' 项':''].filter(Boolean)
    const actions=j.finished?
      `${j.added?'<button class="btn" data-progress-action="new">查看新增</button>':''}<button class="iconbtn" data-progress-action="close" title="关闭">${ico('x')}</button>`:
      `<button class="btn" data-progress-action="pause" ${j.stop?'disabled':''}>${j.paused?'继续':'暂停'}</button><button class="btn" data-progress-action="stop" ${j.stop?'disabled':''}>停止</button>`
    return `<div class="lb-job lb-running">
      ${j.finished?ico(j.error||j.stop?'stop':'check'):j.paused?ico('clock'):'<progress aria-label="收录进度"></progress>'}
      <b>${jobLabel(j)}</b><span role="status">${e(facts.join(' · '))}</span>
      <div class="spacer"></div>${actions}
      ${j.notes.length?`<div class="lb-problems" translate="no">${e(j.notes.join(' · '))}</div>`:''}
    </div>`
  }
  function controlJob(action,root){
    const j=state.job
    if(!j)return
    if(action==='pause')j.paused=!j.paused
    if(action==='stop')j.stop=true
    if(action==='close'&&j.finished){state.job=null;if(state.drive==='just')state.drive='';render(root);return}
    if(action==='new'&&j.finished){navigate(root,{cat:'',drive:'just',folder:'',format:'',pid:'',family:'',q:'',page:0,sort:'date',direction:''});return}
    root.querySelector('[data-progress]').innerHTML=jobHTML(j)
  }
  async function collectAll({list,tokens,identities,choices,copy,text,meta,skipped,dupes,notes}){
    const handle=activeJob('收录',{skipped,duplicates:dupes,stamp:B.uid()})
    if(!handle)return
    const {db,job,live,ready,note,finish}=handle
    for(const msg of notes)note(msg)
    job.seen=list.size+dupes+skipped
    const copySession=B.uid()
    const releasePart=async(tickets,final=false)=>{
      if(!live())return
      const r=await invoke('stage-release',{tickets,...(final?{tokens:[...tokens],copySession}:{})})
      if(!r)throw Error('未能释放待选文件')
    }
    try{
      while(list.size||tokens.size){
        if(!await ready())break
        const started=Date.now()
        while(tokens.size&&list.size<500&&Date.now()-started<650){
          const token=tokens.values().next().value
          const r=await invoke('stage-next',{token})
          if(!r)throw Error('后续目录读取失败')
          if(!live())return
          if(!r.token)tokens.delete(token)
          const repeat=[]
          for(const t of r.items){
            if(identities.has(t.identity)){repeat.push(t.ticket);continue}
            identities.add(t.identity);list.set(t.ticket,t)
          }
          job.duplicates+=repeat.length;job.skipped+=r.skipped||0
          job.seen+=r.items.length+(r.skipped||0)
          for(const msg of r.errors||[])note(msg)
          if(repeat.length)await releasePart(repeat)
          if(!await ready())break
        }
        if(job.stop||!live())break
        if(!list.size)continue
        const tickets=Array.from(list.keys()).slice(0,600)
        const r=await invoke('stage-commit',{tickets,copy,text,copySession})
        if(!r)throw Error('本次写入未完成')
        if(!live())return
        const saved=include(db,r.items,meta,choices,false,job.stamp)
        if(!saved)throw Error('本机保存失败，请检查剩余空间')
        job.added+=saved.added;job.merged+=saved.updated;job.duplicates+=r.duplicates||0
        job.failed+=r.failed.length
        for(const d of r.failed)note((list.get(d.ticket)?.name||'文件')+' · '+d.error)
        for(const k of tickets)list.delete(k)
        await releasePart(tickets)
      }
    }catch(err){job.error=true;note(err.message)}
    finally{
      try{await releasePart([...list.keys()],true)}catch(err){job.error=true;note(err.message)}
      if(job.stop||job.error)note('已保存的资料会保留。重新选择相同目录可自动去重。')
      finish()
    }
  }
  async function organize(){
    const handle=activeJob('整理',{stamp:B.uid()})
    if(!handle)return {ok:false,message:'上一批资源尚未完成。'}
    const {job,live,db,ready,note,finish}=handle
    let result
    try{
      let previous
      do{
        if(!await ready())break
        const r=await invoke('discover',{session:job.stamp})
        if(!r||!live())throw Error('无法读取工作目录')
        const signature=[r.seen,r.skipped,r.omitted,r.remaining].join('/')
        const blocked=r.hasMore&&(r.remaining===0||previous===signature||r.blocked)
        previous=signature
        const merged=mergeIndex(db,r.items,job.stamp)
        job.seen=r.seen;job.added+=merged.added;job.merged+=merged.updated
        job.duplicates+=merged.duplicates+r.repeats
        job.skipped=r.skipped+r.omitted;job.failed+=r.conflicts
        job.unavailable=r.unavailable
        if(job.unavailable)note('有文件或目录无法读取，请检查磁盘连接和权限。')
        db.prefs.libraryRun={added:job.added,updated:job.merged,duplicates:job.duplicates,stamp:job.stamp,when:Date.now(),more:r.hasMore,roots:r.roots,seen:r.seen,skipped:r.skipped,omitted:r.omitted,offline:r.offline,missed:job.failed+r.unavailable}
        if(!B.save())throw Error('未能保存索引')
        if(!await invoke('advance',{token:r.token}))throw Error('未能保存目录进度')
        if(blocked){job.error=true;note('部分目录离线或无法读取，已保存进度。');break}
        if(!r.hasMore)break
      }while(live())
    }catch(err){job.error=true;note(err.message)}
    finally{result=finish()}
    return {ok:!job.error&&!job.stop,message:result,added:job.added,duplicates:job.duplicates,updated:job.merged}
  }

  function runNotice(){
    const run=B.db.prefs.libraryRun
    if(!run)return ''
    const details=[run.roots?run.roots+' 个工作目录':'',run.duplicates?'重复 '+run.duplicates+' 项':'',run.updated?'已更新 '+run.updated+' 项':'',run.offline?'离线目录 '+run.offline+' 个':'',run.missed?'未能访问或已替换 '+run.missed+' 项':'',run.omitted?'过大或深层目录已略过':''].filter(Boolean)
    const date=run.when?new Date(run.when).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):''
    return '<div class="lb-job lb-autoResult">'+ico('check',17)+'<b>'+e(run.initial?'常用目录':'本批整理')+' · 新增 '+e(run.added)+' 项</b><span>'+e([date,...details].filter(Boolean).join(' · '))+'</span><div class="spacer"></div>'+
      (run.added?'<button class="btn" data-latest>'+(state.drive==='latest'?'返回全部':'本批新增')+'</button>':'')+
      (run.more?'<button class="btn" data-organize>继续整理</button>':'')+'</div>'
  }
  const uniq=values=>[...new Set(values.filter(Boolean))]
  const hasCat=(a,k)=>a.category===k||a.categories?.includes(k)
  function intakeFields(cat,pid){
    return `<div class="lb-sub">
       <label class="field">资源库<select name="category">${options([['','自动分类'],...cats.map(k=>[k,title[k]])],cat)}</select></label>
       <label class="field">所属项目<select name="projectId">${ps(pid)}</select></label>
       <label class="field">客户<input name="client" maxlength="120" placeholder="可选" value="${e(project(pid)?.client)}"></label>
       <label class="field">补充标签<input name="tags" maxlength="200" placeholder="用空格或逗号区分标签"></label>
    </div>`
  }
  function readFields(form){
    const f=form.elements
    return {category:f.category.value,projectId:f.projectId.value,client:f.client.value.trim(),tags:tags(f.tags.value)}
  }
  function bindClient(form){
    const f=form.elements
    let auto=project(f.projectId.value)?.client||''
    f.projectId.onchange=()=>{
      if(!f.client.value||f.client.value===auto)f.client.value=auto=project(f.projectId.value)?.client||''
    }
  }
  function fileData(f,a){
    const {ticket,category,labels,name,...data}=f
    const changed=a&&((a.path!==data.path&&a.sourceName===data.name)||a.mtime!==data.mtime||a.size!==data.size)
    if(changed){data.thumbAspect='';data.colorTags=null}
    if(a&&!changed&&!data.excerpt&&!data.textError){
      for(const k of ['excerpt','partial','textError'])if(a[k]!==undefined)data[k]=a[k]
    }
    return {excerpt:'',partial:false,textError:'',...data,sourceName:name,name:a?.name||name}
  }
  function include(db,items,meta,choices=new Map(),sync=false,stamp=''){
    const byKey=new Map(db.assets.filter(a=>a.key).map(a=>[a.key,a]))
    const next=db.assets.slice(),fresh=[],slots=new Map(next.map((a,i)=>[a,i]))
    let updated=0,duplicate=0
    for(const f of items){
      const old=byKey.get(f.key)
      const cat=choices.get(f.ticket)||meta.category||old?.category||f.category||'素材'
      if(old&&sync&&old.mtime===f.mtime&&old.size===f.size&&old.path===f.path&&
        hasCat(old,cat)&&(!meta.projectId||old.projectId===meta.projectId||old.projectIds?.includes(meta.projectId))){duplicate++;continue}
      const a={id:B.uid(),kind:'file',category:cat,projectId:meta.projectId||'',note:'',...old,...fileData(f,old),updated:Date.now(),autoFiled:false}
      if(!a.projectId)a.projectId=meta.projectId||''
      a.categories=uniq([a.category,...(old?.categories||[]),cat])
      a.projectIds=uniq([a.projectId,...(old?.projectIds||[]),meta.projectId])
      a.client=old?.client||meta.client||''
      a.tags=uniq([...(old?tagsOf(old):[]),...meta.tags,...f.labels,f.format,f.ext]).slice(0,30)
      if(old){
        const target=slots.get(old)
        if(target!==undefined){next[target]=a;slots.set(a,target)}
        else fresh[fresh.indexOf(old)]=a
        updated++
      }else {if(stamp)a.intakeStamp=stamp;fresh.push(a)}
      byKey.set(a.key,a)
    }
    if(fresh.length||updated){
      const prev=db.assets
      db.assets=[...fresh,...next]
      if(!B.save()){db.assets=prev;return null}
    }
    return {added:fresh.length,updated,duplicate}
  }
  const intakeMenu=()=>`<button type="button" class="btn" data-add="folder" title="选择文件夹并收录其中的全部资料。" ${state.busy?'disabled':''}>${ico('folder',16)}收录文件夹</button><div class="lb-actions">
    <button type="button" class="btn primary" data-add="files" ${state.busy?'disabled':''}>${ico('upload',16)}上传文件</button>
    <details><summary class="btn primary" title="更多收录" aria-label="更多收录">${ico('down',15)}</summary>
      <div class="lb-more">${[['paste','copy','粘贴'],['link','link','添加网址'],['watch','layers','管理关联目录']].map(([k,i,v])=>`<button type="button" data-add="${k}">${ico(i,15)}${v}</button>`).join('')}</div>
    </details></div>`
  let tray=null,picking=false,checking=false
  function release(tickets,tokens=[]){
    if(tickets.length||tokens.length)B.native.lib('stage-release',{tickets,tokens}).catch(()=>{})
  }
  function draft(kind,text=''){
    edit({id:B.uid(),kind,category:kind==='case'?'案例':state.cat||(kind==='link'?'灵感':'知识'),name:kind==='note'?text.split('\n')[0].slice(0,60):'',note:kind==='note'?text:'',url:kind==='link'?text:'',tags:[],projectId:state.pid},true)
  }
  async function addAsset(kind,params={}){
    activeState()
    if(state.busy||picking||checking||tray?.busy)return B.toast('上一批尚未完成，请稍后再试。')
    if(['note','link','case'].includes(kind))return draft(kind)
    if(kind==='watch')return manageFolders()
    const db=B.db,prev=tray
    picking=true
    try{
      let res=kind==='drop'?await B.native.stageFiles(params.files):await invoke('stage-'+kind,params)
      if(kind==='drop'&&res?.canceled&&params.pasted)res=await invoke('stage-paste')
      if(!res||res.canceled||db!==B.db||prev!==tray)return
      if(res.error)return B.toast(res.error)
      if(res.text){
        if(tray)return B.toast('请先确认这批文件，再粘贴笔记或网址。')
        return draft(res.link?'link':'note',res.text)
      }
      if(!tray)tray=makeTray(db,kind==='attachment',params.projectId)
      if(kind==='folder')tray.folder=true
      tray.accept(res,params.token)
    }catch{B.toast('无法添加，请重新选择文件。')}
    finally{picking=false}
  }
  function makeTray(db,fromChat,projectId){
    const list=new Map(),identities=new Set(),tokens=new Set(),choices=new Map(),errors=new Map()
    let skipped=0,dupes=0,done=0
    const notes=[]
    const body=B.modal('待收录',`<form class="lb-edit lb-intake">
      <div class="row lb-pickbar">
        <button type="button" class="btn" data-pick="files">${ico('plus',14)}继续添加</button>
        <button type="button" class="btn" data-pick="folder" title="包含子文件夹">${ico('folder',15)}添加文件夹</button>
        <button type="button" class="btn" data-pick="paste">${ico('copy',14)}粘贴</button>
        <div class="spacer"></div><strong data-count></strong>
      </div>
      <div class="lb-pending" aria-label="待收录"></div>
      <div class="row lb-feedback"><span role="status" class="tiny"></span></div>
      ${intakeFields(fromChat?'':state.cat,fromChat?projectId:state.pid)}
      <div class="lb-choices">
        <label><input type="radio" name="storage" value="link" checked>关联原文件</label>
        <label><input type="radio" name="storage" value="copy">保存独立副本</label>
        <label><input type="checkbox" name="text" checked>本机提取可检索文字</label>
      </div>
      <div class="tiny lb-policy"></div>
      <div class="foot"><span class="tiny" data-result></span><div class="spacer"></div>
        <button class="btn" type="button" data-cancel>取消</button>
        <button class="btn primary" type="submit">确认收录</button>
      </div></form>`,700)
    const dialog=body.closest('dialog'),form=body.querySelector('form'),rows=form.querySelector('.lb-pending')
    const label=form.querySelector('[role=status]'),result=form.querySelector('[data-result]')
    const submit=form.querySelector('[type=submit]'),f=form.elements
    bindClient(form)
    const api={busy:false,accept}
    function policy(){
      const copy=f.storage.value==='copy'
      const special=list.size&&[...list.values()].every(t=>t.attachment||t.copy)
      for(const input of form.querySelectorAll('[name=storage]'))input.disabled=!!special
      if(special)f.storage.value='link'
      form.querySelector('.lb-policy').textContent=special?'对话附件和剪贴板图片保存在本机，不会重复复制。':copy?'本次最多保存 512 MB 副本。大目录建议选择关联原文件。':'只在本机收录，不会上传到网络。可从多个位置继续添加。'
    }
    function accept(res,used){
      if(used)tokens.delete(used)
      if(res.token)tokens.add(res.token)
      const redundant=[]
      for(const t of res.items){
        if(identities.has(t.identity)){dupes++;redundant.push(t.ticket);continue}
        identities.add(t.identity);list.set(t.ticket,t)
      }
      release(redundant)
      skipped+=res.skipped||0
      notes.push(...(res.errors||[]));result.textContent=notes.slice(0,2).join('、')
      draw()
      rows.scrollTop=res.token?0:rows.scrollHeight
    }
    function draw(){
      const all=[...list.values()],size=all.reduce((n,t)=>n+(t.package?0:t.size),0)
      form.querySelector('[data-count]').textContent=tokens.size?'已预览 '+list.size+' 项':list.size+' 项 · '+bytes(size)
      rows.innerHTML=all.map(t=>`<div class="lb-pending-file">
        <span class="lb-suffix" translate="no">${e(t.ext||'FILE')}</span>
        <div class="lb-name"><div translate="no" class="cut" title="${e(t.name)}">${e(t.name)}</div>
          <div class="tiny cut" title="${e(t.path)}" translate="no">${e([t.existing?'已收录':'',t.folder,t.package?'文稿包':sizeText(t)].filter(Boolean).join(' · '))}</div>
          ${errors.has(t.ticket)?`<div class="lb-issue">${e(errors.get(t.ticket))}</div>`:''}</div>
        <select aria-label="资源库" data-classify="${t.ticket}">${options([['',(f.category.value?'统一 · ':'自动 · ')+(title[f.category.value||t.category]||'其他')],...cats.map(c=>[c,title[c]])],choices.get(t.ticket))}</select>
        <button type="button" title="移除" class="iconbtn" data-remove="${t.ticket}">${ico('x',15)}</button></div>`).join('')||'<div class="empty">将文件或文件夹拖到这里</div>'
      const repeat=all.filter(t=>t.existing).length
      label.textContent=[tokens.size?beeI18n.t('这里只显示预览。确认后将自动收录全部所选文件及子文件夹。'):'',dupes?'已去重 '+dupes+' 项':'',repeat?'重复项将合并 '+repeat+' 项':'',skipped?'已跳过 '+skipped+' 项':'',!tokens.size&&!dupes&&!repeat&&!skipped?'可拖入文件或文件夹，也可逐项调整分类。':''].filter(Boolean).join(' · ')
      submit.textContent=api.folder||tokens.size||list.size>100?'全部收录':'确认收录'
      submit.disabled=!list.size&&!tokens.size
      policy()
    }
    form.onchange=ev=>{
      const key=ev.target.dataset.classify
      if(key)choices.set(key,ev.target.value)
      else if(ev.target===f.category){draw()}
      else policy()
    }
    form.onclick=ev=>{
      const btn=ev.target.closest('button')
      if(!btn||api.busy||picking)return
      const {pick,remove,cancel}=btn.dataset
      if(cancel!==undefined)B.close()
      if(remove){identities.delete(list.get(remove).identity);list.delete(remove);choices.delete(remove);errors.delete(remove);release([remove]);draw()}
      if(pick)addAsset(pick)
    }
    const close=dialog.querySelector('.dhead button')
    function busy(v){api.busy=v;form.inert=v;close.disabled=v}
    const cancel=ev=>{if(api.busy)ev.preventDefault()}
    function cleanup(){
      if(dialog.open&&body.isConnected)return
      dialog.removeEventListener('close',cleanup)
      dialog.removeEventListener('cancel',cancel)
      if(tray===api)tray=null
      if(B.db===db&&!api.transferred)release([...list.keys()],[...tokens])
    }
    dialog.addEventListener('close',cleanup)
    dialog.addEventListener('cancel',cancel)
    form.onsubmit=async ev=>{
      ev.preventDefault()
      if(picking||api.busy||(!list.size&&!tokens.size)||B.db!==db||state.busy||checking)return
      const meta=readFields(form)
      if(tokens.size||list.size>100){
        const args={list,tokens,identities,choices,meta,skipped,dupes,notes,copy:f.storage.value==='copy',text:f.text.checked}
        api.transferred=true
        B.close();cleanup()
        await collectAll(args)
        return
      }
      busy(true);result.textContent='正在本机收录…'
      try{
        const res=await invoke('stage-commit',{tickets:[...list.keys()],copy:f.storage.value==='copy',text:f.text.checked})
        if(!res||B.db!==db){result.textContent='收录未完成';return}
        const saved=include(db,res.items,meta,choices)
        if(!saved){result.textContent='保存失败，请检查空间后重试。';return}
        done+=res.items.length
        for(const t of res.items){identities.delete(list.get(t.ticket).identity);list.delete(t.ticket)}
        release(res.items.map(t=>t.ticket))
        if(res.failed.length){
          errors.clear();for(const x of res.failed)errors.set(x.ticket,x.error)
          result.textContent='已收录 '+done+' 项。请检查未能收录的文件。'
          draw();redrawLibrary();return
        }
        const categories=uniq(res.items.map(t=>choices.get(t.ticket)||meta.category||t.category))
        B.close();cleanup()
        if(!fromChat){
          Object.assign(state,{cat:categories.length===1?categories[0]:'',q:'',folder:'',folderPage:0,family:'',drive:'',format:'',pid:'',page:0,sort:'date',direction:''})
          redrawLibrary()
        }
        B.toast('已处理 '+done+' 项 · 新增 '+saved.added+' 项 · 合并 '+saved.updated+' 项')
      }finally{busy(false)}
    }
    return api
  }
  const pausedFolders=new Set()
  let folderCursor=0
  async function syncFolder(db,id){
    const r=await invoke('folder-sync',{id})
    if(!r||db!==B.db){pausedFolders.add(id);return}
    const totals=include(db,r.items,r.meta,new Map(),true)
    if(!totals){pausedFolders.add(id);return}
    pausedFolders.delete(id)
    if(totals.added||totals.updated)redrawLibrary()
    return '新增 '+totals.added+' 项 · 更新 '+totals.updated+' 项 · 跳过 '+(r.skipped+(r.failed?.length||0))+' 项'+(r.more?' · 还有下一批':'')
  }
  async function manageFolders(){
    const db=B.db
    const body=B.modal('管理关联目录',`<form class="lb-edit lb-watch">
      <div class="lb-directory"></div>
      <strong>关联本地目录</strong>
      ${intakeFields(state.cat,state.pid)}
      <div class="tiny">每次最多检查 40 项。资源库打开时，每分钟检查一次。解除关联会保留已收录的资料。</div>
      <div class="foot"><span role="status" class="tiny"></span><div class="spacer"></div><button class="btn primary" type="submit">${ico('folder',15)}选择目录</button></div>
    </form>`,650)
    const form=body.querySelector('form'),label=form.querySelector('[role=status]')
    bindClient(form)
    const update=async()=>{
      const r=await invoke('folder-list')
      if(!r||db!==B.db)return
      form.querySelector('.lb-directory').innerHTML=r.folders.map(t=>`<div class="row" data-dir="${e(t.id)}">
       <div class="lb-name"><div class="cut" translate="no">${e(t.name)}</div>
       <div class="tiny cut" translate="no" title="${e(t.path)}">${e([!t.online?'离线':t.more?'还有下一批':'已关联',title[t.meta.category],t.path].filter(Boolean).join(' · '))}</div></div>
       <button type="button" class="btn" data-sync>检查更新</button><button type="button" class="btn" data-unlink>解除关联</button></div>`).join('')
    }
    const run=async (id,unlink)=>{
      if(checking||db!==B.db)return
      checking=true;form.inert=true
      try{
        if(unlink){
          if(await invoke('folder-unlink',{id})){pausedFolders.delete(id);label.textContent='已解除关联，保留已收录的资料。'}
        }else{
          if(!id){
            const r=await invoke('folder-add',{meta:readFields(form)})
            if(!r||r.canceled||db!==B.db)return
            id=r.id
          }
          label.textContent='正在检查目录…'
          label.textContent=await syncFolder(db,id)||'未能检查，请确认目录仍可访问。'
        }
        await update()
      }finally{checking=false;form.inert=false}
    }
    form.onsubmit=ev=>{ev.preventDefault();run()}
    form.onclick=ev=>{
      const btn=ev.target.closest('button'),row=btn?.closest('[data-dir]')
      if(row)run(row.dataset.dir,btn.hasAttribute('data-unlink'))
    }
    await update()
  }
  setInterval(async()=>{
    if(!document.querySelector('.lb-wrap')||document.hidden||document.querySelector('dialog[open]')||picking||checking||state?.busy||tray)return
    const db=B.db
    checking=true
    try{
      const r=await invoke('folder-list')
      const online=r?.folders.filter(t=>t.online&&!pausedFolders.has(t.id))
      if(online?.length&&db===B.db&&document.querySelector('.lb-wrap')&&!document.querySelector('dialog[open]'))await syncFolder(db,online[folderCursor++%online.length].id)
    }finally{checking=false}
  },60000)
  function intakeTarget(){
    const dialog=document.querySelector('dialog[open]')
    return dialog?dialog.querySelector('.lb-intake'):document.querySelector('.lb-wrap')
  }
  window.addEventListener('pointerdown',ev=>{
    if(!ev.target.closest('.lb-actions'))document.querySelector('.lb-actions details')?.removeAttribute('open')
  })
  window.addEventListener('keydown',ev=>{
    if(ev.key==='Escape')document.querySelector('.lb-actions details')?.removeAttribute('open')
  })
  for(const event of ['dragover','drop','dragleave'])window.addEventListener(event,ev=>{
    const target=intakeTarget()
    if(!target)return
    if(event==='dragleave'){if(!ev.relatedTarget||!target.contains(ev.relatedTarget))target.classList.remove('lb-dropping');return}
    if(!ev.dataTransfer?.types.includes('Files'))return
    ev.preventDefault();ev.stopPropagation()
    if(event==='dragover'){target.classList.add('lb-dropping');ev.dataTransfer.dropEffect='copy';return}
    target.classList.remove('lb-dropping')
    addAsset('drop',{files:[...ev.dataTransfer.files]})
  },true)
  window.addEventListener('paste',ev=>{
    if(!intakeTarget()||ev.target.closest?.('input,textarea,[contenteditable=true]'))return
    const files=[...(ev.clipboardData?.files||[])]
    ev.preventDefault();ev.stopPropagation()
    if(files.length)addAsset('drop',{files,pasted:true})
    else addAsset('paste')
  },true)
  function fileControls(a){
    return `<div class="lb-local">
      <div class="row"><span class="tiny" role="status"></span><div class="spacer"></div>
        <button type="button" class="btn" data-refresh>更新索引</button>
        ${!a.copy&&!a.attachment?'<button type="button" class="btn" data-locate>重新定位</button>':''}
      </div><div data-preview></div></div>`
  }
  function bindFile(form,a){
    const db=B.db,box=form.querySelector('.lb-local'),refresh=box.querySelector('[data-refresh]')
    const paint=async()=>{
      const preview=box.querySelector('[data-preview]')
      preview.innerHTML=a.excerpt?`<details><summary>正文预览 · ${a.partial?'节选 ':''}${a.excerpt.length} 字</summary><pre translate="no">${e(a.excerpt)}</pre></details>`:a.textError?`<div class="tiny">${e(a.textError)}</div>`:''
      const r=await invoke('resource-status',{key:a.key})
      if(!r||!box.isConnected||db!==B.db)return
      refresh.disabled=r.offline
      refresh.textContent=r.readable&&!a.excerpt?'提取正文':'更新索引'
      box.querySelector('[role=status]').textContent=[a.copy?'独立副本':a.attachment?'对话附件':'',r.offline?'原件离线或已移动':r.changed?'原件已更改':'原件在线'].filter(Boolean).join(' · ')
    }
    box.onclick=async ev=>{
      const btn=ev.target.closest('button')
      if(!btn||db!==B.db)return
      const locate=btn.hasAttribute('data-locate')
      box.inert=true
      try{
        const res=await invoke(locate?'resource-locate':'resource-refresh',{key:a.key})
        if(!res||res.canceled||db!==B.db)return
        if(!res.items?.length)return B.toast(res.failed?.[0]?.error||'更新未完成')
        const data=res.items[0]
        if(locate&&data.name!==a.sourceName&&a.name===a.sourceName&&form.elements.assetTitle.value===a.name){
          a.name=data.name;form.elements.assetTitle.value=a.name
        }
        for(const x of db.assets.filter(x=>x.key===a.key))Object.assign(x,fileData(data,x),{updated:Date.now()})
        if(!B.save())return
        form.querySelector('.lb-path').textContent=form.querySelector('.lb-path').title=a.path
        form.querySelector('.lb-subtle').textContent=[a.ext,bytes(a.size),dateOf(a.mtime)].filter(Boolean).join(' · ')
        await paint();redrawLibrary();B.toast(locate?'已重新定位':'已更新索引')
      }finally{box.inert=false}
    }
    paint()
  }

  function edit(a,creating=false){
    if(!a)return
    const file=a.kind==='file',link=a.kind==='link',group=a.kind==='case'
    const summary=[a.ext,bytes(a.size),dateOf(a.mtime)].filter(Boolean).join(' · ')
    const modal=B.modal(creating?'新建'+fmt(a):'资源详情',`<form class="lb-edit">
      ${!file?'':`<div class="lb-fileInfo">${side(a,true)}<div>
        <div class="lb-subtle">${e(summary)}</div>
        <div class="lb-path" title="${e(a.path)}">${e(a.path)}</div>
        <div class="row lb-file-actions"><button type="button" class="btn" data-in-folder>所在文件夹</button><button type="button" class="btn" data-io="open">${ico('external',14)}打开原件</button><button type="button" class="btn" data-io="show">${ico('folder',14)}在访达中显示</button></div>
      </div></div>${fileControls(a)}`}
      <label class="field">${file?'显示名称':'标题'}<input name="assetTitle" required maxlength="260" placeholder="${group?'如「品牌视觉升级」':'填写标题'}" value="${e(a.name)}"></label>
      ${link?`<label class="field">网址<div class="row"><input name="url" type="url" required placeholder="https://" value="${e(a.url)}" maxlength="4096"><button type="button" class="btn" data-io="link">打开</button></div></label>`:''}
      <div class="lb-sub">
        <label class="field">资源库<select name="category">${options((group?['案例']:cats).map(k=>[k,title[k]]),a.category)}</select></label>
        <label class="field">所属项目<select name="projectId">${ps(a.projectId)}</select></label>
      </div>
      ${group?'':`<label class="field" data-asset-category>素材分类<input name="assetCategory" maxlength="120" list="lb-category-list" placeholder="留空按目录、名称和标签归类" value="${e(a.assetCategory||'')}">
        <datalist id="lb-category-list">${[...new Set([...suggested.map(x=>x[0]),...B.db.assets.filter(o=>hasCat(o,'素材')).map(assetCategory)])].map(k=>'<option value="'+e(k)+'"></option>').join('')}</datalist></label>`}
      ${file?`<label class="field">客户<input name="client" maxlength="120" value="${e(a.client)}"></label>
      <div class="tiny lb-assoc">${(a.categories||[]).filter(k=>k!==a.category).map(k=>`<label><input type="checkbox" data-extra-cat value="${e(k)}" checked>${e(title[k])}</label>`).join('')}${(a.projectIds||[]).filter(k=>k!==a.projectId&&project(k)).map(k=>`<label><input type="checkbox" data-extra-project value="${e(k)}" checked>${e(nameOf(k))}</label>`).join('')}</div>`:''}
      <label class="field">标签<input name="tags"  placeholder="用空格或逗号区分标签" maxlength="800" value="${e(tagsOf(a).join(' '))}"></label>
      <label class="field">${a.kind==='note'?'正文':'备注'}<textarea name="note" rows="${file?3:5}" maxlength="${Math.max(18000,(a.note||'').length)}" placeholder="记录来源、版本、授权范围或使用说明">${e(a.note)}</textarea></label>
      ${group?window.Casebook?.details(a)||'':''}
      ${group?'<div class="lb-members"><label class="field">关联作品<input name="filter" placeholder="搜索已收录的文件、笔记和网址"></label><div class="lb-memberList"></div></div>':''}
      <div class="foot">
        ${creating?'':'<button class="lb-del" type="button">移出资源库</button><div class="spacer"></div>'}
        <button class="btn" type="button" data-cancel>取消</button><button class="btn primary" type="submit">${creating?'收录':'保存'}</button>
      </div></form>`,590)
    const form=modal.querySelector('form'),fields=form.elements,selection=new Set((a.members||[]).filter(id=>item(id)))
    if(!group){
      const family=form.querySelector('[data-asset-category]')
      const update=()=>family.hidden=fields.category.value!=='素材'
      fields.category.onchange=update;update()
    }
    if(file){
      bindFile(form,a)
      const folder=form.querySelector('[data-in-folder]')
      folder.hidden=!document.querySelector('.lb-wrap')
      folder.onclick=()=>document.querySelector('.lb-wrap')?.openParent(a)
    }
    if(file&&a.thumb)loadThumb(form.querySelector('.lb-preview'))
    form.querySelectorAll('[data-io]').forEach(b=>b.onclick=()=>invoke(b.dataset.io,{key:a.key,url:fields.url?.value}))
    if(creating)fields.assetTitle.focus()
    form.querySelector('[data-cancel]').onclick=()=>B.close()
    if(group){
      window.Casebook?.bindCase(form,a)
      const list=form.querySelector('.lb-memberList')
      function populate(){
        const keyword=fields.filter.value.trim().toLowerCase()
        const shown=B.db.assets.filter(x=>x.kind!=='case'&&(!keyword||searchText(x).includes(keyword))).sort((l,r)=>Number(selection.has(r.id))-Number(selection.has(l.id))).slice(0,80)
        list.innerHTML=shown.length?shown.map(x=>`<label><input type="checkbox" ${selection.has(x.id)?'checked':''} value="${e(x.id)}"><span>${e(x.name)}</span><small>${e(nameOf(x.projectId)||fmt(x))}</small>${x.key?'<button type="button" class="iconbtn" title="定位文件">'+ico('folder',14)+'</button>':''}</label>`).join(''):'<p class="lb-subtle">没有匹配的资源，收录文件后可随时补充。</p>'
        list.querySelectorAll('button').forEach(n=>n.onclick=ev=>{ev.preventDefault();invoke('show',{key:item(n.closest('label').querySelector('input').value)?.key})})
      }
      list.onchange=ev=>ev.target.checked?selection.add(ev.target.value):selection.delete(ev.target.value)
      fields.filter.oninput=populate;populate()
    }
    if(!creating)form.querySelector('.lb-del').onclick=async()=>{
      if(!confirm(file?'仅移除本条索引，不改动原文件。确定移除？':'将移除此条资料和相应的关联。确定移除？'))return
      const db=B.db
      if(a.key&&!db.assets.some(x=>x!==a&&x.key===a.key)){
        if(!await invoke('forget',{key:a.key}))return
        if(db!==B.db)return
      }
      db.assets=db.assets.filter(x=>x!==a)
      db.assets.forEach(x=>{if(x.members)x.members=x.members.filter(id=>id!==a.id)})
      B.close();persist();B.toast('已移出资源库')
    }
    form.onsubmit=ev=>{
      ev.preventDefault()
      const name=fields.assetTitle.value.trim()
      if(!name){fields.assetTitle.focus();return}
      // Keep rejected edits out of the in-memory index as well as the saved one.
      try{
        for(const field of ['assetTitle','client','industry','attribute','tags','assetCategory','note']){
          if(fields[field])window.Privacy?.assert(fields[field].value)
        }
        if(link)window.Privacy?.assertURL(fields.url.value)
      }catch(e){B.toast(e.message);return}
      let url
      if(link){
        try{
          const parsed=new URL(fields.url.value.trim())
          if(!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password)throw Error()
          url=parsed.href
        }catch{B.toast('请填写有效的 HTTP 或 HTTPS 地址');return}
      }
      const previous=group?structuredClone(a):{...a}
      if(file){
        a.autoFiled=false;a.client=fields.client.value.trim()
        a.categories=uniq([fields.category.value,...Array.from(form.querySelectorAll('[data-extra-cat]:checked'),n=>n.value)])
        a.projectIds=uniq([fields.projectId.value,...Array.from(form.querySelectorAll('[data-extra-project]:checked'),n=>n.value)])
      }
      if(!group&&fields.category.value==='素材')a.assetCategory=fields.assetCategory.value.trim()
      Object.assign(a,{name,projectId:fields.projectId.value,category:fields.category.value,tags:tags(fields.tags.value),note:fields.note.value.trim(),updated:Date.now()})
      if(link)a.url=url
      if(group){a.members=[...selection];if(fields.industry)Object.assign(a,{client:fields.client.value.trim(),industry:fields.industry.value.trim(),attribute:fields.attribute.value.trim()})}
      if(group)window.Casebook?.selected?.(form,a)
      if(creating)B.db.assets.unshift(a)
      if(!B.save()){
        if(creating)B.db.assets.shift()
        for(const k of Object.keys(a))if(!Object.hasOwn(previous,k))delete a[k]
        Object.assign(a,previous)
        return
      }
      selectAfterSave(a)
      B.toast('已保存至'+title[a.category])
    }
  }
  const suggested=[
    ['Y-样机',/样机|贴图|mock[-_ ]?up/i],['Z_字体',/字体|字库|fonts?/i],['S-矢量图标',/图标|icons?/i],
    ['B-笔刷',/笔刷|画笔|brush/i],['J-节日海报',/节日海报/],['H-海报模版',/海报|招贴|poster/i],
    ['S-食材',/食材|蔬果/],['Z-中国风',/中国风|国潮/],['B-背景',/背景|纹理|底纹|background/i],
    ['包装',/包装|盒型|礼盒|刀版|刀模|packaging/i],['标志',/标志|标识|logo|商标/i],['画册',/画册|图册|手册|brochure/i],
    ['配图',/配图|摄影|照片/],['品牌',/品牌|branding/i]
  ]
  function assetCategory(a){
    if(a.assetCategory)return a.assetCategory
    const p=String(a.path||'')
    const parts=p.split('/'),idx=parts.lastIndexOf('素材')
    if(idx>=0&&idx+2<parts.length)return parts[idx+1]
    const name=[a.name,...tagsOf(a),a.folder].filter(Boolean).join(' ')
    return suggested.find(([,re])=>re.test(name))?.[0]||({'字体':'Z_字体','图片':'配图','媒体':/^(MP3|WAV|AAC|M4A|AIFF|FLAC)$/i.test(a.ext)?'背景音乐':'视频'})[fmt(a)]||fmt(a)
  }
  const collator=new Intl.Collator('zh-Hans-CN',{numeric:true,sensitivity:'base'})
  const positionKeys=['folder','q','pid','cat','family','format','drive','color','orientation','sort','direction','mode','page','folderPage']
  const position=root=>({...Object.fromEntries(positionKeys.map(k=>[k,state[k]])),scroll:root.scrollTop})
  function goPosition(root,where){
    const {scroll=0,...fields}=where
    Object.assign(state,fields)
    if(state.drive==='just'&&!state.job?.added)state.drive=''
    if(state.family)state.families=true
    render(root)
    root.scrollTop=scroll
  }
  function navigate(root,where){
    if('cat' in where||'folder' in where||['family','drive','q','pid','format'].every(k=>k in where))where={color:'',orientation:'',...where}
    const before=position(root)
    if(!positionKeys.some(k=>k in where&&where[k]!==before[k]))return
    state.back.push(before)
    if(state.back.length>100)state.back.shift()
    state.forward.length=0
    goPosition(root,{page:0,folderPage:0,...where})
  }
  function historyMove(root,key){
    const to=state[key].pop()
    if(!to)return
    state[key==='back'?'forward':'back'].push(position(root))
    goPosition(root,to)
  }
  function navbar(tree,here){
    const button=(action,icon,label,enabled)=>`<button type="button" class="iconbtn" data-nav="${action}" title="${label}" aria-label="${label}" ${enabled?'':'disabled'}>${ico(icon,17)}</button>`
    return `<div class="lb-pathbar">
      <div class="lb-controls">${button('back','chevron-left','后退',state.back.length)}${button('forward','chevron-right','前进',state.forward.length)}${button('up','up','上一级',here.parent)}</div>
      <nav class="lb-breadcrumbs" aria-label="位置">${tree.crumbs(here).map(node=>{
        const local=node.id==='local',name=local||!node.parent?beeI18n.t(node.name):node.name
        return `${node.parent?ico('chevron-right',13):''}<button data-crumb="${e(node.id)}" title="${e(name)}" translate="no" ${node===here?'aria-current="location"':''}>${node.parent?'':ico('folder',16)}<span class="cut">${e(name)}</span></button>`
      }).join('')}</nav>
      ${state.cat==='素材'?`<button class="btn lb-families" data-families aria-expanded="${!!state.families}">${ico('layers',15)}${e(state.family||'按素材分类')}${ico('down',13)}</button>`:''}
    </div>`
  }
  function directories(here,tree,query,rank){
    let nodes=here.children
    if(query){
      nodes=[]
      const visit=n=>{
        for(const child of n.children){
          const score=rank(child.name)
          if(score>=0)nodes.push({child,score})
          visit(child)
        }
      }
      visit(here)
      nodes=nodes.sort((a,b)=>a.score-b.score||collator.compare(a.child.name,b.child.name)).map(x=>x.child)
    }else if(state.sort==='name'&&direction(state)==='desc')nodes=[...nodes].reverse()
    if(!nodes.length)return ''
    const limit=48,pages=Math.ceil(nodes.length/limit)
    state.folderPage=Math.max(0,Math.min(state.folderPage,pages-1))
    const step=state.folderPage
    const pager=pages>1?`<div class="lb-pager"><button data-fold-step="-1" class="btn" ${!step?'disabled':''}>${ico('chevron-left',14)}</button>${step+1} / ${pages}<button data-fold-step="1" class="btn" ${step+1>=pages?'disabled':''}>${ico('chevron-right',14)}</button></div>`:''
    const entries=nodes.slice(step*limit,(step+1)*limit).map(node=>{
      const drive=node.parent===tree.root,trail=tree.crumbs(node).slice(1).map(n=>n.name).join(' / ')
      const name=node.id==='local'?beeI18n.t(node.name):node.name
      return `<button type="button" class="lb-folder ${drive?'lb-volume':''}" data-folder="${e(node.id)}" title="${e(trail)}">
          ${ico(drive?'disk':'folder',21)}<span class="cut" translate="no">${e(name)}${query&&node.parent!==tree.root?`<small class="cut">${e(trail)}</small>`:''}</span>
          <small>${node.count}</small>${ico('chevron-right',14)}
        </button>`
    }).join('')
    return `<section class="lb-locations">${pager}<div class="lb-folders ${state.mode==='list'&&here.parent?'lb-folder-list':''}">${entries}</div></section>`
  }
  document.addEventListener('keydown',ev=>{
    if(ev.defaultPrevented||ev.isComposing||ev.target.closest?.('input,select,textarea,[contenteditable=true]')||document.querySelector('dialog[open]'))return
    const command=ev.metaKey||ev.ctrlKey
    const action=command&&ev.code==='BracketLeft'||ev.altKey&&ev.key==='ArrowLeft'?'back':
      command&&ev.code==='BracketRight'||ev.altKey&&ev.key==='ArrowRight'?'forward':
      (command||ev.altKey)&&ev.key==='ArrowUp'?'up':''
    const b=action&&document.querySelector('.lb-wrap [data-nav='+action+']')
    if(b){ev.preventDefault();b.click()}
  })
  function indexGroups(tree,here){
    if(state.cat!=='素材'||!state.families)return ''
    const tally=new Map()
    for(const a of tree.items(here)){
      const v=assetCategory(a)
      tally.set(v,(tally.get(v)||0)+1)
    }
    if(!tally.size)return ''
    const groups=[['',null],...[...tally].sort((a,b)=>b[1]-a[1]||collator.compare(a[0],b[0]))]
    return '<div class="lb-family" role="group" aria-label="素材分类">'+groups.map(([k,n])=>`<button data-family="${e(k)}" aria-pressed="${state.family===k}"><span class="cut">${e(k||'全部分类')}</span>${n?'<small>'+n+'</small>':''}</button>`).join('')+'</div>'
  }

  function render(root,id=''){
    if(ctx!==B.db){
      state=reset();ctx=B.db
    }
    if(id&&item(id)){
      state.color='';state.orientation=''
      state.cat=item(id).category||'';state.folder='';state.folderPage=0;state.family='';state.drive='';state.page=0;state.q='';state.format='';state.pid=''
    }
    const shouldOpen=id&&item(id)
    const rows=()=>B.db.assets
    const scoped=state.cat?rows().filter(a=>hasCat(a,state.cat)):rows()
    const tree=window.libraryTree.build(scoped)
    const here=tree.get(state.folder)||tree.root
    state.folder=here.id
    root.innerHTML=`<section class="lb-wrap">
      <div class="lb-toolbar">
        <div class="lb-cats">${['',...cats].map(k=>`<button class="${state.cat===k?'lb-current':''}" data-cat="${k}">${title[k]||'全部'}<small>${rows().filter(a=>!k||hasCat(a,k)).length}</small></button>`).join('')}</div>
        <div class="row"><button type="button" class="btn lb-auto" title="自动整理常用工作目录，保留原文件。可暂停或停止。" data-organize ${state.busy?'disabled':''}>${ico('spark',15)}一键整理</button><button type="button" class="btn" data-add="${state.cat==='案例'?'case':'note'}">${ico(state.cat==='案例'?'grid':'pencil',15)}${state.cat==='案例'?'新建作品组':'记笔记'}</button>
        ${intakeMenu()}</div>
      </div>
      ${navbar(tree,here)}${indexGroups(tree,here)}
      <div data-progress>${jobHTML(state.job)}</div>
      ${!state.job&&!state.cat&&!here.parent?runNotice():''}
      ${rows().length?`<div class="lb-filters">
        <div class="lb-query">${ico('search')}<input type="search" value="${e(state.q)}" placeholder="名称、标签、客户、文档正文…" aria-label="搜索资源"></div>
        <select aria-label="筛选项目" data-filter="pid">${ps(state.pid,'全部项目')}</select>
        <select aria-label="筛选类型" data-filter="format">${options([['','全部类型'],...[...formats,'笔记','链接','作品组'].map(t=>[t,t])],state.format)}</select>
        <select aria-label="筛选来源" data-filter="drive">${options([['','全部来源'],['custom','手动收录'],...(state.job?.added?[['just','本次收录']]:[]),...(B.db.prefs.libraryRun?.added?[['latest','本批新增']]:[])],state.drive)}</select>
        ${sortControl(state)}
        <div class="lb-modes">${['grid','list'].map((m,i)=>`<button type="button" class="iconbtn ${state.mode===m?'lb-modeActive':''}" data-mode="${m}" title="${i?'列表':'网格'}">${ico(m,17)}</button>`).join('')}</div>
      </div>`:''}
      ${state.cat==='素材'&&rows().length?'<div class="lb-visual"><select aria-label="按主色筛选" data-filter="color">'+options([['','全部颜色'],...colors.map(s=>[s,s])],state.color)+'</select><select aria-label="按画幅筛选" data-filter="orientation">'+options([['','全部画幅'],...frames.map(s=>[s,s])],state.orientation)+'</select><small>仅按已加载的图片和设计缩略图估算，浏览更多素材后可继续筛选。</small></div>':''}
      <div class="lb-results"></div>
    </section>`
    const page=root.querySelector('.lb-wrap')
    const results=page.querySelector('.lb-results')
    const crumbs=page.querySelector('.lb-breadcrumbs')
    crumbs.scrollLeft=crumbs.scrollWidth
    function enter(folder){
      if(tree.get(folder))navigate(root,{folder,q:'',family:'',drive:'',pid:'',format:''})
    }
    function listing(){
      const query=state.q.trim(),fields=state.cat==='案例'&&window.Casebook?.fieldsOf?.(query),scores=new Map(),rank=order.matcher(fields?.rest??query)
      const visual=state.cat==='素材'&&(state.color||state.orientation)
      const filtered=!!(state.family||state.pid||state.format||state.drive||visual)
      const deep=query||!here.parent||filtered
      const dirs=filtered?'':directories(here,tree,query,rank)
      const grouped=state.sort==='group'&&!query&&!here.parent
      const cmp=order.compare(state.sort,state.direction)
      const names=new Map()
      const groupName=a=>{
        if(!names.has(a))names.set(a,!state.cat?title[a.category]||'其他':state.cat==='素材'?assetCategory(a):fmt(a))
        return names.get(a)
      }
      const groups=new Map()
      function sortItems(a,b){
        const relevance=(scores.get(a)||0)-(scores.get(b)||0)
        if(relevance)return relevance
        if(state.sort!=='group')return cmp(a,b)
        if(grouped){
          const order=!state.cat?cats.indexOf(a.category)-cats.indexOf(b.category):
            groups.get(groupName(b))-groups.get(groupName(a))||groupName(a).localeCompare(groupName(b),'zh-Hans-CN')
          if(order)return order
        }
        return (b.updated||0)-(a.updated||0)
      }
      const pool=deep?tree.items(here):here.files
      const found=pool.filter(a=>!state.family||assetCategory(a)===state.family).filter(a=>!state.pid||a.projectId===state.pid||a.projectIds?.includes(state.pid)).filter(a=>!state.format||fmt(a)===state.format).filter(a=>{
        if(visual&&!matchesVisual(a,state))return false
        if(state.drive==='latest'&&a.discoveryId!==B.db.prefs.libraryRun?.stamp)return false
        if(state.drive==='just'&&(!state.job||a.intakeStamp!==state.job.stamp&&a.discoveryId!==state.job.stamp))return false
        if(state.drive==='custom'&&a.discoveryId)return false
        if(!query)return true
        if(fields?.active&&!fields.matches(a))return false
        const score=rank(a.name,searchText(a),a.sourceName)
        scores.set(a,score)
        return score>=0
      })
      if(grouped)for(const a of found)groups.set(groupName(a),1+(groups.get(groupName(a))||0))
      found.sort(sortItems)
      const size=36,total=Math.ceil(found.length/size),displayList=state.mode==='list'
      state.page=Math.max(0,Math.min(total-1,state.page))
      const cur=found.slice(state.page*size,(state.page+1)*size)
      const empty=state.family||state.q||state.format||state.pid||state.drive||visual
      const emptyTitle=empty?'没有符合筛选条件的资源':({知识:'保存常用资料和工作规范',案例:'收录已完成的项目',灵感:'留住值得参考的作品',素材:'建立你的素材索引'})[state.cat]||'从常用的文件开始'
      const hint=empty?'试试更短的关键词，或清除项目和类型筛选。':({知识:'收录文档和笔记，可按文件名、标签或笔记正文检索。',案例:'关联客户项目，汇集终稿、源文件与说明。内容仅保存在本机。',灵感:'保存网页链接、参考图和想法，日后可以按项目或标签找回。',素材:'文件留在原处，按类型、格式和来源文件夹自动添加标签。'})[state.cat]||'选择任意磁盘上的文件或文件夹，按原目录浏览。'
      if(!found.length){
        observer?.disconnect()
        if(dirs){results.innerHTML=dirs;return}
        results.innerHTML=`<div class="lb-none">
          <div class="lb-art"><span>${ico('image',30)}</span><span>${ico(empty?'search':state.cat==='知识'?'book':state.cat==='灵感'?'link':'folder',34)}</span></div>
          <h2>${emptyTitle}</h2><p>${hint}</p>
          ${empty?'<button type="button" class="btn" data-clear>清除筛选</button>':`<div class="row"><button type="button" class="btn primary" data-organize>${ico('spark')}一键整理</button><button type="button" class="btn" data-add="${state.cat==='灵感'?'link':'folder'}">${ico(state.cat==='灵感'?'link':'folder')}${state.cat==='灵感'?'收藏网址':'添加文件夹'}</button><button type="button" class="btn" data-add="files">${ico('upload')}选择文件</button></div>`}
          </div>`
        return
      }
      const more=total>1?`<div class="lb-pager"><button class="btn" data-step="-1" ${state.page?'':'disabled'}>${ico('chevron-left',14)}</button>${state.page+1} / ${total}<button class="btn" data-step="1" ${state.page+1>=total?'disabled':''}>${ico('chevron-right',14)}</button></div>`:''
      results.innerHTML=`${dirs}<div class="lb-metaRow"><span>${here.parent&&!deep?'当前文件夹 · ':''}共 ${found.length} 项${matchNote(state)}</span><div class="spacer"></div>${more}</div>
      <div class="lb-${displayList?'list lb-sorted':'cards'}">${displayList?sortHeader(state):''}${cur.map((a,i)=>{
        const label=a.kind==='file'?[a.ext,sizeText(a)].filter(Boolean).join(' · '):a.kind==='case'?String((a.members?.length||0)+(a.caseFiles?.filter(x=>!x.excluded).length||0)+(a.caseImages?.filter(x=>!x.excluded).length||0))+' 项':fmt(a)
        const detail=displayList?[query&&reason(scores.get(a)),hasCat(a,'素材')?assetCategory(a):title[a.category],nameOf(a.projectId),tagsOf(a).slice(0,3).join('、')].filter(Boolean).join(' · '):[state.sort==='date'&&dateOf(order.timestamp(a)),label,hasCat(a,'素材')?assetCategory(a):title[a.category],nameOf(a.projectId)].filter(Boolean).join(' · ')
        const family=hasCat(a,'素材')?assetCategory(a):''
        const moreTag=tagsOf(a).filter(t=>t!==family&&t!==a.format).slice(0,3)
        const heading=grouped&&(!i||groupName(cur[i-1])!==groupName(a))?
          '<h3 class="lb-heading">'+e(groupName(a))+'<small>'+groups.get(groupName(a))+'</small></h3>':''
        return heading+`<button type="button" class="lb-entry" data-detail="${e(a.id)}" title="${e([a.name,a.path||a.url||a.note?.slice(0,100)].filter(Boolean).join('\n'))}">
          ${side(a,displayList)}
          <div class="lb-label"><strong>${e(a.name)}</strong>
          <small>${e(detail)}</small>${query?showHit(findHit(a,query)):''}</div>
          ${displayList?metrics(a):'<div class="lb-tags">'+(moreTag.length?moreTag.map(t=>'<span>'+e(t)+'</span>').join(''):'<small>'+e(dateOf(order.timestamp(a)))+'</small>')+'</div>'}
          ${displayList?ico('chevron-right',15):''}
        </button>`
      }).join('')}</div>${more}`
      visibleThumbs(results)
    }
    page.querySelector('input[type=search]')?.addEventListener('input',ev=>{state.q=ev.target.value;state.page=0;state.folderPage=0;listing()})
    page.querySelectorAll('[data-filter]').forEach(n=>n.onchange=()=>navigate(root,{[n.dataset.filter]:n.value}))
    page.onclick=ev=>{
      const b=ev.target.closest('button')
      if(!b||b.disabled)return
      const d=b.dataset
      if('cat'in d)navigate(root,{cat:d.cat,folder:'',family:'',drive:'',q:'',format:'',pid:''})
      else if('families'in d){state.families=!state.families;render(root)}
      else if('family'in d)navigate(root,{family:d.family})
      else if('crumb'in d)enter(d.crumb)
      else if('folder'in d)enter(d.folder)
      else if(d.nav==='up'&&here.parent)enter(here.parent.id)
      else if(d.nav==='back'||d.nav==='forward')historyMove(root,d.nav)
      else if(d.progressAction)controlJob(d.progressAction,root)
      else if(d.foldStep){state.folderPage+=Number(d.foldStep);listing();root.scrollTop=0}
      else if(d.mode){state.mode=d.mode;render(root)}
      else if(d.detail)edit(item(d.detail))
      else if(d.add){b.closest('details')?.removeAttribute('open');addAsset(d.add)}
      else if('organize'in d)organize()
      else if('latest'in d){state.drive=state.drive==='latest'?'':'latest';state.cat='';state.q='';state.format='';state.pid='';state.page=0;render(root)}
      else if('clear'in d)navigate(root,{family:'',drive:'',q:'',pid:'',format:''})
      else if('step'in d){state.page+=Number(d.step);listing();root.scrollTop=0}
    }
    bindSort(page,state,listing);listing()
    if(shouldOpen)edit(item(id))
    page.openParent=a=>{const node=tree.locate(a);if(node){B.close();enter(node.id)}}
  }
  function newCase(projectId=''){
    if(ctx!==B.db){state=reset();ctx=B.db}
    const p=project(projectId)
    edit({id:B.uid(),kind:'case',category:'案例',name:p?.name||'',tags:p?.client?[p.client]:[],note:'',projectId:p?.id||'',members:B.db.assets.filter(a=>(a.projectId===p?.id||a.projectIds?.includes(p?.id))&&a.kind==='file'&&hasCat(a,'案例')).map(a=>a.id)},true)
  }
  function find(cat,q){
    activeState()
    state.color='';state.orientation=''
    Object.assign(state,{cat:cats.includes(cat)?cat:'',q:q||'',folder:'',family:'',drive:'',format:'',pid:'',page:0,folderPage:0,sort:'date',direction:'desc'})
    B.go('library')
  }
  window.library={render,newCase,find,loadThumb,searchText,findHit,showHit,citeHit,aspect,matchesVisual,thumbnailHTML:side,bootstrap,organize,fromAttachment:(id,projectId,libraryKey)=>addAsset('attachment',{id,projectId,libraryKey})}
})()
