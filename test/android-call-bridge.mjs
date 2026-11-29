// Exercises web/native message contract with real WebRTC, without pretending to
// simulate Android's foreground-service or background-capture policy.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const dataDir = mkdtempSync(join(tmpdir(), 'roda-android-call-'));
const server = await createRoda({ dataDir }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const errors = [];
try {
  const context = await browser.newContext({ permissions: ['microphone', 'camera'] });
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const registration = await context.request.post(origin + '/api/register', { headers, data: {
    username: 'native_test', name: 'Native test', password: 'testing123',
    invite: readFileSync(join(dataDir, 'primeiro-convite.txt'), 'utf8').trim(),
  } });
  expect(registration.status()).toBe(201);
  await context.addInitScript(() => {
    window.nativeMessages = [];
    window.rodaCall = { postMessage: value => window.nativeMessages.push(JSON.parse(value)) };
    const W = window.WebSocket; window.sockets = []; window.WebSocket = class extends W { constructor(...a) { super(...a); window.sockets.push(this); } };
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  await expect(page.locator('#app')).toBeVisible();
  expect(await page.evaluate(() => nativeMessages.at(-1).active)).toBe(false);
  await page.locator('#voices button').first().click();
  await expect(page.locator('#call-controls')).toBeVisible();
  await expect.poll(() => page.evaluate(() => nativeMessages.at(-1))).toMatchObject({ active: true, microphone: true, camera: false, muted: false, deafened: false });
  const speaker=page.getByRole('button', {name:'Viva-voz',exact:true});
  // Drawn icon like the other controls, not an emoji.
  await expect(speaker.locator('svg')).toHaveCount(1);expect((await speaker.textContent()).trim()).toBe('');
  await expect(speaker).toHaveAttribute('aria-pressed','false');await expect(speaker).not.toHaveClass(/enabled/);
  await speaker.click();
  await expect.poll(() => page.evaluate(() => nativeMessages.at(-1).speakerphone)).toBe(true);
  await expect(speaker).toHaveAttribute('aria-pressed','true');await expect(speaker).toHaveClass(/enabled/);
  await page.evaluate(() => window.dispatchEvent(new Event('roda-native-audio-route')));
  await expect(page.locator('#call-controls')).toBeVisible();
  await page.getByRole('button', {name:'Viva-voz',exact:true}).click();
  await expect.poll(() => page.evaluate(() => nativeMessages.at(-1).speakerphone)).toBe(false);
  const before = await page.evaluate(() => nativeMessages.length);
  await page.locator('#mic-toggle').click(); // Muted tracks still need capture lifetime.
  await expect.poll(() => page.evaluate(() => nativeMessages.at(-1))).toMatchObject({ microphone: true, muted: true, deafened: false });
  expect(await page.evaluate(() => nativeMessages.length)).toBe(before+1);
  await page.evaluate(() => window.dispatchEvent(new Event('roda-native-mute')));
  await expect(page.locator('#mic-toggle')).toHaveAttribute('aria-label','Silenciar microfone');
  await expect.poll(() => page.evaluate(() => nativeMessages.at(-1))).toMatchObject({ muted: false, deafened: false });
  await page.evaluate(() => window.dispatchEvent(new Event('roda-native-deafen')));
  await expect(page.locator('#deafen-toggle')).toHaveAttribute('aria-label','Ativar áudio');
  await expect.poll(() => page.evaluate(() => nativeMessages.at(-1))).toMatchObject({ microphone: true, muted: true, deafened: true });
  // Native mute follows the button's rule: it cannot enable the mic while deafened.
  const deafenedMessages=await page.evaluate(() => nativeMessages.length);
  await page.evaluate(() => window.dispatchEvent(new Event('roda-native-mute')));
  await expect(page.locator('#mic-toggle')).toHaveAttribute('aria-label','Ativar microfone');
  expect(await page.evaluate(() => nativeMessages.length)).toBe(deafenedMessages);
  await page.evaluate(() => window.dispatchEvent(new Event('roda-native-deafen')));
  await expect.poll(() => page.evaluate(() => nativeMessages.at(-1))).toMatchObject({ muted: false, deafened: false });
  await page.locator('#deafen-toggle').click();
  await expect.poll(() => page.evaluate(() => nativeMessages.at(-1))).toMatchObject({ muted: true, deafened: true });
  await page.locator('#deafen-toggle').click();
  await expect.poll(() => page.evaluate(() => nativeMessages.at(-1))).toMatchObject({ muted: false, deafened: false });
  await page.evaluate(()=>{
    const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.cameraRequests=[];
    navigator.mediaDevices.getUserMedia=async constraints=>{
      if(!constraints.video)return original(constraints);
      const requested=constraints.video.facingMode;
      const facing=requested?.exact||requested?.ideal||'user';window.cameraRequests.push(facing);
      if(window.failNextCamera){window.failNextCamera=false;throw new DOMException('Câmera indisponível','NotReadableError');}
      const stream=await original({...constraints,video:{...constraints.video,facingMode:undefined}});
      for(const track of stream.getVideoTracks()){const settings=track.getSettings.bind(track);track.getSettings=()=>({...settings(),facingMode:facing});}
      return stream;
    };
  });
  await page.locator('#camera-toggle').click();
  await expect.poll(() => page.evaluate(() => nativeMessages.at(-1).camera)).toBe(true);
  const flip=page.getByRole('button',{name:'Trocar câmera frontal/traseira',exact:true});
  await expect(flip).toBeVisible();await flip.click();
  await expect.poll(()=>page.evaluate(()=>cameraRequests.at(-1))).toBe('environment');
  await expect(page.locator('#videos video')).toHaveCount(1);
  await flip.click();
  await expect.poll(()=>page.evaluate(()=>cameraRequests.at(-1))).toBe('user');
  await expect(page.locator('#videos video')).toHaveCount(1);

  await page.evaluate(()=>{window.failNextCamera=true;});
  await flip.click();
  await expect(page.locator('#toast')).toContainText('Não foi possível trocar a câmera');
  await expect(page.locator('#videos video')).toHaveCount(1);
  expect(await page.evaluate(()=>cameraRequests.at(-1))).toBe('user');
  // The own camera tile carries a labelled flip button that says which camera comes next.
  const tileFlip=page.locator('.video-tile[data-key="local-camera"]').getByRole('button',{name:'Trocar para a câmera traseira',exact:true});
  await expect(tileFlip).toBeVisible();await tileFlip.click();
  await expect.poll(()=>page.evaluate(()=>cameraRequests.at(-1))).toBe('environment');
  await expect(page.locator('.video-tile[data-key="local-camera"]').getByRole('button',{name:'Trocar para a câmera frontal',exact:true})).toBeVisible();
  await page.locator('#channels button').first().click();
  expect(await page.evaluate(() => nativeMessages.at(-1).active)).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('roda-native-call-error', { detail: 'Falha simulada do serviço' })));
  await expect(page.locator('#toast')).toHaveText('Falha simulada do serviço');
  await page.evaluate(() => window.dispatchEvent(new Event('roda-native-hangup')));
  await expect(page.locator('#active-call')).not.toBeVisible();
  await expect.poll(() => page.evaluate(() => nativeMessages.at(-1))).toMatchObject({ active: false, microphone: false, camera: false });
  await page.locator('#voices button').first().click();
  await expect(page.locator('#call-controls')).toBeVisible();
  await expect.poll(() => page.evaluate(() => nativeMessages.at(-1).active)).toBe(true);
  // A dropped socket must not stop the native service while the call waits to rejoin (Android blocks restarting it from the background).
  const sent = await page.evaluate(() => { const n = nativeMessages.length; window.sockets.at(-1).close(); return n; });
  await expect(page.locator('#connection')).toHaveText('Reconectando…');
  await expect(page.locator('#connection')).toHaveText('● Conectado', { timeout: 15000 });
  await expect(page.locator('#call-controls')).toBeVisible({ timeout: 15000 });
  await expect.poll(() => page.evaluate(() => nativeMessages.at(-1)), { timeout: 15000 }).toMatchObject({ active: true, microphone: true });
  expect(await page.evaluate(n => nativeMessages.slice(n).filter(m => !m.active || !m.microphone).length, sent)).toBe(0);
  // Hanging up from the notification while waiting cancels the rejoin.
  await page.evaluate(() => window.sockets.at(-1).close());
  await expect(page.locator('#connection')).toHaveText('Reconectando…');
  await page.evaluate(() => window.dispatchEvent(new Event('roda-native-hangup')));
  await expect(page.locator('#connection')).toHaveText('● Conectado', { timeout: 15000 });
  await page.waitForTimeout(1500);
  await expect(page.locator('#active-call')).not.toBeVisible();
  expect(await page.evaluate(() => nativeMessages.at(-1).active)).toBe(false);
  expect(errors).toEqual([]);
  const report = { checks: ['joining/active microphone state', 'mute/deafen buttons and native actions publish state without changing capture lifetime', 'native mute cannot enable a deafened microphone', 'camera service type update', 'front/back switch and failed switch recovery', 'navigation keeps active call', 'socket drop keeps the native service while rejoining', 'native hangup cancels the rejoin', 'native service error feedback', 'notification hangup releases the call'], errors, androidDeviceTested: false };
  writeFileSync('artifacts/android-call-bridge-report.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true });
}
