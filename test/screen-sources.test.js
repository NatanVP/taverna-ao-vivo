import { test } from 'node:test';
import assert from 'node:assert/strict';
import sources from '../desktop/screen-sources.cjs';

const thumbnail = url => ({ toDataURL: () => url, isEmpty: () => false });

test('uma fonte só (portal do Wayland, já escolhida no sistema) é usada direto, mesmo sem nome', () => {
  assert.deepEqual(sources.flow([{ id: 'screen:1:0', name: '', thumbnail: thumbnail('') }]), 'direct');
});

test('nenhuma fonte cancela; várias abrem o seletor do Roda', () => {
  assert.equal(sources.flow([]), 'cancel');
  assert.equal(sources.flow([{ id: 'screen:1:0', name: 'Tela 1' }, { id: 'window:2:0', name: 'Brave' }]), 'picker');
});

test('fontes para o seletor: tipo pelo id, nome de reserva, miniatura em data URL e limite de 40', () => {
  const list = [{ id: 'screen:1:0', name: 'Tela inteira', thumbnail: thumbnail('data:image/png;base64,AAA') }, { id: 'window:9:0', name: '', thumbnail: thumbnail('data:image/png;base64,BBB') }];
  for (let i = 0; i < 50; i++) list.push({ id: `window:${100 + i}:0`, name: 'Janela ' + i, thumbnail: { toDataURL: () => 'data:image/png;base64,CCC', isEmpty: () => true } });
  const out = sources.forPicker(list);
  assert.equal(out.length, 40);
  assert.deepEqual(out[0], { id: 'screen:1:0', name: 'Tela inteira', kind: 'screen', thumbnail: 'data:image/png;base64,AAA' });
  assert.deepEqual(out[1], { id: 'window:9:0', name: 'Janela sem nome', kind: 'window', thumbnail: 'data:image/png;base64,BBB' });
  assert.equal(out[2].thumbnail, null, 'miniatura vazia não é enviada');
});

test('resposta do seletor só vale para uma fonte oferecida', () => {
  const offered = [{ id: 'screen:1:0' }, { id: 'window:2:0' }];
  assert.deepEqual(sources.choice({ id: 'window:2:0', audio: true }, offered), { id: 'window:2:0', audio: true });
  assert.deepEqual(sources.choice({ id: 'window:2:0', audio: 'sim' }, offered), { id: 'window:2:0', audio: false });
  assert.equal(sources.choice({ id: 'window:99:0' }, offered), null);
  assert.equal(sources.choice(null, offered), null);
  assert.deepEqual(sources.choice({ refresh: true }, offered), { refresh: true });
});
