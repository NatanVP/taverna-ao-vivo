import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('Ponte Android preserva silêncio e continua enviando mensagens ao APK antigo',()=>{
 const sent=[],store=new Map();
 const window={addEventListener(){},rodaNotify:{postMessage:s=>sent.push(JSON.parse(s))}};
 const context=vm.createContext({window,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}});
 vm.runInContext(readFileSync(new URL('../public/notify.js',import.meta.url),'utf8').replace(/export /g,'')+'\nglobalThis.notifier=createNotifier({openChannel(){}});',context);
 context.notifier.notify({channelId:'geral',title:'Ana',body:'Mensagem',silent:true});
 assert.equal(sent[0].silent,true,'silêncio precisa chegar ao Android');
 context.notifier.notify({channelId:'geral',title:'Ana',body:'Normal'});assert.equal(sent[1].silent,false);
 const {type,channelId,title,body}=sent[0];assert.deepEqual({type,channelId,title,body},{type:'message',channelId:'geral',title:'Ana',body:'Mensagem'});
});
