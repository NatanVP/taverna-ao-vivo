const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const DEFAULT_SERVER = 'https://natan.tailcdc9d1.ts.net';
function executable() {
  // Never search PATH or the working directory for an elevated network client.
  const roots = [process.env.ProgramW6432, process.env.ProgramFiles].filter(Boolean);
  return roots.map(root => path.join(root, 'Tailscale', 'tailscale.exe')).find(file => fs.existsSync(file));
}
function run(file, args, timeout = 12000) {
  return new Promise((resolve, reject) => execFile(file, args, { timeout, windowsHide: true, maxBuffer: 1024 * 1024 }, (error, stdout) => {
    if (error) reject(new Error('O serviço da rede não respondeu. Abra o Tailscale e confira sua conexão.'));
    else resolve(stdout);
  }));
}
function safeAuthURL(value) {
  try { const u = new URL(value); return u.protocol === 'https:' && u.hostname === 'login.tailscale.com' && !u.username && !u.password ? u.href : null; } catch { return null; }
}
async function status() {
  if (process.platform !== 'win32') return { supported: false };
  const file = executable();
  if (!file) return { supported: true, installed: false, message: 'Instale o Tailscale usando o instalador do Roda.' };
  try {
    const state = JSON.parse(await run(file, ['status', '--json']));
    return { supported: true, installed: true, state: state.BackendState, ready: state.BackendState === 'Running', authURL: safeAuthURL(state.AuthURL), message: state.BackendState === 'Running' ? 'Rede privada conectada.' : 'Conecte sua conta à rede privada do grupo.' };
  } catch (error) { return { supported: true, installed: true, message: error.message }; }
}
async function prepare(shell) {
  const current = await status();
  if (!current.supported || !current.installed || current.ready) return current;
  const file = executable();
  if (['Stopped', 'NeedsLogin'].includes(current.state)) {
    // Preserve all existing preferences, routes and account selection.
    try { await run(file, ['up', '--timeout=8s'], 12000); } catch { /* Surface current state below. */ }
  }
  const next = await status();
  if (!next.ready) {
    if (next.authURL) await shell.openExternal(next.authURL);
    else {
      const gui = path.join(path.dirname(file), 'tailscale-ipn.exe');
      if (fs.existsSync(gui)) await shell.openPath(gui);
    }
  }
  return next;
}
module.exports = { DEFAULT_SERVER, status, prepare, safeAuthURL };
