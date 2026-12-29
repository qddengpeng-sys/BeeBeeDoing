'use strict'
// No online BeeBeeDoing account service in the source edition.
// Third-party AI sign-in stays in its own provider flow.
async function auth(action){
 if(action==='logout')return {ok:true}
 return {error:'开源版仅使用本机空间，无需登录。 / This edition uses a local workspace. No account needed.'}
}
module.exports={auth}
