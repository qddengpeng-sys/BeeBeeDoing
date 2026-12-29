'use strict'
// Platform-specific locations, never a shell lookup or a scan of account files.
const path=require('node:path'),os=require('node:os')
const win=process.platform==='win32'
const leaf='BeeBeeDoing.Community'
const localDrive=/^[a-z]:[\\/]/i
function dirs(home=os.homedir(),env=process.env){
 const pick=(value,fallback)=>typeof value==='string'&&localDrive.test(value)&&!/[;\0\r\n]/.test(value)?path.win32.resolve(value):fallback
 return {home,roaming:pick(env.APPDATA,path.win32.join(home,'AppData','Roaming')),
  local:pick(env.LOCALAPPDATA,path.win32.join(home,'AppData','Local')),
  program:pick(env.ProgramFiles,'C:\\Program Files'),system:pick(env.SystemRoot,'C:\\Windows')}
}
function profile(home=os.homedir()){
 if(win)return path.join(dirs(home).roaming,leaf)
 if(process.platform==='darwin')return path.join(home,'Library','Application Support',leaf)
 const conf=process.env.XDG_CONFIG_HOME
 return path.join(conf&&path.isAbsolute(conf)?conf:path.join(home,'.config'),leaf)
}
// Reject drive-relative, UNC, device, DOS alias, alternate stream and ambiguous names.
// Re-check the canonical path before each access. This does not grant a capability.
function validWin(value,relative=false){
 if(typeof value!=='string'||!value||value.length>4096)return false
 const s=value.normalize('NFKC').replaceAll('/','\\')
 if(!localDrive.test(s)&&(!relative||/^[\\]|^[A-Za-z]:/.test(s)))return false
 const tail=localDrive.test(s)?s.slice(3):s
 if(!tail||/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff<>:"|?*~%]/.test(tail))return false
 return !tail.split('\\').some(p=>!p||p==='..'||p!=='.'&&(/[. ]$/.test(p)||/^(?:con|prn|aux|nul|conin\$|conout\$|com\d|lpt\d)(?:[.]|$)/i.test(p)))
}
// Windows tooling may report a canonical local drive path using a verbatim
// prefix. Accept only that form for native responses, never a device or UNC.
function localResult(value){
 if(!win||typeof value!=='string')return value
 const p=value.replace(/^\\\\\?\\(?=[a-z]:\\)/i,'')
 return validWin(p)?path.win32.resolve(p):''
}
function usableWin(value,stage=false,data=profile()){
 if(!validWin(value))return false
 const s=path.win32.resolve(value).replaceAll('\\','/').normalize('NFKC')
 const base=path.win32.resolve(data).replaceAll('\\','/').normalize('NFKC')
 if(/(?:^|\/)(?:\.git|\.ssh|\.codex|\.codebuddy|\.config|\.workbuddy|\.aws|\.azure|\.agents|\.cursor|\.vscode|\.claude|\.gnupg|\.local|\.npmrc|\.gitconfig|\.env|\.idea|\.kube|\.docker|\.netrc|\.mcp\.json|\.bashrc|\.profile|NTUSER\.DAT|desktop\.ini|launchagents|launchdaemons|WindowsPowerShell|PowerShell)(?:\/|$)/i.test(s))return false
 if(/^.:\/(?:Users(?:\/[^/]+)?$|Windows|System Volume Information|Program Files(?: \(x86\))?|ProgramData|Recovery|PerfLogs|\$Recycle\.Bin|Documents and Settings)(?:\/|$)/i.test(s))return false
 if(s.toLowerCase().startsWith(base.toLowerCase()+'/')){
  const tail=s.slice(base.length+1)
  return /^spaces\/[^/]+\/成果\/[^/]+(?:\/|$)/.test(tail)||stage&&/^spaces\/[^/]+\/BeeText-[\w-]+(?:\/|$)/.test(tail)
 }
 return !/(?:^|\/)(?:AppData|Application Data|Local Settings|Cookies|Recent|MicrosoftEdgeBackups|Credentials|Startup)(?:\/|$)/i.test(s)
}
function codexPaths({home,roaming,program,local}=dirs()){
 const f=path.win32.join
 const binaries=['@openai/codex','@openai/codex/node_modules/@openai/codex-win32-x64','@openai/codex-win32-x64']
 return [
  f(home,'.local/bin/codex.exe'),f(home,'.cargo/bin/codex.exe'),
  ...[f(local,'Programs'),program].map(root=>f(root,'Codex/resources/codex.exe')),
  ...[f(roaming,'npm/node_modules'),f(program,'nodejs/node_modules')].flatMap(root=>
   binaries.map(pkg=>f(root,pkg,'vendor/x86_64-pc-windows-msvc/codex/codex.exe')))]
}
function buddyPaths({home,roaming,program,local}=dirs()){
 const f=path.win32.join
 return [f(roaming,leaf,'components/workbuddy/node_modules/@tencent-ai/codebuddy-code/bin/codebuddy'),
  ...[f(local,'Programs'),program,local].map(root=>f(root,'WorkBuddy/resources/app.asar.unpacked/cli/bin/codebuddy')),
  ...[f(roaming,'npm'),f(program,'nodejs'),f(home,'.npm-global')].map(root=>f(root,'node_modules/@tencent-ai/codebuddy-code/bin/codebuddy'))]
}
function winEnv(temp,{home,roaming,local,program,system}=dirs()){
 const f=path.win32.join
 return {HOME:home,USERPROFILE:home,APPDATA:roaming,LOCALAPPDATA:local,SystemRoot:system,windir:system,ProgramFiles:program,
  ComSpec:f(system,'System32/cmd.exe'),TEMP:temp,TMP:temp,TMPDIR:temp,PATHEXT:'.COM;.EXE;.BAT;.CMD',
  PATH:[f(system,'System32'),system,f(system,'System32/WindowsPowerShell/v1.0'),f(program,'nodejs'),f(program,'Git/cmd'),f(program,'PowerShell/7')].join(';')}
}
function windowsHandoff(binary,script){
 const q=s=>"'"+s.replaceAll("'","''")+"'"
 if(![binary,script].every(s=>validWin(s))||!binary.toLowerCase().endsWith('.exe')||!script.toLowerCase().endsWith('\\buddy.cjs'))throw Error('请检查工作台安装位置。')
 return (action,id,started)=>{
  if(!/^(?:install|connect|prepare)$/.test(action)||!/^[0-9a-f-]{36}$/.test(id)||!Number.isSafeInteger(started))throw Error()
  const args=q('"'+script+'" '+action+' '+id+' '+started)
  return "& { $p=New-Object System.Diagnostics.ProcessStartInfo; $p.FileName="+q(binary)+"; $p.Arguments="+args+"; $p.UseShellExecute=$false; $p.EnvironmentVariables.Clear(); foreach($k in @('USERPROFILE','APPDATA','LOCALAPPDATA','ProgramFiles','SystemRoot','TEMP','TMP')){ $p.EnvironmentVariables[$k]=[Environment]::GetEnvironmentVariable($k) }; $p.EnvironmentVariables['ELECTRON_RUN_AS_NODE']='1'; $c=[System.Diagnostics.Process]::Start($p); $c.WaitForExit(); if($c.ExitCode -ne 0){ throw 'WorkBuddy 连接步骤未完成' } }"
 }
}
module.exports={win,dirs,leaf,profile,validWin,usableWin,localResult,codexPaths,buddyPaths,winEnv,windowsHandoff}
