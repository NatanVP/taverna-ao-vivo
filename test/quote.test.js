import test from 'node:test';
import assert from 'node:assert/strict';
import { quoteDraft } from '../public/quote.js';

test('Citar: linhas com "> " e uma linha com o autor, prontas para completar', () => {
  assert.equal(quoteDraft('', { content: 'oi\ntudo bem?' }, 'Ana'), '> oi\n> tudo bem?\n@Ana ');
});

test('Citar: preserva o rascunho e acrescenta a citação depois', () => {
  assert.equal(quoteDraft('já escrevi\n\n', { content: 'oi' }, 'Ana'), 'já escrevi\n> oi\n@Ana ');
});

test('Citar: trecho limitado a 5 linhas e 300 caracteres, marcado com reticências', () => {
  assert.equal(quoteDraft('', { content: '1\n2\n3\n4\n5\n6' }, 'Ana'), '> 1\n> 2\n> 3\n> 4\n> 5…\n@Ana ');
  assert.equal(quoteDraft('', { content: 'a'.repeat(8000) }, 'Ana'), `> ${'a'.repeat(300)}…\n@Ana `);
});

test('Citar: não parte um emoji ao meio', () => {
  const result = quoteDraft('', { content: 'a' + '🐉'.repeat(400) }, 'Ana');
  assert.ok(result.isWellFormed());
  assert.match(result, /^> a(🐉)+…\n@Ana $/u);
});

test('Citar: ignora linhas em branco nas pontas e normaliza quebras', () => {
  assert.equal(quoteDraft('', { content: '\r\n\r\num\r\n\r\ndois\r\n' }, 'Ana'), '> um\n> \n> dois\n@Ana ');
});

test('Citar: não empilha a citação anterior, a menos que seja o único texto', () => {
  assert.equal(quoteDraft('', { content: '> velha\n@Bia resposta' }, 'Ana'), '> @Bia resposta\n@Ana ');
  assert.equal(quoteDraft('', { content: '> só citação\n> mais' }, 'Ana'), '> só citação\n> mais\n@Ana ');
});

test('Citar: dentro de bloco de código as linhas com "> " ficam e o bloco é fechado se for cortado', () => {
  assert.equal(quoteDraft('', { content: '```\n> prompt\n```' }, 'Ana'), '> ```\n> > prompt\n> ```\n@Ana ');
  assert.equal(quoteDraft('', { content: '```\n1\n2\n3\n4\n5\n6\n```' }, 'Ana'), '> ```\n> 1\n> 2\n> 3\n> 4…\n> ```\n@Ana ');
});

test('Citar: mensagem só com arquivo cita o nome dele', () => {
  assert.equal(quoteDraft('', { content: '', file: { name: 'mapa.png' } }, 'Ana'), '> 📎 mapa.png\n@Ana ');
});

test('Citar: nome do autor nunca quebra a linha', () => {
  assert.equal(quoteDraft('', { content: 'oi' }, 'Ana\n> falsa'), '> oi\n@Ana > falsa ');
});

test('Citar: respeita o limite de 8000 encurtando o trecho ou recusando', () => {
  const near = 'x'.repeat(7900), long = { content: 'y'.repeat(500) };
  const fitted = quoteDraft(near, long, 'Ana');
  assert.equal(fitted.length, 8000);
  assert.ok(fitted.startsWith(near + '\n> yyy') && fitted.endsWith('y…\n@Ana '));
  assert.equal(quoteDraft('x'.repeat(7985), long, 'Ana'), null);
  assert.equal(quoteDraft('x'.repeat(8000), { content: 'oi' }, 'Ana'), null);
  // A short message needs no minimum beyond its own size.
  assert.equal(quoteDraft('x'.repeat(7989), { content: 'oi' }, 'Ana').length, 8000);
  assert.equal(quoteDraft('x'.repeat(7990), { content: 'oi' }, 'Ana'), null);
  for (let size = 7600; size <= 8000; size++) {
    const result = quoteDraft('x'.repeat(size), { content: '```\n' + '🐉'.repeat(500) }, 'Ana');
    assert.ok(result === null || (result.length <= 8000 && result.isWellFormed()), `rascunho de ${size}`);
  }
});
