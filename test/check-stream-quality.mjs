// Part 5 (N6): a screen share only reaches people who click "Assistir",
// and everyone can see who is watching.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const dataDir = mkdtempSync(join(tmpdir(), 'roda-watch-'));
const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen'] });
try {
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const pages = [], errors = [];
  for (const [username, name] of [['ana', 'Ana'], ['bia', 'Bia'], ['caio', 'Caio'], ['davi','Davi'], ['eva','Eva'], ['fefa','Fefa']]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone', 'camera'] });
    await ctx.request.post(origin + '/api/register', { headers, data: { username, name, password: 'senha-forte-123' } });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(`${name}: ${e.message}`)); pages.push(p);
    await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado');
    await p.evaluate(async () => { const { Call } = await import('/call.js'); const render = Call.prototype.render; Call.prototype.render = function (...args) { window.lastCall = this; return render.apply(this, args); }; });
  }
  const [a, b, c] = pages;
  for (const p of [a, b]) { await p.locator('#voices button').first().click(); await expect(p.locator('#call-controls')).toBeVisible(); }
  // People A sends the screen to, and screen streams B receives.
  const sentScreens = () => a.evaluate(() => { const own = window.lastCall.screen?.getTracks() || []; return [...window.lastCall.peers.values()].filter(p => p.pc.getSenders().some(s => own.includes(s.track))).length; });
  const liveTile = p => p.locator('.video-tile.live-waiting');
  const screenVideo = p => p.locator('.video-tile[data-media="screen"]:not(.live-waiting) video');

  for(const p of pages.slice(2)){await p.locator('#voices button').first().click();await expect(p.locator('#call-controls')).toBeVisible();}
  await expect.poll(()=>a.evaluate(()=>[...window.lastCall.peers.values()].filter(p=>p.pc.connectionState==='connected').length),{timeout:20000}).toBe(5);
  await a.locator('#screen-toggle').click();
  for(const p of [b,c])await liveTile(p).getByRole('button',{name:'Assistir'}).click();
  for(const p of [b,c])await expect.poll(()=>screenVideo(p).first().evaluate(v=>v.videoWidth).catch(()=>0),{timeout:20000}).toBeGreaterThan(0);
  await b.getByRole('combobox',{name:'Qualidade da transmissão'}).selectOption('economic');
  const limits=()=>a.evaluate(()=>[...window.lastCall.peers.values()].map(p=>({user:window.lastCall.user(p.userId).name,quality:p.watchQuality,encodings:p.pc.getSenders().filter(s=>s.track?.kind==='video'&&window.lastCall.screen.getTracks().includes(s.track)).map(s=>s.getParameters().encodings[0])})));
  const check=async()=>{
    await expect.poll(async()=> (await limits()).find(p=>p.user==='Bia')?.encodings[0]?.maxFramerate).toBe(15);
    const rows=await limits();expect(rows.find(p=>p.user==='Bia').encodings[0].maxBitrate).toBe(2000000);expect(rows.find(p=>p.user==='Caio').encodings[0].maxFramerate).toBe(60);
  };
  await check();await a.evaluate(()=>window.lastCall.changeScreen());await check();
  const streamId=await a.evaluate(()=>lastCall.screen.id);await expect.poll(()=>screenVideo(b).first().evaluate(v=>v.srcObject?.id).catch(()=>null),{timeout:20000}).toBe(streamId);
  await screenVideo(b).first().evaluate(v=>new Promise(resolve=>v.requestVideoFrameCallback(()=>resolve())));
  await b.screenshot({path:'artifacts/recursos-chamada/qualidade-desktop.png'});
  await b.setViewportSize({width:390,height:844});await expect(b.locator('#sidebar-toggle')).toHaveAttribute('aria-expanded','false');await expect.poll(()=>b.locator('#conversations-sidebar').evaluate(n=>n.getBoundingClientRect().right)).toBeLessThanOrEqual(0);await expect(b.getByRole('combobox',{name:'Qualidade da transmissão'})).toBeVisible();await b.screenshot({path:'artifacts/recursos-chamada/qualidade-390.png'});
  await b.getByRole('combobox',{name:'Qualidade da transmissão'}).selectOption('standard');
  await expect.poll(async()=> (await limits()).find(p=>p.user==='Bia')?.encodings[0]?.maxFramerate).toBe(60);
  expect(errors).toEqual([]);console.log('PASS qualidade: dois espectadores, Econômico 2 Mbps/15 FPS isolado, Padrão, troca de fonte, desktop e 390×844.');
} finally {await browser.close();await server.close();rmSync(dataDir,{recursive:true,force:true});}
