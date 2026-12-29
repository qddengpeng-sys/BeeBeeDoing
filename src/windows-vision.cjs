'use strict'
// Windows PowerShell 5.1 hosts Windows' offline OCR APIs. Only constant source is
// executed. Image/PDF bytes are received on standard input, never on a command line.
const path=require('node:path'),{promisify}=require('node:util')
const exec=promisify(require('node:child_process').execFile)
// The Windows OCR API does not report barcode payloads. Conservatively reject
// likely QR finder patterns instead of treating a readable QR as an empty image.
function finder(pixels,width,height){
 const black=(x,y)=>{
  const p=(width*y+x)*4
  return pixels[p+3]>140&&pixels[p]+2*pixels[p+1]+pixels[p+2]<512
 }
 function ratio(r){
  const unit=r[2]/3
  return unit>=1&&[0,1,3,4].every(i=>r[i]>=unit*.5&&r[i]<=unit*1.55)
 }
 function vertical(x,y,size){
  const runs=[0,0,1,0,0]
  for(const d of [-1,1]){
   let i=2
   for(let j=y+d;j>=0&&j<height&&Math.abs(j-y)<=size*3;j+=d){
    if(black(x,j)!==(i%2===0))i+=d
    if(i<0||i>4)break
    runs[i]++
   }
  }
  return ratio(runs)&&runs[2]>=size*.75&&runs[2]<=size*1.35
 }
 const centers=[]
 for(let y=0;y<height;y+=2){
  let color=false
  const runs=[0,0,0,0,0]
  for(let x=0;x<width;x++){
   const bit=black(x,y)
   if(bit!==color){
    if(color&&ratio(runs)){
     const size=runs[2],cx=x-runs[4]-runs[3]-Math.ceil(size/2)
     if(vertical(cx,y,size)&&!centers.some(c=>Math.abs(c.x-cx)<size&&Math.abs(c.y-y)<size)){
      centers.push({x:cx,y})
      if(centers.length>=3)return true
     }
    }
    color=bit
    runs.shift();runs.push(0)
   }
   runs[4]++
  }
 }
 return false
}
const script=String.raw`
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null=[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null=[Windows.Media.Ocr.OcrResult,Windows.Foundation,ContentType=WindowsRuntime]
$method=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and $_.GetGenericArguments().Length -eq 1 -and $_.GetParameters().Length -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq ('IAsyncOperation' + [char]96 + '1') } | Select-Object -First 1
function WaitValue($job,[Type]$type) {
 $task=$method.MakeGenericMethod($type).Invoke($null,@($job))
 return $task.GetAwaiter().GetResult()
}
if (!$preview) {
 $engine=[Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
 if ($null -eq $engine) { throw 'No OCR language' }
}
$max=[Windows.Media.Ocr.OcrEngine]::MaxImageDimension
function InspectBitmap($stream){
 $stream.Seek(0)
 $decoder=WaitValue ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
 $width=$decoder.PixelWidth
 $height=$decoder.PixelHeight
 if (!$width -or !$height -or $width*$height -gt 64000000 -or $width -gt $max -or $height -gt $max -or $decoder.FrameCount -ne 1) { throw 'Bitmap too large or animated' }
 $op=$decoder.GetSoftwareBitmapAsync([Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8,[Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied)
 $bitmap=WaitValue $op ([Windows.Graphics.Imaging.SoftwareBitmap])
 try {
  $data=WaitValue ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
  foreach ($line in $data.Lines) { [void]$result.AppendLine($line.Text) }
  if ($result.Length -gt 1000000) { throw 'Result too large' }
 }finally{ $bitmap.Dispose() }
}
$result=[System.Text.StringBuilder]::new()
$stream=[Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
$output=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForWrite($stream)
[Console]::OpenStandardInput().CopyTo($output)
$output.Flush()
$stream.Seek(0)
$pages=1
if ($isPdf) {
 $null=[Windows.Data.Pdf.PdfDocument,Windows.Data.Pdf,ContentType=WindowsRuntime]
 $pdf=WaitValue ([Windows.Data.Pdf.PdfDocument]::LoadFromStreamAsync($stream)) ([Windows.Data.Pdf.PdfDocument])
 $pages=$pdf.PageCount
 if ($preview -gt 0 -and $pages -gt 0) {
  $number=[Math]::Min([int]$preview,[int]$pages)
  $page=$pdf.GetPage($number-1)
  $render=[Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
  try {
   if ($page.Size.Width -gt 2600 -or $page.Size.Height -gt 2600) { throw 'PDF page too large' }
   $task=[System.WindowsRuntimeSystemExtensions]::AsTask($page.RenderToStreamAsync($render))
   [void]$task.GetAwaiter().GetResult()
   if ($render.Size -gt 12000000) { throw 'Preview too large' }
   $render.Seek(0)
   $reader=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($render)
   $png=[System.IO.MemoryStream]::new()
   $reader.CopyTo($png)
   $image='data:image/png;base64,'+[Convert]::ToBase64String($png.ToArray())
   [Console]::Write((@{image=$image;pages=$pages;page=$number}|ConvertTo-Json -Compress))
  }finally{ $page.Dispose();$render.Dispose();$output.Dispose() }
  return
 }
 if (!$pages -or $pages -gt 24) { throw 'PDF page limit' }
 for ($n=0;$n -lt $pages;$n++) {
  $page=$pdf.GetPage($n)
  $render=[Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
  try {
   if ($page.Size.Width -gt 2600 -or $page.Size.Height -gt 2600) { throw 'PDF page too large' }
   $task=[System.WindowsRuntimeSystemExtensions]::AsTask($page.RenderToStreamAsync($render))
   [void]$task.GetAwaiter().GetResult()
   InspectBitmap $render
  }finally{ $page.Dispose(); $render.Dispose() }
 }
}else{ InspectBitmap $stream }
$output.Dispose()
[Console]::Write((@{text=$result.ToString(); pages=$pages} | ConvertTo-Json -Compress))
`
async function read(bytes,mode,page=1){
 if(process.platform!=='win32'||!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>40*1048576||!['image','pdf','preview'].includes(mode))throw Error('Invalid document')
 const root=process.env.SystemRoot||'C:\\Windows'
 if(!/^[A-Za-z]:\\[^:\0]+$/.test(root))throw Error('Windows directory unavailable')
 const bin=path.join(root,'System32','WindowsPowerShell','v1.0','powershell.exe')
 const preview=mode==='preview'?Math.min(100000,Math.max(1,Math.floor(Number(page))||1)):0
 const source=(mode!=='image'?'$isPdf=$true\n':'$isPdf=$false\n')+'$preview='+preview+'\n'+script
 const proc=exec(bin,['-NoLogo','-NoProfile','-NonInteractive','-Command',source],{
  windowsHide:true,timeout:mode==='pdf'?75000:35000,maxBuffer:(preview?18:6)*1048576,encoding:'utf8',
  env:{SystemRoot:root,WINDIR:root,PATH:path.join(root,'System32'),TEMP:process.env.TEMP,TMP:process.env.TMP,LOCALAPPDATA:process.env.LOCALAPPDATA,USERPROFILE:process.env.USERPROFILE}
 })
 proc.child.stdin.on('error',()=>{})
 proc.child.stdin.end(bytes)
 const {stdout}=await proc
 const report=JSON.parse(stdout.replace(/^\uFEFF/,''))
 if(preview){
  if(!Number.isInteger(report.pages)||!Number.isInteger(report.page)||report.page<1||report.page>report.pages||!/^data:image\/png;base64,iVBOR/.test(report.image))throw Error('Invalid PDF preview')
  return report
 }
 if(typeof report.text!=='string'||!Number.isInteger(report.pages)||report.pages<1)throw Error('Invalid OCR response')
 if(mode==='image'){
  const image=require('electron').nativeImage.createFromBuffer(bytes)
  const {width,height}=image.getSize()
  if(!width||!height||width*height>64000000)throw Error('Unsupported bitmap')
  const pixels=image.toBitmap()
  if(pixels.length!==width*height*4)throw Error('Unsupported format')
  if(finder(pixels,width,height))throw Object.assign(Error('检测到疑似二维码。请先遮挡再添加，以免发送付款码或登录凭据。'),{privacy:true})
 }
 return report
}
module.exports={read,finder}
