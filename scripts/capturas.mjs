// Captures the main screens in a throwaway server for visual review: node scripts/capturas.mjs <pasta-de-saída>
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';
const out = process.argv[2];
const dataDir = mkdtempSync(join(tmpdir(), 'roda-shots-'));
const server = await createRoda({ dataDir }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen'] });
try {
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const a = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone', 'camera'] });
  const b = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone', 'camera'] });
  const pa0 = await a.newPage(); await pa0.goto(origin); await pa0.screenshot({ path: out + '/01-login.png' }); await pa0.close();
  await a.request.post(origin + '/api/register', { headers, data: { username: 'natan', name: 'Natan', password: 'senha-longa-teste', invite: readFileSync(join(dataDir, 'primeiro-convite.txt'), 'utf8').trim() } });
  const inv = (await (await a.request.post(origin + '/api/invites', { headers, data: {} })).json()).invite;
  const bia = await (await b.request.post(origin + '/api/register', { headers, data: { username: 'bia', name: 'Bia', password: 'senha-longa-teste', invite: inv } })).json();
  await b.request.patch(origin + '/api/profile', { headers, data: { name: 'Bia', bio: 'Toco alaúde na taverna e erro todas as rolagens de furtividade.', avatar: '🎻', status: 'busy', title: 'Barda de nível 7', bannerColor: '#5b3a6e' } });
  await a.request.post(origin + '/api/dm', { headers, data: { userId: bia.id } });
  for (const [ctx, text] of [[a, 'Fala galera, sessão de D&D hoje às 20h?'], [b, 'Bora! Vou levar a ficha da minha barda.'], [a, 'Alguém lembra quanto ouro sobrou da última masmorra?'], [b, '347 peças de ouro e uma poção suspeita 🧪']]) await ctx.request.post(origin + '/api/channels/geral/messages', { headers, data: { content: text } });
  const pa = await a.newPage(), pb = await b.newPage();
  for (const p of [pa, pb]) { await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado'); }
  await pa.screenshot({ path: out + '/02-chat.png' });
  await pa.locator('#voices button').first().click(); await pb.locator('#voices button').first().click();
  
  
  await pa.locator('#camera-toggle').click(); await pb.locator('#camera-toggle').click();
  await pb.locator('#chat-toggle').click(); await pb.locator('#message-input').fill('Cheguei! Bora?'); await pb.locator('#message-input').press('Enter');
  await pa.waitForTimeout(3000); await pa.screenshot({ path: out + '/04-chamada.png' });
  await pa.locator('#chat-toggle').click(); await pa.waitForTimeout(300); await pa.screenshot({ path: out + '/04b-chamada-chat-aberto.png' });
  await pa.locator('#call-more').click(); await pa.waitForTimeout(300); await pa.screenshot({ path: out + '/05-menu-chamada.png' }); await pa.keyboard.press('Escape');
  await pa.locator('#settings-button').click(); await pa.waitForTimeout(500); await pa.screenshot({ path: out + '/06-configuracoes.png' });
  await pa.locator('#modal .settings-nav').getByRole('button', { name: 'Aparência', exact: true }).click(); await pa.waitForTimeout(300); await pa.screenshot({ path: out + '/07-configuracoes-aparencia.png' });
  await pa.locator('#modal').getByRole('radio', { name: 'À direita' }).check(); await pa.locator('#close-modal').click(); await pa.waitForTimeout(300); await pa.screenshot({ path: out + '/07b-chat-direita.png' });
  await pa.locator('#chat-toggle').click(); await pa.waitForTimeout(300); await pa.screenshot({ path: out + '/07c-chat-direita-recolhido.png' }); await pa.locator('#chat-toggle').click();
  await pa.locator('#my-profile').click(); await pa.waitForTimeout(300); await pa.screenshot({ path: out + '/08-perfil.png' }); await pa.locator('#close-modal').click();
  await pa.locator('#people .person', { hasText: 'Bia' }).click(); await pa.waitForTimeout(300); await pa.screenshot({ path: out + '/08b-cartao-perfil.png' }); await pa.locator('#close-modal').click();
  await pa.locator('#people .person', { hasText: 'Natan' }).click(); await pa.waitForTimeout(300); await pa.screenshot({ path: out + '/08c-cartao-proprio.png' }); await pa.locator('#close-modal').click();
  const wav = n => { const b = Buffer.alloc(44 + n * 96000); b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(b.length - 44, 40); return b; };
  for (const name of ['Rolagem crítica', 'Risada do goblin']) await a.request.post(origin + '/api/sounds', { headers: { ...headers, 'Content-Type': 'audio/wav', 'X-Sound-Name': encodeURIComponent(name) }, data: wav(8) });
  await pa.locator('#call-soundboard').click(); await pa.locator('.sound-library-row', { hasText: 'Risada' }).getByRole('button', { name: 'Tocar' }).click(); await pa.waitForTimeout(600); await pa.screenshot({ path: out + '/09-painel-sons.png' }); await pa.locator('#close-modal').click();
  await pa.setViewportSize({ width: 390, height: 844 }); await pa.waitForTimeout(400); await pa.screenshot({ path: out + '/10-celular-chamada.png' });
  await pa.locator('#channels button').first().click(); await pa.waitForTimeout(400); await pa.screenshot({ path: out + '/11-celular-chat.png' });
  console.log('ok');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
