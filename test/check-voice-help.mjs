// Ajuda de voz em Configurações: seção recolhível, perfis com e sem fone e o ajuste automático pelo evento
// simulado da ponte Android (nada muda sem a ponte, com a opção desligada ou com evento malformado).
import { chromium, devices, expect } from '@playwright/test';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const shots = 'artifacts/voz-ajuda-fone'; mkdirSync(shots, { recursive: true });
const dataDir = mkdtempSync(join(tmpdir(), 'tav-voz-ajuda-')), server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0);
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const headers = { Origin: origin, 'X-Roda-Request': '1' }, password = ['senha', 'somente', 'de', 'teste'].join('-'), errors = [];
async function enter(username, options, android) {
  const context = await browser.newContext({ permissions: ['microphone'], reducedMotion: 'reduce', ...options });
  await context.request.post(origin + '/api/register', { headers, data: { username, name: username, password } });
  const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
  if (android) await page.addInitScript(() => { window.nativeMessages = []; window.rodaCall = { postMessage: m => nativeMessages.push(JSON.parse(m)) }; });
  await page.goto(origin); await expect(page.locator('#connection')).toHaveText('● Conectado');
  await page.evaluate(async () => { const { Call } = await import('/call.js'), render = Call.prototype.render; Call.prototype.render = function (...args) { window.lastCall = this; return render.apply(this, args); }; const configure = Call.prototype.configure; Call.prototype.configure = function (...args) { window.lastCall = this; return configure.apply(this, args); }; });
  return page;
}
const saved = (page, ...keys) => page.evaluate(keys => { const s = JSON.parse(localStorage.getItem('roda-media') || '{}'); return keys.map(k => s[k]); }, keys);
const plug = (page, detail) => page.evaluate(detail => window.dispatchEvent(new CustomEvent('roda-native-audio-devices', { detail })), detail);
const wired = { headset: true, kind: 'wired' }, none = { headset: false, kind: 'none' };
const open = async page => { await page.locator('#settings-button').click(); await expect(page.locator('#voice-help')).toBeVisible(); };
const button = (page, name) => page.getByRole('button', { name, exact: true });
try {
  // PC and browser.
  const pc = await enter('computador', { viewport: { width: 1280, height: 800 } });
  await open(pc);
  const help = pc.locator('#voice-help details');
  await expect(help.locator('summary')).toHaveText('Problemas com a voz? Teste estas configurações');
  expect(await help.evaluate(d => d.open)).toBe(false); await help.locator('summary').click();
  for (const symptom of ['Chiado ou estalo', 'Voz robótica ou picotando', 'Eco ou microfonia', 'Volume que sobe e desce', 'Travando']) await expect(help.getByRole('heading', { name: symptom, exact: true })).toBeVisible();
  // Every option of the tab has its sentence.
  const labels = await pc.locator('#modal-content label:has([name])').evaluateAll(nodes => nodes.map(n => [...n.childNodes].filter(c => c.nodeType === 3).map(c => c.textContent).join('').trim()).filter(Boolean));
  expect(labels.length).toBeGreaterThan(10);
  const explained = await help.locator('dt').allTextContents();
  for (const label of labels) expect(explained, `sem explicação: ${label}`).toContain(label.replace(/\s*\(%\)|\s*\(dB\)/g, ''));
  await expect(pc.locator('#voice-help')).toContainText('Sem fone (alto-falante)'); await expect(pc.locator('#voice-help')).toContainText('Com fone');
  await expect(pc.getByLabel('Ajustar sozinho quando conectar ou tirar o fone')).toHaveCount(0);
  await expect(help).not.toContainText('Viva-voz');
  await help.scrollIntoViewIfNeeded(); await pc.screenshot({ path: `${shots}/ajuda-pc.png` });
  await button(pc, 'Aplicar recomendado para: Com fone').click();
  await expect.poll(() => saved(pc, 'echo', 'noiseEngine', 'mobileVoiceBoost')).toEqual([false, 'rnnoise', '100']);
  await expect(pc.locator('input[name=echo]')).not.toBeChecked(); await expect(pc.locator('select[name=noiseEngine]')).toHaveValue('rnnoise');
  await expect(pc.locator('#toast')).toContainText('Perfil “Com fone” aplicado.');
  await button(pc, 'Aplicar recomendado para: Sem fone').click();
  await expect.poll(() => saved(pc, 'echo', 'mobileVoiceBoost')).toEqual([true, '175']); await expect(pc.locator('input[name=echo]')).toBeChecked();
  await button(pc, 'Voltar ao padrão').click();
  await expect.poll(() => saved(pc, 'echo', 'noiseEngine', 'audioBitrate')).toEqual([true, 'standard', '128']); await expect(pc.locator('select[name=noiseEngine]')).toHaveValue('standard');
  // Buttons nested in a section look like the other buttons of Settings.
  for (const name of ['Voltar ao padrão', 'Aplicar recomendado para: Com fone', 'Enviar diagnóstico na conversa atual']) await expect(button(pc, name)).not.toHaveCSS('border-top-color', 'rgba(0, 0, 0, 0)');
  await button(pc, 'Voltar ao padrão').scrollIntoViewIfNeeded(); await pc.screenshot({ path: `${shots}/perfis-pc.png` });
  await pc.locator('#close-modal').click();
  const before = await pc.evaluate(() => localStorage.getItem('roda-media'));
  await plug(pc, wired); await plug(pc, none); await pc.waitForTimeout(600);
  expect(await pc.evaluate(() => [localStorage.getItem('roda-media'), localStorage.getItem('tav-headset')])).toEqual([before, null]);

  // Android app (simulated bridge).
  const phone = await enter('celular', devices['Pixel 7'], true);
  await open(phone);
  const auto = phone.getByLabel('Ajustar sozinho quando conectar ou tirar o fone');
  await expect(auto).toBeChecked();
  await expect(phone.locator('#voice-help details')).toContainText('Viva-voz');
  await auto.scrollIntoViewIfNeeded(); await phone.screenshot({ path: `${shots}/perfis-celular.png` });
  await phone.locator('#voice-help summary').click(); await phone.locator('#voice-help summary').scrollIntoViewIfNeeded(); await phone.screenshot({ path: `${shots}/ajuda-celular.png` });
  // First state without a headset changes nothing; a malformed event is ignored.
  await plug(phone, none); await plug(phone, { headset: true, kind: 'none' }); await phone.waitForTimeout(600);
  expect(await saved(phone, 'echo', 'speakerphone')).toEqual([undefined, undefined]);
  // Plugging in while the settings are open updates the controls too.
  await plug(phone, wired);
  await expect.poll(() => saved(phone, 'echo', 'speakerphone', 'noiseEngine')).toEqual([false, false, 'rnnoise']);
  await expect(phone.locator('input[name=echo]')).not.toBeChecked();
  await expect(phone.locator('#toast')).toContainText('Fone conectado:'); await expect(phone.locator('#toast')).toContainText('cancelamento de eco desligado');
  await plug(phone, none);
  await expect.poll(() => saved(phone, 'echo', 'speakerphone', 'mobileVoiceBoost')).toEqual([true, true, '175']);
  await expect(phone.locator('#toast')).toContainText('Sem fone:');
  await expect.poll(() => phone.evaluate(() => nativeMessages.at(-1).speakerphone)).toBe(true);
  // Switched off: the event only records the state.
  await auto.uncheck(); await expect.poll(() => saved(phone, 'autoHeadset')).toEqual([false]);
  await plug(phone, wired); await phone.waitForTimeout(600);
  expect(await saved(phone, 'echo', 'speakerphone')).toEqual([true, true]);
  await auto.check(); await plug(phone, none); await phone.locator('#close-modal').click();
  // In a call, what the person changes by hand stays, also after a dropped connection brings the call back.
  await phone.locator('#sidebar-toggle').click(); await phone.locator('#voices button').first().click(); await expect(phone.locator('#call-controls')).toBeVisible();
  await expect.poll(() => phone.evaluate(() => !!window.lastCall?.room)).toBe(true);
  await open(phone); await phone.locator('input[name=echo]').uncheck(); await expect.poll(() => saved(phone, 'echo')).toEqual([false]);
  await phone.locator('input[name=echo]').check(); await expect.poll(() => saved(phone, 'echo')).toEqual([true]); await phone.locator('#close-modal').click();
  await plug(phone, wired);
  await expect.poll(() => saved(phone, 'speakerphone', 'echo')).toEqual([false, true]);
  await plug(phone, none); await expect.poll(() => saved(phone, 'speakerphone')).toEqual([true]);
  await phone.evaluate(() => { lastCall.rejoining = true; lastCall.leave(true, { keepMic: true }); }); // the state a dropped connection leaves (here the server is told)
  await plug(phone, wired); await expect.poll(() => saved(phone, 'speakerphone')).toEqual([false]); expect(await saved(phone, 'echo')).toEqual([true]);
  await plug(phone, none); await expect.poll(() => saved(phone, 'speakerphone')).toEqual([true]);
  // A new call starts clean; the viva-voz button counts as a manual choice.
  await phone.locator('#join-call').click(); await expect.poll(() => phone.evaluate(() => !!lastCall.room)).toBe(true);
  await phone.locator('#leave-call').click(); await expect.poll(() => phone.evaluate(() => !lastCall.room)).toBe(true);
  await plug(phone, wired); await expect.poll(() => saved(phone, 'echo', 'speakerphone')).toEqual([false, false]);
  await phone.locator('#join-call').click(); await expect.poll(() => phone.evaluate(() => !!lastCall.room)).toBe(true);
  await phone.getByRole('button', { name: 'Viva-voz', exact: true }).click(); await expect.poll(() => saved(phone, 'speakerphone')).toEqual([true]);
  await plug(phone, none); await expect.poll(() => saved(phone, 'echo')).toEqual([true]);
  await plug(phone, wired); await expect.poll(() => saved(phone, 'echo')).toEqual([false]); expect(await saved(phone, 'speakerphone')).toEqual([true]);
  // A filter that was too heavy on this device stays avoided.
  await phone.evaluate(() => lastCall.configure({ noiseFallback: { blocked: ['rnnoise'] } }));
  await plug(phone, none); await expect.poll(() => saved(phone, 'echo')).toEqual([true]);
  await expect.poll(() => phone.evaluate(() => lastCall.mic?.rodaMicrophone.effectiveEngine)).toBe('standard');
  expect((await saved(phone, 'noiseFallback'))[0]).toEqual({ blocked: ['rnnoise'] });
  // A recorded call shows under its heading, smaller than the section titles.
  await open(phone); await expect(phone.locator('#call-diagnostics h4').first()).toHaveCSS('font-size', '13px');
  expect(errors).toEqual([]);
  console.log('PASS ajuda de voz: seção, explicações, perfis, volta ao padrão e ajuste automático só com a ponte Android, ligado, com escolhas manuais preservadas.');
} finally { await browser.close(); await server.close?.(); rmSync(dataDir, { recursive: true, force: true }); }
