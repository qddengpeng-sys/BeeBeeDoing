'use strict'
const $=(s,el=document)=>el.querySelector(s), $$=(s,el=document)=>[...el.querySelectorAll(s)]
const ic=window.beeIcon,native=window.desktop,api=native.call,esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const pad=n=>('0'+n).slice(-2),stamp=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-'),today=()=>stamp(new Date()),uid=()=>crypto.randomUUID()
const relative=(diff,day=today())=>{let d=new Date(day+'T12:00:00');d.setDate(d.getDate()+diff);return stamp(d)}
const dateWord=s=>new Date(s+'T12:00:00').toLocaleDateString(beeI18n.code,{month:'long',day:'numeric',weekday:'long'})
const pretty=n=>new Date(n).toLocaleString(beeI18n.code,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}), recent=(a,b)=>b.updated-a.updated
const pages={home:['工作台','home'],calendar:['日历','calendar'],projects:['项目','folder'],chats:['AI 对话','chat'],hub:['执行与成果','file'],library:['资源库','layers'],tools:['设计工具','grid'],daily:['个人助理','spark'],experts:['专家与技能','box']}
let db,ctx,page='home',focusId='',selected=today(),timer,notifyTimer,dirty=false,sidebarFolded=false,prevDay=today()
const project=id=>db.projects.find(p=>p.id===id),projectLabel=p=>[p?.client,p?.name].filter(Boolean).join(' · '),projectTask=id=>db.tasks.find(t=>t.id===id)
const safeColor=v=>/^#[a-f0-9]{6}$/i.test(v)?v:'#f5b406'
const blank=()=>({schema:1,projects:[],tasks:[],chats:[],assets:[],prefs:{nickname:'',homeDraft:'',provider:'codex',reminders:true},runs:[],summaries:[],boards:[]})
function fresh(){
 const d=blank()
 if(ctx.hasPlan&&!ctx.user){
 d.projects.push({id:'beedesk',name:'得悟·BeeBeeDoing',client:'',stage:'首版体验',contact:'',color:'#f4b514',note:'本机智能工作台 · 第一阶段产品规划与验收。可从工作台「项目规划」打开合订版。',updated:Date.now(),archived:false,decisions:['首页和一级日历直接展示重要事项。','沿用原 BeeBeeDoing 的界面与交互，保留原软件独立使用。','切换 AI 前必须由本人确认。'].map((text,i)=>({text,id:uid(),active:true,updated:Date.now()-i}))})
 }
 return d
}
function toast(s){let n=$('#toast'),m=$('#modal');(m.open?m:document.body).appendChild(n);n.textContent=String(s).replace(/^Error invoking remote method.*?Error: /,'');n.classList.add('visible');clearTimeout(notifyTimer);notifyTimer=setTimeout(()=>n.classList.remove('visible'),3400)}
function closeBox(){let t=$('#toast');if(t)document.body.appendChild(t);$('#modal').close()}
function modal(title,html,width=520){
 closeBox();let d=$('#modal');d.style.width=width+'px'
 d.innerHTML='<div class="dhead"><h2>'+esc(title)+'</h2><button class="iconbtn" title="关闭">'+ic('x')+'</button></div><div class="dbody">'+html+'</div>'
 $('.dhead button',d).onclick=closeBox;d.showModal()
 const body=$('.dbody',d);d.scrollTop=0
 return body
}
async function backupIndex(){
 const snapshot={value:JSON.stringify(db),epoch:ctx.epoch}
 try{
  const r=await api('export',snapshot)
  if(r)toast(typeof r==='string'?r:'已另存当前工作区索引')
 }catch(e){toast('未能另存备份 · '+e.message)}
}
function saveAlert(message){
 let bar=document.getElementById('save-warning')
 if(!message){bar?.remove();return}
 if(!bar){
   bar=document.createElement('div');bar.id='save-warning';bar.setAttribute('role','alert')
   bar.style.cssText='display:flex;align-items:center;gap:12px;position:fixed;z-index:9000;top:48px;right:18px;padding:10px 18px;max-width:min(560px,90%);background:#fff3e4;border:1px solid #edbc75;color:#7e3410;border-radius:12px;box-shadow:0 4px 18px #15100514'
   bar.innerHTML='<span></span><button class="minor">另存备份</button><button class="minor">重试保存</button>'
   bar.children[1].onclick=backupIndex;bar.children[2].onclick=()=>save()
   document.body.append(bar)
 }
 bar.firstChild.textContent='尚未保存 · '+message
}
function save(){
 clearTimeout(timer);dirty=true
 try{const r=native.save(JSON.stringify(db),ctx.epoch);if(r!==true)throw Error(r.error||'存储失败');dirty=false;saveAlert();return true}
 catch(e){saveAlert(e.message);toast('未保存 · '+e.message);return false}
}
function later(){dirty=true;clearTimeout(timer);timer=setTimeout(save,500)}
function go(p,id=''){
 if(!db)return
 if(dirty&&!save())return
 closeBox();page=p;focusId=id;render()
}
const lookupGlyph=(s,name)=>'<button class="iconbtn" data-w="'+s+'" title="'+name+'">'+ic(s)+'</button>'
function side(){
 const count=db.runs.filter(r=>r.state==='运行中').length
 const canvasShortcut='<button data-w="studio" title="无限画布" aria-label="无限画布">'+ic('image',18)+'<span class="lab">无限画布</span></button>'
 $('#shell').classList.toggle('fold',sidebarFolded)
 const cur=({runs:'chats',chat:'chats',project:'projects',board:'tools'})[page]||page
 const binActive=page==='chats'&&focusId==='bin',deleted=db.chats.filter(c=>c.removed).length+db.tasks.filter(t=>t.removed).length
 const recentP=db.projects.filter(p=>!p.archived&&!p.removed).sort(recent).slice(0,6)
 $('#left').innerHTML='<div class="traffic"><button data-w="find" class="iconbtn" title="搜索">'+ic('search',16)+'</button><button class="iconbtn" data-w="filter" title="筛选当前事项">'+ic('filter',16)+'</button><button class="iconbtn" data-w="fold" title="收起边栏">'+ic('panel')+'</button></div><button class="brandbar" data-place="home" title="得悟·BeeBeeDoing"><img class="wide" src="media/beebeedoing-wordmark.svg"><img class="short" src="media/bee-mark-256.png"></button>'+
 '<button class="newchat" data-w="newchat" title="新建对话">'+ic('new')+'<span class="lab">新建对话</span><span class="key spacer"></span><span class="key">'+(ctx.platform==='win32'?'Ctrl N':'⌘ N')+'</span></button><div class="side-nav">'+
 Object.entries(pages).map(([k,[label,image]])=>'<button title="'+label+'" class="'+(cur===k&&!binActive?'selected':'')+'" data-place="'+k+'">'+ic(image,18)+'<span class="lab">'+label+'</span>'+(k==='chats'&&count?'<span class="tag amber">'+count+'</span>':'')+'</button>'+(k==='tools'?canvasShortcut:'')).join('')+'</div>'+
 '<div class="recentcap">进行中的项目<span class="spacer"></span><button class="iconbtn" data-w="project" title="新建项目">'+ic('plus',15)+'</button></div><div class="recentlist">'+recentP.map(p=>'<button data-place="project" data-id="'+esc(p.id)+'" title="'+esc(projectLabel(p))+'"><i class="pip" style="background:'+safeColor(p.color)+'"></i><span class="cut">'+esc(p.name)+'</span></button>').join('')+'<div class="rc-label">最近对话</div>'+chatUpdated().filter(c=>!c.archived&&!c.removed&&(c.messages.length||c.draft)).slice(0,16).map(c=>'<button data-place="chat" data-id="'+c.id+'" title="'+esc(sessionsUI.title(c))+'">'+ic('chat',14)+'<span class="cut">'+esc(sessionsUI.title(c))+'</span></button>').join('')+'</div>'+
 '<div class="side-nav bin-nav"><button id="sideBin" data-place="chats" data-id="bin" class="'+(binActive?'selected':'')+'" '+(binActive?'aria-current="page" ':'')+'title="回收站 · 已删除的对话和任务 '+deleted+' 条" aria-label="回收站，已删除的对话和任务 '+deleted+' 条">'+ic('trash',18)+'<span class="lab">回收站</span>'+(deleted?'<span class="lab spacer tiny">'+deleted+'</span>':'')+'</button></div>'+
 '<button class="me" data-place="settings" title="账户与设置"><div class="avatar">'+esc((db.prefs.nickname||ctx.user?.name||'得')[0])+'</div><div class="lab grow cut"><b>'+esc(db.prefs.nickname||ctx.user?.name||'得悟工作室')+'</b><div class="tiny">'+(ctx.user?'个人账户':'本机空间')+' · v'+esc(ctx.version)+'</div></div><span class="lab">'+ic('settings',17)+'</span></button>'
 const crumb=({chat:'AI 对话',project:'项目',board:'设计工具',settings:'账户与设置'})[page]||pages[cur]?.[0]||'工作台'
 const entity=page==='project'?project(focusId)?.name:page==='chat'&&byChat(focusId)?sessionsUI.title(byChat(focusId)):page==='board'?'无限画布':''
 $('#top').innerHTML=(sidebarFolded?'<button class="iconbtn" data-w="fold" title="展开边栏">'+ic('panel')+'</button>':'')+
 '<button class="t-name" data-place="'+cur+'">'+esc(crumb)+'</button>'+(entity?ic('chevron-right',14)+'<span class="cut muted">'+esc(entity)+'</span>':'')+'<span class="spacer"></span><button class="finder" data-w="find">'+ic('search',16)+'搜索<span class="key">'+(ctx.platform==='win32'?'Ctrl K':'⌘ K')+'</span></button><button data-w="notifications" class="iconbtn notif" title="消息与提醒">'+ic('bell')+(db.tasks.some(t=>!t.removed&&!t.archived&&!t.done&&t.date&&t.date<=today())?'<i></i>':'')+'</button><button class="btn primary" data-w="create">'+ic('plus',17)+'新建'+ic('down',13)+'</button>'
}
function render(){
 const main=$('#view'),root=document.createElement('main');root.id='view';main.replaceWith(root);side()
 switch(page){
 case 'home':dashboard(root);daybook.home(root);break
 case 'experts':window.experts.render(root);break
 case 'calendar':planner.calendar(root);break
 case 'project':planner.projects(root,focusId);if(project(focusId))$('#top .spacer').insertAdjacentHTML('beforebegin','<button class="btn" data-place="hub" data-id="'+esc(focusId)+'">执行与成果</button>');break
 case 'projects':planner.projects(root);break
 case 'library':library.render(root,focusId);focusId='';break
 case 'daily':daybook.render(root);break
 case 'chat':case 'chats':chatView(root);break
 case 'runs':runsView(root);break
 case 'hub':workspaceHub.view(root,focusId);break
 case 'board':board.render(root);break
 case 'tools':toolView(root);break
 case 'settings':settings(root);break
 default:go('home')
 }
}
const onDay=(t,s)=>!t.removed&&!t.archived&&t.date&&t.date<=s&&(t.endDate||t.date)>=s
const order=(a,b)=>Number(a.done)-Number(b.done)||Number(!!b.important)-Number(!!a.important)||(a.time||'00').localeCompare(b.time||'00')
function habit(t,extra=''){
 return '<div class="habit '+(t.done?'finished':'')+'"><button data-w="tick" data-id="'+esc(t.id)+'" class="tick" title="'+(t.done?'恢复':'完成')+'">'+(t.done?ic('check',14):'')+'</button><button data-w="edit" data-id="'+esc(t.id)+'" class="taskinfo">'+(t.important?'<span style="color:#c18804">'+ic('star',14)+'</span> ':'')+esc(t.title)+'</button>'+(t.projectId?'<button class="tiny cut" style="max-width:26%" data-place="project" data-id="'+esc(t.projectId)+'">'+esc(project(t.projectId)?.name)+'</button>':'')+'<span class="time '+(t.date&&!t.done&&(t.endDate||t.date)<today()?'over':'')+'">'+esc(extra)+(t.time||'全天')+'</span></div>'
}
function miniCal(){
 const date=new Date(selected+'T12:00:00'),first=new Date(date.getFullYear(),date.getMonth(),1),start=stamp(first),offset=(first.getDay()+6)%7
 let html='<div class="row" style="margin-bottom:10px"><b style="font-size:16px">'+date.getFullYear()+' 年 '+(date.getMonth()+1)+' 月</b><div class="spacer"></div><button class="iconbtn" data-mo="-1" title="上月">'+ic('chevron-left',15)+'</button><button data-date="'+today()+'" class="tiny">今天</button><button class="iconbtn" data-mo="1" title="下月">'+ic('chevron-right',15)+'</button></div><div class="mini-grid">'+[...'一二三四五六日'].map(x=>'<span>'+x+'</span>').join('')
 const days=new Date(first.getFullYear(),first.getMonth()+1,0).getDate()
 for(let i=0;i<(days+offset>35?42:35);i++){
  const day=relative(i-offset,start),items=db.tasks.filter(t=>onDay(t,day))
  html+='<button data-date="'+day+'" title="'+esc(day+' '+items.map(t=>t.title).join(' · '))+'" class="'+(day===selected?'chosen ':'')+(day===today()?'now ':'')+(day.slice(0,7)!==start.slice(0,7)?'other':'')+'">'+Number(day.slice(8))+(items.some(t=>!t.done)?'<i></i>':'')+'</button>'
 }
 const important=db.tasks.filter(t=>!t.done&&onDay(t,selected)).sort(order)[0],upcoming=db.tasks.filter(t=>!t.done&&!t.removed&&!t.archived&&t.date>selected).sort((a,b)=>a.date.localeCompare(b.date)||order(a,b))[0],next=important||upcoming
 return html+'</div><div class="mini-note">'+(next?'<span class="tiny">'+(important?'当日重点':'下一项 · '+esc(next.date.slice(5)))+'</span><button data-w="enter" data-id="'+next.id+'"><i class="pip"></i><b>'+esc(next.time||'全天')+'</b><span class="cut">'+esc(next.title)+'</span></button>':'<button data-w="showday">'+ic('calendar',16)+'完整日历<span class="spacer"></span>'+ic('arrow-right',15)+'</button>')+'</div>'
}
function parseEvent(raw,s=today()){
 let str=raw,time='',remind=-1,invalidTime=false
 const digit=x=>'零一二三四五六七八九'.indexOf(x.replace('两','二').replace('〇','零'))
 function number(x){
  if(/^\d+$/.test(x))return Number(x)
  if(/^([一二两三四五六七八九]?十[一二三四五六七八九]?)$/.test(x)){
   const [a,b]=x.split('十')
   return (a?digit(a):1)*10+(b?digit(b):0)
  }
  return /^[零〇]?[一二两三四五六七八九零〇]$/.test(x)?digit(x.at(-1)):NaN
 }
 str=str.replace(/^(今天|明天|后天)\s*/,(_,w)=>{s=relative(['今天','明天','后天'].indexOf(w));return ''})
 str=str.replace(/(上午|下午|中午|晚上|早上|凌晨)?\s*(\d{1,3}|[一二两三四五六七八九十]{1,3})(?:[:：](\d{1,3})|点(半|整|一刻|三刻|(?:\d{1,3}|[零〇一二两三四五六七八九十]{1,4})分?)?)/,(_,p,h,m,part)=>{
   h=number(h);m=m?Number(m):!part||part==='整'?0:part==='半'?30:part==='一刻'?15:part==='三刻'?45:number(part.replace(/分$/,''))
   if(['下午','晚上','中午'].includes(p)&&h<12&&!(p==='中午'&&h===11))h+=12
   if((p==='凌晨'||p==='晚上')&&h===12)h=0
   if(!Number.isInteger(h)||!Number.isInteger(m)||h>23||m>59||m<0||h<0){invalidTime=true;return _}
   time=pad(h)+':'+pad(m);return ''
 })
 str=str.replace(/提前(\d{1,4}|[一二两三四五六七八九十]{1,3}|半)\s*(分钟|小时|天)提醒我?/,(_,n,u)=>{const val=Math.round((n==='半'?.5:number(n))*({分钟:1,小时:60,天:1440})[u]);if(!Number.isSafeInteger(val))return _;remind=val;return ''})
 return {title:str.trim(),date:s,time,remind,...(invalidTime?{invalidTime:true}:{}),type:/沟通|会议|开会/.test(str)?'会议':/交付|交稿/.test(str)?'交付':'任务'}
}
const tools=['矢量','美图','格式','水印','压图','拼接','抠图','高清','换色','取色','裁剪','色彩转换','像素换算','尺寸指南']
const toolIds=['bibi-vector','bibi-beauty','bibi-format','image-watermark','image-compress','image-stitch','image-cutout','image-upscale','image-recolor','bibi-color','bibi-crop','color-convert','px-convert','size-guide']
function toolBtn(i){return '<button data-w="tool" data-id="'+i+'"><img src="media/'+pad(i+1)+'-哔哔'+tools[i]+'.svg">哔哔'+tools[i]+'</button>'}
function toolView(r){
 const sub=['位图转可编辑矢量图','调色、修图与导出','图片和 PDF 格式转换','批量文字与图片水印','批量压缩与尺寸调整','长图与网格拼接','纯色与本地模型抠像','放大与细节增强','替换画面颜色','提取主色与色板','裁剪与画幅预设','HEX 与 RGB 等颜色转换','像素与物理尺寸','常用画面与印刷尺寸']
 r.innerHTML='<div class="frame"><div class="section-title"><h1>设计工具箱</h1><span class="spacer"></span><span class="muted">选装组件 · Optional components</span></div><button class="hero" data-w="studio" style="display:block;width:100%;text-align:left;padding:26px 30px;min-height:146px;margin-bottom:22px"><h2>无限画布</h2><p style="margin:7px 0 15px;color:#82672b">选装组件 · Optional component</p><span class="btn primary">进入画布 '+ic('arrow-right',16)+'</span><img src="media/bee-mark-256.png"></button><div class="row" style="margin-bottom:16px"><h2>图片与实用工具</h2><span class="spacer"></span><button class="minor" data-place="board">打开旧版轻量画板</button></div><div class="kit">'+tools.map((t,i)=>'<button class="kitbutton" data-w="tool" data-id="'+i+'">'+(i<11?'<img src="media/'+pad(i+1)+'-哔哔'+t+'.svg">':ic(['grid','layers','image'][i-11],36))+'<b>'+(i<11?'哔哔':'')+t+'</b><span class="muted">'+sub[i]+'</span></button>').join('')+'</div></div>'
}
window.B={get db(){return db},uid,save,later,render,go,toast,modal,close:closeBox,icon:ic,today,esc,native,newChat:(p,t)=>newChat(p,t)}



