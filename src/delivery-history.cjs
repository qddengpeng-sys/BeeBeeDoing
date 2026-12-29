'use strict'
const fs=require('node:fs/promises'),path=require('node:path')
const {createHash,randomUUID}=require('node:crypto')
const privacy=require('./privacy.js')
const hash=value=>createHash('sha256').update(value).digest('hex')
const limit=4*1024*1024
const supported=rel=>/\.(?:html?|css|[cm]?jsx?|tsx?|json|py|vue|svelte|md|txt|rs|go|sh|java|swift)$/i.test(rel)
const valid=name=>/^\d{13}-[a-z0-9]{64}\.txt$/.test(name)
async function folder(root,rel){
 if(!supported(rel))throw Error('仅支持文本和代码版本。')
 const logical=rel.replace(/^版本-[a-zA-Z0-9_-]{6}\//,'')
 const dir=path.join(root,'.bee-'+hash(logical))
 try{await fs.mkdir(dir,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
 if(!(await fs.lstat(dir)).isDirectory()||await fs.realpath(dir)!==dir)throw Error('历史目录无效。')
 return dir
}
async function contents(item,read){
 if(item.s.size>limit||!item.s.size)throw Error('仅支持 4 MB 以内的非空文本文件。')
 const body=await read(item,limit)
 const text=new TextDecoder('utf8',{fatal:true}).decode(body)
 privacy.assert(text)
 if(text.includes('\0'))throw Error('此文件不支持版本比较。')
 return {body,text,id:hash(body)}
}
// Share immutable resource bytes across pages and revisions. Metadata is
// written before the revision appears in the version picker.
const archiveRoot=async root=>{
 const dir=path.join(await folder(root,'site-assets.json'),'assets')
 try{await fs.mkdir(dir,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
 if((await fs.realpath(dir))!==dir||!(await fs.lstat(dir)).isDirectory())throw Error('历史资源目录无效。')
 return dir
}
function assetName(rel,digest){
 const ext=path.posix.extname(rel).toLowerCase()
 if(!/^\.(?:html?|css|m?js|svg|png|gif|jpe?g|avif|webp|ico|woff2?|ttf|otf|pdf|mp[34]|webm|wav|vtt|txt|csv|json|wasm)$/.test(ext)||
  !/^[a-f0-9]{64}$/.test(digest)||!require('./delivery.cjs').relative(rel))throw Error('不支持该历史资源。')
 return digest+ext
}
async function archiveBytes(file,n,read){
 const s=await fs.lstat(file)
 if(!s.isFile()||s.nlink!==1||s.size>n||await fs.realpath(file)!==file)throw Error('历史资源已变更。')
 return read({file,s},n)
}
const manifestFile=(dir,id)=>path.join(dir,id.replace(/\.txt$/,'.json'))
const cachedResources=new WeakMap()
async function archive(site,root,body,entry,read){
 if(!site||site.errors.length||site.files.size<=1)return null
 if(!site.files.get(entry)?.body.equals(body))throw Error('主页面内容已发生变化。')
 const dir=await archiveRoot(root),list=[]
 for(const [name,resource] of site.files){
  if(name===entry)continue
  const data=resource.body,cached=cachedResources.get(data)
  const sha=cached?.sha||hash(data),file=path.join(dir,assetName(name,sha))
  if(cached?.path===file){list.push({name,sha});continue}
  try{
   await fs.writeFile(file,data,{flag:'wx',mode:0o600})
  }catch(e){
   if(e.code!=='EEXIST')throw e
   // Reuse bytes without repeatedly loading large images for every page.
   const st=await fs.lstat(file)
   if(!st.isFile()||st.nlink!==1||st.size!==data.length||await fs.realpath(file)!==file)throw Error('历史资源无效。')
  }
  cachedResources.set(data,{path:file,sha})
  list.push({name,sha})
 }
 list.sort((a,b)=>a.name.localeCompare(b.name))
 const json=JSON.stringify({entry,list})
 if(Buffer.byteLength(json)>limit)throw Error('资源清单过大。')
 return json
}
async function manifest(dir,id,read){
 try{return (await archiveBytes(manifestFile(dir,id),limit,read)).toString('utf8')}
 catch(e){if(e.code==='ENOENT')return null;throw e}
}
async function store(root,rel,item,read,site){
 const {body,id}=await contents(item,read)
 if(site===undefined&&/\.html?$/i.test(rel)){
  const delivery=require('./delivery.cjs')
  site=await require('./delivery-site.cjs').snapshot(await delivery.siteFor(root,rel),delivery.resource)
 }
 const dir=await folder(root,rel),names=(await fs.readdir(dir)).filter(valid).sort()
 const assets=await archive(site,root,body,site?.entry||path.posix.basename(rel),read)
 const previous=names.at(-1)
 if(previous?.includes(id)&&await manifest(dir,previous,read)===assets)return
 if(names.length>=500)throw Error('已保留 500 个历史版本，请另存新版本。')
 const stamp=Math.max(Date.now(),Number(previous?.slice(0,13)||0)+1)
 const filename=stamp+'-'+id+'.txt'
 if(assets)await fs.writeFile(manifestFile(dir,filename),assets,{flag:'wx',mode:0o600})
 await fs.writeFile(path.join(dir,filename),body,{flag:'wx',mode:0o600})
}
async function restoreSite(root,rel,old,{entry,list:items},read,ensure){
 if(!Array.isArray(items)||items.length>2000)throw Error('历史资源清单无效。')
 const archive=await archiveRoot(root),files=new Map()
 let total=0
 for(const {name,sha} of items){
  const file=path.join(archive,assetName(name,sha))
  const bytes=await archiveBytes(file,32*1024*1024,read)
  total+=bytes.length
  if(hash(bytes)!==sha||total>128*1024*1024)throw Error('历史资源缺失或已变更。')
  if(/\.(?:m?js|css|svg|html?|vtt|txt|csv|json)$/i.test(name))privacy.assert(bytes.toString('utf8'))
  files.set(name,bytes)
 }
 ensure()
 const out=await fs.mkdtemp(path.join(root,'版本-'))
 require('./delivery.cjs').relative(entry)
 if(path.posix.basename(entry)!==path.posix.basename(rel))throw Error('历史入口无效。')
 files.set(entry,old.body)
 for(const [name,data] of files){
  ensure()
  let folder=out
  for(const part of name.split('/').slice(0,-1)){
   folder=path.join(folder,part)
   try{await fs.mkdir(folder,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
   if(!(await fs.lstat(folder)).isDirectory()||await fs.realpath(folder)!==folder)throw Error('目录已变更。')
  }
  if(await fs.realpath(folder)!==folder)throw Error('目录已变更。')
  await fs.writeFile(path.join(out,name),data,{flag:'wx',mode:0o600})
 }
 return {rel:path.basename(out)+'/'+entry,assets:items.length}
}
function compare(before,after){
 const left=before.split('\n'),right=after.split('\n')
 let i=0,a=left.length,b=right.length
 while(i<a&&i<b&&left[i]===right[i])i++
 while(a>i&&b>i&&left[a-1]===right[b-1]){a--;b--}
 if(i===a&&i===b)return '与当前文件一致'
 const part=(lines,end,sign)=>lines.slice(i,Math.min(i+80,end)).map(s=>sign+' '+s.slice(0,600)+(s.length>600?'…':'')).join('\n')+(end>i+80?'\n…':'')
 return ['从第 '+(i+1)+' 行开始，以下为变更区段。− 历史版本，+ 当前文件',part(left,a,'−'),part(right,b,'+')].filter(Boolean).join('\n')
}
async function inspect(root,rel,item,read,revision,restore,ensure){
 const dir=await folder(root,rel)
 const current=await contents(item,read)
 const list=(await fs.readdir(dir)).filter(valid).sort().reverse().map(id=>({id,stamp:Number(id.slice(0,13)),same:id.includes(current.id)}))
 if(!list.length&&!restore)return {list}
 // A page can have unchanged markup and a different stylesheet. Include
 // its companion snapshot when choosing the previous version.
 const active=list[0]?.same?await manifest(dir,list[0].id,read):null
 if(active)for(const row of list.slice(1))if(row.same)row.same=await manifest(dir,row.id,read)===active
 const id=revision||list.find(v=>!v.same)?.id||list[0]?.id
 if(!list.some(v=>v.id===id))throw Error('请选择已有版本。')
 const file=path.join(dir,id)
 if(await fs.realpath(file)!==file)throw Error('历史文件异常。')
 const old=await contents({file,s:await fs.lstat(file)},read)
 if(!id.includes(old.id))throw Error('历史快照已变更。')
 ensure()
 const sidecar=await manifest(dir,id,read)
 const items=sidecar&&JSON.parse(sidecar)
 if(!restore){
  let diff=compare(old.text,current.text)
  if(items){
   if(old.id===current.id)diff='主文件文字一致。'
   if(active&&active!==sidecar){
    const lookup=new Map(JSON.parse(active).list.map(v=>[v.name,v.sha]))
    let n=0
    for(const v of items.list){if(lookup.get(v.name)!==v.sha)n++;lookup.delete(v.name)}
    diff='配套资源有 '+(n+lookup.size)+' 项变化。\n'+diff
   }
   diff='配套资源 '+items.list.length+' 项，恢复时将一起另存。\n'+diff
  }
  return {list,id,text:diff}
 }
 if(!revision)throw Error('请先选择要恢复的版本。')
 if(items)return restoreSite(root,rel,old,items,read,ensure)
 const next=rel.replace(/(\.[^.]+)$/,'-恢复-'+randomUUID().slice(0,8)+'$1')
 const out=path.join(root,next)
 if(await fs.realpath(path.dirname(out))!==path.dirname(out))throw Error('目录已变化。')
 ensure()
 await fs.writeFile(out,old.body,{flag:'wx',mode:0o600})
 return {rel:next}
}
module.exports={limit,inspect,store,supported,compare}
