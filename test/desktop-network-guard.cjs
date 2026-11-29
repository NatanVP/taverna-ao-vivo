globalThis.__rodaTestGuard=true;
// Tests never invoke Tailscale or read the production updater key.
const Module=require('node:module'),load=Module._load;
Module._load=function(id,parent,...args){
 if(parent?.filename?.endsWith('/desktop/main.cjs')){
  if(id==='./private-network.cjs')return {DEFAULT_SERVER:'http://127.0.0.1:1',status:async()=>({supported:false,ready:false,state:'ReviewBlocked'}),prepare:async()=>{throw Error('Rede real bloqueada no teste');}};
  if(id==='./windows-updater.cjs')return {installUpdater:()=>({manual:async()=>{},check:async()=>{},status:()=> 'Atualizador isolado no teste'})};
 }
 return load.call(this,id,parent,...args);
};
