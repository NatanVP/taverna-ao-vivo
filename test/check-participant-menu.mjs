import {chromium,expect} from '@playwright/test';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'roda-menu-'));const server=await createRoda({dataDir:dir,requireInvite:false});const origin=await server.listen(0);const browser=await chromium.launch({headless:true});
try {
 const a=await browser.newContext({viewport:{width:1440,height:900}}),b=await browser.newContext();
 const invite='';
 for(const [ctx,name] of [[a,'menua'],[b,'menub']]){
  const r=await ctx.request.post(origin+'/api/register',{headers:{Origin:origin,'X-Roda-Request':'1'},data:{username:name,name,password:'testing123',invite}});expect(r.status()).toBe(201);
 }
 const p=await a.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin);await expect(p.locator('#app')).toBeVisible();
 const target=p.locator('.person').filter({hasText:'menub'});await target.click({button:'right'});
 const menu=p.locator('.participant-menu');await expect(menu).toBeVisible();
 await menu.locator('input[type=range]').first().fill('150');await menu.getByLabel('Silenciar esta pessoa para mim').check();
 expect(await p.evaluate(()=>Object.values(JSON.parse(localStorage.getItem('roda-listening')))[0])).toMatchObject({volume:150,muted:true});
 await p.keyboard.press('Escape');await expect(menu).not.toBeVisible();await target.click({button:'right'});await expect(menu.locator('input[type=range]').first()).toHaveValue('150');
 await p.mouse.click(10,10);await expect(menu).not.toBeVisible();
 await p.reload();await target.click({button:'right'});await expect(menu.getByLabel('Silenciar esta pessoa para mim')).toBeChecked();await p.keyboard.press('Escape');
 await p.setViewportSize({width:390,height:844});await p.locator('#people-toggle').click();await target.click({button:'right'});await expect(menu).toBeVisible();
 const r=await menu.boundingBox();expect(r.x>=0&&r.y>=0&&r.x+r.width<=390&&r.y+r.height<=844).toBeTruthy();
 await menu.getByRole('button',{name:'Ver perfil'}).click();await expect(p.locator('#modal')).toBeVisible();expect(errors).toEqual([]);
 console.log('PASS: context menu, local mute/volume, persistence, Escape/outside, mobile bounds/profile');
}finally{await browser.close();await server.close();rmSync(dir,{recursive:true,force:true});}
