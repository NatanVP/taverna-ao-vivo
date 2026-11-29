import { chromium, expect } from '@playwright/test';
import { mkdtempSync,readFileSync,rmSync,mkdirSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';
const dataDir=mkdtempSync(join(tmpdir(),'roda-browser-'));
const server=await createRoda({dataDir});const origin=await server.listen(0);
mkdirSync('artifacts',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--auto-select-desktop-capture-source=Entire screen','--enable-usermedia-screen-capturing']});
const errors=[];const report={origin,checks:[],media:[]};
try{
  const ca=await browser.newContext({viewport:{width:1440,height:900},permissions:['microphone','camera']});
  const cb=await browser.newContext({viewport:{width:1360,height:850},permissions:['microphone','camera']});
  for(const context of [ca,cb])await context.addInitScript(()=>{const Original=window.RTCPeerConnection;window.__pcs=[];window.RTCPeerConnection=class extends Original{constructor(...args){super(...args);window.__pcs.push(this);}};});
  const a=await ca.newPage(),b=await cb.newPage();
  for(const page of [a,b]){page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')console.log('BROWSER',m.text());});}
  async function register(page,username,name,invite){await page.goto(origin);if(!await page.locator('[name="invite"]').isVisible())await page.locator('#auth-toggle').click();await page.locator('[name="username"]').fill(username);await page.locator('[name="name"]').fill(name);await page.locator('[name="password"]').fill('Senha de teste muito longa!');await page.locator('[name="invite"]').fill(invite);await page.locator('#auth-submit').click();await expect(page.locator('#app')).toBeVisible();await expect(page.locator('#connection')).toHaveText('● Conectado');}
  const first=readFileSync(join(dataDir,'primeiro-convite.txt'),'utf8').trim();
  await a.goto(origin);await a.screenshot({path:'artifacts/01-cadastro.png'});
  await register(a,'natan_teste','Natan · teste',first);
  await a.locator('#invite').click();const invite=await a.locator('.invite-code').innerText();await a.locator('#close-modal').click();
  await register(b,'bia_teste','Bia · teste',invite);
  report.checks.push('Cadastro real por convite em dois contextos isolados');
  await a.locator('#message-input').fill('Oi! Vamos testar a nossa roda? 🌿');await a.locator('#message-input').press('Enter');
  await expect(b.locator('#messages')).toContainText('Vamos testar a nossa roda');
  await b.locator('#message-input').fill('Bora! Recebi sua mensagem em tempo real.');await b.locator('#message-input').press('Enter');await expect(a.locator('#messages')).toContainText('Recebi sua mensagem');
  await a.locator('#message-input').fill('<img src=x onerror="window.hacked=true">');await a.locator('#message-input').press('Enter');await expect(b.locator('#messages')).toContainText('<img');expect(await b.locator('#messages img').count()).toBe(0);expect(await b.evaluate(()=>window.hacked)).toBeUndefined();
  report.checks.push('Chat em tempo real e conteúdo HTML tratado como texto');
  await a.locator('#file-input').setInputFiles({name:'teste.txt',mimeType:'text/plain',buffer:Buffer.from('Anexo privado de teste')});await expect(a.locator('#attachment-preview')).toBeVisible();await a.locator('#message-input').press('Enter');await expect(b.locator('.file-link')).toContainText('teste.txt');
  report.checks.push('Upload e entrega de anexo');
  await a.screenshot({path:'artifacts/02-chat.png'});
  await a.locator('#voices button').first().click();await b.locator('#voices button').first().click();
  await expect(a.locator('#call-controls')).toBeVisible();
  await expect(b.locator('#call-controls')).toBeVisible();
  for(const page of [a,b])await expect.poll(()=>page.evaluate(()=>window.__pcs.some(p=>p.connectionState==='connected')),{timeout:15000}).toBe(true);
  await Promise.all([a.locator('#camera-toggle').click(),b.locator('#camera-toggle').click()]);
  for(const page of [a,b])await expect.poll(()=>page.evaluate(async()=>{for(const pc of window.__pcs){for(const s of (await pc.getStats()).values())if(s.type==='inbound-rtp'&&s.kind==='video'&&s.framesDecoded>0)return true;}return false;}),{timeout:20000}).toBe(true);
  report.checks.push('WebRTC P2P conectado; câmeras simultâneas; RTP de vídeo decodificado nos dois lados');
  for(const page of [a,b]){const stats=await page.evaluate(async()=>{const result=[];for(const pc of window.__pcs)for(const s of(await pc.getStats()).values())if(s.type==='inbound-rtp')result.push({kind:s.kind,bytesReceived:s.bytesReceived,framesDecoded:s.framesDecoded,totalSamplesReceived:s.totalSamplesReceived});return result;});report.media.push(stats);expect(stats.some(s=>s.kind==='audio'&&s.bytesReceived>0)).toBe(true);}
  report.checks.push('RTP de áudio recebido nos dois lados (dispositivos sintéticos)');
  await a.locator('#mic-toggle').click();await expect(a.locator('#mic-toggle')).toHaveAttribute('aria-pressed','false');await a.locator('#mic-toggle').click();
  await a.locator('#screen-toggle').click();await expect(a.locator('#screen-toggle')).toHaveAttribute('aria-label','Parar compartilhamento',{timeout:15000});
  await expect.poll(()=>b.locator('.tile-caption').filter({hasText:'· tela'}).count(),{timeout:15000}).toBe(1);
  await b.locator('.video-tile.live-waiting').getByRole('button',{name:'Assistir'}).click();
  await expect.poll(()=>b.evaluate(async()=>{for(const pc of window.__pcs){let n=0;for(const s of (await pc.getStats()).values())if(s.type==='inbound-rtp'&&s.kind==='video'&&s.framesDecoded>0)n++;if(n>=2)return true;}return false;}),{timeout:20000}).toBe(true);
  report.checks.push('Captura de tela sintética via getDisplayMedia transmitida junto da câmera');
  await a.screenshot({path:'artifacts/03-chamada.png'});
  await a.locator('#screen-toggle').click();await expect(b.locator('.tile-caption').filter({hasText:'· tela'})).toHaveCount(0);
  await a.locator('#camera-toggle').click();await a.locator('#camera-toggle').click();
  await a.locator('#channels button').first().click();await expect(a.locator('#active-call')).toBeVisible();await a.locator('#return-call').click();await expect(a.locator('#call-controls')).toBeVisible();
  await a.locator('#leave-call').click();await expect(a.locator('#call-controls')).toBeHidden();
  expect(await a.evaluate(()=>window.__pcs.every(p=>p.connectionState==='closed'))).toBe(true);
  report.checks.push('Parar tela, alternar câmera, navegar mantendo chamada e encerrar conexão');
  const mobile=await browser.newContext({viewport:{width:390,height:844},storageState:await ca.storageState()});const phone=await mobile.newPage();await phone.goto(origin);await expect(phone.locator('#app')).toBeVisible();await phone.screenshot({path:'artifacts/04-mobile.png'});expect(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  report.checks.push('Layout de 390 px sem transbordamento horizontal (não é teste de dispositivo móvel físico)');
  expect(errors).toEqual([]);writeFileSync('artifacts/browser-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{await browser.close();await server.close();rmSync(dataDir,{recursive:true,force:true});}
