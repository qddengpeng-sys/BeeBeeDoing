'use strict'
// Only index named manifests from known user-installed directories. Do not
// execute hooks, evaluate frontmatter, crawl packages, or follow off-root links.
const fs = require('node:fs')
const {promises: fsp} = fs
const path = require('node:path')
const {homedir} = require('node:os')
const {createHash} = require('node:crypto')
const roots = [
  ['Codex','.codex/agents','agent'], ['WorkBuddy','.workbuddy/agents','agent'],
  ['CodeBuddy','.codebuddy/agents','agent'], ['Codex','.codex/skills','skill'],
  ['WorkBuddy','.workbuddy/skills','skill'], ['CodeBuddy','.codebuddy/skills','skill'],
  ['Codex','.codex/skills/.system','skill']
]
const home = homedir()
let items = new Map(), inFlight
const inside = (directory,file)=>file.startsWith(directory + path.sep)
const bounded = s=>s.slice(0,6000)
const scrub = s=>String(s||'').replace(/\r\n?/g,'\n').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')
  .replace(/\b(?:sk-|ghp_|gho_|github_pat_|xox[baprs]-)[\w-]{8,}/gi,'[凭据已省略]')
  .replace(/(?:authorization|api[_-]?key|access[_-]?token|private[_-]?key|password|密码|密钥|口令)\s*[:=][^\n]*/gi,'[敏感字段已省略]')
  .replace(/Bearer\s+\S+/gi,'[凭据已省略]').replace(/\/Users\/[^/\s]+\//g,'~/')
  .replace(/\b(?:\d[ -]?){13,19}\b/g,'[号码已省略]').trim()
const oneLine = (s,limit)=>scrub(s).replace(/\s+/g,' ').replace(/^["']|["']$/g,'').slice(0,limit)
function parseDoc(input,stem,toml) {
  const data = input.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n')
  if(toml) {
    const single=k=>new RegExp('^'+k+'\\s*=\\s*["\'](.*?)["\']\\s*(?:#.*)?$','m').exec(data)?.[1]||''
    const body=/^developer_instructions\s*=\s*(?:"""|''')([\s\S]*?)(?:"""|'''|$)/m.exec(data)?.[1]
    return {name:oneLine(single('name')||stem,96),desc:oneLine(single('description'),450),body:scrub(body||single('developer_instructions'))}
  }
  // Delimit the metadata even on a truncated read, so a long preamble can
  // never be mistaken for a prompt.
  const hasHead=/^---[ \t]*\n/.test(data)
  const front=hasHead?/^---[ \t]*\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(data):null
  const top=front?front[1]:hasHead?data:''
  const body=hasHead?(front?data.slice(front[0].length):''):data
  const attr=k=>{
    const value=new RegExp('^'+k+'[ \\t]*:[ \\t]*(.*(?:\\n[ \\t]+[^\\n]*)*)','m').exec(top)?.[1]||''
    return value.replace(/^[>|][+-]?\s*/,'')
  }
  return {name:oneLine(attr('name')||stem,96),desc:oneLine(attr('description')||attr('summary'),450),body:scrub(body)}
}
async function read(entry,limit) {
  const source=await fsp.realpath(entry.file)
  if(source!==entry.file||!inside(entry.base,source))throw Error('文件位置已改变')
  const handle=await fsp.open(source,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK)
  try{
    const stat=await handle.stat()
    if(!stat.isFile()||stat.nlink>1||stat.size>4*1024*1024)throw Error('文件不受支持')
    const buf=Buffer.alloc(Math.min(limit,stat.size))
    const {bytesRead}=await handle.read(buf,0,buf.length,0)
    if(buf.includes(0))throw Error('不支持二进制内容')
    return {...parseDoc(buf.toString('utf8',0,bytesRead),entry.stem,entry.toml),partial:stat.size>bytesRead}
  }finally{await handle.close()}
}
async function collect(){
  const next=new Map(), seen=new Set(), list=[]
  let incomplete=false
  for(const [source,folder,kind] of roots){
    const base=path.join(home,folder)
    let entries
    try{
      if(await fsp.realpath(base)!==base)continue
      entries=await fsp.readdir(base,{withFileTypes:true})
    }catch(e){if(e.code!=='ENOENT')incomplete=true;continue}
    const candidates=entries.filter(item=>{
      if(/^[.]|[\x00-\x1f]|^(node_modules|cache|vendor|credentials?|secrets?|keys?|tokens?)([.-]|$)/i.test(item.name))return false
      if(kind==='skill')return item.isDirectory()||item.isSymbolicLink()
      return item.isFile()&&/\.(toml|md)$/i.test(item.name)&&!/^agents\.md$/i.test(item.name)
    })
    if(candidates.length>480)incomplete=true
    for(const item of candidates.slice(0,480)){
      try{
        const file=await fsp.realpath(kind==='skill'?path.join(base,item.name,'SKILL.md'):path.join(base,item.name))
        if(!inside(base,file)||seen.has(file))continue
        if(kind==='skill'&&path.basename(file)!=='SKILL.md')continue
        const stem=kind==='skill'?item.name.split('--').pop():path.parse(item.name).name
        const entry={base,file,stem,toml:kind==='agent'&&file.endsWith('.toml')}
        const info=await read(entry,4096)
        if(!info.name)continue
        const id='manifest-'+createHash('sha256').update(path.relative(home,file)).digest('hex').slice(0,24)
        next.set(id,entry)
        seen.add(file)
        list.push({id,kind,source,name:info.name,desc:info.desc})
      }catch(e){if(!['ENOENT','ENOTDIR'].includes(e.code))incomplete=true}
    }
  }
  items=next
  return {list,incomplete}
}
exports.handle=async function handle(x={}){
  if(x?.action==='list'){
    if(!inFlight)inFlight=collect().finally(()=>{inFlight=null})
    return inFlight
  }
  if(x?.action==='read'&&typeof x.id==='string'&&items.has(x.id)){
    try{
      const entry=items.get(x.id)
      const doc=await read(entry,48000)
      const text=doc.body||doc.desc
      return {text:bounded(text),partial:doc.partial||text.length>6000,location:'~/'+path.relative(home,entry.file)}
    }catch{return {error:'暂时无法读取这份说明，请刷新本机列表。'}}
  }
  return {error:'请从当前列表中选择一项。'}
}
