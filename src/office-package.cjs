'use strict'
// Small, self-contained OPC packages. No macros, external links, formulas, user
// paths, templates or executable content. Only fixed part names can reach ZIP.
const {crc32,deflateRawSync}=require('node:zlib')
const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const ns='http://schemas.openxmlformats.org/'
const rns=ns+'officeDocument/2006/relationships'
const officeType='application/vnd.openxmlformats-officedocument.'
const esc=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c])
function zip(parts){
 const data=[],index=[]
 let offset=0
 for(const [name,content] of Object.entries(parts)){
  if(!name||/[\\:\x00-\x1F]|(?:^|\/)\.{1,2}(?:\/|$)|^\/|\/$/.test(name)||Buffer.byteLength(name)>4096)throw Error('无效的文件条目。')
  const id=Buffer.from(name),body=Buffer.isBuffer(content)?content:Buffer.from(xml+content),bytes=deflateRawSync(body,{level:3})
  const header=Buffer.alloc(30)
  header.writeUInt32LE(0x04034b50)
  header.writeUInt16LE(20,4)
  header.writeUInt16LE(0x800,6)
  header.writeUInt16LE(8,8)
  header.writeUInt16LE(33,12) // 1980-01-01
  header.writeUInt32LE(crc32(body),14)
  header.writeUInt32LE(bytes.length,18)
  header.writeUInt32LE(body.length,22)
  header.writeUInt16LE(id.length,26)
  const entry=Buffer.alloc(46)
  entry.writeUInt32LE(0x02014b50)
  entry.writeUInt16LE(20,4)
  header.copy(entry,6,4)
  entry.writeUInt32LE(offset,42)
  data.push(header,id,bytes)
  index.push(entry,id)
  offset+=header.length+id.length+bytes.length
 }
 const directory=Buffer.concat(index),end=Buffer.alloc(22)
 end.writeUInt32LE(0x06054b50)
 end.writeUInt16LE(index.length/2,8)
 end.writeUInt16LE(index.length/2,10)
 end.writeUInt32LE(directory.length,12)
 end.writeUInt32LE(offset,16)
 return Buffer.concat([...data,directory,end])
}
const rels=links=>'<Relationships xmlns="'+ns+'package/2006/relationships">'+links.map(([kind,target],i)=>
 '<Relationship Id="rId'+(i+1)+'" Type="'+rns+'/'+kind+'" Target="'+target+'"/>').join('')+'</Relationships>'
function pack(entry,parts,types){
 const root='<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
 const overrides=Object.entries(types).map(([name,kind])=>'<Override PartName="/'+name+'" ContentType="'+officeType+kind+'+xml"/>').join('')
 const images=['png','jpeg'].filter(ext=>Object.keys(parts).some(n=>n.endsWith('.'+ext))).map(ext=>'<Default Extension="'+ext+'" ContentType="image/'+ext+'"/>').join('')
 return zip({'[Content_Types].xml':root+images+overrides+'</Types>','_rels/.rels':rels([['officeDocument',entry]]),...parts})
}

