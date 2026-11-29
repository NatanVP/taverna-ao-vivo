import {test} from 'node:test';import assert from 'node:assert/strict';
test('Rascunhos isolam usuário/canal e só removem o texto enviado',async()=>{
 const {createDrafts}=await import('../public/chat-drafts.js');const data=new Map(),storage=()=>({getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}),a=createDrafts({storage});
 a.write('ana','geral','antigo');a.write('bia','geral','Bia');a.write('ana','jogos','Jogos');
 assert.equal(createDrafts({storage}).read('ana','geral'),'antigo');a.write('ana','geral','novo');a.sent('ana','geral','antigo');assert.equal(a.read('ana','geral'),'novo');a.sent('ana','geral','novo');assert.equal(a.read('ana','geral'),'');assert.equal(a.read('bia','geral'),'Bia');assert.equal(a.read('ana','jogos'),'Jogos');
});
test('Storage negado ou quota cheia conserva rascunho na página sem lançar',async()=>{
 const {createDrafts}=await import('../public/chat-drafts.js');
 for(const storage of [()=>{throw Error('negado');},()=>({getItem:()=> 'salvo antigo',setItem(){throw Error('quota');},removeItem(){throw Error('quota');}})]){
  const drafts=createDrafts({storage});drafts.write('ana','geral','novo');assert.equal(drafts.read('ana','geral'),'novo');drafts.sent('ana','geral','novo');assert.equal(drafts.read('ana','geral'),'');
 }
});
