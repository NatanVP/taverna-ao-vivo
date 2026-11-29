// Builds public/vendor/emoji/emoji.json from the official Unicode and CLDR data (text only, nothing executed):
//   node scripts/gerar-emojis.mjs <emoji-test.txt> <annotations.json> <annotationsDerived.json>
// Sources and hashes: public/vendor/emoji/SOURCE.json.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const [testFile, annotationsFile, derivedFile] = process.argv.slice(2);
if (!derivedFile) { console.error('Uso: node scripts/gerar-emojis.mjs emoji-test.txt annotations.json annotationsDerived.json'); process.exit(1); }
const GROUPS = { 'Smileys & Emotion': 'Carinhas e emoções', 'People & Body': 'Pessoas', 'Animals & Nature': 'Animais e natureza', 'Food & Drink': 'Comida e bebida', 'Travel & Places': 'Viagens e lugares', 'Activities': 'Atividades', 'Objects': 'Objetos', 'Symbols': 'Símbolos', 'Flags': 'Bandeiras' };
const MAX_VERSION = 15.0; // Windows 11 and current Linux draw every emoji up to here.
const names = {};
for (const file of [annotationsFile, derivedFile]) {
  const json = JSON.parse(readFileSync(file, 'utf8'));
  const table = json.annotations?.annotations || json.annotationsDerived?.annotations || {};
  for (const [char, { default: keywords = [], tts = [] }] of Object.entries(table)) names[char] ||= { name: tts[0], keywords };
}
const lookup = char => names[char] || names[char.replaceAll('️', '')];

const groups = []; let current = null;
for (const line of readFileSync(testFile, 'utf8').split('\n')) {
  const group = line.match(/^# group: (.+)$/);
  if (group) { current = GROUPS[group[1]] ? [GROUPS[group[1]], []] : null; if (current) groups.push(current); continue; }
  const entry = line.match(/^[0-9A-F ]+;\s*fully-qualified\s*#\s*(\S+)\s+E(\d+\.\d+)\s/);
  if (!entry || !current) continue;
  const [, char, version] = entry;
  if (Number(version) > MAX_VERSION || /[\u{1F3FB}-\u{1F3FF}]/u.test(char)) continue;
  const info = lookup(char); if (!info?.name) continue;
  const keywords = info.keywords.filter(k => k !== info.name).join(' ');
  current[1].push(keywords ? [char, info.name, keywords] : [char, info.name]);
}
const hash = f => createHash('sha256').update(readFileSync(f)).digest('hex');
mkdirSync(new URL('../public/vendor/emoji/', import.meta.url), { recursive: true });
writeFileSync(new URL('../public/vendor/emoji/emoji.json', import.meta.url), JSON.stringify({ groups }));
writeFileSync(new URL('../public/vendor/emoji/SOURCE.json', import.meta.url), JSON.stringify({
  generator: 'scripts/gerar-emojis.mjs', maxEmojiVersion: MAX_VERSION, skinToneVariants: 'omitidas',
  sources: [
    { url: 'https://unicode.org/Public/emoji/15.1/emoji-test.txt', sha256: hash(testFile) },
    { url: 'https://raw.githubusercontent.com/unicode-org/cldr-json/46.0.0/cldr-json/cldr-annotations-full/annotations/pt/annotations.json', sha256: hash(annotationsFile) },
    { url: 'https://raw.githubusercontent.com/unicode-org/cldr-json/46.0.0/cldr-json/cldr-annotations-derived-full/annotationsDerived/pt/annotations.json', sha256: hash(derivedFile) },
  ],
  license: 'Unicode License v3 (dados Unicode e CLDR)',
}, null, 2) + '\n');
console.log(groups.map(([g, items]) => `${g}: ${items.length}`).join('\n'));
