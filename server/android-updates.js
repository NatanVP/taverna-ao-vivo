import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

export function validateAndroidRelease(value) {
  if (!value || value.packageName !== 'br.roda.app' || !Number.isSafeInteger(value.versionCode) || value.versionCode < 1 || value.versionCode > 2147483647 ||
      typeof value.versionName !== 'string' || !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(value.versionName) || value.versionName.length > 40 ||
      !Number.isSafeInteger(value.size) || value.size < 1 || value.size > 256 * 1024 * 1024 ||
      !Number.isSafeInteger(value.minSdk) || value.minSdk < 26 || value.minSdk > 100 ||
      typeof value.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(value.sha256)) throw new Error('Publicação Android inválida.');
  return { packageName: value.packageName, versionCode: value.versionCode, versionName: value.versionName,
    size: value.size, minSdk: value.minSdk, sha256: value.sha256,
    notes: typeof value.notes === 'string' ? value.notes.slice(0, 2000) : '',
    path: `/api/updates/android/files/${value.versionCode}.apk` };
}

export function installAndroidUpdates(app, directory) {
  async function release(version = 'latest') {
    const data = await readFile(join(directory, `${version}.json`), 'utf8');
    if (data.length > 16384) throw new Error('Metadados inválidos.');
    const meta = validateAndroidRelease(JSON.parse(data));
    if (version !== 'latest' && String(meta.versionCode) !== version) throw new Error('Versão divergente.');
    const file = join(directory, `${meta.versionCode}.apk`);
    if ((await stat(file)).size !== meta.size) throw new Error('Arquivo incompleto.');
    return { meta, file };
  }
  // Available before app login, but behind the server's canonical-host check and private VPN.
  // Only published APKs are exposed; no directory listing, signing keys or account data.
  app.get('/api/updates/android', async (req, res) => {
    try { res.json((await release()).meta); }
    catch (e) { if (e.code === 'ENOENT') res.status(204).end(); else res.status(503).json({ error: 'Atualização temporariamente indisponível.' }); }
  });
  const download = async (req, res, next) => {
    const version = req.params.version || 'latest';
    if (version !== 'latest' && !/^[1-9]\d{0,9}$/.test(version)) return res.status(404).end();
    try {
      const { meta, file } = await release(version);
      res.type('application/vnd.android.package-archive');
      res.download(file, `Roda-${meta.versionName}-Android.apk`, { cacheControl: false }, error => { if (error) next(error); });
    } catch (e) { res.status(e.code === 'ENOENT' ? 404 : 503).json({ error: 'Atualização indisponível.' }); }
  };
  app.get('/api/updates/android/download', download);
  app.get('/api/updates/android/files/:version.apk', download);
}
