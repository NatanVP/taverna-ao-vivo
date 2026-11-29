import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const data = JSON.parse(readFileSync(new URL('../public/vendor/emoji/emoji.json', import.meta.url), 'utf8'));
const all = data.groups.flatMap(([, items]) => items);
const find = e => all.find(([char]) => char === e);

test('emojis: lista completa em português, agrupada e sem tons de pele repetidos', () => {
  assert.deepEqual(data.groups.map(([name]) => name), ['Carinhas e emoções', 'Pessoas', 'Animais e natureza', 'Comida e bebida', 'Viagens e lugares', 'Atividades', 'Objetos', 'Símbolos', 'Bandeiras']);
  assert.ok(all.length >= 1800, `só ${all.length}`);
  assert.equal(new Set(all.map(([c]) => c)).size, all.length, 'sem repetidos');
  assert.ok(!all.some(([c]) => /[\u{1F3FB}-\u{1F3FF}]/u.test(c)), 'sem variações de tom de pele');
  assert.match(find('😂')[1], /chorando de rir/);
  assert.match(find('🐉').join(' '), /dragão/);
  assert.match(find('🔥').join(' '), /fogo/);
  assert.match(find('🇧🇷')[1], /Brasil/);
  for (const [char, name] of all) { assert.ok(name, `sem nome: ${char}`); assert.ok(char.length <= 16, char); }
});
