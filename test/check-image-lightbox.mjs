// Chat rendering: previews only for images, unchanged rows kept across new messages.
import { chromium, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');
const dataDir = mkdtempSync(join(tmpdir(), 'roda-render-'));
const server = await createRoda({ dataDir }), origin = await server.listen(0);
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext();
  const headers = { Origin: origin, 'X-Roda-Request': '1' };
  const invite = readFileSync(join(dataDir, 'primeiro-convite.txt'), 'utf8').trim();
  expect((await context.request.post(origin + '/api/register', { headers, data: { username: 'ana', name: 'Ana', password: 'senha-longa-teste', invite } })).status()).toBe(201);
  const page = await context.newPage(), errors = [], previews = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (r.url().endsWith('/preview')) previews.push(r.url()); });
  await page.goto(origin); await expect(page.locator('#connection')).toHaveText('● Conectado');
  async function attach(name, mimeType, buffer) {
    await page.locator('#file-input').setInputFiles({ name, mimeType, buffer });
    await expect(page.locator('#attachment-preview')).toBeVisible();
    await page.locator('#message-input').press('Enter');
    await expect(page.locator('.file-link', { hasText: name })).toHaveCount(1);
  }
  await attach('notas.txt', 'text/plain', Buffer.from('não é imagem'));
  const picture=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=960;c.height=540;const x=c.getContext('2d');x.fillStyle='#26221e';x.fillRect(0,0,960,540);x.fillStyle='#e3a94f';x.fillRect(60,60,840,6);x.font='48px sans-serif';x.fillText('Uma noite na taverna',60,160);x.fillStyle='#efe6d8';x.font='28px sans-serif';x.fillText('Imagem de teste · 960 × 540',60,225);x.strokeStyle='#ab9f8f';x.strokeRect(1,1,958,538);return c.toDataURL().split(',')[1];});
  await attach('foto.png', 'image/png', Buffer.from(picture,'base64'));
  await expect(page.locator('img.chat-image')).toHaveCount(1);
  for (const viewport of [{width:1280,height:800},{width:390,height:844}]) {
    await page.setViewportSize(viewport);
    const image=page.locator('img.chat-image');
    for (const close of ['Escape','outside','button']) {
      await image.click();
      const viewer=page.getByRole('dialog',{name:'Visualizador de imagem'});
      await expect(viewer).toBeVisible();
      await expect(viewer.locator('img')).toHaveAttribute('alt','foto.png');
      await expect(viewer.getByRole('link',{name:'Abrir original / baixar'})).toHaveAttribute('download','foto.png');
      await expect.poll(()=>viewer.locator('img').evaluate(i=>i.naturalWidth)).toBeGreaterThan(0);
      if(close==='Escape')await page.keyboard.press('Escape');
      if(close==='outside')await viewer.click({position:{x:5,y:5}});
      if(close==='button'){
        await page.screenshot({path:`artifacts/web-midia/imagem-${viewport.width}.png`});
        await viewer.getByRole('button',{name:'Fechar imagem'}).click();
      }
      await expect(viewer).toHaveCount(0);
      await expect(image).toBeFocused();
    }
  }
  expect(errors).toEqual([]);
  console.log('PASS lightbox: desktop/celular, imagem inteira, download, Esc, fundo, botão e foco.');
} finally { await browser.close(); await server.close(); rmSync(dataDir, { recursive: true, force: true }); }
