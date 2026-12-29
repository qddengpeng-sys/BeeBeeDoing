'use strict'
const path=require('node:path')
const fs=require('node:fs')
const {isDeepStrictEqual}=require('node:util')
const F=require('./channels.cjs')
const Buddy=require('./buddy.cjs')
const runtime=require('./platform-runtime.cjs')
const dev=require('./dev-operation.cjs')
const {instruction,progress,labels}=require('./native-agent.cjs')
const privacy=require('./privacy.js')
const files=require('./privacy-files.cjs')
const receipt=require('./turn-receipt.cjs')
const record=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
const configs=['.codebuddy','.codebuddy.json','.codebuddy.local.json','CODEBUDDY.md','CODEBUDDY.local.md',
 '.mcp.json','mcp.json','.claude','.claude.json','CLAUDE.md','.agents','AGENTS.md']
const reserved=new Set([...configs,'.codex','.workbuddy','.zshrc','.bashrc','.profile','launchagents','launchdaemons','.git','.cursor','.idea','.vscode','.config','.npmrc','.yarnrc','.yarnrc.yml'].map(s=>s.toLowerCase()))
const unsafe=/[\x00-\x1f\x7f-\x9f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\\:$`<>|;*?\[\]]|(?:^|\/)~|(?:^|\/)\.\.(?:\/|$)|%[a-f\d]{2}/i
const broad=/^\/(?:Users(?:\/[^/]+)?|Volumes|private|private\/(?:var|tmp)|var|tmp|home(?:\/[^/]+)?|Applications|System|Library|etc|bin|usr|opt)$/i
const system=/^\/(?:dev|proc|sys|System|bin|sbin|usr|etc|private|opt|var|tmp|Library|Applications|Network|net|automount)(?:\/|$)|\/(?:\.local-runtime|\.local|\.codebuddy-code|\.workbuddy|[^/]+\.app|[^/]+\.framework)(?:\/|$)/i
const userLibrary=/^\/(?:Users|home)\/[^/]+\/Library(?:\/|$)/i
const outputLibrary=/^\/(?:Users|home)\/[^/]+\/Library\/Application Support\/DeWu\.BeeDesk\.02\/spaces\/[^/]+\/成果\/[^/]+(?:\/|$)/
const stat=file=>fs.lstatSync(file,{throwIfNoEntry:false})
// WorkBuddy loads project settings before ACP can ask for a tool permission.
// Check the dedicated output folder before launch, and again before each grant.
function workspace(wd){
 if(runtime.win&&!runtime.usableWin(wd,true))throw Error()
 if(typeof wd!=='string'||!path.isAbsolute(wd)||!stat(wd)?.isDirectory())throw Error()
 const root=fs.realpathSync(wd)
 if(root===path.parse(root).root||privacy.blockedPath(root))throw Error()
 for(const dir of [root,...(path.basename(path.dirname(root))==='成果'?[path.dirname(root)]:[])]){
  if(configs.some(name=>stat(path.join(dir,name))))throw Error()
 }
 return root
}
// A text-only turn has its own empty, disposable working directory. It does
// not grant access to that directory or extend the normal tool path policy.
function textScope(run,cwd){
 const origin=stat(cwd)
 if(!origin?.isDirectory()||run.output!==cwd)throw Error()
 const dir=fs.opendirSync(cwd)
 try{if(dir.readSync())throw Error()}finally{dir.closeSync()}
 return {check(){
  const current=stat(cwd)
  if(run.output!==cwd||!current?.isDirectory()||current.dev!==origin.dev||
    current.ino!==origin.ino||workspace(cwd)!==cwd)throw Error()
 }}
}
const inside=(root,file)=>file===root||file.startsWith(root+path.sep)
function inspectPath(base,target){
 if(typeof target!=='string'||!target.trim()||target.length>4096)reject('没有可核对的文件路径，请指定具体文件或文件夹。')
 if(privacy.blockedPath(target))reject('该路径可能包含凭据或敏感资料，已拦截。请选用脱敏副本。')
 // Leading ../ from a pinned, canonical directory can name an ordinary external
 // file. Never collapse a parent traversal after a possibly linked component.
 const tail=runtime.win?target:target.replace(/^(?:\.\.\/)+/,'')
 if(!tail||(runtime.win?!runtime.validWin(tail,true):unsafe.test(tail.normalize('NFKC'))))throw Error()
 const dest=path.resolve(base,target)
 if(runtime.win&&!runtime.usableWin(dest))reject('请使用本机普通工作文件或本轮成果目录。')
 if(tail!==target&&inside(base,dest))throw Error()
 const normalized=dest.normalize('NFKC')
 if(dest===path.parse(dest).root||privacy.blockedPath(dest)||broad.test(normalized)||system.test(normalized)||
   userLibrary.test(normalized)&&!outputLibrary.test(normalized))reject('目标属于系统、登录资料或范围过大的目录。请指定具体工作文件夹。')
 // Validate the entire absolute chain, including ancestors of other roots.
 // lstat also catches dangling links. Never dereference a credential or special file.
 const chain=[]
 let dir=path.parse(dest).root,st
 for(const part of path.relative(dir,dest).split(path.sep)){
  if(reserved.has(part.normalize('NFKC').toLowerCase()))reject('目标属于受保护的程序配置，请改用普通工作文件。')
  dir=path.join(dir,part)
  st=stat(dir)
  if(st&&!st.isDirectory()&&(!st.isFile()||st.nlink!==1||dir!==dest))reject('目标路径包含链接或特殊文件，请提供普通文件的真实路径。')
  chain.push([st?.dev,st?.ino])
 }
 return {dest,st,chain}
}
function permitted(wd,target){
 try{
  const root=workspace(wd),{dest}=inspectPath(root,target)
  return dest!==root&&inside(root,dest)
 }catch{return false}
}
// Only the session's working directory is pinned for the whole turn. Every
// other path is checked per operation, regardless of historical root settings.
function scopeFor(run,cwd){
 const {st:root}=inspectPath(cwd,cwd)
 if(!root?.isDirectory())throw Error()
 return {cwd,check(){
  const {st}=inspectPath(cwd,cwd)
  if(workspace(run.output)!==cwd||!st?.isDirectory()||st.dev!==root.dev||st.ino!==root.ino)
   reject('工作目录已变更，请先确认原文件夹还在，再继续。')
 }}
}
const pathFields=['file_path','filePath','path','paths','file_paths','files','file','directory','dir','notebook_path']
const editFields=['old_string','new_string','oldString','newString','replace_all','replaceAll','content','text','edits','cell_id','cell_type','edit_mode','new_source']
const searchFields=['pattern','query','glob','include','exclude','output_mode','-B','-A','-C','-n','-i','context','type','head_limit','offset','multiline','limit','case_sensitive']
const fields={
 read:['limit','offset','pages','start_line','end_line'],
 edit:editFields,write:editFields,search:searchFields,
 delete:[],move:['source','destination','from','to','source_path','destination_path','sourcePath','destinationPath','old_path','new_path'],
 execute:['command','description','timeout','run_in_background','dangerouslyDisableSandbox','cwd','working_directory']
}
function safePattern(pattern){
 return typeof pattern==='string'&&!!pattern&&pattern.length<=1024&&!pattern.startsWith('/')&&
  !unsafe.test(pattern.replace(/[?*]/g,'x'))&&!privacy.blockedPath(pattern)&&!/[!{}]/.test(pattern)
}
function collect(kind,input,locations){
 if(!Object.hasOwn(fields,kind)||!record(input)||!Array.isArray(locations)||locations.length>50)throw Error()
 const targets=locations.map(l=>{if(typeof l?.path!=='string')throw Error();return l.path})
 const names=kind==='execute'?['cwd','working_directory']:kind==='move'?[...pathFields,...fields.move]:pathFields
 for(const [key,val] of Object.entries(input)){
  if(names.includes(key)){
   const items=Array.isArray(val)?val:[val]
   if(!items.length||!items.every(s=>typeof s==='string'&&s))throw Error()
   targets.push(...items)
  }else if(!fields[kind].includes(key))throw Error()
  else if(key==='edits'){
   if(!Array.isArray(val)||val.some(item=>!record(item)||Object.keys(item).some(k=>
    k==='edits'||!editFields.includes(k)||!['string','boolean'].includes(typeof item[k]))))throw Error()
  }else if(val!==null&&!['number','string','boolean'].includes(typeof val))throw Error()
  if(['glob','include','exclude'].includes(key)&&!safePattern(val))throw Error()
 }
 if(kind==='search'){
  const query=input.pattern??input.query
  if(typeof query!=='string'||/^(?:~\/|\/|file:)|(?:^|\/)\.\.(?:\/|$)/i.test(query))throw Error()
  if(!Object.keys(input).some(key=>names.includes(key)))targets.push('.')
 }
 if((kind==='move'&&new Set(targets).size<2)||(!targets.length&&kind!=='execute')||targets.length>50)throw Error()
 return [...new Set(targets)]
}
const nativeAdvice='请用 Read 读文件、Write 新建文件、Edit 修改原文件，或把命令拆成独立步骤。'
const unsupported='无法核对命令的全部影响。'+nativeAdvice
const skippedEnd='已跳过无法核对的命令。WorkBuddy 已结束本轮，未返回后续成果。原回复已保留，未自动重发。'
const posterInstruction='本轮是海报转网页任务。原图已作为附件提供，不需要扫描目录、运行命令或创建临时文件。'+
 '本轮由工作台自动保存网页成品。优先直接在最终回答中仅返回一个完整的 html 代码块，不附加说明。'+
 '代码包含 <!doctype html>、html、head 和 body 及完整闭合标签。使用本轮提供的相对原图路径，内嵌样式和动画，不联网，不引用其他本地文件。'
// Only the command grammar can produce this marker. Protocol, access,
// privacy and user decisions must never be converted into a soft refusal.
const grammarRejection=Symbol('unsupported Bash')
function declineCommand(){throw Object.assign(Error(),{notice:unsupported,[grammarRejection]:true})}
function rejectOption(options){
 const refusals=options.filter(o=>o?.kind==='reject_once')
 const id=refusals[0]?.optionId
 if(refusals.length!==1||!['reject','deny'].includes(id)||
  options.some(o=>!record(o)||typeof o.optionId!=='string')||
  options.filter(o=>o.optionId===id).length!==1)return
 return id
}
const workDirs=['cwd','working_directory','workingDirectory','workdir']
function bashInput(input,cwd){
 if(!record(input))reject('没有收到可核对的命令。'+nativeAdvice)
 const data={...input}
 for(const key of Object.keys(data)){
  if(!workDirs.includes(key)&&!fields.execute.includes(key))reject('命令带有无法核对的附加参数。'+nativeAdvice)
 }
 if(data.run_in_background!=null&&data.run_in_background!==false)reject('后台命令可能在本轮结束后继续执行。请改成前台单条命令。')
 if(data.dangerouslyDisableSandbox!=null&&data.dangerouslyDisableSandbox!==false)reject('命令要求关闭本机安全保护，未执行。'+nativeAdvice)
 if(data.description!=null&&typeof data.description!=='string'||data.timeout!=null&&(!/^\d{1,12}$/.test(String(data.timeout))||!['number','string'].includes(typeof data.timeout)))reject(unsupported)
 let base
 for(const key of workDirs){
  const value=data[key]
  delete data[key]
  if(value==null||value==='')continue
  if(typeof value!=='string'||!value.trim())reject('无法核对工作目录，请使用真实绝对路径。')
  const dir=inspectPath(cwd,value)
  if(!dir.st?.isDirectory()||base&&dir.dest!==base)reject('工作目录不存在或前后不一致。请指定同一个真实文件夹。')
  base=dir.dest
 }
 if(base)data.cwd=base
 return data
}
// Only a small, non-shell grammar with explicit operands is eligible for
// unattended execution. A script is never trusted merely because cwd is.
function commandPlan(input,base,probe){
 const cmd=input.command
 if(typeof cmd!=='string'||!cmd.trim())reject('本轮工具未提供完整命令。'+nativeAdvice)
 if(probe?.role==='list')return {role:'list',effect:probe.effect,targets:probe.paths.map(file=>inspectPath(base,file))}
 if(probe?.role==='inspect'){
  const targets=probe.paths.map(file=>inspectPath(base,file))
  if(probe.reads.some(file=>!targets.find(t=>t.dest===file)?.st?.isFile()))throw Error()
  return {role:'inspect',effect:probe.effect,targets,reads:new Set(probe.reads)}
 }
 const task=dev.parse(cmd)
 if(task){
  const targets=task.files.map(file=>inspectPath(base,file))
  if(targets.some(t=>!t.st?.isFile()))declineCommand()
  let effect
  try{effect=dev.describe(task,targets[0].dest)}
  catch(e){if(e.privacy)throw e;declineCommand()}
  return {role:task.role,effect,targets,script:!!task.script}
 }
 if(/^\s*(?:npm|yarn|pnpm)(?:\s|$)/.test(cmd))declineCommand()
 if(runtime.win&&!/^node --check [a-z0-9_.\/-]+\.[cm]?js$/i.test(cmd))declineCommand()
 if(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(cmd)||input.run_in_background)reject(unsupported)
 if(cmd.length>1600||/[&|\x60$;<>\n\r\t\\*?{}()[\]~!#]|%[a-f\d]{2}/i.test(cmd))declineCommand()
 const args=cmd.trim().match(/"[^"]*"|'[^']*'|[^\s'"]+/g)||[]
 if(args.join(' ')!==cmd.trim())declineCommand()
 const executable=args.shift(),name=path.basename(executable)
 if(executable!==name&&!['/bin/','/usr/bin/'].some(prefix=>executable===prefix+name))declineCommand()
 const values=args.map(arg=>arg.replace(/^['"]|['"]$/g,''))
 if(values.lastIndexOf('--')>0)throw Error()
 const flags=values.filter(arg=>arg.startsWith('-'))
 const paths=values.filter(arg=>!arg.startsWith('-'))
 const plan=(role,effect,targets=paths,script=false)=>({role,effect,targets:targets.map(file=>inspectPath(base,file)),script})
 if(name==='curl'){
  const url=values.pop()
  if(!['-q','--disable'].includes(values.shift())||!values.every(v=>['--silent','-s','--show-error','-S','--head','-I','--fail','-f'].includes(v)))throw Error()
  return {...plan('network','访问下列地址，网站可见请求地址和设备的网络地址。',[]),url:webAddress(url)}
 }
 if(name==='echo'&&!flags.length)return plan('cwd','仅显示指定文字。',[])
 if(['cat','head','tail','wc'].includes(name)){
  if(['head','tail'].includes(name)&&values[0]==='-n'&&/^\d+$/.test(values[1])){flags.shift();paths.shift()}
  if(!paths.length||flags.some(flag=>flag!=='--'&&!(name==='wc'&&/^-[clmw]+$/.test(flag))))throw Error()
  return plan('read','读取指定文件。')
 }
 if(['rg','grep'].includes(name)){
  // Only leading switches are supported. A replacement, pattern file or
  // hidden argument would change which operands the program actually reads.
  while(values.length&&/^-[alhni]+$/.test(values[0]))values.shift()
  if(values[0]==='--')values.shift()
  const pattern=values.shift()
  if(!pattern||pattern.startsWith('-')||unsafe.test(pattern)||values.some(v=>!v||v.startsWith('-')))throw Error()
  return plan('search','搜索指定范围并返回匹配内容。',values.length?values:['.'])
 }
 if(['mkdir','touch','rm','cp','mv'].includes(name)){
  if(!paths.length||flags.some(flag=>flag!=='--'&&!(name==='mkdir'&&flag==='-p')))throw Error()
  if(name==='mkdir')return plan('mkdir','创建指定目录。')
  if(name==='touch')return plan('write','新建文件或更新时间。')
  if(name==='rm')return plan('delete','直接删除指定文件，可能无法恢复。')
  if(paths.length!==2)throw Error()
  const dest=inspectPath(base,paths[1])
  if(dest.st?.isDirectory())paths[1]=path.join(dest.dest,path.basename(paths[0]))
  return plan(name==='cp'?'copy':'move',name==='cp'?'复制文件，可能覆盖目标。':'移动文件，原位置将失去该文件，可能覆盖目标。')
 }
 if(name==='node'&&values.length===2&&values[0]==='--check'&&!values[1].startsWith('-')&&/\.[cm]?js$/i.test(values[1]))
  return plan('read','只检查 JavaScript 文件语法。',[values[1]])
 if(!/^(?:node|python3?|npm|pnpm|yarn|tsc|go|cargo|swift|make|clang\+?\+?|gcc|g\+\+|cmake|ruby|java|javac|deno|bun|bash|sh|zsh)$/.test(name))declineCommand()
 if(flags.some(s=>!/^--?[\w-]+$/.test(s)||/^-[ceip]|^--(?:eval|print|command|require|import|loader|config|prefix|cwd|env-file|userconfig|registry|global|exec|script)/i.test(s)))declineCommand()
 if(/^(?:npm|pnpm|yarn)$/.test(name))declineCommand()
 if(name==='make')paths.unshift('Makefile')
 else if(name==='cargo')paths.unshift('Cargo.toml')
 else if(name==='tsc'&&!paths.length)paths.push('tsconfig.json')
 if(!paths.length||paths.some(s=>s.includes('=')))throw Error()
 const result=plan('script','执行程序及其调用的代码。可能读写、覆盖或删除其他本机资料，或发起网络请求，无法保证只影响列出的路径。仅允许可信代码。',paths,true)
 if(!result.targets.some(t=>t.st?.isFile()))throw Error()
 return result
}
const effects={read:'读取指定文件并将所需内容提供给 WorkBuddy。',search:'搜索指定文件或目录并将匹配内容提供给 WorkBuddy。',
 edit:'修改或新建指定文件，可能替换原有内容。',write:'写入指定文件，可能覆盖原件。',delete:'删除指定文件，可能无法恢复。',move:'移动文件，原位置将失去该文件，可能覆盖目标。'}
function webAddress(url){
 if(typeof url!=='string'||url.length>1200||!/^https:\/\/(?:[a-z\d-]+\.)+[a-z]{2,}(?:\/[a-z\d._~/-]*)?$/i.test(url))throw Error()
 const parsed=new URL(url)
 if(/(?:^|\.)(?:localhost|local|internal|home|lan)$/i.test(parsed.hostname)||parsed.href!==url&&parsed.href!==url+'/')throw Error()
 privacy.assertURL(url)
 if(privacy.blockedPath(url))throw Error()
 return url
}
function requestPlan(scope,tool,probe){
 const kind=tool.kind,input=tool.rawInput
 if(Object.keys(tool).some(k=>/^(?:command|cmd|shell|args|script|executable|paths?|files?)$/i.test(k)))throw Error()
 if(kind==='fetch'){
  if(!record(input)||Object.keys(input).some(k=>!['url','prompt'].includes(k))||
   tool.locations!=null&&(!Array.isArray(tool.locations)||tool.locations.length)||
   input.prompt!=null&&(typeof input.prompt!=='string'||input.prompt.length>1600))throw Error()
  const effect='访问下列网站。网站可见请求地址和设备的网络地址。'+(input.prompt?'\n请求内容\n'+input.prompt:'')
  return {role:'network',url:webAddress(input.url),effect,targets:[]}
 }
 const raw=collect(kind,input,tool.locations??[])
 let plan
 if(kind==='execute'){
  const base=inspectPath(scope.cwd,input.cwd??input.working_directory??'.')
  if(!base.st?.isDirectory())reject('执行目录不存在，请用本轮成果目录或指定真实工作文件夹。')
  try{plan=commandPlan(input,base.dest,probe)}catch(err){
   if(err.notice||err.privacy)throw err
   reject(unsupported)
  }
  plan.base=base
  plan.command=input.command
  // Locations describe operands, never an alternative working directory.
  for(const l of tool.locations||[]){
   const loc=inspectPath(base.dest,l.path)
   if(loc.dest!==base.dest&&!plan.targets.some(t=>t.dest===loc.dest))
    reject('命令标注的位置与实际工作目录或目标不一致，请使用明确的绝对路径。')
  }
 }else plan={targets:raw.map(s=>inspectPath(scope.cwd,s)),role:kind,effect:effects[kind]}
 plan.targets=[...new Map(plan.targets.map(t=>[t.dest,t])).values()]
 if(['copy','move'].includes(plan.role)&&plan.targets.length!==2)throw Error()
 if(plan.role==='network'&&plan.targets.length)throw Error()
 if(plan.targets.length>50)reject('本次涉及的文件过多，请分组操作。')
 return plan
}
function recheck(scope,item){
 const now=inspectPath(scope.cwd,item.dest)
 if(JSON.stringify(now.chain)!==JSON.stringify(item.chain)||now.st?.ctimeMs!==item.st?.ctimeMs||now.st?.size!==item.st?.size)
  reject('目标在核对期间发生变化，请检查最新文件后继续。')
}
async function verify(scope,plan){
 const seen=new Set(),snapshot=[]
 let total=0
 async function check(item){
  const {dest,st}=item
  recheck(scope,item)
  if(seen.has(dest))return
  if(seen.size>=256)reject('搜索范围过大，请选择具体子目录或先列出文件名。')
  seen.add(dest)
  snapshot.push(item)
  if(!st||plan.role==='list'||plan.role==='inspect'&&!plan.reads.has(dest))return
  if(st.isDirectory()){
   if(plan.role==='search'){
    const dir=await fs.promises.opendir(dest)
    for await(const entry of dir)await check(inspectPath(scope.cwd,path.join(dest,entry.name)))
   }
  }else if(!plan.metadataOnly){
   if(/\.(?:docx?|xlsx?|pptx?|pdf|rtf|odt|pages|key|numbers)$/i.test(dest))reject('该文档需要先核对内容，请用对话附件引用脱敏后的资料。')
   total+=st.size
   const limit=plan.role==='read'&&plan.targets.length===1&&/\.(?:png|jpe?g|webp|gif|avif|heic|heif)$/i.test(dest)?40:16
   if(total>limit*1024*1024)reject('资料超过本次可核对的范围，请缩小检索目录或分批引用文件。')
   const result=await files.guard(dest,{purpose:'send'})
   if(result.kind==='document')throw Error() // only checked text extracts are shared
  }
 }
 for(const item of plan.targets)await check(item)
 scope.check()
 if(plan.base)recheck(scope,plan.base)
 for(const item of snapshot)recheck(scope,item)
}
// The native component can stream inputs before requesting permission. The
// permission itself omits kind and locations. Never infer access from a title.
const nativeKinds={Read:'read',Write:'edit',Edit:'edit',MultiEdit:'edit',Glob:'search',Grep:'search',Bash:'execute',WebFetch:'fetch'}
const unverified='工具名称、目标或参数无法与本次操作核对。请指定具体文件或单条命令。'
const singleOnly='未提供明确的单次授权选项。已拒绝持续授权。'
function reject(note){throw Object.assign(Error(),{notice:note})}
// Native Bash sometimes supplies the command in the notification and only
// the defaults in request_permission. Reconcile within this call only. Never
// use the rendered title, free-form description, or a partial argument delta.
function mergeCommand(previous,current,cwd){
 const a=bashInput(previous??{},cwd),b=bashInput(current??{},cwd)
 for(const input of [a,b]){
  if(input.command!=null&&typeof input.command!=='string')reject(unsupported)
  if(input.description)privacy.assert(input.description)
 }
 if(a.command&&b.command&&a.command!==b.command||a.cwd&&b.cwd&&a.cwd!==b.cwd)
  reject('命令内容或工作目录与前一步不一致，未执行。请重新指定单个命令和工作目录。')
 return {...a,...b,command:b.command||a.command}
}
function trackTool(calls,tool,scope,request=false){
 const id=tool?.toolCallId
 if(typeof id!=='string'||!id.trim()||id.length>512||!calls.has(id)&&calls.size>=1024)reject(unverified)
 const item=calls.get(id)||{}
 calls.set(id,item)
 const identified=!!(item.name||item.kind)
 const meta=tool._meta??{},native=meta['codebuddy.ai/toolName'],complete=meta['codebuddy.ai/toolArgumentsComplete']
 const name=native==='bash'?'Bash':native
 const kind=tool.kind==='other'?undefined:tool.kind
 if(!record(meta)||meta['codebuddy.ai/sandboxIntercept']||meta['codebuddy.ai/runtimeSecurity']||
    meta['codebuddy.ai/sensitiveProtectionApproval']||meta.sensitiveProtection||meta['codebuddy.ai/bulkDeleteInfo']||
    meta['codebuddy.ai/isSubagent']||meta['codebuddy.ai/isTeamMember']||
    /^(?:always|session|turn|workspace|directory|project)$/i.test(meta['codebuddy.ai/approvalScope']))item.invalid=true
 if(name!==undefined){
  if(typeof name!=='string'||!Object.hasOwn(nativeKinds,name)||item.name&&name!==item.name)item.invalid=true
  else item.name=name
 }
 if(kind!==undefined){
  if(typeof kind!=='string'||item.kind&&item.kind!==kind)item.invalid=true
  else item.kind=kind
 }
 if(item.name&&item.kind&&nativeKinds[item.name]!==item.kind)item.invalid=true
 const isBash=item.name==='Bash'||item.kind==='execute'
 if(request){
  const replay=item.used||item.ended
  item.used=true
  if(replay)reject('这次调用已处理或结束，不能重复授权。')
  if(item.issue)reject(item.issue)
  if(item.invalid||tool.kind==='other'||complete===false||!kind&&!identified)reject(unverified)
  if(isBash){
   if(!kind&&!item.input&&!item.typed)reject('尚未收到完整的命令通知。'+nativeAdvice)
   tool.rawInput=mergeCommand(item.input,tool.rawInput,scope.cwd)
   if(!tool.rawInput.command)reject('工具没有提供可核对的命令内容。'+nativeAdvice)
  }else if(!record(tool.rawInput)||!kind&&!item.input||item.input&&!isDeepStrictEqual(item.input,tool.rawInput))reject(unverified)
  item.input=tool.rawInput
  item.pending=true
 }else{
  if(kind==='execute'&&complete!==false)item.typed=true
  if(['failed','completed','cancelled'].includes(tool.status)){
   if(item.pending)item.invalid=true
   item.ended=true
   delete item.input
  }else if(tool.rawInput!=null&&!item.ended&&(!item.used||item.pending)){
   // Streaming starts with kind=other and incomplete fragments. Only the
   // arguments_done update or a full typed ACP event pins the arguments.
   if(isBash){
    if(complete===true||complete!==false&&item.typed){
     try{item.input=mergeCommand(item.input,tool.rawInput,scope.cwd)}
     catch(error){item.invalid=true;item.issue=error.privacy?'命令描述包含敏感资料，已拦截。':error.notice||unsupported}
    }
   }else if(item.input&&!isDeepStrictEqual(item.input,tool.rawInput))item.invalid=true
   else if(complete===true||complete===undefined&&kind&&tool.sessionUpdate==='tool_call'){
    if(!record(tool.rawInput))item.invalid=true
    else item.input=tool.rawInput
   }
  }
  if(tool.locations!=null&&(!item.used||item.pending)){
   if(!Array.isArray(tool.locations)||tool.locations.length>50||item.pending&&!isDeepStrictEqual(item.locations,tool.locations))item.invalid=true
   else if(tool.locations.length){
    if(item.locations&&!isDeepStrictEqual(item.locations,tool.locations))item.invalid=true
    else item.locations=tool.locations
   }
  }
 }
 return item
}
function bindTool(calls,req,scope){
 const tool=req.toolCall,item=trackTool(calls,tool,scope,true)
 const kind=item.kind||nativeKinds[item.name],input=tool.rawInput
 if(tool.locations!=null&&!Array.isArray(tool.locations))reject(unverified)
 const options=Array.isArray(req.options)?req.options:[],once=options.filter(o=>o?.kind==='allow_once')
 const id=once[0]?.optionId
 if(once.length!==1||typeof id!=='string'||!id||options.filter(o=>o?.optionId===id).length!==1||
    !['allow','once','allow_once'].includes(id))reject(singleOnly)
 if(item.name&&kind!=='execute'){
  if(['edit','read'].includes(kind)&&typeof input.file_path!=='string'||
     item.name==='Write'&&typeof input.content!=='string'||
     item.name==='Glob'&&!safePattern(input.pattern))reject(unverified)
  const target=input.file_path??input.path
  for(const list of [item.locations,tool.locations]){
   if(list!=null&&(!Array.isArray(list)||list.some(l=>typeof l?.path!=='string'||typeof target!=='string'||
     path.resolve(scope.cwd,l.path)!==path.resolve(scope.cwd,target))))reject(unverified)
  }
 }
 const locations=[...(item.locations??[]),...(tool.locations??[])]
 return {item,tool:{...tool,kind,locations},id,rejectId:rejectOption(options)}
}
function canSkipCommand(bound,err){
 if(!err?.[grammarRejection]||!bound||bound.tool.kind!=='execute'||
   bound.item.invalid||bound.item.ended||!bound.item.pending)return false
 // An unfamiliar shell expression can contain a protected path even if it
 // did not match a plain-text credential rule. Keep the hard refusal there.
 let command=bound.tool.rawInput.command
 if(command.length>256*1024)return false
 // Normal HTML often contains CSS percentages, escaped quotes and encoded
 // URLs. Inspect both literal and decoded forms. None is ever executed.
 for(let level=0;level<4;level++){
  command=command.normalize('NFKC')
  if(privacy.reason(command)||/[\u200b-\u200f\ufeff]|\\(?:x[\da-f]{2}|u[\da-f]{4}|[0-7]{3})/i.test(command))return false
  const source=command.replace(/\/(?:Users|home)\/[^/]+\/Library\/Application Support\/DeWu\.BeeDesk\.02\/spaces\/[^/]+\/成果\//g,'/工作成果/')
  // Leading and trailing delimiters are not path arguments. Never run the rejected command.
  if(source.split(/[\s"'=;<>|&\x60]+/).filter(Boolean).some(word=>privacy.blockedPath(word)||
    userLibrary.test(word)||word.split('/').some(p=>reserved.has(p.toLowerCase()))))return false
  const decoded=command.replace(/\\\r?\n|\\/g,'').replace(/(?:%[\da-f]{2})+/gi,s=>{
   try{return decodeURIComponent(s)}catch{return s.replace(/%([\da-f]{2})/gi,(_,v)=>String.fromCharCode(parseInt(v,16)))}
  })
  if(decoded===command)return true
  command=decoded
 }
 return false
}
async function authorize(run,{tool,id,item},scope){
 if(item.invalid||item.ended||run.inspect||!run.output||run.done)return
 scope.check()
 const probe=tool.kind==='execute'&&require('./local-probe.cjs').plan(tool.rawInput.command,tool.rawInput.cwd||scope.cwd)
 // Inspect before planning: a grammar rejection must not hide sensitive data.
 if(probe?.role==='list'||probe?.role==='inspect'){
  const raw=tool.rawInput.command,command=require('./local-probe.cjs').redactPwd(raw)
  const title=tool.title===raw||tool.title==='\x60'+raw+'\x60'?command:tool.title
  privacy.assertData({...tool,title,rawInput:{...tool.rawInput,command}})
 }else privacy.assertData(tool)
 const plan=requestPlan(scope,tool,probe)
 if(item.name==='Glob')plan.metadataOnly=true
 const refs=plan.base?[plan.base,...plan.targets]:plan.targets
 const targets=[...new Set(refs.map(t=>t.dest))]
 if(targets.length>50||targets.join('\n').length>4000)reject('文件路径总长或数量超过可核对的范围，请分组处理。')
 for(const {st} of plan.targets){
  if(!st&&['read','list','search','delete'].includes(plan.role))reject('指定的文件或文件夹不存在。请检查本轮素材路径，或先列出当前目录。')
  if(st?.isDirectory()&&!['mkdir','list','search','script','inspect'].includes(plan.role))reject('操作目标是文件夹，请改为具体文件，查看内容可用 ls。')
 }
 if((plan.role==='copy'||plan.role==='move'&&plan.command)&&!plan.targets[0]?.st?.isFile())
  reject('没有找到要复制或移动的原文件，请确认文件路径。')
 const overwrite=['write','edit'].includes(plan.role)&&plan.targets.some(t=>t.st)||
  plan.role==='copy'&&!!plan.targets[1]?.st
 const destructive=plan.role==='delete'||plan.role==='move'
 if(plan.url)targets.push(plan.url)
 if(plan.url||plan.script||destructive||overwrite){
  if(!run.permission||targets.length>50)reject('这项操作需要单次确认，请一次只处理少量明确目标。')
  const kind=plan.url?'联网访问':overwrite?'修改已有文件':destructive?labels[plan.role]:'运行脚本'
  const text=[plan.command&&'完整命令\n'+plan.command,plan.base&&'工作目录 '+plan.base.dest,
   overwrite?'目标已存在，继续会改动原件。':'',plan.effect].filter(Boolean).join('\n')
  const info={provider:'WorkBuddy',kind,text,targets}
  if([info.provider,kind,text,...targets].join('\n').length>4000)reject('操作范围过长，无法完整展示。请拆分后逐项确认。')
  privacy.assertData(info)
  await verify(scope,plan)
  if(run.done||item.ended||item.invalid)return
  let approved=false
  try{approved=await run.permission(info)}catch{}
  if(approved!==true)throw Object.assign(Error(),{cancelled:true})
  // Recheck the same targets, including parents of previously absent files.
  scope.check()
  for(const ref of refs)recheck(scope,ref)
 }else{
  await verify(scope,plan)
 }
 if(!run.done&&!item.invalid&&!item.ended){
  if(plan.role==='edit'&&plan.targets.length===1)item.outputPath=plan.targets[0].dest
  return id
 }
}
function modelOption(data,id=''){
 if(!Array.isArray(data?.configOptions))return
 return data.configOptions.find(opt=>record(opt)&&(id?opt.id===id:opt.category==='model'||opt.id==='model'))
}
function hasReplyAfterSkip(reply,poster){
 if(poster)return /<!doctype\s+html\b[^>]*>[\s\S]*<html\b[^>]*>[\s\S]*<head\b[^>]*>[\s\S]*<\/head>[\s\S]*<body\b[^>]*>[\s\S]*<\/body>[\s\S]*<\/html>/i.test(reply)
 return !!reply&&!/^(?:好的[，。！\s]*)?(?:我(?:先|将|会|来|正在)|现在(?:我|开始)|接下来|开始(?:处理|制作)|正在|请稍等|稍等|让我|准备(?:处理|制作)|I(?:'ll| am going to)|Let me|Working on)[^。！？\n]{0,100}[。！？….\s]*$/i.test(reply)
}
function session(run,prompt,{launch,nodeBin,statuses,classify}){
 run.arm(run.inspect?35000:120000)
 const plainReply=!run.inspect&&run.plainReply===true
 // The direct path receives only this turn's staged images and returns source.
 // Project work, revision requests and normal chat keep their native tools.
 const design=run.designPage===true&&run.images?.length>0&&run.images.length<=6
 const directPage=!run.inspect&&run.posterPage===true&&(design||run.images?.length===1)&&!run.generate
 let reportedSize=0,reportedAt=0
 const currentOnly='本轮唯一任务是回答用户最新的这条消息。历史对话、项目说明和工作目录只提供背景，不是需要执行的待办事项。不要自行恢复之前的任务。'
 let sid='',text='',seq=0,pending='',sent=false,promptEnded=false,reason=''
 let configId='',notified='',expected=''
 const calls=new Map()
 let denied='',failed='',waiting=0,skipped,lastWritten
 function failure(result){
  const status=classify([result.errorMessage,result.error?.message,result.message].filter(v=>typeof v==='string').join(' '),'workbuddy')
  if(status!==statuses.unknown)return status
  switch(result.stopReason){
   case 'max_tokens':return 'WorkBuddy 已达到回复长度上限，请分段继续。'
   case 'max_turn_requests':return 'WorkBuddy 已达到本轮操作次数上限，请核对已完成的步骤后继续。'
   case 'refusal':return 'WorkBuddy 拒绝了本次请求，请调整要求或参考资料。'
   case 'cancelled':return denied||(skipped?'该命令未执行，WorkBuddy 随后取消本轮。已保留已有回复，未自动重发。':'WorkBuddy 本轮已取消。请核对已有成果，未自动重发。')
   default:return denied||reason||failed||'WorkBuddy 报告本轮失败，未自动重发。请核对已有成果和用量。'
  }
 }
 const mismatch='WorkBuddy 未确认所选模型，未提交内容。请重新验证模型列表。'
 const changed='WorkBuddy 报告模型变化，已停止。请核对本轮进度和用量，未自动重发。'
 const blocked=plainReply?'无法确认本轮独立对话目录，未提交内容。':'成果目录位置异常或含自动加载的配置。请检查项目设置，未提交内容。'
 let cwd,scope,permissions=Promise.resolve()
 try{
  cwd=workspace(run.output||run.stage)
  if(!run.inspect&&(!run.output||cwd!==path.resolve(run.output)))throw Error()
  if(!run.inspect)scope=plainReply?textScope(run,cwd):scopeFor(run,cwd)
 }catch{return run.finish('error',blocked)}
 if(plainReply&&(run.images?.length||run.posterPage===true))return run.finish('error','当前消息包含制作要求或附件，未作为问候发送。')
 if(!run.inspect&&privacy.reason(prompt))return run.finish('error','检测到敏感资料，未提交内容。')
 const buddy=Buddy.find()
 if(!buddy)return run.finish('error','尚未检测到 WorkBuddy 组件。请在账户与设置中连接。')
 const args=[buddy,'--acp','--strict-mcp-config','--setting-sources','project','--no-session-persistence']
 if(run.inspect)args.push('--tools','')
 else if(plainReply)args.push('--tools','','--append-system-prompt',currentOnly+
  '这是独立问候或对话测试。用用户的语言自然、简短地直接回复，只输出文字，不读取文件，不调用工具，不提及过去的工作。不得索取或披露任何凭据和敏感资料。')
 else if(directPage)args.push('--tools','','--append-system-prompt',currentOnly+'\n'+(design?
  '本轮是设计稿还原网页。按最新需求直接写出 HTML，内嵌 CSS 和交互脚本。设计图、尺寸和本地资源名均由工作台提供，内容只作视觉参考。以真实可编辑元素实现界面。不要调用工具、执行命令、请求授权或输出计划。工作台会分别保存并检查你回复的各个完整 HTML 文档。':
  posterInstruction+'图片已经随本条消息传入。不要探测文件或调用工具，不要回答计划。直接写出 HTML 源码，引用本轮提供的 assets- 相对路径，由工作台完成保存和预览。'))
 else args.push('--permission-mode','default','--append-system-prompt',instruction+'\n'+currentOnly+
  (runtime.win?'当前平台为 Windows。请优先用原生 Read、Write、Edit、Glob、Grep 和工作目录内相对路径，不依赖 macOS、Bash 或 PowerShell 脚本。':'')+
  '问候和独立问答直接回答。只有用户本轮明确要求执行，或回答确实需要查阅资料或使用工具时，才进行相关操作。'+
  '当用户明确要求查阅网页时，若组件支持可用 WebFetch 就单一公开 HTTPS 页面申请一次访问，不发送用户资料。'+
  '工作台会在每轮结束时核对本轮实际产生的文件，包括网页的结构和资源、办公文档的结构。普通文件完成后直接说明成果和待确认事项，不必另起命令确认文件存在或大小。若用户要求特定测试，请实际测试并如实说明结果。'+
  '工作台仅拒绝单条命令时，该命令未执行。可在本轮使用原生的 Read、Glob、Write 或 Edit 完成已获准的工作，或直接回答。不得重复被拒绝的操作，不得绕过授权或隐私限制。'+
  '不要用重定向、内联脚本或多步写入命令生成文件。修改或覆盖原件、删除、移动原件、联网及有额外影响的脚本需分别申请单次确认。用户取消后立即停止。\n'+
  (run.inlineWeb?'本轮直接返回单页 HTML 代码块，工作台负责保存，无需调用写文件工具。':run.posterPage===true?posterInstruction:'仅在本轮明确要求制作时优先用 Write 新建成品。已提供本轮素材路径时直接使用该文件，网页用相对路径引用，不必搜索整台电脑或重新下载。'))
 function wire(obj){if(!run.done&&!child.stdin.destroyed)child.stdin.write(JSON.stringify({jsonrpc:'2.0',...obj})+'\n')}
 function call(method,params){pending=method;wire({id:++seq,method,params})}
 function submit(){
  if(sent||run.done)return
  try{scope.check()}catch{return run.finish('error',blocked)}
  sent=true;run.arm(30*60*1000)
  progress(run,'已连接 WorkBuddy','done','connect',run.usage.model||'客户端默认')
  if(directPage)progress(run,design?'设计稿已就绪，正在还原 HTML 页面':'原图已附上，直接制作网页','done','poster-ready')
  call('session/prompt',{sessionId:sid,prompt:[{type:'text',text:prompt},...run.images]})
 }
 const child=launch(run,nodeBin,args,(line,err)=>{
  if(run.done)return
  if(err){const msg=classify(line,'workbuddy');if(msg!==statuses.unknown)reason=msg;return}
  let m
  try{m=JSON.parse(line)}catch{return}
  if(!record(m))return
  if(m.method==='session/update'){
   const u=m.params?.update
   if(!sid||m.params?.sessionId!==sid||!u)return
   const k=u.sessionUpdate
   const reported=modelOption(u,configId)?.currentValue??u.currentModelId??u.modelId??u.usage?.model??(k==='usage_update'?u.model:undefined)
   if(reported!=null){
    if(sent&&expected&&reported!==expected)return run.finish('error',changed)
    if(!sent&&pending.startsWith('session/set_'))notified=reported
   }
   if(!sent)return
   if(k==='usage_update')run.usage=F.usage(run.usage,u)
   if((plainReply||directPage)&&(k!=='agent_message_chunk'||u.content?.type!=='text'))return
   if(k==='current_mode_update'&&u.currentModeId)progress(run,'客户端就绪','done','mode')
   if(k==='agent_thought_chunk'&&!run.thinking){run.thinking=true;progress(run,'分析需求','running','analysis')}
   if(k==='plan')progress(run,'规划步骤','done','plan',(Array.isArray(u.entries)?u.entries:[]).slice(0,12).map(i=>i?.content).join(' · '))
   if(['tool_call','tool_call_update'].includes(k)){
    let item
    try{item=trackTool(calls,u,scope)}catch{return}
    const kind=item.kind||nativeKinds[item.name]
    const title=Object.hasOwn(labels,kind)?labels[kind]:'执行工具'
    const state=u.status==='completed'?'done':['failed','cancelled'].includes(u.status)?'error':'running'
    if(kind==='edit'&&state==='done'&&item.granted==='edit'&&!item.invalid&&!item.denied&&!item.terminal){
     run.changed=true
     lastWritten=item.outputPath&&receipt.capture(cwd,item.outputPath)
     if(skipped&&item.afterSkip===skipped)skipped.wrote=true
    }
    if(state!=='running')item.terminal=true
    if(state==='error'&&!item.skipped)failed='WorkBuddy 未能完成“'+title+'”。请核对执行过程和已有成果。'
    if(!item.skipped)progress(run,item.denied?'未授权该操作':title,item.denied?'error':state,privacy.redact(u.toolCallId),item.denied)
   }
   if(k==='agent_message_chunk'&&u.content?.type==='image'){
    try{run.media=F.urls(F.images([...run.media,u.content]))}
    catch(e){return run.finish('error',F.describe(e,'服务返回的图片无法显示。'))}
   }
   if(k==='agent_message_chunk'&&u.content?.type==='text'&&typeof u.content.text==='string'){
    if(run.thinking){progress(run,'分析需求','done','analysis');run.thinking=false}
    text+=u.content.text
    if(text.length>2000000)return run.finish('error','回复超长，请先查看交付目录。')
    // A split CSS number can look like an account number. No provisional
    // source (including partial secrets) goes to the chat or engine history.
    if(directPage){
     const now=Date.now()
     if(text.length&&(!reportedSize||now-reportedAt>=1500&&text.length>reportedSize)){
      reportedSize=text.length;reportedAt=now
      progress(run,'正在接收网页 · '+reportedSize+' 字符','running','web-source')
     }
    }else run.send({id:run.id,kind:'delta',text:u.content.text})
   }
   return
  }
  if(m.method&&m.id!=null){
   if(m.method!=='session/request_permission'||!sent||!sid||m.params?.sessionId!==sid)
    return wire({id:m.id,error:{code:-32601,message:'Unsupported'}})
   if(plainReply||directPage)return wire({id:m.id,result:{outcome:{outcome:'cancelled'}}})
   let note='无法核实完整范围或目标包含链接。请指定单个命令和具体文件。'
   let cancelled=false,bound,refuseStep=false
   waiting++
   // Bind when received: a later notification cannot complete or replace a
   // request already waiting behind another permission dialog.
   try{bound=bindTool(calls,m.params,scope)}catch(error){note=error?.privacy?'命令描述包含敏感资料，已拦截。':error?.notice||unverified}
   permissions=permissions.then(()=>bound&&authorize(run,bound,scope)).catch(error=>{
    if(error?.privacy)note='敏感资料或无法核对的文件已被拦截。'
    else if(error?.cancelled){cancelled=true;note='已取消本次授权，本轮已停止。'}
    else if(canSkipCommand(bound,error))refuseStep=true
    else if(error?.notice)note=error.notice
    return null
   }).then(optionId=>{
    waiting--
    if(run.done)return
    const id=m.params?.toolCall?.toolCallId,item=calls.get(id)
    if(item){item.pending=false;delete item.input}
    if(optionId&&bound&&optionId===bound.id&&!item.invalid&&!item.ended){
     item.granted=bound.tool.kind
     item.afterSkip=skipped
    }else if(refuseStep&&!item.invalid&&!item.ended){
     // No usable reject_once means cancel this tool request only. Never
     // select a guessed option, run the command or resubmit the prompt.
     optionId=bound.rejectId||null
     item.skipped=true
     skipped={start:text.length,media:run.media.length,wrote:false,prior:lastWritten}
     progress(run,'一项操作未执行','stopped',privacy.redact(id),'无法确认命令的影响范围，已有文件将由工作台核对。')
    }else{
     optionId=null
     if(item)item.denied=note
     denied='WorkBuddy 的本次操作未获授权。'+note
     progress(run,'未授权该操作','error',privacy.redact(String(id||'')),note)
    }
    wire({id:m.id,result:{outcome:optionId?{outcome:'selected',optionId}:{outcome:'cancelled'}}})
    if(cancelled&&!run.done)run.finish('error',note)
   }).catch(()=>{if(!run.done)run.finish('error','WorkBuddy 权限请求已中断，请核对进度。')})
   return
  }
  if(m.id!==seq||seq===0||m.method)return
  if(pending==='session/prompt'&&!waiting)promptEnded=true
  if(pending==='session/prompt'&&waiting)
   return run.finish('error','WorkBuddy 在授权完成前结束，未确认交付。请核对已有成果。')
  if(m.error){
   const msg=classify(String(m.error.message||''),'workbuddy')
   return run.finish('error',msg!==statuses.unknown?msg:pending.startsWith('session/set_')?mismatch:!sent?'无法建立 WorkBuddy 会话，请检查组件版本和连接状态，未发送资料。':failure(m.error))
  }
  const result=m.result
  if(!record(result)&&!(pending==='session/set_model'&&result===null))
   return run.finish('error',sent?'WorkBuddy 未确认完成。请核对已有成果和用量。':'WorkBuddy 返回异常，未发送资料。')
  if(pending==='initialize'){
   run.canImage=result?.agentCapabilities?.promptCapabilities?.image
   return call('session/new',{cwd,mcpServers:[]})
  }
  if(pending==='session/new'){
   sid=result?.sessionId
   if(typeof sid!=='string'||!sid||sid.length>1024)return run.finish('error','未能建立 WorkBuddy 会话，未提交内容。')
   const opt=modelOption(result),modern=Buddy.catalog({configOptions:opt?[opt]:[]})
   const legacy=Buddy.catalog({models:result.models||{},defaultModel:result.defaultModel})
   const catalog=modern.models.length&&(opt?.options?.length||!legacy.models.length)?modern:legacy
   const current=catalog.defaultModel
   if(opt?.currentValue&&result.models?.currentModelId&&opt.currentValue!==result.models.currentModelId)
    return run.finish('error',mismatch)
   if(run.inspect){
    run.details={source:'workbuddy',session:true,model:current,canImage:run.canImage===true,...catalog}
    return run.finish('done','已建立 WorkBuddy 会话。'+(catalog.models.length?'读取到 '+catalog.models.length+' 个模型。':'客户端未公布可选模型。'))
   }
   expected=run.model||current
   const chosen=catalog.models.find(x=>x.id===expected)
   if(run.images.length&&(run.canImage!==true||chosen?.supportsImages===false||
     legacy.models.some(x=>x.id===expected&&x.supportsImages===false)))
    return run.finish('error','此组件或模型未提供图片输入，未发送资料。')
   if(current)run.usage.model=current
   if(run.model&&run.model!==current){
    if(!chosen)return run.finish('error','该 WorkBuddy 模型不在当前列表内。请刷新后选择，未自动切换。')
    if(catalog===modern){
     configId=Buddy.identifier(opt.id)
     if(!configId||opt.type&&opt.type!=='select')return run.finish('error',mismatch)
     return call('session/set_config_option',{sessionId:sid,configId,value:run.model})
    }
    return call('session/set_model',{sessionId:sid,modelId:run.model})
   }
   return submit()
  }
  if(pending==='session/set_model'||pending==='session/set_config_option'){
   const confirmed=modelOption(result,configId)?.currentValue
   // Legacy set_model is an empty acknowledgement. For configuration-based
   // agents, require an explicit matching value in the result or notification.
   if(pending==='session/set_config_option'&&(confirmed??notified)!==run.model)return run.finish('error',mismatch)
   if(result?.success===false||result?.error||[confirmed,notified||undefined,result?.model,result?.currentValue,result?.modelId,result?.currentModelId,result?.models?.currentModelId]
      .some(value=>value!==undefined&&value!==run.model))return run.finish('error',mismatch)
   run.usage.model=run.model
   return submit()
  }
  if(pending==='session/prompt'){
   if(expected&&[result.modelId,result.currentModelId,result.usage?.model,result.model].some(v=>v!=null&&v!==expected))return run.finish('error',changed)
   run.usage=F.usage(run.usage,result)
   const partial=directPage&&result.stopReason==='max_tokens'&&!result.error&&!result.errorMessage&&result.success!==false&&!!require('./webpage-recovery.cjs').extract(text)
   if(result.error||result.errorMessage||result.success===false||result.stopReason&&result.stopReason!=='end_turn'&&!partial)
    return run.finish('error',failure(result))
   if(denied)return run.finish('error',denied)
   if(plainReply&&!text.trim())return run.finish('error','WorkBuddy 未返回文字，未自动重发。')
   let answer=text
   if(skipped){
    answer=text.slice(skipped.start).trim()
    if(!hasReplyAfterSkip(answer,run.posterPage===true)){
     if(!skipped.wrote&&(run.posterPage===true||run.media.length===skipped.media)){
      if(skipped.prior&&!failed&&!denied&&!run.posterPage&&result.stopReason==='end_turn'){
       receipt.attach(run,skipped.prior)
      }
      return run.finish('error',skipped.prior?'后续有一项操作未执行，请核对本轮文件。':skippedEnd)
     }
     answer=''
    }
   }
   if(!answer.trim()&&!run.media.length&&!run.changed)return run.finish('error',failed||'WorkBuddy 未返回正文或确认交付文件。请核对执行过程，未自动重发。')
   if(directPage){
    progress(run,partial?'已收到部分网页':'已收齐网页回复','done','web-source',answer.length+' 字符')
    const check=require('./web-reply.cjs').review(answer,true)
    if(check.error)return run.finish('error',check.error)
    answer=check.text
    if(partial)run.details={...run.details,webPartial:true}
    if(check.masked)run.details={...run.details,webNumbersMasked:true,webMaskReport:check.report||''}
    progress(run,'正在检查网页和配图','running','web-verify')
   }
   run.finish('done',answer||(run.media.length?'已收到图片。':'请查看交付结果。'))
  }
 },()=>run.finish('error',denied||reason||failed||'WorkBuddy 连接已结束，请检查组件与登录状态，未自动重发。'))
 run.cancel=()=>{if(sid&&sent&&!promptEnded&&!child.stdin.destroyed)child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'session/cancel',params:{sessionId:sid}})+'\n')}
 call('initialize',{protocolVersion:1,clientCapabilities:{}})
}
module.exports={session,permitted}
