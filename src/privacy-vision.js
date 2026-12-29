// This helper only invokes on-device frameworks. It never talks to another app.
ObjC.import('Foundation')
ObjC.import('Vision')
ObjC.import('AppKit')
function scan(image){
 const text=$.VNRecognizeTextRequest.alloc.init
 text.recognitionLevel=0
 text.recognitionLanguages=$(['zh-Hans','en-US'])
 text.usesLanguageCorrection=false
 const codes=$.VNDetectBarcodesRequest.alloc.init
 const handler=$.VNImageRequestHandler.alloc.initWithDataOptions(image,$({}))
 const error=Ref()
 const requests=$.NSMutableArray.alloc.init
 requests.addObject(text);requests.addObject(codes)
 if(!handler.performRequestsError(requests,error))throw Error('vision')
 const tokens=[]
 for(let i=0;i<Number(text.results.count);i++){
   const list=text.results.objectAtIndex(i).topCandidates(1)
   if(Number(list.count))tokens.push(ObjC.unwrap(list.firstObject.string)||'')
 }
 for(let j=0;j<Number(codes.results.count);j++){
   const v=ObjC.unwrap(codes.results.objectAtIndex(j).payloadStringValue)
   if(v)tokens.push(v)
 }
 return tokens.join('\n')
}
function run(args){
 try{
  if(args[1]==='pdf'){
   ObjC.import('PDFKit')
   const doc=$.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(args[0]))
   const n=Number(doc.pageCount)
   if(doc.isLocked||!n||n>200)return '{"error":true}'
   let text=''
   for(let j=0;j<n;j++){
    const page=doc.pageAtIndex(j)
    text+=(ObjC.unwrap(page.string)||'')+'\n'
    if(text.length>1000000)return '{"error":true}'
   }
   return JSON.stringify({text})
  }
  const data=args[0]==='-'?$.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile:$.NSData.dataWithContentsOfFile(args[0])
  const rep=$.NSBitmapImageRep.imageRepWithData(data)
  if(!Number(rep.pixelsWide)||!Number(rep.pixelsHigh)||Number(rep.pixelsWide)*Number(rep.pixelsHigh)>64000000)return '{"error":true}'
  return JSON.stringify({text:scan(data)})
 }catch(_){return '{"error":true}'}
}
