import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

test('Atalhos só reservam teclas durante a chamada e são liberados ao sair',async()=>{
 const events=new Map(),sent=[],played=[];let trigger;
 const window={addEventListener:(k,f)=>events.set(k,f),rodaShortcuts:{set:async list=>{sent.push(JSON.parse(JSON.stringify(list)));return {failed:[]};},onTrigger:f=>trigger=f}};
 const context=vm.createContext({window,localStorage:{getItem:()=>'{"stop":"F8"}'}});
 vm.runInContext(readFileSync(new URL('../public/shortcuts.js',import.meta.url),'utf8').replace(/export /g,'')+'\nglobalThis.start=startShortcuts;',context);
 const active=context.start({play:id=>played.push(id),stop:()=>played.push('stop'),toast(){}});
 await Promise.resolve();assert.deepEqual(sent.at(-1),[],'sem chamada não deve reservar teclas');
 active(true);await Promise.resolve();assert.deepEqual(sent.at(-1),[{id:'stop',accelerator:'F8'}]);trigger('stop');assert.deepEqual(played,['stop']);
 events.get('roda-shortcuts-pause')();await Promise.resolve();assert.deepEqual(sent.at(-1),[]);
 events.get('roda-shortcuts-changed')();await Promise.resolve();assert.equal(sent.at(-1).length,1);
 active(false);await Promise.resolve();assert.deepEqual(sent.at(-1),[]);trigger('stop');assert.deepEqual(played,['stop']);
 events.get('roda-shortcuts-changed')();await Promise.resolve();assert.deepEqual(sent.at(-1),[]);
 active(true);await Promise.resolve();assert.equal(sent.at(-1).length,1,'reentrar restaura');
});
