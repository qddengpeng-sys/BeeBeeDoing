'use strict'
const assert=require('node:assert/strict')
const test=require('node:test')
const demo=require('../examples/brief.cjs')
const web=require('../src/doubao-policy.cjs')
test('offline brief includes three editable Office packages',()=>{
  const files=demo()
  for (const [file,part] of Object.entries({'brief.docx':'word/document.xml','checklist.xlsx':'xl/worksheets/sheet1.xml','review.pptx':'ppt/slides/slide2.xml'})){
    assert.ok(Buffer.isBuffer(files[file]))
    assert.equal(files[file].readUInt32LE(0),0x04034b50)
    assert.ok(files[file].includes(part))
    assert.ok(files[file].includes('[Content_Types].xml'))
  }
})
test('Doubao opens only official entry points',()=>{
  for(const entry of ['chat','work'])assert.ok(web.allowed(web.link(entry)))
  assert.equal(web.allowed('https://www.doubao.com.example.org/'),false)
  assert.equal(web.allowed('file:///tmp/index.html'),false)
  assert.equal(web.link('unknown'),'')
})
