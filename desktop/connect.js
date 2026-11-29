const server = document.querySelector('#server');
const error = document.querySelector('#error');
const network = document.querySelector('#network');
const networkButton = document.querySelector('#connect-network');
const enter = document.querySelector('#enter');
const params = new URLSearchParams(location.search), manual = params.has('manual'), failed = params.has('failed');
let busy = false, autoOpened = manual || failed, retryTimer, pending, retryAllowed = !manual;
const valid = value => { try { const u = new URL(value); return !u.username && !u.password && !u.search && !u.hash && u.pathname === '/' && (u.protocol === 'https:' || u.protocol === 'http:' && ['localhost','127.0.0.1'].includes(u.hostname)); } catch { return false; } };
try { const v = JSON.parse(sessionStorage.getItem('roda-connect-retry')); if (!manual && valid(v?.url)) pending = { url: v.url, attempt: Math.min(20, Math.max(0, Number(v.attempt) || 0)) }; } catch {}
function remember() { try { if (pending) sessionStorage.setItem('roda-connect-retry', JSON.stringify(pending)); else sessionStorage.removeItem('roda-connect-retry'); } catch {} }
function retry() {
  clearTimeout(retryTimer); if (!pending || !retryAllowed) return;
  error.textContent = 'Servidor indisponível. Tentando novamente…';
  retryTimer = setTimeout(() => connect(true), Math.min(30000, 2500 * 2 ** Math.min(4, Math.max(0, pending.attempt - 1))));
}
server.oninput = () => { void Promise.resolve(window.rodaDesktop.retryState?.(true)).catch(()=>{});clearTimeout(retryTimer); pending = null; autoOpened = true; remember(); };
if (manual) remember();
if (new URLSearchParams(location.search).has('failed')) error.textContent = 'Não foi possível abrir o servidor. Confira se o PC do Natan está ligado e se sua conta tem acesso à rede.';
async function connect(again = false) {
  if (busy) return;
  clearTimeout(retryTimer);
  if (!again) { retryAllowed = true; pending = valid(server.value) ? { url: server.value, attempt: 0 } : null; }
  const url = pending?.url || server.value; if (pending) pending.attempt++; remember();
  busy = true; enter.disabled = true; error.textContent = '';
  try {
    const result = await window.rodaDesktop.connect(url);
    if (result.error) { error.textContent = result.error; retry(); } else { pending = null; remember(); }
  } catch (e) { error.textContent = e.message; retry(); }
  finally { busy = false; enter.disabled = false; }
}
async function check(auto = false) {
  try {
    const state = await window.rodaDesktop.networkStatus();
    network.hidden = !state.supported;
    document.querySelector('#network-status').textContent = state.message || '';
    networkButton.hidden = !!state.ready;
    if (auto && state.ready && !autoOpened) { autoOpened = true; await connect(); }
  } catch (e) { error.textContent = e.message; }
}
networkButton.onclick = async () => {
  networkButton.disabled = true;
  try { await window.rodaDesktop.connectNetwork(); await check(true); }
  catch (e) { error.textContent = e.message; }
  finally { networkButton.disabled = false; }
};
document.querySelector('form').onsubmit = event => { event.preventDefault(); autoOpened = true; connect(); };
window.rodaDesktop.previous().then(async value => {
  try{const saved=await window.rodaDesktop.retryState?.(manual);if(!manual&&valid(saved?.url))pending={url:saved.url,attempt:Math.min(20,Math.max(0,Number(saved.attempt)||0))};}catch{}
  server.value = failed && pending ? pending.url : value;
  const initial = await window.rodaDesktop.networkStatus();
  if (!manual && !failed && initial.state === 'Stopped') await window.rodaDesktop.connectNetwork();
  if (failed && pending) retry();
  await check(!manual && !failed);
  setInterval(() => check(true), 4000);
});
