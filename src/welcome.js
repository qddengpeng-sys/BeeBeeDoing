'use strict'
// First launch stays local until a person requests the region lookup.
function chooseFirstLanguage(){
 const ui=window.beeI18n
 const body=modal('界面语言  ·  Language',`<div class="lang-first" translate="no">
 <p class="light" id="welcome-privacy">默认使用简体中文。选择自动检测时，将通过 Cloudflare 查询 IP 所在地区，不发送工作资料。<br>Auto-detect uses your IP region via Cloudflare. No workspace data is sent.</p>
 <select aria-label="界面语言 · Language" id="welcome-lang">${ui.codes.map(k=>'<option value="'+k+'" lang="'+k+'">'+ui.names[k]+'</option>').join('')}</select>
 <div id="welcome-info" role="status"></div>
 <div class="foot"><button type="button" class="btn" id="welcome-ip" aria-describedby="welcome-privacy">按 IP 推荐 · Auto-detect</button><button type="button" class="btn primary" id="welcome-use">使用简体中文</button></div></div>`,490)
 const langs=$('#welcome-lang',body),detect=$('#welcome-ip',body),use=$('#welcome-use',body),info=$('#welcome-info',body)
 const label=()=>use.textContent=({'zh-CN':'使用简体中文','zh-TW':'使用繁體中文',en:'Continue',ru:'Продолжить',es:'Continuar',pt:'Continuar',ja:'続ける'})[langs.value]
 langs.onchange=()=>{info.textContent='';label()}
 detect.onclick=async()=>{
  detect.disabled=use.disabled=langs.disabled=true
  try{
    const result=await api('regionLanguage')
    if(!body.isConnected)return
    langs.value=result.code;label()
    info.textContent=(result.via==='ip'?'根据 IP 推荐 · Recommended':result.via==='system'?'使用系统语言 · System language':'默认语言 · Default')+'   '+ui.names[result.code]
  }catch{info.textContent='请选择语言 · Choose a language'}
  finally{detect.disabled=use.disabled=langs.disabled=false}
 }
 use.onclick=async()=>{
   const next=langs.value
   detect.disabled=use.disabled=langs.disabled=true
   const result=await api('language',next).catch(()=>null)
   detect.disabled=use.disabled=langs.disabled=false
   if(!result?.ok){info.textContent='未能保存语言 · Could not save';return}
   ui.init(next);if(body.isConnected){closeBox();window.channelPanel.quickStart?.()}
 }
}
