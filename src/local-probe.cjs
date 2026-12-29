'use strict'
// A deliberately small grammar, never a shell or a general command interpreter.
// Unknown forms return null. The caller must still check each reported target.
const fs=require('node:fs'),path=require('node:path'),privacy=require('./privacy.js')
const runtime=require('./platform-runtime.cjs')
const unsafe=/[\x00-\x08\x0b-\x1f\x7f-\x9f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\\$\x60<>{}()[\]~!#%:]/
const system=/^\/(?:bin|sbin|usr|etc|dev|sys|proc|var|tmp|private|opt|Applications|System|Library|Network|net|automount)(?:\/|$)|^\/(?:Users|home|Volumes)(?:\/[^/]+)?$/i
const reserved=/(?:^|\/)(?:\.git|\.config|\.codex|\.codebuddy|\.claude|\.workbuddy|\.agents|\.idea|\.vscode|\.cursor|\.yarnrc(?:\.yml)?|\.mcp\.json|\.zshrc|\.bashrc|\.profile|launchagents|launchdaemons)(?:\/|$)/i
const image=/\.(?:png|jpe?g|webp|gif|avif|heic|heif|tiff?|bmp)$/i
function check(ok){if(!ok)throw Error()}
// "pwd && ..." collides with the password rule. Normalize ONLY this command
// token for the privacy scan, not user text, path operands or the executed query.
function redactPwd(s){
 return s.replace(/(^|&&|;|\n)([ \t]*(?:\/bin\/)?)pwd(?=[ \t]*(?:&&|;|\||\n|$))/g,'$1$2工作目录')
}
function split(s){
 check(typeof s==='string'&&s.trim()&&s.length<=1600&&!unsafe.test(s.normalize('NFKC'))&&!privacy.reason(redactPwd(s)))
 const parts=[]
 let words=[]
 const token=/[ \t]+|&&|[;|\n]|"[^"&;|\n]+"|'[^'&;|\n]+'|[^\s&;|"'*?]+/gy
 for(let i=0;i<s.length;){
  token.lastIndex=i
  const v=token.exec(s)?.[0]
  check(v)
  i=token.lastIndex
  if(/^[ \t]/.test(v))continue
  if(/^(?:&&|[;|\n])$/.test(v)){
   check(words.length&&parts.length<8)
   parts.push({words,next:v});words=[]
  }else{
   check(words.length<64&&(i===s.length||/[ \t&;|\n]/.test(s[i])))
   words.push(/^['"]/.test(v)?v.slice(1,-1):v)
  }
 }
 check(words.length)
 parts.push({words,next:''})
 return parts
}
function validate(dest){
 if(runtime.win)return check(runtime.usableWin(dest)&&!privacy.blockedPath(dest))
 const text=dest.normalize('NFKC')
 check(dest!=='/'&&!system.test(text)&&!reserved.test(text)&&!unsafe.test(text)&&
  !/[\r\n\t*?]/.test(text)&&!privacy.blockedPath(dest))
 // Do not list operating-system or account state, including browser profiles.
 if(/^\/Users\/[^/]+\/Library(?:\/|$)/i.test(text))
  check(/^\/Users\/[^/]+\/Library\/Application Support\/DeWu\.BeeDesk\.02\/spaces\/[^/]+\/成果\/[^/]+(?:\/|$)/.test(text))
}
function stat(dest){
 validate(dest)
 const st=fs.lstatSync(dest)
 check(st.isDirectory()||st.isFile()&&st.nlink===1)
 return st
}
function plan(command,base){
 try{
  let raw=command.trim()
  if(runtime.win){
   // Validate each operand with Windows path semantics. Do not accept script syntax.
   check(/^(?:pwd|Get-Location|ls|dir|Get-ChildItem(?: -Force)?)$/i.test(raw))
   raw=/^(?:pwd|Get-Location)$/i.test(raw)?'pwd':'ls -a'
  }
  const parts=split(raw)
  check(path.isAbsolute(base)&&path.resolve(base)===base)
  const paths=new Set(),reads=new Set()
  let cwd=base,pipe=false,left=256
  function resolve(name){
   check(name&&name.trim()===name&&!name.startsWith('-')&&!name.startsWith('//')&&!name.split('/').includes('..'))
   const dest=path.resolve(cwd,name)
   validate(dest)
   let cursor=path.parse(dest).root
   for(const part of dest.slice(cursor.length).split(path.sep)){
    cursor=path.join(cursor,part)
    if(cursor!==dest)check(fs.lstatSync(cursor).isDirectory())
   }
   const st=stat(dest)
   if(name.endsWith('/')||name.endsWith('/.'))check(st.isDirectory())
   paths.add(dest);check(paths.size<=40)
   return {dest,st}
  }
  // Only names and inode types are checked. No content reads. Bound the work
  // even if the requested directory contains many thousands of entries.
  function walk(dir,depth,hidden,unbounded=false){
   if(!depth){check(!unbounded);return}
   const handle=fs.opendirSync(dir)
   try{
    for(let e;(e=handle.readSync());){
     check(--left>=0)
     if(!hidden&&e.name.startsWith('.'))continue
     const dest=path.join(dir,e.name),st=stat(dest)
     if(st.isDirectory()&&depth>1)walk(dest,depth-1,true,unbounded)
     else if(st.isDirectory()&&unbounded)check(false)
    }
   }finally{handle.closeSync()}
  }
  check(resolve('.').st.isDirectory())
  for(const {words,next} of parts){
   const [exe,...args]=words
   const name=path.basename(exe)
   check(exe===name||exe===(['ls','pwd','cat'].includes(name)?'/bin/':'/usr/bin/')+name)
   if(pipe){
    check(name==='head'&&next!=='|')
    check(!args.length||/^(?:-n ?|-)[1-9]\d{0,2}$/.test(args.join(' ')))
   }else if(name==='test'){
    check(args.length===2&&['-s','-f','-e'].includes(args[0]))
    check(resolve(args[1]).st.isFile())
   }else if(name==='stat'){
    if(args[0]==='-x')args.shift()
    check(args.length>0&&args.length<=8)
    for(const file of args)check(resolve(file).st.isFile())
   }else if(name==='pwd'){
    check(!args.length)
   }else if(name==='cd'){
    check(exe==='cd'&&args.length===1&&next==='&&'&&!/^[+-]\d*$/.test(args[0]))
    const folder=resolve(args[0])
    check(folder.st.isDirectory());cwd=folder.dest
   }else if(name==='ls'){
    let flags=''
    while(args.length&&/^-[aAldh1rstGnSFUT]+$/.test(args[0]))flags+=args.shift()
    if(args[0]==='--')args.shift()
    for(const file of args.length?args:['.']){
     const {dest,st}=resolve(file)
     if(st.isDirectory()&&!flags.includes('d'))walk(dest,1,/[aA]/.test(flags))
    }
   }else if((parts.length>1||name==='wc')&&['cat','head','tail','wc'].includes(name)){
    if(['head','tail'].includes(name)&&args[0]==='-n'){
     args.shift();check(/^[1-9]\d{0,2}$/.test(args.shift()))
    }
    if(name==='wc'&&/^-[clmw]+$/.test(args[0]))args.shift()
    if(args[0]==='--')args.shift()
    check(args.length>0&&args.length<=8)
    for(const file of args){
     const {dest,st}=resolve(file)
     check(st.isFile()&&st.size<=1024*1024&&/\.(?:m?[jt]sx?|cjs|css|html?|json|md|py|txt|vue|svelte|yaml|yml)$/i.test(dest))
     reads.add(dest);check(reads.size<=8)
    }
   }else if(name==='find'){
    // Require one explicit starting path. No actions other than printing.
    const root=resolve(args.shift())
    let depth
    while(args.length){
     const k=args.shift()
     if(k==='-print')continue
     const value=args.shift()
     check(typeof value==='string')
     if(k==='-maxdepth'){check(depth===undefined&&/^[0-4]$/.test(value));depth=Number(value)}
     else if(k==='-mindepth')check(/^[0-4]$/.test(value))
     else if(k==='-type')check(/^[fd]$/.test(value))
     else if(k==='-name'||k==='-iname')check(!value.includes('/')&&!privacy.blockedPath(value))
     else return null
    }
    if(root.st.isDirectory())walk(root.dest,depth??4,true,depth===undefined)
   }else if(name==='file'||name==='sips'){
    if(name==='file'){
     while(args.length&&/^-[biI]+$/.test(args[0]))args.shift()
    }else{
     let count=0
     while(['-g','--getProperty'].includes(args[0])){
      args.shift()
      check(['pixelWidth','pixelHeight','dpiWidth','dpiHeight','format','hasAlpha','space','bitsPerSample'].includes(args.shift()))
      count++
     }
     check(count>0)
    }
    check(args.length>0&&args.length<=10)
    for(const file of args){
     const {st,dest}=resolve(file)
     check(st.isFile()&&st.size<=32*1024*1024)
     if(!image.test(dest)){
      check(name==='file'&&st.size<=1024*1024&&/\.(?:html?|css|[cm]?js|md|txt|json|csv)$/i.test(dest))
      reads.add(dest);check(reads.size<=8)
     }
    }
   }else return null
   pipe=next==='|'
  }
  // Callers check the contents of every listed read before allowing a mixed
  // operation. Never classify file reads as a names-only probe.
  if(reads.size)return {role:'inspect',paths:[...paths],reads:[...reads],effect:'核对工作目录并读取指定的文本文件。'}
  return {role:'list',paths:[...paths],effect:'查看工作目录、文件列表或图片属性。'}
 }catch{return null}
}
module.exports=Object.freeze({plan,redactPwd})
