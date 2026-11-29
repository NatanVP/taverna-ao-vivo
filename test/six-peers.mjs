import { chromium, expect } from '@playwright/test';
import { createRoda } from '../server/index.js';
import { mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dataDir=mkdtempSync(join(tmpdir(),'roda-six-'));const server=await createRoda({dataDir});const origin=await server.listen(0);
const browser=await chromium.launch({headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--auto-select-desktop-capture-source=Entire screen','--enable-usermedia-screen-capturing']});
const contexts=[],pages=[];const headers={Origin:origin,'X-Roda-Request':'1'};
try{
  for(let i=0;i<7;i++){
    const context=await browser.newContext({permissions:['microphone','camera']});contexts.push(context);
    await context.addInitScript(()=>{const O=window.RTCPeerConnection;window.__pcs=[];window.RTCPeerConnection=class extends O{constructor(...args){super(...args);window.__pcs.push(this);}};localStorage.setItem('roda-media',JSON.stringify({height:'720',fps:'30'}));});
    const invite=i===0?readFileSync(join(dataDir,'primeiro-convite.txt'),'utf8').trim():(await(await contexts[0].request.post(origin+'/api/invites',{headers,data:{}})).json()).invite;
    const r=await context.request.post(origin+'/api/register',{headers,data:{username:'teste_'+i,name:'Pessoa '+i,password:'Senha longa para este teste!',invite}});expect(r.status()).toBe(201);
    const page=await context.newPage();pages.push(page);await page.goto(origin);await expect(page.locator('#connection')).toHaveText('● Conectado');await page.locator('#voices button').first().click();
    if(i<6)await expect(page.locator('#call-controls')).toBeVisible();
  }
  for(const page of pages.slice(0,6))await expect.poll(()=>page.evaluate(()=>window.__pcs.filter(p=>p.connectionState==='connected').length),{timeout:20000}).toBe(5);
  await pages[6].locator('#join-call').click();await expect(pages[6].locator('#toast')).toContainText('A sala está cheia');await expect(pages[6].locator('#call-controls')).toBeHidden();
  await pages[0].locator('#screen-toggle').click();await expect(pages[0].locator('#screen-toggle')).toHaveAttribute('aria-label','Parar compartilhamento');
  // Screen shares go only to those who click Assistir: all five ask for it.
  for(const page of pages.slice(1,6))await page.locator('.video-tile.live-waiting').getByRole('button',{name:'Assistir'}).click();
  for(const page of pages.slice(1,6))await expect.poll(()=>page.evaluate(async()=>{for(const pc of window.__pcs)for(const s of(await pc.getStats()).values())if(s.type==='inbound-rtp'&&s.kind==='video'&&s.framesDecoded>0)return true;return false;}),{timeout:20000}).toBe(true);
  const report={participants:6,connectedPeerConnections:30,screenReceivers:5,seventhParticipantRejected:true,environment:'Um Chromium, sete contextos isolados, rede local, dispositivos sintéticos. Não mede desempenho de seis PCs/redes reais.'};
  writeFileSync('artifacts/six-peers-report.json',JSON.stringify(report,null,2));console.log(report);
}catch(error){for(let i=0;i<pages.length;i++)console.log('DIAGNOSTIC',i,await pages[i].evaluate(()=>({toast:document.querySelector('#toast').textContent,connection:document.querySelector('#connection').textContent,pcs:window.__pcs.map(p=>({state:p.connectionState,ice:p.iceConnectionState,signaling:p.signalingState,local:p.localDescription?.type,remote:p.remoteDescription?.type}))})));throw error;}
finally{await browser.close();await server.close();rmSync(dataDir,{recursive:true,force:true});}
