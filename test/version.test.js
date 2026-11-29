import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRoda } from '../server/index.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const version = JSON.parse(read('package.json')).version;

test('/api/meta informa a versão do package.json', async t => {
  const dataDir = mkdtempSync(join(tmpdir(), 'roda-version-'));
  const server = await createRoda({ dataDir }), origin = await server.listen(0);
  t.after(async () => { await server.close(); rmSync(dataDir, { recursive: true, force: true }); });
  assert.equal((await (await fetch(origin + '/api/meta')).json()).version, version);
});

test('versões do lockfile, desktop e instalador Windows acompanham o package.json', () => {
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);
  assert.equal(/version: '([^']+)'/.exec(read('desktop/preload.cjs'))?.[1], version);
  const nsi = read('tools/windows/installer.nsi');
  assert.equal(/Roda-([\d.]+)-Windows-Instalador\.exe/.exec(nsi)?.[1], version);
  assert.equal(/"DisplayVersion" "([^"]+)"/.exec(nsi)?.[1], version);
});
