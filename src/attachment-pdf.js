// Run via the macOS JavaScript bridge. Uses local PDFKit only. Does not start any app.
ObjC.import('PDFKit')
ObjC.import('AppKit')
function run(argv) {
 const d=$.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(argv[0]))
 const pages=Number(d.pageCount)
 if(argv[1]==='--text-only'){
  if(!pages||d.isLocked)return JSON.stringify({error:'locked'})
  let text='',cursor=0
  for(;cursor<Math.min(120,pages)&&text.length<14000;cursor++){
   text+=(ObjC.unwrap(d.pageAtIndex(cursor).string)||'')+'\n'
  }
  return JSON.stringify({text:text.slice(0,14000),partial:cursor<pages||text.length>14000})
 }
 if(!pages || d.isLocked)throw Error('无法打开 PDF 兼容层')
 const first=d.pageAtIndex(0)
 const image=first.thumbnailOfSizeForBox($.NSMakeSize(1800,1800),1)
 const rep=$.NSBitmapImageRep.imageRepWithData(image.TIFFRepresentation)
 const png=rep.representationUsingTypeProperties(4,$({}))
 if(!png.writeToFileAtomically(argv[1],true))throw Error('无法存入本地预览')
 let text=''
 for(let i=0;i<Math.min(120,pages)&&text.length<120000;i++){
  text+=(ObjC.unwrap(d.pageAtIndex(i).string)||'')+'\n'
 }
 return JSON.stringify({pages,text:text.trim().slice(0,120000)})
}
