import {chromium,expect} from '@playwright/test';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'roda-resize-')),server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0),browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900}});await context.request.post(origin+'/api/register',{headers:{Origin:origin,'X-Roda-Request':'1'},data:{username:'resize',name:'Resize',password:'testing123'}});const p=await context.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(origin);await expect(p.locator('#app')).toBeVisible();
 const left=p.getByRole('separator',{name:'Largura das conversas'}),right=p.getByRole('separator',{name:'Largura dos participantes'});
 for(const [handle,dx,expected]of [[left,80,'328'],[right,-60,'286']]){const b=await handle.boundingBox();await p.mouse.move(b.x+b.width/2,300);await p.mouse.down();await p.mouse.move(b.x+b.width/2+dx,300,{steps:5});await p.mouse.up();await expect(handle).toHaveAttribute('aria-valuenow',expected);}
 await p.reload();await expect(left).toHaveAttribute('aria-valuenow','328');await expect(right).toHaveAttribute('aria-valuenow','286');
 await right.focus();await p.keyboard.press('ArrowLeft');await expect(right).toHaveAttribute('aria-valuenow','296');
 await p.locator('#sidebar-toggle').click();await expect(left).not.toBeVisible();await expect(right).toBeVisible();
 await p.locator('#sidebar-toggle').click();await p.setViewportSize({width:850,height:900});await expect(left).toBeVisible();await expect(right).not.toBeVisible();
 await p.setViewportSize({width:390,height:844});await expect(left).not.toBeVisible();expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 expect(errors).toEqual([]);console.log('PASS: two-column drag, persistence after reload, keyboard, collapsed sidebar, tablet and mobile.');
}finally{await browser.close();await server.close();rmSync(dir,{recursive:true,force:true});}
