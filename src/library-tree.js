// Build a snapshot from the library records. No volume has to be mounted.
;((make)=>{
  const api=make()
  if(typeof module==='object'&&module.exports)module.exports=api
  else window.libraryTree=api
})(()=>{
  'use strict'
  const names=new Intl.Collator('zh-Hans-CN',{numeric:true,sensitivity:'base'})
  function byName(a,b){
    return names.compare(a.name,b.name)||(a.id<b.id?-1:a.id>b.id?1:0)
  }
  function build(assets){
    const folders=new Map(),owners=new Map(),ownerIds=new Map(),starts=new Map(),flat=[]
    function folder(parent,id,name){
      let entry=folders.get(id)
      if(!entry){
        entry={id,name,parent,children:[],files:[],count:0}
        folders.set(id,entry)
        if(parent)parent.children.push(entry)
      }
      return entry
    }
    const root=folder(null,'','所有位置')
    const local=()=>folder(root,'local','本机磁盘')
    function location(a){
      // The managed storage directory may contain random IDs. Never present
      // those paths as the user's original folders.
      if(a.attachment)return folder(local(),'local:attachments','对话附件')
      if(a.copy&&!a.origin){
        return a.folder==='剪贴板'||a.pasted
          ?folder(local(),'local:clipboard','剪贴板')
          :folder(local(),'local:copies','独立副本')
      }
      const path=a.origin||a.path
      if(typeof path!=='string'||!path.startsWith('/')||path.endsWith('/'))return root
      const parts=path.split('/').filter(Boolean)
      if(parts.includes('.')||parts.includes('..'))return root
      parts.pop()
      const volume=parts[0]==='Volumes'&&parts.length>=2
      let node=volume?folder(root,'volume/'+parts[1],parts[1]):local()
      for(let i=volume?2:0;i<parts.length;i++){
        const name=parts[i]
        node=folder(node,node.id+'/'+name,name)
      }
      return node
    }
    for(const asset of assets){
      const owner=location(asset)
      owner.files.push(asset)
      owners.set(asset,owner)
      if(asset.id)ownerIds.set(asset.id,owner)
    }
    // In depth-first order each subtree occupies one continuous interval.
    // Descendant lookups need no path-prefix matching or per-folder copies.
    function visit(node){
      const start=flat.length
      starts.set(node,start)
      for(const asset of node.files)flat.push(asset)
      node.children.sort(byName)
      for(const child of node.children)visit(child)
      node.count=flat.length-start
    }
    visit(root)
    const get=id=>folders.get(id)
    const locate=asset=>owners.get(asset)||ownerIds.get(asset?.id)
    const resolve=node=>get(typeof node==='string'?node:node?.id)
    function contains(node,asset){
      node=resolve(node)
      const leaf=locate(asset)
      if(!node||!leaf)return false
      const offset=starts.get(leaf)-starts.get(node)
      return offset>=0&&offset<node.count
    }
    function items(node){
      node=resolve(node)
      if(!node)return []
      const start=starts.get(node)
      return flat.slice(start,start+node.count)
    }
    function crumbs(node){
      const result=[]
      for(let p=resolve(node);p;p=p.parent)result.push(p)
      return result.reverse()
    }
    return {root,get,locate,contains,items,crumbs}
  }
  return {build}
})
