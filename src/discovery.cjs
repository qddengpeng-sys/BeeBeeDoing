'use strict'
// No shell, network, content reads, aliases or renderer paths. Keep the index outside the .app.
const fs=require('node:fs/promises'), path=require('node:path'), os=require('node:os')
const {randomUUID}=require('node:crypto')
const kinds = {
  图片:'jpg jpeg jpe jfif png gif webp bmp heic heif tif tiff avif ico icns dng raw cr2 nef arw',
  设计:'psd psb ai cdr eps svg indd idml sketch fig afdesign afphoto procreate xd xcf dwg dxf',
  文档:'pdf doc docx ppt pptx xls xlsx key numbers pages txt md rtf csv tsv epub odt odp ods',
  字体:'ttf otf ttc woff woff2',
  媒体:'mov mp4 mkv avi m4v mp3 aac wav flac m4a aiff aep prproj',
  三维:'3ds obj glb gltf stl fbx blend c4d usdz',
  压缩包:'zip rar 7z tar gz bz2',
  其他:'abr pat aco ase cube grD atn asl webloc url plugin jsx zxp'
}
const formats = new Map(Object.entries(kinds).flatMap(([k, list])=>list.toLowerCase().split(' ').map(t=>[t,k])))
const ext = p=>path.extname(p).slice(1).toLowerCase()
const blocked = /(\.app|\.framework|\.bundle|\.kext|\.plugin|\.photoslibrary|\.photolibrary|\.xcodeproj|\.pkg|\.sparsebundle|\.workflow|\.action|\.prefpane|\.appex)$/i
const useThumbnail = new Set('jpg jpeg jpe jfif png gif webp bmp heic heif tif tiff avif ico icns pdf psd psb ai cdr eps key ppt pptx pages doc docx'.split(' '))
const skip=/^(?:node_modules|vendor|__pycache__|build|dist|target|cache|caches|DerivedData|Library|Applications|System|Applications \(Parallels\)|Backups.backupdb|Time Machine Backups|lost\+found|private|tmp|temp|logs?|Cookies|Mail|Messages|Keychains|微信|WeChat|PWAs?|微信聊天记录|微信文件|QQ|Tencent Files|应用源码|[a-z]+-env)$/i
const privateNames=/银行|银行卡|支付|付款|收款|流水|账单|账本|记账|账目|记帐|对账|帐户|账户|交易|合同|工资|薪资|社保|保险|税务|发票|缴费|报销|公积金|财务|结算|转账|汇款|账款|付款|出纳|现金|资金|凭证|收入|支出|账户|个人信息|个人资料|个人证件|身份证|护照|通讯录|病历|体检|隐私|私密|涉密|保密|凭据|密码|密钥|令牌|登录|证书|验证码|二维码|私钥|账号|(?:^|[^a-z])(?:banks?|pay(?:ments?|roll|pal)?|alipay|wechatpay|credit|debit|accounts?|invoice|finance|billing|receipt|transactions?|salary|budget|wallet|passwords?|credentials?|private|personal|sensitive|secrets?|keys?|tokens?|id_rsa|config|sessions?|auth|cookies?|tax|api[-_ ]?keys?|medical|confidential|login)(?=[^a-z]|$)|\d{15,19}/i
const denied = p => p.normalize('NFKC').split(/[\\/]/).some(n=>n && (n[0]==='.'||blocked.test(n)||skip.test(n)||privateNames.test(n)||/[\0-\x1f]/.test(n)))
// Filtering paths is conservative. It does not purport to identify sensitive content within files.
const manualEligible=p=>!privateNames.test(p.normalize("NFKC"))
const eligible = p=>!denied(p)
const material = /素材|设计|知识|案例|项目|客户|灵感|作品|品牌|规范|工作室|字体|模板|创意|归档|参考|美术|包装|图库|图标|提案|画册|手册|资料库|assets?|design|creative|inspiration|knowledge|portfolio|project|branding|fonts?|templates?/i
const excludeAuto = new Set(['csv','tsv','xls','xlsx','numbers','zip','rar','7z','tar','gz','bz2','plugin','jsx','zxp','atn'])
const automatic = p=>eligible(p)&&formats.has(ext(p))&&!excludeAuto.has(ext(p))
const rootScope = (p,base)=>p===base||p.startsWith(base+path.sep)
function category(p){
 const f=ext(p),h=p.normalize('NFKC')
 if(/终稿|定稿|已交付|成品|作品集|案例库|交付版|portfolio|(?:^|[_ ./-])final(?:[_. /-]|$)/i.test(h))return '案例'
 if(f==='url'||f==='webloc')return '灵感'
 if(formats.get(f)==='文档'||/学习记录|知识库|公共知识|规范文档|知识整理/.test(h))return '知识'
 if(/灵感|参考图|参考资料|inspiration|moodboard|references?|收藏/i.test(h))return '灵感'
 return '素材'
}
function autoTags(p){
 const groups={'标志':/logo|商标|标志|标识/i,'包装':/包装|礼盒|packag/i,'印刷':/印刷|印前|出血|刀模|专色|工艺/,'摄影':/摄影|拍摄|照片|photo/i,'海报':/海报|poster/i,'字体':/字体|字库|font/i,'品牌':/品牌|品牌识别|branding/i,'规范':/规范|指南|标准|说明|手册/,'画册':/画册|图册|brochure/i,'模板':/模板|模板库|template/i,'教程':/教程|学习记录|课程|指南/}
 return [...Object.entries(groups).filter(([,re])=>re.test(p)).map(([k])=>k),p.startsWith('/Volumes/')?'外接盘':'本机']
}
async function visibleDirs(dir,max=96){
 const r=[]
 try{
  const st=await fs.lstat(dir)
  if(!st.isDirectory()||await fs.realpath(dir)!==dir)return r
  const handle=await fs.opendir(dir)
  let n=0
  for await(const item of handle){
   if(++n>max)break
   if(item.isDirectory()&&eligible(item.name))r.push(path.join(dir,item.name))
  }
 }catch{}
 return r
}
async function sources(seed=false){
 const home=os.homedir(), paths=new Set()
 const add=async p=>{
  if(!eligible(p)||[...paths].some(a=>rootScope(p,a)))return
  try{
   const s=await fs.lstat(p)
   if(s.isDirectory()&&await fs.realpath(p)===p)paths.add(p)
  }catch{}
 }
 // The initial job is limited to these preselected design locations.
 if(seed)return []
 if(!seed){
  for(const root of ['Desktop','Documents','Downloads','Pictures']){
   for(const p of await visibleDirs(path.join(home,root))){
    if(material.test(path.basename(p)))await add(p)
   }
  }
  for(const p of await visibleDirs('/Volumes',32)){
   if(/Macintosh HD|Data$|Time Machine|Backups|Recovery|Preboot|Update|系统|备份/i.test(path.basename(p)))continue
   if(material.test(path.basename(p))) await add(p)
   else for(const child of await visibleDirs(p,48))if(material.test(path.basename(child)))await add(child)
  }
 }
 return [...paths].slice(0,60)
}
const identity = s=>[s.dev,s.ino,s.birthtimeMs].join(':')
const record=(p,s)=>({full:p,dev:s.dev,ino:s.ino,birth:s.birthtimeMs,mtime:s.mtimeMs,size:s.size})
async function verify(p){
 if(!automatic(p))return
 const s=await fs.lstat(p)
 if(!s.isFile()||s.size<=0||await fs.realpath(p)!==p)return
 return s
}
// Traverse a bounded part of each source before moving to the next one. Directory
// offsets survive relaunches. A changed directory restarts at zero and dedupes.
async function walk(roots,previous=null,{limit=80,steps=1600,ms=2300}={}){
 const state=previous||{id:randomUUID(),sources:[],seen:0,skipped:0,omitted:0,unavailable:0}
 const cutoff=Date.now()+ms,items=[],seen=new Set()
 for(const root of roots){
  if(!state.sources.some(b=>b.root===root))state.sources.push({root,stack:[{p:root,offset:0}]})
 }
 const sources=state.sources.filter(b=>roots.includes(b.root)&&b.stack.length)
 const activeCount=sources.length
 const alive=()=>Date.now()<cutoff&&steps>0&&items.length<limit
 while(sources.length&&alive()){
  const b=sources.shift()
  if(!b.stack.length)continue
  const batch=Math.max(1,Math.ceil(limit/Math.max(1,activeCount))),base=items.length
  let work=Math.min(steps,Math.max(60,Math.floor(steps/(sources.length+1)))),deferred=false
  while(b.stack.length&&alive()&&work>0&&items.length-base<batch){
   const node=b.stack[0],p=node.p
   try{
    if(!eligible(p)||!rootScope(p,b.root)||path.resolve(p)!==p){b.stack.shift();state.skipped++;continue}
    const st=await fs.lstat(p)
    if(!st.isDirectory()||await fs.realpath(p)!==p){b.stack.shift();state.skipped++;continue}
    if(node.identity&&node.identity!==identity(st)){b.stack.shift();state.omitted++;continue}
    if(node.mtime!==st.mtimeMs)node.offset=0
    node.mtime=st.mtimeMs;node.identity=identity(st)
    const handle=await fs.opendir(p,{bufferSize:64})
    let pos=0,finished=true
    for await(const f of handle){
     if(Date.now()>=cutoff){finished=false;break}
     if(pos++<node.offset)continue
     if(!alive()||work<=0||items.length-base>=batch){finished=false;break}
     node.offset=pos;steps--;work--;state.seen++
     const file=path.join(p,f.name)
     if(!eligible(f.name)||/^(?:Users|本机版[\d.]+|验收记录)$/i.test(f.name)||f.isSymbolicLink()){state.skipped++;continue}
     if(f.isDirectory()){
      if(file.slice(b.root.length).split(/[\\/]/).length>12||b.stack.length>=1200){state.omitted++;continue}
      b.stack.push({p:file,offset:0})
      continue
     }
     if(!f.isFile()||!automatic(file))continue
     try{
      const s=await verify(file)
      if(!s||seen.has(identity(s)))continue
      seen.add(identity(s))
      items.push(record(file,s))
     }catch{state.unavailable++}
    }
    if(finished)b.stack.shift()
   }catch{
    state.unavailable++
    if(p===b.root){deferred=true;break}
    b.stack.shift()
   }
  }
  if(b.stack.length&&!deferred)sources.push(b)
 }
 const hasMore=state.sources.some(b=>b.stack.length)
 return {items,state,hasMore,roots:roots.length}
}
module.exports={formats,ext,blocked,useThumbnail,eligible,manualEligible,automatic,rootScope,category,autoTags,sources,verify,walk}
