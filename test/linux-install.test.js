import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { desktopEntry } from '../scripts/instalar-linux.mjs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('Linux: o .desktop tem o nome do app, senão o Wayland recusa os atalhos globais', () => {
  const entry = desktopEntry({ name: pkg.name, exec: '/home/x/.local/share/roda-desktop/Roda' });
  // The GlobalShortcuts portal answers "An app id is required" unless <app id>.desktop exists.
  assert.equal(entry.file, `${pkg.name}.desktop`);
  assert.match(entry.text, /^\[Desktop Entry\]$/m);
  assert.match(entry.text, /^Name=TAV$/m);
  assert.match(entry.text, /^Exec="\/home\/x\/\.local\/share\/roda-desktop\/Roda"$/m);
  assert.match(entry.text, /^Type=Application$/m);
  assert.match(entry.text, new RegExp(`^Icon=${pkg.name}$`, 'm'));
});

test('Linux: caminho com aspas e nome estranho são recusados', () => {
  assert.throws(() => desktopEntry({ name: pkg.name, exec: '/tmp/a"b/Roda' }));
  assert.throws(() => desktopEntry({ name: '../x', exec: '/tmp/Roda' }));
});