function docx({title,sections,accent='076B69'}){
 function p(value,level=2){
  const props='<w:pPr>'+(level<2?'<w:keepNext/>':'')+'<w:spacing w:before="'+[0,270,0][level]+'" w:after="150" w:line="360" w:lineRule="auto"/>'+(level===1?'<w:outlineLvl w:val="0"/>':'')+'</w:pPr>'
  const run='<w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="Microsoft YaHei"/>'+(level<2?'<w:b/>':'')+'<w:color w:val="'+['17273D',accent,'283B50'][level]+'"/><w:sz w:val="'+[44,29,23][level]+'"/></w:rPr>'
  return '<w:p>'+props+'<w:r>'+run+value.split(/\r\n?|\n/).map(t=>'<w:t xml:space="preserve">'+esc(t)+'</w:t>').join('<w:br/>')+'</w:r></w:p>'
 }
 function table(rows){
  if(!rows)return ''
  const w=Math.floor(9250/rows[0].length)
  const cols=rows[0].map(()=>'<w:gridCol w:w="'+w+'"/>').join('')
  const content=rows.map((row,i)=>{
   const bg=i===0?'153F4C':i%2?'F0F7F7':'FFFFFF'
   const cells=row.map(t=>'<w:tc><w:tcPr><w:tcW w:w="'+w+'" w:type="dxa"/><w:shd w:val="clear" w:fill="'+bg+'"/></w:tcPr><w:p><w:pPr><w:spacing w:before="80" w:after="80"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="Microsoft YaHei"/>'+(i?'':'<w:b/>')+'<w:color w:val="'+(i?'283B50':'FFFFFF')+'"/><w:sz w:val="21"/></w:rPr><w:t xml:space="preserve">'+esc(t)+'</w:t></w:r></w:p></w:tc>').join('')
   return '<w:tr><w:trPr><w:cantSplit/>'+(i?'':'<w:tblHeader/>')+'</w:trPr>'+cells+'</w:tr>'
  }).join('')
  return '<w:tbl><w:tblPr><w:tblW w:w="'+w*rows[0].length+'" w:type="dxa"/></w:tblPr><w:tblGrid>'+cols+'</w:tblGrid>'+content+'</w:tbl><w:p/>'
 }
 const body=p(title,0)+sections.map(s=>p(s.heading,1)+s.paragraphs.map(t=>p(t)).join('')+table(s.table)).join('')
 const layout='<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1320" w:right="1320" w:bottom="1320" w:left="1320" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr>'
 const doc='<w:document xmlns:w="'+ns+'wordprocessingml/2006/main"><w:body>'+body+layout+'</w:body></w:document>'
 return pack('word/document.xml',{'word/document.xml':doc},{'word/document.xml':'wordprocessingml.document.main'})
}

