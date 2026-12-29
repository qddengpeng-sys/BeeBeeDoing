'use strict'
// This preference is device-local and entirely separate from work files.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const codes=['zh-CN','zh-TW','en','ru','es','pt','ja']
const countries=new Map()
for(const [code,list] of Object.entries({
 'zh-CN':'CN','zh-TW':'HK TW MO',ja:'JP',ru:'RU BY',
 en:'US GB IE AU NZ CA SG IN PH ZA NG KE GH JM TT BZ BS BB MT',
 pt:'PT BR AO MZ CV GW ST TL',es:'ES MX AR CO CL PE VE UY EC CR DO BO PY GT CU PA PR SV HN NI GQ'
}))for(const country of list.split(' '))countries.set(country,code)
function local(preferred){
 for(const raw of preferred){
   try{
     const locale=new Intl.Locale(String(raw).replaceAll('_','-')),lang=locale.language
     if(lang==='zh')return locale.maximize().script==='Hant'?'zh-TW':'zh-CN'
     if(codes.includes(lang))return lang
   }catch{}
 }
}
function select(country,preferred=[]){
 const code=countries.get(country)
 if(code)return {code,via:'ip'}
 const system=local(preferred)
 return system?{code:system,via:'system'}:{code:codes[0],via:'default'}
}
function create(dir,app,fetcher,onChange){
 const file=path.join(dir,'界面语言.json')
 let code=codes[0],chosen=false,inFlight
 try{
   const value=JSON.parse(fs.readFileSync(file,'utf8')).code
   if(codes.includes(value)){code=value;chosen=true}
 }catch{}
 function save(next){
   if(!codes.includes(next))return {error:'请选择支持的语言。'}
   try{
     const tmp=file+'.'+crypto.randomUUID()
     fs.writeFileSync(tmp,JSON.stringify({code:next}),{flag:'wx',mode:0o600})
     fs.renameSync(tmp,file)
   }catch{return {error:'界面语言暂时无法保存。'}}
   code=next;chosen=true;onChange?.(code)
   return {ok:true}
 }
 // Explicit opt-in. No user ID, cookies, project data, disk cache or retries.
 async function lookup(){
   let country
   if(fetcher){
     const controller=new AbortController()
     const timer=setTimeout(()=>controller.abort(),4000)
     try{
       const r=await fetcher('https://www.cloudflare.com/cdn-cgi/trace',{method:'GET',redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal})
       if(r.ok)country=(await r.text()).slice(0,4096).match(/^loc=([A-Z]{2})\s*$/m)?.[1]
     }catch{}finally{clearTimeout(timer)}
   }
   return select(country,[...app.getPreferredSystemLanguages(),app.getLocale()])
 }
 return {get code(){return code},get chosen(){return chosen},save,detect:()=>inFlight??=(lookup().finally(()=>{inFlight=null}))}
}
module.exports={create,select,local,codes}
