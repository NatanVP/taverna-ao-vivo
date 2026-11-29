import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, renameSync, statSync, openSync, closeSync, unlinkSync, constants } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateAndroidRelease } from '../server/android-updates.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apk = process.argv[2] && resolve(process.argv[2]);
if (!apk || !apk.endsWith('.apk')) throw new Error('Uso: node scripts/publish-android.mjs caminho.apk "Notas da atualização"');
const config = JSON.parse(readFileSync(join(root, 'android/release-config.json'), 'utf8'));
const sdk = process.env.ANDROID_HOME;
if (!sdk) throw new Error('Configure ANDROID_HOME.');
const tools = join(sdk, 'build-tools/36.0.0');
const certs = execFileSync(join(tools, 'apksigner'), ['verify', '--print-certs', apk], { encoding: 'utf8' });
const fingerprints = [...certs.matchAll(/Signer #\d+ certificate SHA-256 digest: ([a-f0-9]+)/g)].map(m => m[1]);
if (fingerprints.length !== 1 || fingerprints[0] !== config.certificateSha256) throw new Error('APK não assinado pela chave do Roda.');
const info = execFileSync(join(tools, 'aapt'), ['dump', 'badging', apk], { encoding: 'utf8' });
const match = /^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/m.exec(info);
if (!match || match[1] !== config.packageName || info.includes('application-debuggable')) throw new Error('Publique somente um APK release do Roda.');
const meta = validateAndroidRelease({ packageName: match[1], versionCode: Number(match[2]), versionName: match[3],
  size: statSync(apk).size, sha256: createHash('sha256').update(readFileSync(apk)).digest('hex'),
  minSdk: Number(/^sdkVersion:'(\d+)'/m.exec(info)?.[1]), notes: process.argv[3] || '' });
const directory = join(process.env.RODA_DATA ? resolve(process.env.RODA_DATA) : join(root, 'data'), 'releases', 'android');
mkdirSync(directory, { recursive: true, mode: 0o700 });
const lock = join(directory, '.publish.lock');
const fd = openSync(lock, 'wx', 0o600);
try {
  const latest = join(directory, 'latest.json');
  if (existsSync(latest)) {
    const previous = validateAndroidRelease(JSON.parse(readFileSync(latest, 'utf8')));
    if (meta.versionCode < previous.versionCode || (meta.versionCode === previous.versionCode && meta.sha256 !== previous.sha256)) throw new Error('A versão publicada precisa aumentar; não substitua um APK existente.');
  }
  const target = join(directory, `${meta.versionCode}.apk`);
  if (existsSync(target)) {
    if (createHash('sha256').update(readFileSync(target)).digest('hex') !== meta.sha256) throw new Error('Arquivo de versão existente divergente.');
  } else {
    const temporary = target + '.' + randomUUID() + '.tmp';
    copyFileSync(apk, temporary, constants.COPYFILE_EXCL);
    // Check the copied bytes too, then atomically expose the immutable release artifact.
    if (createHash('sha256').update(readFileSync(temporary)).digest('hex') !== meta.sha256) { unlinkSync(temporary); throw new Error('Falha ao copiar APK.'); }
    renameSync(temporary, target);
  }
  function writeAtomic(file) { const temporary = file + '.' + randomUUID() + '.tmp'; writeFileSync(temporary, JSON.stringify(meta, null, 2) + '\n', {mode:0o600,flag:'wx'}); renameSync(temporary, file); }
  writeAtomic(join(directory, `${meta.versionCode}.json`));
  writeAtomic(latest);
  console.log(`Roda Android ${meta.versionName} publicado (versão ${meta.versionCode}).`);
  console.log('Download privado: https://natan.tailcdc9d1.ts.net/api/updates/android/download');
} finally { closeSync(fd); unlinkSync(lock); }
