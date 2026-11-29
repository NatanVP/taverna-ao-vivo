import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Logo: SVG estático, sem script nem referência externa', () => {
  const svg = read('public/logo.svg');
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.doesNotMatch(svg, /<script|on[a-z]+=|javascript:|<foreignObject/i);
  // Only internal references (#id); nothing loaded from elsewhere.
  for (const [, ref] of svg.matchAll(/href="([^"]*)"/g)) assert.match(ref, /^#[a-z0-9]+$/);
});

test('Logo: aba do navegador e marca da Taverna usam o logo', () => {
  const html = read('public/index.html');
  assert.match(html, /<link rel="icon" href="\/logo\.svg" type="image\/svg\+xml">/);
  assert.match(read('public/style.css'), /\.crest\{[^}]*url\(\/logo\.svg\)/);
});