const span=s=>Array.from(String(s)).reduce((n,c)=>n+(c.charCodeAt(0)<128?1:2),0)
function colLetters(n){
 let text=''
 while(n>0){n--;text=String.fromCharCode(65+n%26)+text;n=Math.floor(n/26)}
 return text
}
function xlsx({columns,rows,chart,accent='153F4C'}){
 const open=' xmlns="'+ns+'spreadsheetml/2006/main"'
 const data=[columns,...rows]
 const widths=columns.map((_,i)=>Math.min(54,Math.max(...data.map(r=>span(r[i]??'')),10)+4))
 const cols=widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')
 const ref=(i,j)=>colLetters(i+1)+(j+1)
 const cells=data.map((row,j)=>{
  const values=row.map((x,i)=>{
   const cell='<c r="'+ref(i,j)+'" s="'+(!j?1:j%2?2:3)+'"'
   if(typeof x==='number')return cell+'><v>'+x+'</v></c>'
   if(x===null)return cell+'/>'
   // Keep untrusted strings literal, including those starting with "=".
   const safe=x.replace(/_x(?=[a-f0-9]{4}_)/gi,'_x005F_x')
   return cell+' t="inlineStr"><is><t xml:space="preserve">'+esc(safe)+'</t></is></c>'
  }).join('')
  return '<row r="'+(j+1)+'"'+(j?'':' ht="28" customHeight="1"')+'>'+values+'</row>'
 }).join('')
 const drawing=chart?'<drawing xmlns:r="'+rns+'" r:id="rId1"/>':''
 const sheet='<worksheet'+open+'><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+cols+'</cols><sheetData>'+cells+'</sheetData><autoFilter ref="A1:'+ref(columns.length-1,rows.length)+'"/>'+drawing+'</worksheet>'
 const book='<workbook'+open+' xmlns:r="'+rns+'"><bookViews><workbookView/></bookViews><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>'
 const fills=['none','gray125','FF'+accent,'FFF0F7F7'].map((f,i)=>'<fill><patternFill patternType="'+(i<2?f+'"/>':'solid"><fgColor rgb="'+f+'"/><bgColor indexed="64"/></patternFill>')+'</fill>').join('')
 const basic='<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>'
 const formats=[2,0,3].map((fill,i)=>'<xf numFmtId="0" fontId="'+(!i?1:0)+'" fillId="'+fill+'" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>').join('')
 const styles='<styleSheet'+open+'><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="4">'+fills+'</fills><borders count="1"><border/></borders><cellStyleXfs count="1">'+basic+'</cellStyleXfs><cellXfs count="4">'+basic+formats+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
 const parts={'xl/workbook.xml':book,'xl/_rels/workbook.xml.rels':rels([['worksheet','worksheets/sheet1.xml'],['styles','styles.xml']]),'xl/worksheets/sheet1.xml':sheet,'xl/styles.xml':styles}
 const types={'xl/workbook.xml':'spreadsheetml.sheet.main','xl/worksheets/sheet1.xml':'spreadsheetml.worksheet','xl/styles.xml':'spreadsheetml.styles'}
 if(chart){
  const a=ns+'drawingml/2006/main',c=ns+'drawingml/2006/chart'
  const field=(index,type)=>{
   const letter=colLetters(index)
   const formula='Sheet1!$'+letter+'$2:$'+letter+'$'+(rows.length+1)
   const values=rows.map((r,i)=>'<c:pt idx="'+i+'"><c:v>'+esc(r[index-1])+'</c:v></c:pt>').join('')
   return '<c:'+type+'Ref><c:f>'+formula+'</c:f><c:'+type+'Cache><c:ptCount val="'+rows.length+'"/>'+values+'</c:'+type+'Cache></c:'+type+'Ref>'
  }
  const axis=(type,id,pos,cross)=>'<c:'+type+'Ax><c:axId val="'+id+'"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:axPos val="'+pos+'"/>'+(type==='val'?'<c:majorGridlines/>':'')+'<c:crossAx val="'+cross+'"/><c:crosses val="autoZero"/></c:'+type+'Ax>'
  const series='<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>'+esc(columns[chart.value-1])+'</c:v></c:tx><c:spPr><a:solidFill><a:srgbClr val="076B69"/></a:solidFill></c:spPr><c:cat>'+field(chart.category,'str')+'</c:cat><c:val>'+field(chart.value,'num')+'</c:val></c:ser>'
  parts['xl/charts/chart1.xml']='<c:chartSpace xmlns:c="'+c+'" xmlns:a="'+a+'"><c:chart><c:plotArea><c:layout/><c:barChart><c:barDir val="col"/><c:grouping val="clustered"/>'+series+'<c:axId val="1"/><c:axId val="2"/></c:barChart>'+axis('cat',1,'b',2)+axis('val',2,'l',1)+'</c:plotArea><c:legend><c:legendPos val="b"/></c:legend><c:plotVisOnly val="1"/></c:chart></c:chartSpace>'
  const chartKey='xl/charts/chart1.xml'
  parts[chartKey]=parts[chartKey].replace('val="076B69"','val="'+accent+'"')
  if(chart.kind==='bar')parts[chartKey]=parts[chartKey].replace('val="col"','val="bar"').replace('axPos val="b"','axPos val="temp"').replace('axPos val="l"','axPos val="b"').replace('axPos val="temp"','axPos val="l"')
  if(chart.kind==='line')parts[chartKey]=parts[chartKey].replaceAll('c:barChart','c:lineChart').replace('<c:barDir val="col"/>','').replace('val="clustered"','val="standard"').replace('<c:spPr><a:solidFill>','<c:spPr><a:ln><a:solidFill>').replace('</a:solidFill></c:spPr>','</a:solidFill></a:ln></c:spPr>')
  parts['xl/drawings/drawing1.xml']='<xdr:wsDr xmlns:xdr="'+ns+'drawingml/2006/spreadsheetDrawing" xmlns:a="'+a+'" xmlns:c="'+c+'" xmlns:r="'+rns+'"><xdr:oneCellAnchor><xdr:from><xdr:col>'+(columns.length+1)+'</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="5250000" cy="3250000"/><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="Chart 1"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="'+c+'"><c:chart r:id="rId1"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>'
  parts['xl/worksheets/_rels/sheet1.xml.rels']=rels([['drawing','../drawings/drawing1.xml']])
  parts['xl/drawings/_rels/drawing1.xml.rels']=rels([['chart','../charts/chart1.xml']])
  types['xl/drawings/drawing1.xml']='drawing'
  types['xl/charts/chart1.xml']='drawingml.chart'
 }
 return pack('xl/workbook.xml',parts,types)
}

module.exports={docx,xlsx,span,pack,ns,rns,esc,rels,zip}
