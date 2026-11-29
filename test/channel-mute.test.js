import {test} from 'node:test';import assert from 'node:assert/strict';
test('Silêncio por pessoa e canal persiste sem vazar entre contas',async()=>{
 const {createChannelMute}=await import('../public/channel-mute.js');const data=new Map(),storage=()=>({getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}),prefs=createChannelMute({storage});
 prefs.set('ana','geral',true);assert.equal(prefs.muted('ana','geral'),true);assert.equal(prefs.muted('bia','geral'),false);assert.equal(prefs.muted('ana','jogos'),false);assert.equal(createChannelMute({storage}).muted('ana','geral'),true);prefs.set('ana','geral',false);assert.equal(createChannelMute({storage}).muted('ana','geral'),false);
});
test('Storage indisponível não impede silenciar ou reativar nesta página',async()=>{
 const {createChannelMute}=await import('../public/channel-mute.js');const prefs=createChannelMute({storage:()=>{throw Error('negado');}});prefs.set('ana','geral',true);assert.equal(prefs.muted('ana','geral'),true);prefs.set('ana','geral',false);assert.equal(prefs.muted('ana','geral'),false);
});
