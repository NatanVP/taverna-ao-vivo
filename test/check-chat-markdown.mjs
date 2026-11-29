// Small Markdown in messages: DOM nodes only, incomplete delimiters stay literal, links keep working.
import {desktopTestArgs,verifyDesktopGuard} from './desktop-test-args.mjs';
import {chromium,_electron as electron,expect} from '@playwright/test';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';import {createRoda} from '../server/index.js';
const dir=mkdtempSync(join(tmpdir(),'tav-markdown-')),profile=mkdtempSync(join(tmpdir(),'tav-markdown-desktop-'));
const server=await createRoda({dataDir:dir,requireInvite:false}),origin=await server.listen(0);let browser,app;
// [message, expected HTML inside .message-text]
const A=(href,text=href)=>`<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`;
const cases=[
 ['**negrito** e *itálico* e `código`','<strong>negrito</strong> e <em>itálico</em> e <code>código</code>'],
 ['***os dois***','<strong><em>os dois</em></strong>'],
 ['**a *b* c** e *d **e** f*','<strong>a <em>b</em> c</strong> e <em>d <strong>e</strong> f</em>'],
 ['**a *b***','<strong>a <em>b</em></strong>'],
 ['***a** b*','<em><strong>a</strong> b</em>'],['**a *b** c','<strong>a *b</strong> c'],
 // Incomplete or impossible delimiters are literal.
 ['**aberto','**aberto'],['aberto*','aberto*'],['`aberto','`aberto'],['```aberto','```aberto'],['a ** b ** c','a ** b ** c'],['2 * 3 * 4','2 * 3 * 4'],
 ['****','****'],['``','``'],['``````','``````'],['*a\nb*','*a\nb*'],['`a\nb`','`a\nb`'],['**a*','**a*'],['_não_ __muda__','_não_ __muda__'],['>sem espaço','&gt;sem espaço'],['meio > de linha','meio &gt; de linha'],
 // Code is opaque.
 ['`**x** https://example.com`','<code>**x** https://example.com</code>'],
 ['```\n**x**\n> y\n<b>z</b>\n```','<pre><code>**x**\n&gt; y\n&lt;b&gt;z&lt;/b&gt;</code></pre>'],
 ['antes\n```js\nconst a = 1;\n  b();\n```\ndepois','antes<pre><code>const a = 1;\n  b();</code></pre>depois'],
 ['```uma linha```','<pre><code>uma linha</code></pre>'],
 ['```olá\nmundo\n```','<pre><code>olá\nmundo</code></pre>'],
 // Quotes group consecutive lines; one level only.
 ['> um **dois**\n> três\n@Ana certo','<blockquote>um <strong>dois</strong>\ntrês</blockquote>@Ana certo'],
 ['oi\n> a\n> \n> b\n\nfim','oi<blockquote>a\n\nb</blockquote>\nfim'],
 ['> > > fundo','<blockquote>&gt; &gt; fundo</blockquote>'],
 ['> ```\n> código\n> ```\nok','<blockquote><pre><code>código</code></pre></blockquote>ok'],
 // Links survive around and inside formatting; asterisks inside an address belong to it.
 ['**https://example.com/a**',`<strong>${A('https://example.com/a')}</strong>`],
 ['*veja https://example.com/a.*',`<em>veja ${A('https://example.com/a')}.</em>`],
 ['https://example.com/a*b*c',A('https://example.com/a*b*c')],
 ['> https://example.com/q)',`<blockquote>${A('https://example.com/q')})</blockquote>`],
 // No HTML, images or scripts.
 ['<img src=x onerror=alert(1)> ![i](javascript:alert(1)) [x](javascript:alert(1))','&lt;img src=x onerror=alert(1)&gt; ![i](javascript:alert(1)) [x](javascript:alert(1))'],
 ['`</code><script>alert(1)</script>`','<code>&lt;/code&gt;&lt;script&gt;alert(1)&lt;/script&gt;</code>'],
];
try{
 let ctx,page;
 if(process.argv.includes('--desktop')){
  app=await electron.launch({executablePath:'node_modules/electron/dist/electron',args:desktopTestArgs([process.cwd(),`--user-data-dir=${profile}`]),env:{...process.env,NODE_OPTIONS:`--require=${resolve('test/desktop-network-guard.cjs')}`}});await verifyDesktopGuard(app);
  page=await app.firstWindow();await page.locator('#server').fill(origin);await page.locator('#enter').click();await expect(page.locator('#auth-form')).toBeVisible();ctx=app.context();
 }else{browser=await chromium.launch({headless:true});ctx=await browser.newContext({viewport:{width:1440,height:900}});page=await ctx.newPage();}
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{errors.push('dialog '+d.message());d.dismiss();});
 const headers={Origin:origin,'X-Roda-Request':'1'};
 await ctx.request.post(origin+'/api/register',{headers,data:{username:'marca',name:'Leitora',password:'senha-de-teste'}});
 const post=async content=>expect((await ctx.request.post(origin+'/api/channels/geral/messages',{headers,data:{content}})).status()).toBe(201);
 const showcase='**Sexta tem sessão** às *21h*, comando `/rolar d20`\n> Quem leva o mapa?\n> E os dados?\n@Leitora eu levo\n```js\nconst dados = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]; // uma linha comprida de propósito\n```\nLink: **https://example.com/mapa**';
 await post(showcase);
 await page.goto(origin);await expect(page.locator('#connection')).toHaveText('● Conectado');
 const text=page.locator('.message-text');
 await expect(text.locator('strong').first()).toHaveText('Sexta tem sessão');await expect(text.locator('em')).toHaveText('21h');await expect(text.locator('blockquote')).toHaveCount(1);await expect(text.locator('pre code')).toContainText('const dados');await expect(text.locator('strong a')).toHaveAttribute('href','https://example.com/mapa');
 // Block elements keep copy/selection on separate lines.
 const copied=await text.evaluate(n=>{const s=getSelection();s.selectAllChildren(n);const t=s.toString();s.removeAllRanges();return t;});
 expect(copied).toMatch(/\/rolar d20\n+Quem leva o mapa\?\nE os dados\?\n+@Leitora eu levo\n+const dados/);
 const render=list=>page.evaluate(async list=>{const {messageText}=await import('/message-links.js');return list.map(t=>messageText(t).innerHTML);},list);
 const html=await render(cases.map(c=>c[0]));
 for(let i=0;i<cases.length;i++)expect.soft(html[i],JSON.stringify(cases[i][0])).toBe(cases[i][1]);
 // Random delimiter soup: nothing throws, no character other than delimiters is lost, nesting stays shallow.
 const fuzz=await page.evaluate(async()=>{
  const {messageText}=await import('/message-links.js');const atoms=['*','**','`','```','> ','\n',' ','a','x','é','http://','(',')','.','<','&'];let seed=7;const next=n=>(seed=(seed*48271)%2147483647)%n;const strip=s=>s.replace(/[*`>\s]/g,'');
  for(let i=0;i<3000;i++){const input=Array.from({length:next(40)},()=>atoms[next(atoms.length)]).join('');const node=messageText(input);if(strip(node.textContent)!==strip(input))return {input,got:node.textContent};let deepest=0;for(const e of node.querySelectorAll('*')){let d=0;for(let p=e;p!==node;p=p.parentNode)d++;deepest=Math.max(deepest,d);}if(deepest>5)return {input,deepest};if([...node.querySelectorAll('*')].some(e=>!['A','STRONG','EM','CODE','PRE','BLOCKQUOTE'].includes(e.tagName)))return {input,tag:true};}
  return null;});
 expect(fuzz).toBe(null);
 // 8000 characters of the worst shapes render quickly.
 const slow=await page.evaluate(async()=>{
  const {messageText}=await import('/message-links.js');const fill=s=>s.repeat(Math.ceil(8000/s.length)).slice(0,8000);
  const shapes=['*','**','`','```','> ','*a ','**a ','a* ','*a* ','`a` ','> a\nb\n','\n> ','> *','```a```','*`','https://a.co/ ','**https://a.co/**'].map(fill).concat('https://a.co/'+')'.repeat(7987),'https://a.co/'+'.)]}'.repeat(1996),'**https://a.co/'+'*'.repeat(7985),'> '.repeat(4000));
  return shapes.map(s=>{const start=performance.now();const n=messageText(s);document.body.append(n);n.offsetHeight;n.remove();return [s.slice(0,24),performance.now()-start];}).filter(r=>r[1]>400);});
 expect(slow).toEqual([]);
 await post('**'+'negrito comprido '.repeat(470)+'fim**');await expect(text.nth(1).locator('strong')).toContainText('negrito comprido');
 expect(errors).toEqual([]);
 await expect(page.locator('.message-text img, .message-text script')).toHaveCount(0);
 if(!app){mkdirSync('artifacts/recursos-chat',{recursive:true});await page.locator('.message').nth(1).evaluate(n=>n.hidden=true);await page.screenshot({path:'artifacts/recursos-chat/markdown-desktop.png'});
  await page.setViewportSize({width:390,height:844});await page.reload();await expect(page.locator('.message-text pre')).toHaveCount(1);await page.locator('.message').nth(1).evaluate(n=>n.hidden=true);
  // Long code scrolls inside its box instead of widening the page.
  expect(await page.evaluate(()=>({page:document.documentElement.scrollWidth<=innerWidth,chat:document.querySelector('#chat').scrollWidth<=document.querySelector('#chat').clientWidth,pre:(p=>p.scrollWidth>p.clientWidth)(document.querySelector('.message-text pre'))}))).toEqual({page:true,chat:true,pre:true});
  await page.screenshot({path:'artifacts/recursos-chat/markdown-celular.png'});}
 console.log(`PASS: Markdown seguro (${cases.length} casos, 3000 aleatórios, 8000 caracteres)`+(app?' no Electron.':' no navegador, computador e celular.'));
}finally{await app?.close();await browser?.close();await server.close();rmSync(dir,{recursive:true,force:true});rmSync(profile,{recursive:true,force:true});}
