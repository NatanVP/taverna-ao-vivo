import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import path from 'node:path';
const source = readFileSync(new URL('../desktop/private-network.cjs', import.meta.url), 'utf8');
function client({ installed = true, state = 'Running', authURL = '' } = {}) {
  const calls = [], opened = [], module = { exports: {} };
  const sandbox = { module, URL, process: { platform: 'win32', env: { ProgramW6432: 'C:\\Program Files' } }, require: name => ({
    'node:fs': { existsSync: () => installed },
    'node:path': path.win32,
    'node:child_process': { execFile: (file, args, options, callback) => {
      calls.push({file,args,options});
      if (args[0] === 'up' && state === 'Stopped') state = 'Running';
      callback(null, JSON.stringify({ BackendState: state, AuthURL: authURL, TailscaleIPs:['private-value'] }));
    } }
  })[name] };
  vm.runInNewContext(source, sandbox);
  return { api: module.exports, calls, opened, shell: {openExternal: async url => opened.push(url),openPath: async file => opened.push(file)} };
}
test('rede conectada não altera preferências nem abre login', async () => {
  const c=client();const result=await c.api.prepare(c.shell);assert.equal(result.ready,true);assert.equal(c.calls.length,1);assert.equal(c.opened.length,0);assert.equal(JSON.stringify(result).includes('private-value'),false);
});
test('rede parada é retomada sem resetar opções ou trocar conta', async () => {
  const c=client({state:'Stopped'});await c.api.prepare(c.shell);assert.deepEqual(Array.from(c.calls.find(x=>x.args[0]==='up').args),['up','--timeout=8s']);assert.equal(c.opened.length,0);
});
test('cliente ausente não executa programas nem comandos do PATH', async () => {
  const c=client({installed:false});assert.equal((await c.api.prepare(c.shell)).installed,false);assert.equal(c.calls.length,0);
});
test('link de autenticação aceita apenas HTTPS no host oficial', () => {
  const {api}=client();assert.equal(api.safeAuthURL('https://login.tailscale.com/a/example'),'https://login.tailscale.com/a/example');
  for(const url of ['https://login.tailscale.com.evil.test/a','https://user:secret@login.tailscale.com/a','file:///tmp/login','javascript:alert(1)','http://login.tailscale.com']) assert.equal(api.safeAuthURL(url),null);
});

test('primeiro acesso inicia autenticação individual no host oficial', async () => {
  const c=client({state:'NeedsLogin',authURL:'https://login.tailscale.com/a/example'});
  await c.api.prepare(c.shell);
  assert.equal(c.calls.some(x=>x.args[0]==='up'),true);
  assert.deepEqual(c.opened,['https://login.tailscale.com/a/example']);
});
