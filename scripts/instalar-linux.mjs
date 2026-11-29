// Gera o app de computador para Linux e instala neste usuário (pasta comum, não AppImage):
// ~/.local/share/roda-desktop + atalho no menu. Uso: node scripts/instalar-linux.mjs
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The Wayland GlobalShortcuts portal identifies the app by <package name>.desktop; without that
// file it answers "An app id is required" and the soundboard shortcuts only work in focus.
export function desktopEntry({ name, exec }) {
  if (!/^[a-z0-9][a-z0-9.-]*$/.test(name)) throw new Error('Nome de app inválido.');
  if (!exec.startsWith('/') || /["'`$\\%\n]/.test(exec)) throw new Error('Caminho do app inválido.');
  return { file: `${name}.desktop`, text: ['[Desktop Entry]', 'Type=Application', 'Name=TAV', 'GenericName=Taverna Ao Vivo',
    'Comment=Chat e chamadas com os amigos', `Exec="${exec}"`, `Icon=${name}`, 'Terminal=false', 'Categories=Network;Chat;', 'StartupWMClass=Roda', ''].join('\n') };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url)), pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const share = join(homedir(), '.local/share'), target = join(share, 'roda-desktop'), apps = join(share, 'applications');
  if (spawnSync('pgrep', ['-x', 'Roda']).status === 0) { console.error('Feche o TAV antes de instalar.'); process.exit(1); }
  const built = spawnSync('npm', ['run', 'pack:linux'], { cwd: root, stdio: 'inherit' });
  if (built.status !== 0) process.exit(built.status || 1);
  if (existsSync(target)) { rmSync(target + '.anterior', { recursive: true, force: true }); renameSync(target, target + '.anterior'); }
  cpSync(join(root, 'dist/Roda-linux-x64'), target, { recursive: true });
  const entry = desktopEntry({ name: pkg.name, exec: join(target, 'Roda') });
  const icons = join(share, 'icons/hicolor/512x512/apps');
  mkdirSync(icons, { recursive: true }); cpSync(join(root, 'desktop/icon.png'), join(icons, `${pkg.name}.png`));
  mkdirSync(apps, { recursive: true }); writeFileSync(join(apps, entry.file), entry.text);
  // Older installs used roda.desktop; keep a single menu entry.
  const old = join(apps, 'roda.desktop');
  if (entry.file !== 'roda.desktop' && existsSync(old) && readFileSync(old, 'utf8').includes(join(target, 'Roda'))) rmSync(old);
  spawnSync('update-desktop-database', [apps]);
  console.log(`TAV ${pkg.version} instalada em ${target} (versão anterior em ${target}.anterior).`);
}
