'use strict'
// Native 16:9 presentation. Each title, point and page number is a separate
// editable text box. No image flattening and no dependence on a template.
const {pack,rels,ns,rns,esc,span}=require('./office-package.cjs')
const draw=ns+'drawingml/2006/main'
const xmlns=' xmlns:a="'+draw+'" xmlns:r="'+rns+'" xmlns:p="'+ns+'presentationml/2006/main"'
const rect='<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'
const empty='<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
const color=c=>'<a:solidFill><a:srgbClr val="'+c+'"/></a:solidFill>'
function page(body){
 return '<p:cSld><p:bg><p:bgPr>'+color('F9FBFB')+'<a:effectLst/></p:bgPr></p:bg><p:spTree>'+empty+body+'</p:spTree></p:cSld>'
}
function theme(){
 const palette={dk1:'17273D',lt1:'FFFFFF',dk2:'283B50',lt2:'F9FBFB',accent1:'076B69',accent2:'DFA62A',accent3:'2678A2',accent4:'687993',accent5:'A76431',accent6:'647B57',hlink:'1763A2',folHlink:'704B8A'}
 const colors=Object.entries(palette).map(([k,v])=>'<a:'+k+'><a:srgbClr val="'+v+'"/></a:'+k+'>').join('')
 const fonts=['major','minor'].map(k=>'<a:'+k+'Font><a:latin typeface="Calibri"/><a:ea typeface="Microsoft YaHei"/><a:cs typeface="Arial"/></a:'+k+'Font>').join('')
 const fill='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'
 const styles='<a:fillStyleLst>'+fill.repeat(3)+'</a:fillStyleLst><a:lnStyleLst>'+[12700,25400,38100].map(w=>'<a:ln w="'+w+'">'+fill+'<a:prstDash val="solid"/></a:ln>').join('')+'</a:lnStyleLst><a:effectStyleLst>'+'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)+'</a:effectStyleLst><a:bgFillStyleLst>'+fill.repeat(3)+'</a:bgFillStyleLst>'
 return '<a:theme xmlns:a="'+draw+'" name="Bee"><a:themeElements><a:clrScheme name="Bee">'+colors+'</a:clrScheme><a:fontScheme name="Bee">'+fonts+'</a:fontScheme><a:fmtScheme name="Bee">'+styles+'</a:fmtScheme></a:themeElements></a:theme>'
}
function slide(deck,data,index){
 let id=1
 const emu=n=>Math.round(n*12700)
 function box(name,x,y,w,h,text,size,ink,bold=false,fill=''){
  const prop='<p:nvSpPr><p:cNvPr id="'+(++id)+'" name="'+name+'"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>'
  const transform='<a:xfrm><a:off x="'+emu(x)+'" y="'+emu(y)+'"/><a:ext cx="'+emu(w)+'" cy="'+emu(h)+'"/></a:xfrm>'
  const shape='<p:spPr>'+transform+rect+(fill?color(fill):'<a:noFill/>')+'<a:ln><a:noFill/></a:ln></p:spPr>'
  const body='<a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"><a:normAutofit/></a:bodyPr><a:lstStyle/>'
  const props='<a:rPr lang="zh-CN" sz="'+size*100+'" b="'+(bold?1:0)+'">'+color(ink)+'<a:latin typeface="Calibri"/><a:ea typeface="Microsoft YaHei"/></a:rPr>'
  const textBody='<a:p><a:r>'+props+'<a:t>'+esc(text)+'</a:t></a:r></a:p>'
  return '<p:sp>'+prop+shape+'<p:txBody>'+body+textBody+'</p:txBody></p:sp>'
 }
 const green=data.accent||'076B69',ink='17273D'
 const count=data.points.length,pitch=338/count
 const longest=Math.max(...data.points.map(span))
 const width=data.picture?390:792
 const size=Math.min(count<=3?24:20,Math.max(14,Math.floor(Math.sqrt(2*(width-32)*pitch/(longest+12)/1.85))))
 function picture(pic){
  if(!pic)return ''
  const scale=Math.min(374/pic.width,338/pic.height),w=scale*pic.width,h=scale*pic.height
  const transform='<a:xfrm><a:off x="'+emu(719-w/2)+'" y="'+emu(323-h/2)+'"/><a:ext cx="'+emu(w)+'" cy="'+emu(h)+'"/></a:xfrm>'
  return '<p:pic><p:nvPicPr><p:cNvPr id="'+(++id)+'" name="Reference '+data.image+'"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>'+transform+rect+'</p:spPr></p:pic>'
 }
 const shapes=[
  box('Deck',54,26,735,24,deck,12,green,true),
  box('Page',834,26,74,24,(data.continuation?'续 '+(data.continuation+1)+' · ':'')+String(index+1).padStart(2,'0'),13,green,true),
  box('Title',54,58,852,68,data.title,span(data.title)>42?24:33,ink,true),
  box('Rule',54,135,852,2,'',1,green,false,green),
  ...data.points.flatMap((t,i)=>[
   box('Index '+(i+1),54,154+pitch*i,48,pitch,String(i+1).padStart(2,'0'),15,green,true),
   box('Point '+(i+1),108,154+pitch*i,width,pitch,t,size,ink)
  ]),picture(data.picture)
 ].join('')
 return '<p:sld'+xmlns+'>'+page(shapes)+'<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>'
}
module.exports=function pptx({title,slides,accent}){
 if(accent)slides=slides.map(s=>({...s,accent}))
 const palette='<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>'
 const master='<p:sldMaster'+xmlns+'>'+page('')+palette+'<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>'
 const layout='<p:sldLayout'+xmlns+' type="blank" preserve="1">'+page('')+'<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>'
 const ids=slides.map((_,i)=>'<p:sldId id="'+(256+i)+'" r:id="rId'+(i+2)+'"/>').join('')
 const presentation='<p:presentation'+xmlns+'><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>'+ids+'</p:sldIdLst><p:sldSz cx="12192000" cy="6858000" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>'
 const parts={
  'ppt/presentation.xml':presentation,
  'ppt/_rels/presentation.xml.rels':rels([['slideMaster','slideMasters/slideMaster1.xml'],...slides.map((_,i)=>['slide','slides/slide'+(i+1)+'.xml'])]),
  'ppt/slideMasters/slideMaster1.xml':master,
  'ppt/slideMasters/_rels/slideMaster1.xml.rels':rels([['slideLayout','../slideLayouts/slideLayout1.xml'],['theme','../theme/theme1.xml']]),
  'ppt/slideLayouts/slideLayout1.xml':layout,
  'ppt/slideLayouts/_rels/slideLayout1.xml.rels':rels([['slideMaster','../slideMasters/slideMaster1.xml']]),
  'ppt/theme/theme1.xml':theme()
 }
 const types={'ppt/presentation.xml':'presentationml.presentation.main','ppt/slideMasters/slideMaster1.xml':'presentationml.slideMaster','ppt/slideLayouts/slideLayout1.xml':'presentationml.slideLayout','ppt/theme/theme1.xml':'theme'}
 slides.forEach((s,i)=>{
  const name='slide'+(i+1)+'.xml'
  parts['ppt/slides/'+name]=slide(title,s,i)
  const links=[['slideLayout','../slideLayouts/slideLayout1.xml']]
  if(s.picture){
   const media='media/reference'+s.image+'.'+s.picture.ext
   parts['ppt/'+media]=s.picture.bytes
   links.push(['image','../'+media])
  }
  parts['ppt/slides/_rels/'+name+'.rels']=rels(links)
  types['ppt/slides/'+name]='presentationml.slide'
 })
 return pack('ppt/presentation.xml',parts,types)
}
