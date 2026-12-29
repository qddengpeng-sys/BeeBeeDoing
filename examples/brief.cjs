'use strict'
// Tiny local example. Uses the application's Office writers directly.
// 只使用示例数据，离线生成三份可编辑文件。每次运行使用新目录。
const fs = require('node:fs')
const path = require('node:path')
const {docx, xlsx} = require('../src/office-package.cjs')
const pptx = require('../src/office-slides.cjs')

const title = '潮汐书店 · Tidal Books'
const slides = [
  {title:'首页改版 · Homepage brief', points:[
    '让读者在首页找到本月读书会。 / Make this month’s reading group easy to find.',
    '首屏只留一个主要按钮「预约座位」。 / Use one primary action, “Reserve a seat”.'
  ]},
  {title:'交付核对 · Handoff', points:[
    '设计 / Design — 核对封面授权与中英文文案。 / Check cover rights and bilingual copy.',
    '开发 / Development — 测试移动端报名和键盘导航。 / Test the mobile form and keyboard navigation.'
  ]}
]
function files(){
  return {
    'brief.docx':docx({title, sections:slides.map(({title,points})=>({heading:title,paragraphs:points}))}),
    'checklist.xlsx':xlsx({columns:['任务 / Task','负责人 / Owner','状态 / Status'], rows:[
      ['封面与文案 / Cover and copy','设计 / Design','待确认 / Review'],
      ['报名表 / Sign-up form','开发 / Development','待测试 / Test']
    ]}),
    'review.pptx':pptx({title,slides})
  }
}
if(require.main===module){
  const output=fs.mkdtempSync(path.join(process.cwd(),'demo-output-'))
  for(const [name,data] of Object.entries(files()))
    fs.writeFileSync(path.join(output,name),data,{flag:'wx'})
  console.log('示例文件已生成 / Demo files saved',output)
}
module.exports=files
