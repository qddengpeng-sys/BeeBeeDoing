// One ordering for the external-drive browser and indexed library, before pagination.
;((make)=>{
  const search=make()
  if(typeof module==='object'&&module.exports)module.exports=search
  else window.assetSearch=search
})(()=>{
  'use strict'
  const locale=new Intl.Collator('zh-Hans-CN',{numeric:true,sensitivity:'base'})
  const norm=s=>String(s??'').normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ')
  const compact=s=>s.replace(/[\s_\-—·.\/]+/g,'')
  const stem=s=>s.replace(/\.[a-z\d]{1,12}$/i,'')
  function fuzzy(name,word){
    // Ordered letters within a short span. Never run this over documents or paths.
    if(word.length<2||word.length>40)return false
    for(let start=name.indexOf(word[0]);start!==-1;start=name.indexOf(word[0],start+1)){
      let end=start
      for(let j=1;j<word.length;j++){
        const next=name.indexOf(word[j],end+1)
        if(next<0||next-end>4||next-start>=word.length+Math.max(3,word.length))break
        if(j===word.length-1)return true
        end=next
      }
    }
    return false
  }
  function matcher(query){
    const q=norm(query).slice(0,150).trim()
    if(!q)return ()=>0
    const words=q.split(' '),key=compact(q)
    return (name,context='',alias='')=>{
      const names=[norm(name)]
      if(alias)names.push(norm(alias))
      if(names.some(n=>n===q||stem(n)===q))return 0
      if(names.some(n=>n.includes(q)))return 1
      const reduced=names.map(compact)
      if(names.some(n=>words.every(w=>n.includes(w)))||key&&reduced.some(n=>n.includes(key)))return 2
      if(key&&reduced.some(n=>fuzzy(n,key)))return 3
      if(context){
        const extra=norm(context)
        if(words.every(w=>extra.includes(w)||names.some(n=>n.includes(w))))return 4
      }
      return -1
    }
  }
  const type=a=>a.dir?'文件夹':a.ext||a.format||({note:'笔记',link:'链接',case:'作品组'})[a.kind]||'其他'
  const timestamp=a=>a.mtime??a.updated??a.created
  const fields={type,size:a=>a.dir?null:a.size,date:timestamp,name:a=>a.name}
  function compare(sort,direction){
    const desc=direction?direction==='desc':sort==='size'||sort==='date'
    const field=Object.hasOwn(fields,sort)?fields[sort]:fields.name
    return (a,b)=>{
      const x=field(a),y=field(b)
      const present=v=>v!=null&&v!==''&&(typeof v!=='number'||Number.isFinite(v))
      if(present(x)!==present(y))return present(x)?-1:1
      const diff=!present(x)?0:sort==='date'||sort==='size'?Number(x)-Number(y):locale.compare(x,y)
      return (desc?-diff:diff)||locale.compare(a.name,b.name)||locale.compare(a.full||a.path||a.id||'',b.full||b.path||b.id||'')
    }
  }
  return {matcher,norm,compare,timestamp,type}
})
