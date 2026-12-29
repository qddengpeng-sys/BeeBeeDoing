;(()=>{
 'use strict'
 const codes=['zh-CN','zh-TW','en','ru','es','pt','ja']
 const names={'zh-CN':'简体中文','zh-TW':'繁體中文',en:'English',ru:'Русский',es:'Español',pt:'Português',ja:'日本語'}
 const labels=Object.assign(Object.create(null),...(globalThis.beeLangPacks||[]))
 let code=codes[0],index=-1,active=false
 const original=new WeakMap()
 const canvas=location.protocol==='beecanvas:',canvasScope='#bcc-agent,#beedesk-canvas-title'
 function t(value){
   if(index<0||typeof value!=='string')return value
   const key=value.trim(), translated=labels[key]?.[index]
   return translated?value.replace(key,()=>translated):value
 }
 // Only translate complete, known UI labels. Never translate substrings of
 // documents, project names, drafts, conversation text or editable content.
 const exempt=[
   'script','style','svg','pre','code','[contenteditable]','[translate=no]','[data-no-i18n]',
   '.bubbletext','.chat-tabs','.session-name','.session-open','.session-review','.task-memo','.attachmentsList',
   '.jobtitle','.metadata .cut','.me b','.me .avatar','.recentlist [data-id]','#top .muted',
   '.v-chip strong','.v-caption b','.v-image','.v-asset img','.link-choice .pick','.link-owner',
   '.slab [data-place=chat] .cut','.pl-project-row[data-val]', '.pl-tr-main .pl-caption:not(:has(b))',
   '#glob + .cats button:not([data-tab])','#glob ~ .basiclist','.pick[data-id]','.pick[data-val]',
   '.lb-label','.lb-tags','.lb-folder','.lb-path','.lb-disk-detail strong','.lb-trail [data-disk-crumb]:not(.iconbtn)',
   '.lb-entry','.lb-family [data-family]:not([data-family=""])','.lb-members label span','.lb-members label small',
   '.pl-tr-title','.pl-project-name','.pl-chip','.pl-link','.pl-notes','.pl-children','.pl-summary h2',
   '.pl-summary .pl-caption','.pl-decision p','.pl-bin strong','.pl-project-list [data-val]','.mini-note .cut','.ledgerline .cut',
   '.ex-title','.ex-description','.threadbar .cut',
   '#bcc-topic option:not([value=""])','.bcc-request','.bcc-answer','#bcc-attachments'
 ].join(',')
 const attrs=['title','aria-label','placeholder','alt']
 function format(s,el){
   if(el.matches('#bcc-project')&&index>=0)return s.replace(/^(已归档|已同步|旧画布记录|新对话)(?= · |$)/,x=>t(x))
   const exact=t(s)
   if(exact!==s||index<0)return exact
   if(el.matches('.bcc-label'))return s.replace(' · 已选 ',' · '+t('已选')+' ')
   if(el.matches('#bcc-new,.bcc-home'))return s.replace(/新对话|工作台/,x=>t(x))
   if(el.matches('.hero-copy h1'))return s.replace(/^(夜深了|早上好|中午好|下午好|晚上好)，/,(_,g)=>t(g)+(index===0||index===5?'，':', '))
   if(el.matches('.hero-copy p')){
     const m=s.match(/^(.*?)　(?:逾期 (\d+) 项　)?今日 (\d+) 项待办$/)
     if(m)return [new Intl.DateTimeFormat(code,{month:'long',day:'numeric',weekday:'long'}).format(new Date()),m[2]?t('已逾期')+' '+m[2]:'',t('今日待办')+' '+m[3]].filter(Boolean).join(' · ')
   }
   if(el.matches('.mini-grid span')){
     const day='一二三四五六日'.indexOf(s)
     if(day>=0)return new Intl.DateTimeFormat(code,{weekday:'short'}).format(new Date(2024,0,day+1))
   }
   if(el.matches('.rightpanel .row b')){
     const m=s.match(/^(\d{4}) 年 (\d{1,2}) 月$/)
     if(m)return new Intl.DateTimeFormat(code,{year:'numeric',month:'long'}).format(new Date(+m[1],+m[2]-1,1))
   }
   if(el.matches('.rightpanel h3')&&s.endsWith('的建议'))return s.slice(0,-3)+' · '+t('建议')
   if(el.matches('.advice')){
     const m=s.match(/^(已逾期|今天有) (\d+) 项，(?:优先跟进|先处理)(「[\s\S]+」)$/)
     if(m)return t(m[1]==='已逾期'?'已逾期':'今日待办')+' '+m[2]+' · '+m[3]
     if(/^有 \d+ 份成果等你验收。$/.test(s))return t('待验收')+' '+s.match(/\d+/)[0]
     if(/^有 \d+ 项工作还没有安排日期。$/.test(s))return t('未排期')+' '+s.match(/\d+/)[0]
   }
   if(el.matches('#sideBin'))return t('回收站')+' · '+(s.match(/\d+/)?.[0]||'0')
   if(el.matches('.settingsbox .status-note,.me .tiny,#defaultAI,.task-chats,.mini-note .tiny')){
     const account=s.match(/^个人账户 · (.*?)。资料仅在这台 Mac 保存。$/)
     if(account)return t('个人账户')+' · '+t(account[1])+' · '+t('资料仅在这台 Mac 保存。')
     return s.replace(/^个人工作台 ([\d.]+) · /,(_,v)=>t('个人工作台')+' '+v+' · ').split(' · ').map(x=>t(x)).join(' · ')
   }
   if(el.matches('button,.tiny,.tag,.minor,.btn'))return s.replace(/^([^\d]+?)(\s+(?:·\s*)?\d+)$/,(_,v,n)=>t(v)+n)
   return s
 }
 function apply(node,key,value,el){
   if(!value||(!original.has(node)&&!/[\u3400-\u9fff]/.test(value)))return
   const prev=original.get(node)?.[key]
   const raw=prev?.out===value?prev.raw:value
   const out=format(raw,el)
   if(out===value)return
   if(!original.has(node))original.set(node,Object.create(null))
   original.get(node)[key]={raw,out}
   if(key==='text')node.data=out
   else el.setAttribute(key,out)
 }
 function visit(node){
   const text=node.nodeType===3, el=text?node.parentElement:node
   if(!el?.closest||(canvas&&!el.closest(canvasScope))||el.closest(exempt))return
   if(text){
     if(el.matches('textarea,input,option,datalist,select'))return
     apply(node,'text',node.data,el)
   }else{
     for(const k of attrs)if(el.hasAttribute(k))apply(el,k,el.getAttribute(k),el)
     // option labels preserve the original option text and submitted value.
     if(el.tagName==='OPTION'&&!el.closest('datalist,#uiLanguage')&&
        (!el.value||!el.closest('#scope,#cp,.pl-filter,[name=projectId],[name=chatId],[name=parentId],[data-filter=pid]'))&&
        (!el.hasAttribute('value')||!el.value||/^[A-Za-z-]{1,12}$/.test(el.value)||el.value===el.textContent||/^\d+$/.test(el.value))){
       apply(el,'label',el.label,el)
     }
   }
 }
 function walk(node){
   if(!node?.isConnected)return
   if(canvas){
     const el=node.nodeType===3?node.parentElement:node
     if(!el?.closest?.(canvasScope)){
       const agent=el?.querySelector?.(canvasScope)
       if(!agent)return
       node=agent
     }
   }
   visit(node)
   if(node.nodeType!==1)return
   const tree=document.createTreeWalker(node,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT)
   while(tree.nextNode())visit(tree.currentNode)
 }
 const observer=new MutationObserver(records=>{
   const roots=new Set()
   for(const m of records){
     if(m.type==='childList'){for(const n of m.addedNodes)roots.add(n)}
     else if(m.target.isConnected)visit(m.target)
   }
   for(const n of roots)if(!roots.has(n.parentNode))walk(n)
 })
 function init(next){
   code=codes.includes(next)?next:codes[0];index=codes.indexOf(code)-1
   observer.disconnect()
   document.documentElement.lang=code
   if(active||index>=0){
     if(canvas)document.querySelectorAll(canvasScope).forEach(walk)
     else walk(document.body)
   }
   active=index>=0
   if(active)observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs})
   const select=document.getElementById('uiLanguage')
   if(select)select.value=code
   return code
 }
 function settingsHTML(){
   return '<section class="slab"><div class="row" style="flex-wrap:wrap"><h3 class="grow"><label for="uiLanguage">界面语言</label></h3><select style="width:190px" id="uiLanguage" translate="no">'+codes.map(k=>'<option lang="'+k+'" value="'+k+'" '+(code===k?'selected':'')+'>'+names[k]+'</option>').join('')+'</select></div>'+
    '<div class="row" style="flex-wrap:wrap"><div class="grow" style="flex-basis:260px"><p id="languagePrivacy" class="status-note">点击检测会向 Cloudflare 查询 IP 所在地区，仅用于推荐界面语言。不会发送工作资料。</p><p id="languageStatus" role="status" class="status-note"></p></div><button type="button" class="btn" id="detectLanguage" aria-describedby="languagePrivacy">按 IP 自动设置</button></div></section>'
 }
 function bindSettings(root,api){
   const select=root.querySelector('#uiLanguage'),detect=root.querySelector('#detectLanguage'),status=root.querySelector('#languageStatus')
   let busy=false
   async function change(automatic){
     if(busy)return
     busy=select.disabled=detect.disabled=true
     status.textContent=automatic?'正在检测地区…':'正在保存…'
     try{
       const r=automatic?await api('regionLanguage'):{code:select.value}
       if(!select.isConnected)return
       if(!codes.includes(r?.code))throw Error()
       const saved=await api('language',r.code)
       if(saved===false||saved?.error||saved?.ok===false)throw Error()
       init(r.code)
       status.textContent=automatic?({ip:'已根据 IP 设置语言',system:'未匹配地区，已使用系统语言',default:'未匹配地区，已使用简体中文'}[r.via]||'语言已保存'):'语言已保存'
     }catch{status.textContent='未能设置语言，已保留原设置。'}
     finally{busy=select.disabled=detect.disabled=false;select.value=code}
   }
   select.onchange=()=>change(false)
   detect.onclick=()=>change(true)
 }
 window.beeI18n={init,t,get code(){return code},codes,names,settingsHTML,bindSettings}
})()
