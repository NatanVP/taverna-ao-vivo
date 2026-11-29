import { chromium, expect } from '@playwright/test';
import { createRoda } from '../server/index.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'roda-fullscreen-'));
const server=await createRoda({dataDir:dir,requireInvite:false});
const origin=await server.listen(0),browser=await chromium.launch();
try {
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.goto(origin);
 await page.evaluate(()=>{document.body.innerHTML='<main id="parent"><div class="videos" id="videos"><div class="video-tile focused"><video></video></div><div class="video-tile other">camera</div></div></main>';});
 for(const supported of [true,false]) {
  await page.setViewportSize(supported ? {width:844,height:390} : {width:390,height:844});
  await page.evaluate(async supported=>{
   Object.defineProperty(document,'fullscreenEnabled',{configurable:true,value:supported});
   document.querySelector('#videos').requestFullscreen=()=>Promise.reject(new Error('Fullscreen is not supported'));
   const {openCallFullscreen}=await import('/call-fullscreen.js');await openCallFullscreen(document.querySelector('#videos'));
  },supported);
  await expect(page.locator('.call-expanded')).toBeVisible();
  const box=await page.locator('#videos').boundingBox();expect(box.width).toBe(supported?844:390);expect(box.height).toBe(supported?390:844);
  expect(await page.locator(".video-tile.focused").boundingBox()).toEqual(box);
  await expect(page.locator(".other")).toBeHidden();
  await page.getByRole('button',{name:'Sair da tela cheia'}).click();
  await expect(page.locator('#parent > #videos')).toHaveCount(1);
  await expect(page.locator('.call-expanded-close')).toHaveCount(0);
 }
 console.log('PASS mobile fullscreen: native rejection and unavailable API, full viewport, exit restores original call container.');
} finally {await browser.close();await server.close();rmSync(dir,{recursive:true,force:true});}
