'use strict'
// Decode user-selected files locally. Only stills or explicitly prepared text reach the bridge.
;((factory)=>{
 const api=Object.freeze(factory())
 if(typeof module==='object'&&module.exports)module.exports=api
 else globalThis.videoFrames=api
})(()=>{
 const accepts=f=>/\.(?:mp4|m4v|webm|mov|mkv|avi|mpeg|mpg|ogv|3gp|flv|wmv)$/i.test(f?.name||'')||/^video\//i.test(f?.type||'')
 const two=n=>String(Math.floor(n)).padStart(2,'0')
 const label=t=>two(t/3600)+'时'+two(t/60%60)+'分'+two(t%60)+'秒'+String(Math.floor(t*1000)%1000).padStart(3,'0')
 function seconds(value){
  if(Number.isFinite(value))return value
  const v=String(value??'').trim().replace(/：/g,':').replace(',','.')
  if(!/^(?:\d{1,2}:)?(?:\d{1,3}:)?\d{1,5}(?:\.\d{1,3})?$/.test(v))throw Error('请填写秒数，或使用 分:秒、时:分:秒。')
  const parts=v.split(':').map(Number)
  if(parts.slice(1).some(n=>n>=60))throw Error('冒号后的分钟和秒应小于 60。')
  return parts.reduce((a,n)=>a*60+n,0)
 }
 function clock(t){
  const ms=Math.round(t*1000)
  return two(ms/3600000)+':'+two(ms/60000%60)+':'+two(ms/1000%60)+(ms%1000?'.'+String(ms%1000).padStart(3,'0'):'')
 }
 function range(duration,room,options={}){
  if(!Number.isFinite(duration)||duration<=0||duration>86400)throw Error('视频时长无效，请先截取 24 小时以内的片段。')
  const start=seconds(options.start??0),stop=seconds(options.end??duration)
  const end=Math.abs(stop-duration)<.00051?duration:stop
  if(start<0||end<=start||end>duration)throw Error('请确保结束时间晚于开始时间，且不超过原片时长。')
  const max=Math.min(6,Math.floor(room))
  if(!(max>0))throw Error('本轮没有可用的图片位置，请先移除部分附件。')
  const count=options.count??Math.min(max,4,Math.ceil((end-start)/.7))
  if(!Number.isInteger(count)||count<1||count>max)throw Error('本批可选 1 至 '+max+' 帧，请调整数量。')
  if((end-start)/count<.001)throw Error('时段太短，请增加时长或减少帧数。')
  return {duration,start,end,count,mode:options.mode==='uniform'?'uniform':'scene'}
 }
 function times(duration,room,options={}){
  const {start,end,count}=range(duration,room,options)
  return Array.from({length:count},(_,i)=>start+(end-start)*(i+.5)/count)
 }
 const problem='无法在本机解码此视频。请改用 MP4、WebM 或直接添加画面截图。'
 function wait(video,event,start){
  return new Promise((resolve,reject)=>{
   const stop=()=>{
    clearTimeout(limit)
    video.removeEventListener('error',failed)
    video.removeEventListener(event,done)
   }
   const done=()=>{stop();resolve()}
   const failed=()=>{stop();reject(Error(problem))}
   const limit=setTimeout(failed,12000)
   video.addEventListener(event,done)
   video.addEventListener('error',failed)
   try{start()}catch{failed()}
  })
 }
 // Probe only three tiny thumbnails per segment. Never retain a decoded video.
 function describe(rgba){
  const pixels=new Uint8Array(rgba.length/4)
  let sum=0,square=0
  for(let i=0;i<pixels.length;i++){
   const j=i*4,v=pixels[i]=(rgba[j]*54+rgba[j+1]*183+rgba[j+2]*19)>>8
   sum+=v;square+=v*v
  }
  return {pixels,contrast:Math.sqrt(Math.max(0,square/pixels.length-(sum/pixels.length)**2))}
 }
 function change(a,b){
  if(!a||!b)return 0
  let delta=0
  for(let i=0;i<a.pixels.length;i++)delta+=Math.abs(a.pixels[i]-b.pixels[i])
  return delta/a.pixels.length
 }
 function selectShots(groups){
  let previous=null
  return groups.map(group=>{
   const score=(x,i)=>Math.min(60,x.contrast)+.5*Math.min(105,change(x,previous))+.15*Math.min(80,change(x,group[i-1]))-(x.contrast<5?60:0)
   let max=-Infinity,selected
   for(const i of group.length===3?[1,0,2]:group.keys()){
    const value=score(group[i],i)
    if(value>max){selected=group[i];max=value}
   }
   previous=selected
   return selected.time
  })
 }
 async function shots(video,room,plan){
  const mids=times(video.duration,room,plan),span=(plan.end-plan.start)/mids.length
  if(plan.mode==='uniform'||span<.5)return mids
  const guide=document.createElement('canvas')
  guide.width=24;guide.height=16
  const ctx=guide.getContext('2d',{willReadFrequently:true,alpha:false})
  if(!ctx?.getImageData)return mids
  const groups=[]
  for(const mid of mids){
   const group=[]
   for(const offset of [-.31,0,.31]){
    const time=mid+offset*span
    await wait(video,'seeked',()=>{video.currentTime=time})
    if(video.readyState<2)throw Error(problem)
    ctx.drawImage(video,0,0,guide.width,guide.height)
    group.push({time,...describe(ctx.getImageData(0,0,guide.width,guide.height).data)})
   }
   groups.push(group)
  }
  return selectShots(groups)
 }
 const audio=f=>/^audio\//.test(f?.type||'')||/\.(wav|mp3|m4a|flac|ogg|opus|aac)$/i.test(f?.name||'')
 function subtitles(input){
  const cues=[]
  const blocks=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split(/\n[ \t]*\n+/)
  for(const block of blocks){
   const lines=block.split('\n')
   const idx=lines.findIndex(l=>/^\s*(?:\d+:)?\d\d:\d\d[.,]\d{1,3}\s+-->\s+(?:\d+:)?\d\d:\d\d[.,]\d{1,3}/.test(l))
   if(idx<0)continue
   const text=lines.slice(idx+1).join(' ').replace(/<[^>]{1,160}>/g,'').trim()
   if(text)cues.push('['+lines[idx].trim().split(/\s+/)[0].replace(',','.')+'] '+text)
  }
  return cues.join('\n')
 }
 function findCues(text,query){
  const norm=s=>s.normalize('NFKC').toLowerCase()
  const words=norm(String(query||'')).trim().split(/\s+/).filter(Boolean).slice(0,12)
  const lines=String(text||'').split(/\r?\n/)
  if(!words.length)return lines
  return lines.filter(line=>{
   const body=norm(line)
   return words.every(word=>body.includes(word))
  })
 }
 function levels(samples,rate,offset=0){
  if(!samples?.length||!Number.isFinite(rate)||rate<1)throw Error('未识别到可分析的音轨。')
  const span=Math.ceil(samples.length/Math.max(1,Math.min(12,Math.ceil(samples.length/rate/5))))
  let peak=0,quiet=0
  const parts=[]
  for(let j=0;j<samples.length;j+=span){
   let energy=0
   const end=Math.min(j+span,samples.length)
   for(let i=j;i<end;i++){
    const value=Math.abs(samples[i]);energy+=value*value
    peak=Math.max(peak,value)
    if(value<.002)quiet++
   }
   const rms=Math.sqrt(energy/(end-j))
   parts.push((offset+j/rate).toFixed(1)+'–'+(offset+end/rate).toFixed(1)+' 秒 '+(rms<.002?'近静音':(20*Math.log10(rms)).toFixed(1)+' dBFS'))
  }
  return '音轨时长 '+(samples.length/rate).toFixed(1)+' 秒，首声道峰值 '+(peak*100).toFixed(1)+'%，低幅样本 '+(100*quiet/samples.length).toFixed(0)+'%。\n分段平均电平\n'+parts.join('\n')
 }
 // Only attempt on-device recognition of the selected file's decoded PCM.
 // Never install language packs, open a microphone or fall back to a cloud API.
 async function speech(decoded,lang='zh-CN'){
  const Engine=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition
  if(!Engine||typeof Engine.available!=='function'||!globalThis.AudioContext||decoded.duration>90)return ''
  const recognizer=new Engine()
  if(!('processLocally' in recognizer))return ''
  recognizer.processLocally=true
  recognizer.lang=lang
  if(recognizer.processLocally!==true||await Engine.available({langs:[lang],processLocally:true})!=='available')return ''
  const ctx=new AudioContext()
  const dest=ctx.createMediaStreamDestination()
  const track=dest.stream.getAudioTracks()[0]
  const source=ctx.createBufferSource()
  source.buffer=decoded;source.connect(dest)
  try{
   if(ctx.state!=='running')return ''
   if(!track||track.readyState!=='live'||track.kind!=='audio')return ''
   return await new Promise(resolve=>{
    let result='',complete=false
    const finish=ok=>{
     clearTimeout(timer)
     resolve(ok?result.trim():'')
    }
    const timer=setTimeout(()=>finish(false),decoded.duration*1000+7500)
    recognizer.continuous=true;recognizer.interimResults=false
    recognizer.onresult=ev=>{
     for(let i=ev.resultIndex;i<ev.results.length;i++)if(ev.results[i].isFinal)result+=ev.results[i][0].transcript+'\n'
    }
    recognizer.onerror=()=>finish(false)
    recognizer.onend=()=>finish(complete)
    source.onended=()=>{complete=true;try{recognizer.stop()}catch{}}
    recognizer.start(track)
    source.start()
   })
  }finally{
   try{recognizer.abort()}catch{}
   track?.stop();source.disconnect();await ctx.close()
  }
 }
 async function sound(file,transcribe=false,selection){
  if(!file?.size||file.size>24*1024*1024)throw Error('本机声音分析支持 24 MB、5 分钟以内的片段。可改附 SRT 或 VTT 字幕。')
  const tag=document.createElement('audio'),url=URL.createObjectURL(file)
  tag.muted=true;tag.preload='metadata'
  try{
   await wait(tag,'loadedmetadata',()=>{tag.src=url})
   if(!Number.isFinite(tag.duration)||tag.duration<=0||tag.duration>300)throw Error()
  }catch{throw Error('无法本机分析，请选择 5 分钟以内的可解码音轨或另附字幕。')}
  finally{tag.removeAttribute('src');tag.load();URL.revokeObjectURL(url)}
  let decoded
  try{
   decoded=await new OfflineAudioContext(1,1,16000).decodeAudioData(await file.arrayBuffer())
  }catch{throw Error('此音轨无法在本机解码，可另附 SRT 或 VTT 字幕。')}
  let offset=0,header=''
  if(selection&&(selection.start>0||selection.end<selection.duration)){
   const rate=decoded.sampleRate,a=Math.floor(selection.start*rate),b=Math.min(decoded.length,Math.ceil(selection.end*rate))
   if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||a>=b)throw Error('所选时段没有可用音轨。')
   const clip=new AudioBuffer({length:b-a,numberOfChannels:1,sampleRate:rate})
   clip.copyToChannel(decoded.getChannelData(0).subarray(a,b),0)
   decoded=clip;offset=a/rate
   header='原片 '+clock(offset)+' 至 '+clock(b/rate)+'\n'
  }
  const metrics=header+levels(decoded.getChannelData(0),decoded.sampleRate,offset)
  const transcript=transcribe?await speech(decoded,document.documentElement.lang||'zh-CN').catch(()=>''):''
  const notice=transcript?'本机识别文本，仅供核对\n'+transcript:transcribe?'本机未完成转写，请另附 SRT 或 VTT 字幕。':'未转写语音。'
  return {text:metrics+'\n'+notice,transcript:!!transcript}
 }
 async function sample(file,room,options={}){
  if(!accepts(file)||!file.size||file.size>512*1024*1024)throw Error('请使用 512 MB 以内的视频文件。')
  const video=document.createElement('video'),canvas=document.createElement('canvas')
  const url=URL.createObjectURL(file)
  video.muted=true;video.playsInline=true;video.preload='auto'
  try{
   await wait(video,'loadedmetadata',()=>{video.src=url})
   const w=video.videoWidth,h=video.videoHeight
   if(!w||!h||w*h>36000000)throw Error(problem)
   const scale=Math.min(1,1280/Math.max(w,h))
   canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale))
   const ctx=canvas.getContext('2d',{alpha:false}),frames=[]
   if(!ctx)throw Error(problem)
   const plan=range(video.duration,room,options)
   options.onInfo?.(plan)
   for(const t of await shots(video,room,plan)){
    await wait(video,'seeked',()=>{video.currentTime=t})
    if(video.readyState<2)throw Error(problem)
    ctx.drawImage(video,0,0,canvas.width,canvas.height)
    const jpg=quality=>new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality))
    let blob=await jpg(.9)
    if(blob?.size>2*1024*1024)blob=await jpg(.78)
    if(!blob?.size||blob.size>2*1024*1024)throw Error(problem)
    frames.push({time:label(t),buffer:await blob.arrayBuffer()})
   }
   return frames
  }finally{
   video.pause();video.removeAttribute('src');video.load()
   URL.revokeObjectURL(url)
   canvas.width=canvas.height=0
  }
 }
 // Do not silently send the rest of a large selection. Each batch is a draft.
 function capacity(attached,file,draw=false){
  const left=10-attached.length,images=attached.filter(a=>a.image)
  const slots=Math.min(left,(draw?10:6)-images.length)
  if(left<=0)return 0
  const bytes=images.reduce((n,m)=>n+Math.min(8*1024*1024,m.size||0),0)
  const available=16*1024*1024-bytes
  if(accepts(file))return Math.max(0,Math.min(slots,6,Math.floor(available/(2*1024*1024))))
  if(/^image\//.test(file.type)||/\.(?:png|jpeg|jpg|gif|webp|heic|heif|tif|tiff|avif|bmp|ai|pdf|psd|psb)$/i.test(file.name))
   return slots>0&&available>=Math.min(file.size||0,8*1024*1024)?1:0
  return 1
 }
 return {accepts,times,range,clock,seconds,findCues,label,sample,describe,selectShots,subtitles,audio,levels,sound,capacity}
})
