import {chromium,expect} from '@playwright/test';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'roda-resize-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0),browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900}});await context.request.post(origin+'/api/register',{headers:{Origin:origin,'X-Roda-Request':'1'},data:{username:'resize',name:'Resize',password:'testing123'}});const p=await context.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin);await expect(p.locator('#app')).toBeVisible();

 const dockTo=async value=>{await p.locator('#settings-button').click();await p.locator('#modal .settings-nav').getByRole('button',{name:'Aparência',exact:true}).click();await p.locator('#modal').getByRole('radio',{name:value}).check();await p.locator('#close-modal').click();};
 await p.locator('#people-toggle').click();await expect(p.locator('#app')).toHaveClass(/participants-hidden/);await expect(p.locator('#app > .people-panel')).not.toBeVisible();
 await p.locator('#voices button').first().click();await p.locator('#chat-toggle').click();await dockTo('À direita');await expect(p.locator('#app')).toHaveClass(/chat-right/);
 let call=await p.locator('#call-panel').boundingBox(),chat=await p.locator('#chat').boundingBox();expect(chat.x).toBeGreaterThan(call.x+call.width);
 const divider=p.getByRole('separator',{name:'Largura do chat'});await expect(divider).toBeVisible();const width=chat.width;await divider.focus();await p.keyboard.press('Shift+ArrowLeft');chat=await p.locator('#chat').boundingBox();expect(chat.width).toBeGreaterThan(width);
 await dockTo('À esquerda');await expect(p.locator('#app')).toHaveClass(/chat-left/);call=await p.locator('#call-panel').boundingBox();chat=await p.locator('#chat').boundingBox();expect(call.x).toBeGreaterThan(chat.x+chat.width);
 await p.reload();await p.locator('#voices button').first().click();await expect(p.locator('#app')).toHaveClass(/chat-left/);await expect(p.locator('#app')).toHaveClass(/participants-hidden/);
 await p.locator('#chat-toggle').click();await expect(p.locator('#chat')).not.toBeVisible();await expect(divider).not.toBeVisible();await p.locator('#chat-toggle').click();await expect(p.locator('#app')).toHaveClass(/chat-left/);
 await p.locator('#people-toggle').click();await expect(p.locator('#app > .people-panel')).toBeVisible();
 await p.setViewportSize({width:390,height:844});await expect(p.locator('#app')).not.toHaveClass(/chat-left/);expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await p.locator('#people-toggle').click();await expect(p.locator('#people-drawer')).toBeVisible();await p.locator('#people-close').click();
 await p.setViewportSize({width:1440,height:900});await p.locator('#people-toggle').click();await expect(p.locator('#app')).toHaveClass(/chat-left/);await p.screenshot({path:'artifacts/chat-left.png'});
 expect(errors).toEqual([]);console.log('PASS: hide/show participants, chat left/right, resize, persisted preferences, hide chat, mobile fallback/drawer.');
}finally{await browser.close();await server.close();rmSync(dir,{recursive:true,force:true});}
