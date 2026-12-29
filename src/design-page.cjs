'use strict'
// Dimensions of the exact bytes sent, not the thumbnail or a path from the model.
// Avoid decoding a potentially very tall layout a second time.
function dimensions(b){
 if(!Buffer.isBuffer(b)||b.length<24)return null
 let w,h
 if(b.toString('ascii',1,4)==='PNG'&&b.toString('ascii',12,16)==='IHDR'){
  w=b.readUInt32BE(16);h=b.readUInt32BE(20)
 }else if(b.readUInt16BE(0)===0xffd8){
  let p=2
  while(p+9<=b.length&&b[p]===255){
   while(b[p]===255)p++
   if(p+8>b.length)break
   const tag=b[p++]
   if(tag===0xda||tag===0xd9)break
   if(tag===1||tag>=0xd0&&tag<=0xd7)continue
   const n=b.readUInt16BE(p)
   if(n<2||p+n>b.length)break
   if(n>=8&&tag>=0xc0&&tag<=0xcf&&![0xc4,0xc8,0xcc].includes(tag)){
    h=b.readUInt16BE(p+3);w=b.readUInt16BE(p+5);break
   }
   p+=n
  }
 }else if(b.length>=30&&b.toString('ascii',8,12)==='WEBP'){
  const format=b.toString('ascii',12,16)
  if(format==='VP8X'){w=1+b.readUIntLE(24,3);h=1+b.readUIntLE(27,3)}
  if(format==='VP8 '){w=b.readUInt16LE(26)&0x3fff;h=b.readUInt16LE(28)&0x3fff}
  if(format==='VP8L'&&b[20]===47){const n=b.readUInt32LE(21);w=1+(n&16383);h=1+((n>>>14)&16383)}
 }
 return w>0&&h>0&&w<=100000&&h<=100000?{w,h}:null
}
function instruction(copies,site=false){
 const lines=copies.map(({rel,dims},i)=>'图 '+(i+1)+(dims?'（'+dims.w+' × '+dims.h+' px）':'')+'  '+rel)
 return [
 site?'按本轮设计稿交付多页 HTML。按页面对应各自的设计稿，桌面和手机稿若属于同一页面则合并成响应式布局。':'按本轮附带的设计图还原单页 HTML。按序提供的图片和像素尺寸如下，文件已就绪。',
 ...lines,
 site?'请按顺序返回每页一个独立 html 代码块，每块之前单独一行写该页英文文件名，例如 index.html、detail.html。每页都必须包含完整 HTML 文档、内联样式和内联脚本。首页导航及返回链接使用对应的相对 html 文件名。无需工具或写入文件。':'直接返回一个 html 代码块，含从 <!doctype html> 到 </html> 的完整文档和 head、body。用内联 CSS 和原生 JS，无需工具或写入文件。',
 '先在内部对照原稿比例、分区顺序、文字、间距、图片、字体层级和颜色。长图要覆盖首屏至页脚。用语义化 HTML 和可编辑文本重建排版，保留可操作的导航、按钮和所需交互，适配窄屏，禁止把整页做成一张截图或只放热区。',
 '只用附件中的真实图像素材。可在 :root 中为每张图定义一次 CSS 变量，如 --sheet:url("'+copies[0].rel+'")，再将 var(--sheet) 用于不同照片区域，按比例用 background-size、background-position 裁取照片。无需单独切图或新建其他路径。纯文字、矢量和控件可直接用 HTML、CSS、内联 SVG 绘制。',
 '排版数值最多保留六位小数，SVG 坐标用逗号分隔。表单只展示空控件，账号、支付资料、验证码、口令和密钥不要填写或复刻。定位图标使用 map-marker 类名。',
 '只引用列出的相对路径或页内 # 锚点。禁止外链、网络请求、真实提交、'+(site?'':'跳转到其他页面、')+'路径探测、读取文件和运行命令。不要输出计划。'
 ].join('\n')
}
module.exports={dimensions,instruction}
