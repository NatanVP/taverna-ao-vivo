// Used only after main validates the invoking frame; popups themselves remain denied.
function openExternalLink({url},{shell,allowed}) {
 if(allowed)try{const u=new URL(url);if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password)void shell.openExternal(u.href).catch(()=>{});}catch{}
 return {action:'deny'};
}
module.exports={openExternalLink};
