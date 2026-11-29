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
    window.nativeMessages = [];window.nativeStreams=[];const gum=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async c=>{const stream=await gum(c);window.nativeStreams.push(stream);return stream;};
    window.rodaCall = { postMessage: value => window.nativeMessages.push(JSON.parse(value)) };
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  await expect(page.locator('#app')).toBeVisible();
  expect(await page.evaluate(() => nativeMessages.at(-1).active)).toBe(false);
  await page.locator('#voices button').first().click();
  await expect(page.locator('#call-controls')).toBeVisible();
  await expect.poll(() => page.evaluate(() => nativeMessages.at(-1))).toMatchObject({ active: true, microphone: true, camera: false });
  await page.getByRole('button', {name:'Viva-voz',exact:true}).click();
  await expect.poll(() => page.evaluate(() => nativeMessages.at(-1).speakerphone)).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event('roda-native-audio-route')));
  await expect(page.locator('#call-controls')).toBeVisible();
  await page.getByRole('button', {name:'Viva-voz',exact:true}).click();
  await expect.poll(() => page.evaluate(() => nativeMessages.at(-1).speakerphone)).toBe(false);
  await page.locator('#mic-toggle').click();
  for(const engine of ['rnnoise','deepfilter','standard']) {
    await page.locator('#settings-button').click();
    await page.locator('select[name=noiseEngine]').selectOption(engine);
    await page.locator('input[name=compressor]').setChecked(engine!=='standard');
    await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('roda-media')).noiseEngine),{timeout:60000}).toBe(engine);
    await page.locator('#close-modal').click();
    await expect(page.locator('#mic-toggle')).toHaveAttribute('aria-pressed','false',{timeout:60000});
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('roda-media')).compressor)).toBe(engine!=='standard');
    await expect(page.locator('#call-controls')).toBeVisible();
  }
  await page.route('**/vendor/denoise/deepfilter/assets/deepfilternet/df_bg.wasm',route=>route.abort());
  // A fresh module instance is needed to exercise a download failure instead of its cache.
  await page.reload();
  await page.locator('#voices button').first().click();
  await expect(page.locator('#call-controls')).toBeVisible();
  await page.locator('#settings-button').click();
  await page.locator('select[name=noiseEngine]').selectOption('deepfilter');
  await expect(page.locator('#toast')).toHaveText('Não foi possível carregar DeepFilterNet; usando RNNoise por enquanto.',{timeout:60000});
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('roda-media')).noiseFallback?.blocked||[])).toEqual([]);
  await expect(page.locator('#modal')).toBeVisible();
  await expect(page.locator('#mic-toggle')).toHaveAttribute('aria-pressed','true');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('roda-media')).noiseEngine)).toBe('deepfilter');
  await expect(page.locator('select[name=noiseEngine]')).toHaveValue('deepfilter');await expect(page.locator('#noise-effective')).toContainText('RNNoise',{timeout:60000});
  await page.locator('#close-modal').click();
  const liveTracks=()=>page.evaluate(()=>nativeStreams.flatMap(s=>s.getAudioTracks()).filter(t=>t.readyState==='live').map(t=>t.id));
  const beforeTracks=await liveTracks();expect(beforeTracks.length).toBeGreaterThan(0);
  await page.locator('#mic-toggle').click(); // Mute changes the contract, not capture lifetime.
  await expect.poll(()=>page.evaluate(()=>nativeMessages.at(-1))).toMatchObject({active:true,microphone:true,muted:true,deafened:false});
  expect(await liveTracks()).toEqual(beforeTracks);
  const before=await page.evaluate(()=>nativeMessages.length);
  // Selecting the same room calls updateCall → bridge.update with the same payload.
  await page.locator('#voices button').first().click();
  expect(await page.evaluate(()=>nativeMessages.length)).toBe(before);
  await page.locator('#deafen-toggle').click();
  await expect.poll(()=>page.evaluate(()=>nativeMessages.at(-1))).toMatchObject({active:true,microphone:true,muted:true,deafened:true});
  await page.locator('#deafen-toggle').click();
  await expect.poll(()=>page.evaluate(()=>nativeMessages.at(-1))).toMatchObject({active:true,microphone:true,muted:true,deafened:false});
  expect(await liveTracks()).toEqual(beforeTracks);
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
  expect(errors).toEqual([]);
  const report = { checks: ['joining/active microphone state', 'mute/deafen publish state, preserve capture lifetime and deduplicate unchanged state', 'camera service type update', 'front/back switch and failed switch recovery', 'live RNNoise/DeepFilterNet switch preserves mute; failed download uses RNNoise for now (not remembered) without dropping the call', 'navigation keeps active call', 'native service error feedback', 'notification hangup releases the call'], errors, androidDeviceTested: false };
  writeFileSync('artifacts/android-call-bridge-report.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true });
}
