// Taverna part 4: settings in pages, applied at once (except the profile), appearance options.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const dataDir = mkdtempSync(join(tmpdir(), 'roda-settings-'));
const server = await createRoda({ dataDir, requireInvite: false }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone', 'camera'] });
  await context.request.post(origin + '/api/register', { headers: { Origin: origin, 'X-Roda-Request': '1' }, data: { username: 'ana', name: 'Ana', password: 'senha-forte-123' } });
  const p = await context.newPage(), errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(origin); await expect(p.locator('#connection')).toHaveText('● Conectado');
  const media = key => p.evaluate(k => JSON.parse(localStorage.getItem('roda-media') || '{}')[k], key);
  const nav = p.locator('#modal .settings-nav');
  const page = name => nav.getByRole('button', { name, exact: true });

  // A engrenagem abre a janela em Voz e vídeo, com o menu agrupado.
  await p.locator('#settings-button').click();
  await expect(p.locator('#modal')).toHaveClass(/settings-mode/);
  await expect(p.locator('#modal-title')).toHaveText('Voz e vídeo');
  await expect(nav.locator('.settings-group')).toHaveText(['Você', 'Chamada', 'TAV']);
  await expect(nav.getByRole('button')).toHaveText(['Minha conta', 'Perfil', 'Voz e vídeo', 'Câmera', 'Transmissão', 'Atalhos', 'Sons', 'Aparência', 'Sair da conta']);
  await expect(page('Voz e vídeo')).toHaveAttribute('aria-current', 'page');
  await expect(p.locator('#modal')).toContainText('Testa a voz');

  // Sem botão de salvar: cada ajuste vale na hora.
  await expect(p.getByRole('button', { name: /Salvar e aplicar/ })).toHaveCount(0);
  await p.locator('#modal [name=audioBitrate]').selectOption('256');
  await expect.poll(() => media('audioBitrate')).toBe('256');
  await p.locator('#modal [name=inputVolume]').fill('75');
  await expect.poll(() => media('inputVolume')).toBe('75');
  await p.locator('#modal [name=echo]').setChecked(false);
  await expect.poll(() => media('echo')).toBe(false);

  // Cada página mostra só o que é dela.
  await page('Câmera').click();
  await expect(p.locator('#modal-title')).toHaveText('Câmera');
  await expect(p.locator('#modal [name=height]')).toBeVisible();
  await expect(p.locator('#modal [name=audioBitrate]')).toHaveCount(0);
  await p.locator('#modal [name=height]').selectOption('720');
  await expect.poll(() => media('height')).toBe('720');
  await page('Atalhos').click();
  await p.locator('#modal [name=pttKey]').selectOption('KeyV');
  await expect.poll(() => media('pttKey')).toBe('KeyV');

  // Aparência: posição do chat e reduzir movimento.
  await page('Aparência').click();
  await p.locator('#modal').getByRole('radio', { name: 'À direita' }).check();
  await expect.poll(() => p.evaluate(() => localStorage.getItem('roda-chat-position'))).toBe('right');
  await p.locator('#modal').getByLabel('Reduzir movimento').check();
  await expect(p.locator('html')).toHaveClass(/reduce-motion/);

  // Minha conta e Perfil.
  await page('Minha conta').click();
  await expect(p.locator('#modal-content')).toContainText('@ana');
  await expect(p.locator('#modal [name=current]')).toBeVisible();
  await p.locator('#close-modal').click();
  await p.locator('#my-profile').click();
  await expect(page('Perfil')).toHaveAttribute('aria-current', 'page');
  await expect(p.getByRole('button', { name: 'Salvar perfil' })).toBeVisible();
  await p.locator('#modal input[name=title]').fill('Guardiã do grimório');
  await p.getByRole('button', { name: 'Salvar perfil' }).click();
  await expect(p.locator('#toast')).toHaveText('Perfil salvo.');
  await expect(p.locator('#modal')).toHaveClass(/settings-mode/);
  await p.locator('#close-modal').click();

  // Preferências locais sobrevivem a recarregar; celular sem rolagem lateral.
  await p.reload(); await expect(p.locator('#connection')).toHaveText('● Conectado');
  await expect(p.locator('html')).toHaveClass(/reduce-motion/);
  expect(await media('audioBitrate')).toBe('256');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator('#settings-button').click();
  await expect(nav).toBeVisible();
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
  console.log('PASS: configurações em páginas, aplicação imediata, aparência, conta e perfil.');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
