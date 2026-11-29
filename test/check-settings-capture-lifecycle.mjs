// B1: double activation must not leave capture alive after closing settings.
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';import { join } from 'node:path';
import { createRoda } from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'roda-preview-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);
let browser;
try {
  browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  const context=await browser.newContext({permissions:['microphone','camera']});
  await context.request.post(origin+'/api/register',{headers:{Origin:origin,'X-Roda-Request':'1'},data:{username:'ana',name:'Ana',password:'senha-longa-teste'}});
  const page=await context.newPage();
  await page.addInitScript(()=>{window.raws=[];window.captureGate=Promise.resolve();const gum=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async c=>{const s=await gum(c);window.raws.push(s);await window.captureGate;return s;};});
  await page.goto(origin);await expect(page.locator('#connection')).toHaveText('● Conectado');
  const failures=[];
  for(const [name,button] of [['Voz e vídeo','Testar microfone'],['Câmera','Prévia da câmera']]){
    for(const early of [false,true]){
      await page.evaluate(()=>{window.raws=[];window.captureGate=new Promise(r=>window.releaseCapture=r);});
      await page.locator('#settings-button').click();await page.locator('.settings-nav').getByRole('button',{name,exact:true}).click();
      const target=page.getByRole('button',{name:button,exact:true});await expect(target).toBeVisible();
      await target.evaluate(b=>{window.tasks=[b.onclick(new Event('click')),b.onclick(new Event('click'))];});
      // Both calls have crossed the acquisition boundary before releasing them.
      await page.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
      await expect.poll(()=>page.evaluate(()=>window.raws.length)).toBeGreaterThan(0);
      if(early)await page.locator('#close-modal').click();
      await page.evaluate(async()=>{window.releaseCapture();await Promise.all(window.tasks);});
      if(!early)await page.locator('#close-modal').click();
      try{await expect.poll(()=>page.evaluate(()=>window.raws.every(s=>s.getTracks().every(t=>t.readyState==='ended'))),{timeout:1500}).toBe(true);}catch{failures.push(`${name}, fechamento ${early?'durante':'após'} captura: track ativo`);}
      await page.evaluate(()=>window.raws.forEach(s=>s.getTracks().forEach(t=>t.stop())));
    }
  }
  // #modal-content is reused: a page whose enumeration finishes late must not render.
  for(const [from,to,oldButton,newButton] of [['Voz e vídeo','Câmera','Testar microfone','Prévia da câmera'],['Câmera','Voz e vídeo','Prévia da câmera','Testar microfone']]){
    await page.locator('#settings-button').click();await expect(page.getByRole('button',{name:'Testar microfone',exact:true})).toBeVisible();
    await page.evaluate(()=>{const enumerate=navigator.mediaDevices.enumerateDevices.bind(navigator.mediaDevices);window.restoreEnum=()=>navigator.mediaDevices.enumerateDevices=enumerate;window.holdEnum=true;navigator.mediaDevices.enumerateDevices=async()=>{const result=await enumerate();if(window.holdEnum){window.holdEnum=false;await new Promise(r=>window.releaseEnum=r);}return result;};});
    await page.locator('.settings-nav').getByRole('button',{name:from,exact:true}).evaluate(b=>{window.enumTask=b.onclick(new Event('click'));});
    await expect.poll(()=>page.evaluate(()=>!!window.releaseEnum)).toBe(true);
    await page.locator('.settings-nav').getByRole('button',{name:to,exact:true}).click();await expect(page.getByRole('button',{name:newButton,exact:true})).toBeVisible();
    await page.evaluate(async()=>{window.releaseEnum();await window.enumTask;window.restoreEnum();delete window.releaseEnum;});
    if(await page.getByRole('button',{name:oldButton,exact:true}).count())failures.push(`${from}: enumeração antiga montou controles após trocar página`);
    await page.locator('#close-modal').click();
  }
  // Failure during microphone initialization must release its already acquired raw track.
  await page.reload();await page.evaluate(()=>{AudioWorklet.prototype.addModule=async()=>{throw new Error('Falha de inicialização simulada');};});await expect(page.locator('#connection')).toHaveText('● Conectado');
  await page.locator('#settings-button').click();await page.getByRole('button',{name:'Testar microfone',exact:true}).click();
  await expect(page.locator('#toast')).toBeVisible();
  try{await expect.poll(()=>page.evaluate(()=>window.raws.every(s=>s.getTracks().every(t=>t.readyState==='ended'))),{timeout:1500}).toBe(true);}catch{failures.push('Falha no worklet mantém microfone ativo');}
  assert.deepEqual(failures,[]);console.log('PASS: prévias de microfone/câmera serializadas; fechar/cancelar/falhar libera todas as capturas.');
} finally {await browser?.close();await server.close();rmSync(dir,{recursive:true,force:true});}
