import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../desktop/connect.js',import.meta.url),'utf8');
const flush=async()=>{for(let i=0;i<15;i++)await Promise.resolve();};
function setup(search='',saved,options={}){
 const nodes=new Map(),timers=new Map(),attempts=[],store=new Map(saved?[['roda-connect-retry',JSON.stringify(saved)]]:[]);let vpn=0,clock=0;
 const node=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',disabled:false});return nodes.get(id);};
 const context=vm.createContext({URL,URLSearchParams,location:{search},document:{querySelector:node},sessionStorage:{getItem:k=>{if(options.blocked)throw Error('negado');return store.get(k);},setItem:(k,v)=>{if(options.blocked)throw Error('quota');store.set(k,v);},removeItem:k=>store.delete(k)},setTimeout:(fn,ms)=>{timers.set(++clock,{fn,ms});return clock;},clearTimeout:id=>timers.delete(id),setInterval:()=>0,window:{rodaDesktop:{previous:async()=> 'https://anterior.example',...(options.bridge?{retryState:async clear=>{if(clear)options.pending=null;return options.pending;}}:{}),networkStatus:async()=>({ready:true,state:'Running'}),connect:async url=>{attempts.push(url);return {error:'Servidor indisponível'};},connectNetwork:async()=>{vpn++;}}}});
 vm.runInContext(source,context);
 return {node,attempts,store,timers,vpn:()=>vpn,tick:async()=>{const [id,t]=timers.entries().next().value||[];assert.ok(t,'deve haver nova tentativa agendada');timers.delete(id);await t.fn();await flush();return t.ms;}};
}
test('Launcher retenta com backoff no endereço escolhido sem chamar a VPN',async()=>{
 const h=setup();await flush();assert.equal(h.attempts.length,1);
 const first=await h.tick();const second=await h.tick();assert.ok(second>first,'backoff cresce');assert.equal(h.vpn(),0);
 assert.deepEqual(h.attempts,['https://anterior.example','https://anterior.example','https://anterior.example']);
 h.node('#server').value='https://outro.example';h.node('#server').oninput();assert.equal(h.timers.size,0,'editar cancela retry anterior');
});
test('Reload de falha retoma URL pendente, sem substituir pelo servidor antigo',async()=>{
 const h=setup('?failed=1',{url:'https://escolhido.example',attempt:2});await flush();assert.equal(h.node('#server').value,'https://escolhido.example');await h.tick();assert.deepEqual(h.attempts,['https://escolhido.example']);assert.equal(h.vpn(),0);
});
test('Trocar servidor manual não conecta nem retenta sozinho',async()=>{
 const h=setup('?manual=1',{url:'https://escolhido.example',attempt:2});await flush();assert.equal(h.attempts.length,0);assert.equal(h.timers.size,0);assert.equal(h.vpn(),0);
 await h.node('form').onsubmit({preventDefault(){}});await flush();assert.equal(h.attempts.length,1);assert.equal(h.timers.size,1,'gesto explícito habilita retry');
});
test('Endereço inválido não dispara retry automático',async()=>{
 const h=setup('?failed=1',{url:'javascript:alert(1)',attempt:1});await flush();assert.equal(h.attempts.length,0);assert.equal(h.timers.size,0);
});

test('Falha com reload retoma intenção do main mesmo com storage indisponível',async()=>{
 const options={blocked:true,bridge:true,pending:{url:'https://escolhido.example',attempt:3}},h=setup('?failed=1',null,options);await flush();assert.equal(h.node('#server').value,'https://escolhido.example');await h.tick();assert.deepEqual(h.attempts,['https://escolhido.example']);assert.equal(h.vpn(),0);
 h.node('#server').oninput();await flush();assert.equal(options.pending,null,'editar limpa também a intenção do main');
});
test('Modo manual descarta intenção do main sem conectar',async()=>{
 const options={blocked:true,bridge:true,pending:{url:'https://escolhido.example',attempt:3}},h=setup('?manual=1',null,options);await flush();assert.equal(options.pending,null);assert.equal(h.attempts.length,0);assert.equal(h.timers.size,0);assert.equal(h.vpn(),0);
});
