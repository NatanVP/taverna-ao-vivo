// B2: transient recovery errors must not leave an online socket with stale history.
import {Server} from 'node:http';
import {chromium,expect} from '@playwright/test';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'roda-recovery-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);let browser;const emit=Server.prototype.emit;let holdUpgrade=false,releaseUpgrade;
try{
 browser=await chromium.launch();const contexts=[],headers={Origin:origin,'X-Roda-Request':'1'};
 for(const username of ['ana','bia']){const c=await browser.newContext();contexts.push(c);await c.request.post(origin+'/api/register',{headers,data:{username,name:username,password:'senha-longa-teste'}});}
 const [a,b]=contexts,p=await a.newPage();await p.addInitScript(()=>{const W=WebSocket;window.sockets=[];window.WebSocket=class extends W{constructor(...a){super(...a);window.sockets.push(this);}};window.watchHandshake=false;window.historyBeforeWelcome=false;const fetchOriginal=fetch;window.fetch=(path,...args)=>{if(window.watchHandshake&&String(path).startsWith('/api/channels/geral/messages'))window.historyBeforeWelcome ||= window.sockets.at(-1).readyState!==WebSocket.OPEN;return fetchOriginal(path,...args);};});await p.goto(origin);await expect(p.locator('#connection')).toHaveText('● Conectado');
 for(const [path,text] of [['/api/me','offline após falha me'],['/api/channels/geral/messages?q=','offline após falha histórico']]){
   let failed=false;await p.route(origin+path,r=>{failed=true;return r.fulfill({status:503,contentType:'application/json',body:'{"error":"Falha temporária simulada"}'});},{times:1});
   await p.evaluate(()=>window.sockets.at(-1).close());await expect(p.locator('#connection')).toHaveText('Reconectando…');await b.request.post(origin+'/api/channels/geral/messages',{headers,data:{content:text}});
   await expect(p.locator('#connection')).toHaveText('● Conectado',{timeout:15000});await expect.poll(()=>failed).toBe(true);await expect(p.locator('.message-text',{hasText:text})).toHaveCount(1,{timeout:12000});
 }
 // Delay the real server's upgrade, rather than replacing the application's WebSocket.
 Server.prototype.emit=function(type,...args){if(type==='upgrade'&&holdUpgrade&&args[0].headers.host===new URL(origin).host){holdUpgrade=false;releaseUpgrade=()=>emit.call(this,type,...args);return true;}return emit.call(this,type,...args);};
 holdUpgrade=true;await p.evaluate(()=>{window.watchHandshake=true;window.sockets.at(-1).close();});await expect.poll(()=>!!releaseUpgrade,{timeout:10000}).toBe(true);
 expect(await p.evaluate(()=>window.historyBeforeWelcome),'histórico não deve ser solicitado antes do welcome da nova conexão').toBe(false);
 await b.request.post(origin+'/api/channels/geral/messages',{headers,data:{content:'durante handshake atrasado'}});releaseUpgrade();releaseUpgrade=null;
 await expect(p.locator('#connection')).toHaveText('● Conectado',{timeout:10000});await expect(p.locator('.message-text',{hasText:'durante handshake atrasado'})).toHaveCount(1);
 expect(await p.evaluate(()=>window.historyBeforeWelcome)).toBe(false);expect(await p.evaluate(()=>window.sockets.length)).toBe(4);expect(await p.evaluate(()=>window.sockets.filter(s=>s.readyState===WebSocket.OPEN).length)).toBe(1);
 console.log('PASS: falhas HTTP e handshake atrasado recuperam mensagens após welcome, sem socket duplicado.');
}finally{Server.prototype.emit=emit;releaseUpgrade?.();await browser?.close();await server.close();rmSync(dir,{recursive:true,force:true});}
