// "Citar": inserts "> trecho" plus "@autor" into the composer, editable, within 8000 characters.
import {desktopTestArgs,verifyDesktopGuard} from './desktop-test-args.mjs';
import {chromium,_electron as electron,expect} from '@playwright/test';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'tav-quote-')),profile=mkdtempSync(join(tmpdir(),'tav-quote-desktop-'));
const server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);let browser,app,friend;
const headers={Origin:origin,'X-Roda-Request':'1'};
try{
 browser=await chromium.launch({headless:true});friend=await browser.newContext();
 let ctx,page;
 if(process.argv.includes('--desktop')){
  app=await electron.launch({executablePath:'node_modules/electron/dist/electron',args:desktopTestArgs([process.cwd(),`--user-data-dir=${profile}`]),env:{...process.env,NODE_OPTIONS:`--require=${resolve('test/desktop-network-guard.cjs')}`}});await verifyDesktopGuard(app);
  page=await app.firstWindow();await page.locator('#server').fill(origin);await page.locator('#enter').click();await expect(page.locator('#auth-form')).toBeVisible();ctx=app.context();
 }else{ctx=await browser.newContext({viewport:{width:1440,height:900}});page=await ctx.newPage();}
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const register=(c,username,name)=>c.request.post(origin+'/api/register',{headers,data:{username,name,password:'senha-de-teste'}});
 await register(friend,'bia','Bia');await register(ctx,'ana','Ana');
 const post=async(content,channel='geral')=>{const r=await friend.request.post(`${origin}/api/channels/${channel}/messages`,{headers,data:{content}});expect(r.status()).toBe(201);return r.json();};
 const created=await friend.request.post(origin+'/api/channels',{headers,data:{name:'segundo',kind:'text'}});expect(created.status()).toBe(201);const second=(await created.json()).id;
 const original=await post('Quem leva o **mapa**?\nE os dados?');
 await page.goto(origin);await expect(page.locator('#connection')).toHaveText('● Conectado');
 const input=page.locator('#message-input'),row=id=>page.locator(`.message[data-id="${id}"]`);
 const quote=async id=>{await row(id).hover();await row(id).getByRole('button',{name:'Citar'}).click();};
 await quote(original.id);
 await expect(input).toHaveValue('> Quem leva o **mapa**?\n> E os dados?\n@Bia ');await expect(input).toBeFocused();
 expect(await input.evaluate(i=>[i.selectionStart,i.selectionEnd,i.value.length].every((n,_,a)=>n===a[0]))).toBe(true);
 expect(await input.evaluate(i=>i.clientHeight)).toBeGreaterThan(50);
 // Nothing is sent until the person decides to; the text is theirs to edit and survives a reload as a draft.
 await expect(page.locator('.message')).toHaveCount(1);
 await page.keyboard.type('eu levo');await page.reload();await expect(input).toHaveValue('> Quem leva o **mapa**?\n> E os dados?\n@Bia eu levo');
 await input.press('Enter');await expect(page.locator('.message')).toHaveCount(2);await expect(input).toHaveValue('');
 const reply=page.locator('.message').nth(1);await expect(reply.locator('blockquote')).toHaveText('Quem leva o mapa?\nE os dados?',{useInnerText:true});await expect(reply.locator('blockquote strong')).toHaveText('mapa');await expect(reply.locator('.message-text')).toContainText('@Bia eu levo');
 // An edited message is quoted with its current text; a deleted one loses the action.
 expect((await friend.request.patch(`${origin}/api/messages/${original.id}`,{headers,data:{content:'Texto corrigido'}})).status()).toBe(200);
 await expect(row(original.id).locator('.message-text')).toHaveText('Texto corrigido');await quote(original.id);await expect(input).toHaveValue('> Texto corrigido\n@Bia ');
 const gone=await post('vai sumir');await expect(row(gone.id)).toBeVisible();expect((await friend.request.delete(`${origin}/api/messages/${gone.id}`,{headers})).status()).toBe(200);await expect(row(gone.id)).toHaveCount(0);
 // The 8000 limit holds: the excerpt shrinks, and with no room left nothing changes.
 const long=await post('z'.repeat(8000));await expect(row(long.id)).toBeVisible();
 await input.fill('x'.repeat(7900));await quote(long.id);expect((await input.inputValue()).length).toBe(8000);
 await input.fill('y'.repeat(7995));await quote(long.id);await expect(page.locator('#toast')).toContainText('8000');await expect(input).toHaveValue('y'.repeat(7995));
 await input.fill('');
 // Rows of the previous conversation, still on screen while the next one loads, never reach its composer.
 let release;const gate=new Promise(r=>release=r);
 await page.route(`**/api/channels/${second}/messages?q=`,async route=>{await gate;await route.continue();});
 await page.locator('#channels button',{hasText:'segundo'}).click();await expect(input).toHaveAttribute('placeholder','Conversar em #segundo');
 await quote(original.id);await expect(input).toHaveValue('');release();await expect(page.locator('.message')).toHaveCount(0);
 await page.locator('#channels button',{hasText:'geral'}).click();await expect(row(original.id)).toBeVisible();
 expect(errors).toEqual([]);
 if(!app){
  mkdirSync('artifacts/recursos-chat',{recursive:true});await row(long.id).evaluate(n=>n.hidden=true);await quote(original.id);await row(original.id).hover();await page.screenshot({path:'artifacts/recursos-chat/citar-desktop.png'});
  // Phone: actions are always visible, finger tap fills the composer and nothing overflows.
  const phone=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,storageState:await ctx.storageState()});const small=await phone.newPage();small.on('pageerror',e=>errors.push(e.message));
  await small.goto(origin);const target=small.locator(`.message[data-id="${original.id}"]`);await small.locator(`.message[data-id="${long.id}"]`).evaluate(n=>n.hidden=true);
  await expect(small.locator('#message-input')).toHaveValue('> Texto corrigido\n@Bia ');await small.locator('#message-input').fill('');await target.getByRole('button',{name:'Citar'}).tap();await expect(small.locator('#message-input')).toHaveValue('> Texto corrigido\n@Bia ');
  expect(await small.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.message-actions button')].filter(b=>b.offsetParent).every(b=>b.getBoundingClientRect().right<=innerWidth))).toBe(true);
  await small.screenshot({path:'artifacts/recursos-chat/citar-celular.png'});expect(errors).toEqual([]);await phone.close();
 }
 console.log('PASS: citação editável, formatada, limitada a 8000 e presa à conversa'+(app?' no Electron.':' no navegador, computador e celular.'));
}finally{await app?.close();await browser?.close();await server.close();rmSync(dir,{recursive:true,force:true});rmSync(profile,{recursive:true,force:true});}
