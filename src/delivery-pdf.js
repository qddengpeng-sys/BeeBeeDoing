// Render one selected page in memory with the macOS PDF framework.
ObjC.import('PDFKit')
ObjC.import('AppKit')
function run(argv){
 const d=$.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(argv[0]))
 const pages=Number(d.pageCount)
 if(!pages||d.isLocked)return '{}'
 const page=Math.min(pages,Math.max(1,Number(argv[1])||1))
 const image=d.pageAtIndex(page-1).thumbnailOfSizeForBox($.NSMakeSize(1650,1650),1)
 const rep=$.NSBitmapImageRep.imageRepWithData(image.TIFFRepresentation)
 const png=rep.representationUsingTypeProperties(4,$({}))
 return JSON.stringify({pages,page,image:'data:image/png;base64,'+ObjC.unwrap(png.base64EncodedStringWithOptions(0))})
}
