import { duckingControls } from './call-ducking.js';
import { openImageLightbox } from './image-lightbox.js';
import { createChannelMute } from './channel-mute.js';
import { createDrafts } from './chat-drafts.js';
import { messageText } from './message-links.js';
import { quoteDraft } from './quote.js';
import { noiseEngine, noiseNames, blockedNoise, browserNoiseFallback } from './noise-filter.js';
import {openSoundboard} from './soundboard.js';
import {createChatResize} from './chat-resize.js';
import {createPanelResize} from './panel-resize.js';
import { createMusic } from './music.js';
import { createParticipantMenu } from './participant-menu.js';
import { createAndroidCallBridge } from './android-call.js';
import { createLayoutControls } from './layout-controls.js';
import { createPeopleDrawer } from './people-drawer.js';
import { release, Microphone } from './call-audio.js';
import { cameraBackground } from './call-background.js';
import { Call } from './call.js';
import { createCallControls, createCallRejoinStatus, icon } from './call-controls.js';
import { openScreenPicker } from './screen-picker.js';
import { fitCallGrid } from './call-grid.js';
import { shortcutControl, startShortcuts } from './shortcuts.js';
import { openEmojiPicker } from './emoji-picker.js';
import { createUnread } from './unread.js';
import { createNotifier, notifySettings, setNotifySetting } from './notify.js';
const $ = s => document.querySelector(s);
try { document.documentElement.classList.toggle('reduce-motion', localStorage.getItem('roda-reduce-motion') === 'true'); } catch {}
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
let me, users = [], channels = [], current = 'geral', messages = [], presence = [], ws, peerId, rtcConfig, attachment, registering = false, reconnectTimer, typingTimer, toastTimer, searchQuery = '', searchRequest = 0;
let deliberateLogout = false, submitting = false, composerGeneration = 0, draftUser = '', draftChannel = '';
const drafts = createDrafts(), channelMute = createChannelMute();
function saveDraft(edited=false) { if (draftUser && draftChannel) drafts.write(draftUser, draftChannel, $('#message-input').value, edited); }
function closeDraft() { saveDraft(); composerGeneration++; attachmentUpload++; uploadPending=false; attachment=null; $('#attachment-preview').hidden=true; draftUser = draftChannel = ''; $('#message-input').value = ''; }
let authMeta = {};
let searchUi;
// In a call the chat may be a closed drawer: searching or jumping to a message opens it.
function revealChat() { if ($('#app').classList.contains('call-only')) $('#chat-toggle').click(); }
const messageSearch = { reset: () => searchUi?.reset(), update: (...args) => searchUi?.update(...args) };
$('#search-button').onclick = attempt(async () => { const owner = me?.id, channel = current, request = searchRequest; const { createMessageSearch } = await import('./message-search.js'); if (!appReady || owner !== me?.id || channel !== current || request !== searchRequest) return; if (!searchUi) { searchUi = createMessageSearch({ chat: $('#chat'), openButton: $('#search-button'), reveal: revealChat, apply: async q => { const request = ++searchRequest; searchQuery = q; try { await refreshMessages(true); } catch (e) { if (request === searchRequest) { messages = []; $('#load-older').hidden = true; renderMessages(); } throw e; } }, onError: toast }); searchUi.update([...$('#messages').children], searchQuery); } $('#search-button').onclick(); });
let pinsUi;
const pinnedMessages = { reset: () => pinsUi?.reset(), update: () => pinsUi?.update() };
const pinnedButton = el('button', '⌖'); pinnedButton.id = 'pinned-button'; pinnedButton.type = 'button'; pinnedButton.title = 'Mensagens fixadas'; pinnedButton.setAttribute('aria-label', 'Mensagens fixadas'); pinnedButton.setAttribute('aria-haspopup', 'dialog'); $('#search-button').before(pinnedButton);
pinnedButton.onclick = attempt(async () => { const owner = me?.id, channel = current, request = searchRequest; const { createPinnedMessages } = await import('./pinned-messages.js'); if (!appReady || owner !== me?.id || channel !== current || request !== searchRequest) return; if (!pinsUi) pinsUi = createPinnedMessages({ anchor: $('#search-button'), openButton: pinnedButton, getMessages: () => messages.filter(m => m.channel_id === current && (!searchQuery || m.content.toLowerCase().includes(searchQuery.toLowerCase()))), getTitle: () => $('#channel-title').textContent, getAuthor: id => user(id).name, hasOlder: () => messages[0]?.channel_id === current && !$('#load-older').hidden, loadOlder: () => $('#load-older').onclick(), isSearching: () => !!searchQuery, getRow: id => { const row = messageRows.get(id)?.row; if (!row?.isConnected) return null; revealChat(); return row; }, onError: toast }); pinnedButton.onclick(); });
const user = id => users.find(u => u.id === id) || { name: 'Pessoa removida', avatar: '◌', id };
function paintAvatar(node,u) { node.replaceChildren();if(/^\/api\/avatars\/[a-f0-9-]+\?v=[a-f0-9-]+$/.test(u.avatarUrl||'')){const img=el('img');img.src=u.avatarUrl;img.alt='';img.referrerPolicy='no-referrer';img.onerror=()=>node.replaceChildren(document.createTextNode(u.avatar||'◌'));node.append(img);}else node.textContent=u.avatar||'◌';return node; }
function avatarNode(u,tag='span'){return paintAvatar(el(tag,undefined,'avatar'),u);}
// Banner: uploaded image, else the chosen color, else the theme gradient from CSS.
function paintBanner(node,u,src=u.bannerUrl){node.replaceChildren();node.style.background=/^#[0-9a-f]{6}$/i.test(u.bannerColor||'')?u.bannerColor:'';if(src?.startsWith('blob:')||/^\/api\/banners\/[a-f0-9-]+\?v=[a-f0-9-]+$/.test(src||'')){const img=el('img');img.src=src;img.alt='';img.onerror=()=>img.remove();node.append(img);}return node;}
export function toast(text) { $('#toast').textContent = text; $('#toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').hidden = true, 5500); }
async function api(path, method = 'GET', body) {
  const headers = { 'X-Roda-Request': '1' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const r = await fetch('/api' + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const data = await r.json(); if (!r.ok) {const error=new Error(data.error || 'Não foi possível concluir.');error.status=r.status;throw error;} return data;
}
function attempt(fn) { return async (...args) => { try { await fn(...args); } catch (e) { toast(e.message); } }; }
function send(data) { if (ws?.readyState !== WebSocket.OPEN) throw new Error('A conexão caiu. Aguarde reconectar.'); ws.send(JSON.stringify(data)); }
const call = new Call({ send, toast, user, self: () => me, paintAvatar, container: $('#videos'), changed: updateCall });
const music = createMusic({api,call,toast});
window.addEventListener('roda-noise-changed',e=>{if(e.detail)call.settings.noiseFallback=e.detail;});
// Unread numbers and message notifications. `unread` exists while someone is logged in.
// A notification tapped before the app is ready waits in `pendingOpen` and wins over the initial channel.
let pendingOpen = null, appReady = false;
const openFromNotification = attempt(async id => { if (!channels.some(c => c.id === id)) channels = await api('/channels'); if (channels.some(c => c.id === id)) await selectChannel(id); });
const notifier = createNotifier({ openChannel: id => { if (appReady) void openFromNotification(id); else pendingOpen = id; } });
const sidebarBadge = el('span', undefined, 'unread-count'); sidebarBadge.setAttribute('aria-hidden', 'true'); $('#sidebar-toggle').append(sidebarBadge);
let unread = null;
const BASE_TITLE = document.title, badgeText = n => n > 99 ? '99+' : String(n);
const viewing = id => id === current && document.visibilityState === 'visible' && document.hasFocus();
function unreadChanged(total) {
  document.title = unread ? (total ? `(${total}) TAV` : 'TAV') : BASE_TITLE; sidebarBadge.textContent = total ? badgeText(total) : '';
  notifier.setUnread(total); renderNav();
}
function markCurrentRead() { const last = messages.at(-1); if (unread && last?.channel_id === current && viewing(current)) unread.markRead(current, last.created); }
document.addEventListener('visibilitychange', markCurrentRead); window.addEventListener('focus', markCurrentRead);
function notifyText(c, m) {
  const name = user(m.user_id).name;
  return { title: c.kind === 'dm' ? name : `${name} em ${c.kind === 'voice' ? c.name : '#' + c.name}`, body: m.content || (m.attachment ? 'Enviou um arquivo' : '') };
}
async function incomingMessage(m, isNew, active = () => true) {
  if (viewing(m.channel_id)) { if (m.user_id !== me.id) unread.markRead(m.channel_id, m.created); return; }
  if (!unread.receive(m, isNew)) return;
  if (!channels.some(c => c.id === m.channel_id)) { const list = await api('/channels'); if (!active()) return; channels = list; }
  const c = channels.find(c => c.id === m.channel_id), visible = document.visibilityState === 'visible';
  // In the voice room I am sitting in, the number is enough while I can see the app.
  if (!c || me.status === 'dnd' || channelMute.muted(me.id, c.id) || (visible && call.room === c.id)) return;
  // The page plays its own "tlim" while visible; hidden, the system notification makes the sound.
  notifier.notify({ channelId: c.id, ...notifyText(c, m), silent: visible || !notifySettings().sound });
  if (visible && c.id !== current) notifier.chime();
}
const callControls = createCallControls();
const rejoinStatus = createCallRejoinStatus({ before: $('#call-panel'), cancel: () => { cancelRejoin(); call.leave(); updateCall(); } });
const peopleDrawer = createPeopleDrawer();
const layoutControls = createLayoutControls();
fitCallGrid($('#videos'));
// Sound names for the "playing" badge on call tiles.
const soundNames = {};
async function loadSoundNames() { for (const s of await api('/sounds')) soundNames[s.id] = { name: s.name, emoji: s.icon ? null : s.emoji || '🔊', icon: s.icon || null }; call.render(); }
call.soundInfo = id => soundNames[id];
window.addEventListener('roda-sounds-changed', () => loadSoundNames().catch(() => {}));
window.addEventListener('roda-board-sounds', () => { call.render(); if ([...(call.boardSounds?.values() || [])].some(x => !soundNames[x.soundId])) loadSoundNames().catch(() => {}); });
// Soundboard shortcuts only act inside a call.
const syncShortcuts = startShortcuts({play:id=>call.room&&api(`/sounds/${id}/play`,'POST',{room:call.room}).catch(e=>toast(e.message)),stop:()=>call.room&&api('/sounds/stop','POST',{room:call.room}).catch(()=>{}),toast});
createPanelResize();
createChatResize();
const participantMenu = createParticipantMenu({ self: () => me, fill: fillParticipantControls, profile: id => profile(user(id)) });
const androidCall = createAndroidCallBridge({ stop: () => { cancelRejoin(); call.leave(); updateCall(); }, report: toast, toggleMute: attempt(() => call.toggleMic()), toggleDeafen: () => call.toggleDeafen(),
  devices: detail => import('./voice-profiles.js').then(m => m.headsetChanged({ call, detail, apply: patch => applySetting(patch, undefined, true), notify: toast })).catch(() => {}) });
// Pages inside the modal register cleanups (camera preview, mic meter) that run on close or when replaced.
let modalLeave = [];
function leaveModal() { const fns = modalLeave; modalLeave = []; for (const fn of fns) try { fn(); } catch {} }
$('#modal').addEventListener('close', leaveModal);
function modal(title) { leaveModal(); peopleDrawer.close(); $('#modal').classList.remove('card-mode', 'settings-mode'); $('#modal .settings-nav')?.remove(); $('#modal-title').textContent = title; $('#modal-content').replaceChildren(); if (!$('#modal').open) $('#modal').showModal(); return $('#modal-content'); }
$('#close-modal').onclick = () => $('#modal').close();
$('#modal').addEventListener('click', e => { if (e.target === $('#modal')) $('#modal').close(); });
function field(form, title, name, value = '', type = 'text', choose = 'Escolher arquivo') {
  const l = el('label', title); const i = el(type === 'textarea' ? 'textarea' : 'input'); i.name = name; i.value = value; if (type !== 'textarea') i.type = type; l.append(i); form.append(l);
  if (type === 'file') filePicker(i, choose, l);
  return i;
}
// The browser's own file control is unstyled and labelled in the system language.
function filePicker(input, choose, parent = input.parentElement) {
  input.hidden = true;
  const b = el('button', choose, 'file-button'); b.type = 'button'; b.onclick = () => input.click();
  const chosen = el('small', 'Nenhum arquivo escolhido', 'file-chosen');
  input.addEventListener('change', () => { chosen.textContent = input.files[0]?.name || 'Nenhum arquivo escolhido'; });
  parent.append(b, chosen);
}
function button(parent, label, fn, cls) { const b = el('button', label, cls); b.type = 'button'; b.onclick = attempt(fn); parent.append(b); return b; }
function titleFor(c) { if (!c) return ''; if (c.kind === 'dm') return user(JSON.parse(c.members).find(id => id !== me.id)).name; return c.name; }
function authMode(register) {
  registering = register; document.querySelectorAll('.register-only').forEach(n => n.hidden = !register);
  $('#auth-form').elements.name.required = register; $('#auth-form').elements.invite.required = register && authMeta.requireInvite !== false;
  $('#auth-form').elements.invite.closest('label').hidden = !register || authMeta.requireInvite === false;
  $('#auth-form').elements.password.minLength = register ? 8 : 1;
  $('#auth-form').elements.password.autocomplete = register ? 'new-password' : 'current-password';
  $('#auth-title').textContent = register ? 'Tem lugar para você.' : 'Bom te ver por aqui.';
  $('#auth-help').textContent = register ? (authMeta.requireInvite === false ? 'Escolha seu usuário, nome e uma senha de pelo menos 8 caracteres.' : 'Use seu convite e uma senha de pelo menos 8 caracteres.') : 'Entre para encontrar a galera.';
  $('#auth-submit').textContent = register ? 'Criar minha conta ↗' : 'Entrar na taverna ↗';
  $('#auth-toggle').textContent = register ? 'Já tenho conta · entrar' : authMeta.requireInvite === false ? 'Criar conta' : 'Tenho um convite · criar conta';
  $('#auth-error').textContent = '';
}
async function showAuth(){
  authMeta=await api('/meta');document.querySelectorAll('.test-profile-login').forEach(b=>b.hidden=!authMeta.testProfileEnabled);
  authMode(authMeta.setup);if(authMeta.setup)$('#auth-help').textContent=authMeta.requireInvite===false?'Crie a primeira conta administradora. Senha: 8 caracteres ou mais.':'Crie a conta administradora com o código do arquivo primeiro-convite.txt no computador anfitrião. Senha: 8 caracteres ou mais.';
}
async function enterTestProfile(event) {
  const button=event.currentTarget;button.disabled=true;
  try {
    const profile=await api('/test-profile','POST',{});
    deliberateLogout=true;clearTimeout(reconnectTimer);call.leave();
    if(ws){ws.onclose=null;ws.close();}
    me=profile;await start();toast('Perfil de teste ativo. As mensagens ficam salvas neste grupo.');
  }catch(e){toast(e.message);}finally{button.disabled=false;}
}
for(const button of document.querySelectorAll('.test-profile-login'))button.onclick=enterTestProfile;
$('#switch-test-profile').onclick=enterTestProfile;
$('#auth-toggle').onclick = () => authMode(!registering);
$('#auth-form').onsubmit = async e => {
  e.preventDefault(); $('#auth-submit').disabled = true; $('#auth-error').textContent = '';
  try { const data = Object.fromEntries(new FormData(e.target)); me = await api(registering ? '/register' : '/login', 'POST', data); e.target.reset(); await start(); }
  catch (e) { $('#auth-error').textContent = e.message; } finally { $('#auth-submit').disabled = false; }
};
async function start() {
  deliberateLogout = false;
  [users, channels, rtcConfig, authMeta] = await Promise.all([api('/users'), api('/channels'), api('/rtc'), api('/meta')]);
  $('#switch-test-profile').hidden=!authMeta.testProfileEnabled||me.authProvider==='test';
  $('#auth').hidden = true; $('#app').hidden = false;
  $('#my-name').textContent = me.name; statusDot(paintAvatar($('#my-avatar'),me),me);
  $('#invite').hidden = me.role !== 'admin'; $('#new-channel').hidden = me.role !== 'admin';
  $('#invite').textContent=authMeta.requireInvite===false?'↗ Compartilhar acesso':'↗ Convidar um amigo';
  unread = createUnread({ api, userId: me.id, onChange: unreadChanged }); connect(); renderNav(); renderPeople(); await selectChannel(channels.some(c => c.id === current) ? current : 'geral');
  appReady = true; if (pendingOpen) { const id = pendingOpen; pendingOpen = null; await openFromNotification(id); }
}
// Call survives a dropped socket: after reconnecting we rejoin the same room, mic mute and deafen kept (camera/screen do not come back).
// The intent lives until the rejoin succeeds, the user hangs up or logs out, or 3 minutes pass since the first drop.
const REJOIN_WINDOW_MS = 180000; let rejoin = null, rejoinTimer, rejoinBusy = false;
function cancelRejoin() { rejoin = null; rejoinStatus.update(null); clearTimeout(rejoinTimer); call.rejoining = false; if (!call.room && !call.joining) call.dropMic(); }
async function resumeCall() {
  const r = rejoin; if (!r || rejoinBusy) return;
  if (deliberateLogout || call.room || call.joining) { cancelRejoin(); return updateCall(); }
  rejoinBusy = true; r.phase = 'retornando à sala'; rejoinStatus.update(r);
  try { await call.join(r.room, rtcConfig); if (rejoin !== r || (!call.room && !call.joining)) return; if (r.muted) call.setMicEnabled(false); }
  catch (e) { if (rejoin === r && ws?.readyState === WebSocket.OPEN) { cancelRejoin(); toast(e.message); } }
  // A second drop cancelled this join and its welcome was skipped while busy: try again on the open socket.
  finally { rejoinBusy = false; updateCall(); if (rejoin === r && !call.room && !call.joining && ws?.readyState === WebSocket.OPEN) setTimeout(resumeCall); }
}
function connect() {
  clearTimeout(reconnectTimer); if (deliberateLogout) return;
  const connection = ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws`);
  connection.onopen = () => { if (ws !== connection) return; $('#connection').textContent = '● Conectado'; $('#connection').title = ''; $('#connection').classList.add('online'); if (idle) ws.send(JSON.stringify({ type: 'idle', idle: true })); };
  connection.onclose = e => {
    if (ws !== connection) return;
    $('#connection').textContent = 'Reconectando…'; $('#connection').title = 'Todo aventureiro volta…'; $('#connection').classList.remove('online');
    // Keep the intent to stay in the room; peers are closed clean now and the join is resent after the next welcome.
    // The Android service keeps running while we wait, since it cannot be restarted from the background.
    const rejoinRoom = call.room || (call.joining && call.pendingRoom), keepMic = !deliberateLogout && !!rejoinRoom;
    if (keepMic && !rejoin) {
      const r = rejoin = { room: rejoinRoom, deadline: Date.now() + REJOIN_WINDOW_MS, attempt: 0, muted: call.mic ? !call.mic.getAudioTracks()[0]?.enabled : false }; call.rejoining = true;
      rejoinTimer = setTimeout(() => { if (rejoin !== r) return; if (!call.room) call.leave(false); cancelRejoin(); updateCall(); toast('Você ficou muito tempo sem conexão e saiu da chamada.'); }, REJOIN_WINDOW_MS);
    }
    if (rejoin) rejoin.phase = 'aguardando conexão';
    call.leave(false, { keepMic: keepMic || !!rejoin }); updateCall(); hideIncoming();
    if (deliberateLogout) { cancelRejoin(); updateCall(); return; }
    if (e.code === 4001) { cancelRejoin(); updateCall(); showLoggedOut(); toast('Sua sessão terminou. Entre novamente.'); return; }
    const recover=async()=>{
      if(deliberateLogout)return;if(rejoin){rejoin.attempt++;rejoin.phase='conectando';rejoinStatus.update(rejoin);}let socket=ws;
      try {
        await api('/me');if(deliberateLogout||ws!==socket)return;
        if(ws.readyState===WebSocket.CLOSED){
          connect();socket=ws;
          await new Promise(resolve=>{
            const done=()=>{socket.removeEventListener('message',welcome);socket.removeEventListener('close',done);resolve();};
            const welcome=e=>{try{if(JSON.parse(e.data).type==='welcome')done();}catch{}};
            socket.addEventListener('message',welcome);socket.addEventListener('close',done,{once:true});
          });
        }
        if(deliberateLogout||ws!==socket||socket.readyState!==WebSocket.OPEN)return;
        await refreshMessages();markCurrentRead();
      } catch(e) {
        if(deliberateLogout||ws!==socket)return;
        if(e.status===401)showLoggedOut();else{toast('Todo aventureiro volta… reconectando à rede privada.');reconnectTimer=setTimeout(recover,5000);}
      }
    };
    reconnectTimer=setTimeout(recover,2500);
  };
  connection.onmessage = attempt(async e => {
    if (ws !== connection) return;
    const d = JSON.parse(e.data);
    if (d.type === 'message' && d.message.channel_id === current) recordHistory(d);
    if (d.type === 'message-deleted' && d.channelId === current) recordHistory({ deleted: true, id: d.id });
    if(d.type==='sound-play'&&d.room===call.room)void call.playSharedSound(d.soundId,d.userId).catch(e=>toast(e.message));
    if(d.type==='sound-stop'&&d.room===call.room)call.stopSound(d.userId);
    if(d.type==='sounds-changed')window.dispatchEvent(new Event('roda-sounds-changed'));
    if (d.type === 'welcome') { peerId = d.peerId; call.selfId = peerId; presence = d.presence; renderPeople(); resumeCall(); if (unread) { await unread.load(channels.map(c => c.id)); markCurrentRead(); } }
    if (d.type === 'presence') { presence = d.presence; renderPeople(); renderNav(); }
    if (d.type === 'presence-media') { const p = presence.find(x => x.peerId === d.peerId); if (p) { p.media = d.media; renderNav(); } }
    if (d.type === 'music') music.update(d.state);
    if (d.type === 'users-changed') { const list = await api('/users'); if (ws !== connection) return; users = list; me = users.find(u => u.id === me.id) || me; renderPeople(); renderNav(); renderMessages(); call.render(); $('#my-name').textContent=me.name;statusDot(paintAvatar($('#my-avatar'),me),me); }
    if (d.type === 'channels-changed') { const list = await api('/channels'); if (ws !== connection) return; channels = list; renderNav(); }
    if (d.type === 'message' && unread) { await incomingMessage(d.message, d.new === true, () => ws === connection); if (ws !== connection) return; }
    if (d.type === 'read') unread?.remoteRead(d.channelId, d.lastRead);
    if (d.type === 'message' && d.message.channel_id === current) { if (d.message.user_id !== me.id) layoutControls.noteMessage();
      const i = messages.findIndex(m => m.id === d.message.id); if (i < 0) messages.push(d.message); else messages[i] = d.message; renderMessages(true, d.message.user_id === me.id);
    }
    if (d.type === 'message-deleted' && d.channelId === current) { messages = messages.filter(m => m.id !== d.id); renderMessages(); }
    if (d.type === 'typing' && d.channelId === current && d.userId !== me.id) { $('#typing').textContent = `${user(d.userId).name} está digitando…`; clearTimeout(typingTimer); typingTimer = setTimeout(() => $('#typing').textContent = '', 2500); }
    if (['joined', 'peer-joined', 'peer-left', 'signal', 'media'].includes(d.type)) await call.handle(d);
    if (d.type === 'joined' && rejoin && call.room) { const back = call.room === rejoin.room; cancelRejoin(); if (back) toast('Você voltou à chamada. Religue a câmera e o compartilhamento de tela se quiser.'); }
    if (d.type === 'error') { toast(d.error); if (call.joining) { call.leave(false); cancelRejoin(); updateCall(); } }
    if (d.type === 'ring') showIncoming(d);
    if (d.type === 'ring-stop' && ringing?.room === d.room) hideIncoming();
    if (d.type === 'ring-result') toast(`${user(d.userId).name} ${d.result === 'declined' ? 'recusou a chamada' : 'não atendeu'}.`);
  });
}
// Incoming DM call. The server stops the ring on every device once one answers or declines.
let ringing = null;
function showIncoming(d) {
  ringing = d; const u = user(d.from); paintAvatar($('#incoming-call-avatar'), u);
  $('#incoming-call-title').textContent = `${u.name} está te ligando`;
  $('#incoming-call-note').textContent = call.room && call.room !== d.room ? 'Atender sai da chamada atual.' : 'Chamada na mensagem direta';
  $('#incoming-call').hidden = false;
  if (me.status !== 'dnd') call.sounds.startRing(call.settings);
}
function hideIncoming() { ringing = null; $('#incoming-call').hidden = true; call.sounds.stopRing(); }
$('#ring-decline').onclick = () => { const r = ringing; hideIncoming(); if (r) try { send({ type: 'ring-answer', room: r.room, accept: false }); } catch {} };
$('#ring-accept').onclick = attempt(async () => {
  const r = ringing; hideIncoming(); if (!r) return;
  if (!channels.some(c => c.id === r.room)) channels = await api('/channels');
  await selectChannel(r.room); await call.join(r.room, rtcConfig);
});
// The desktop app asks the page to choose a screen when the system did not (Windows, X11).
window.rodaMedia?.onPickSource?.(req => openScreenPicker({ modal, ...req }));
// Automatic away: ten minutes without touching the app (talking in a call counts as activity).
let lastActivity = Date.now(), idle = false;
function setIdle(value) { if (idle === value) return; idle = value; try { send({ type: 'idle', idle }); } catch {} }
for (const type of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']) window.addEventListener(type, () => { lastActivity = Date.now(); if (idle) setIdle(false); }, { passive: true });
setInterval(() => { if (call.speaking) lastActivity = Date.now(); if (!idle && Date.now() - lastActivity >= 600000) setIdle(true); }, 15000);
// Self panel at the bottom of the sidebar.
$('#self-mic').append(icon('mic')); $('#self-deafen').append(icon('headphones')); $('#self-settings').append(icon('settings'));
$('#self-mic').onclick = attempt(() => call.room ? call.toggleMic() : toast('Entre numa sala de voz para usar o microfone.'));
$('#self-deafen').onclick = () => call.toggleDeafen();
$('#self-settings').onclick = attempt(() => openSettings('voz'));
// Browsers keep audio locked until the first gesture; unlock it early so a ring can sound.
for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => void call.sounds.unlock(), { once: true });
function showLoggedOut() { searchRequest++; pinnedMessages.reset(); messageSearch.reset(); closeDraft(); appReady = false; unread = null; unreadChanged(0); participantMenu.close(); peopleDrawer.close(); deliberateLogout = true; cancelRejoin(); clearTimeout(reconnectTimer); call.leave(false); ws?.close(); $('#app').hidden = true; $('#auth').hidden = false; $('#modal').close();showAuth().catch(e=>toast(e.message)); }
const STATUS_LABEL = { online: 'Online', away: 'Ausente', dnd: 'Não perturbe', invisible: 'Invisível', offline: 'Offline' };
// What others see: offline without a connection, away when every device is idle, else the chosen status.
function statusOf(u) {
  if (u.id === me?.id && me.status === 'invisible') return 'invisible';
  const entries = presence.filter(p => p.userId === u.id);
  if (!entries.length) return 'offline';
  if (u.status === 'dnd' || u.status === 'away') return u.status;
  return entries.every(p => p.idle) ? 'away' : 'online';
}
function statusDot(node, u) { const s = statusOf(u), d = el('span', undefined, 'status-dot ' + s); d.title = STATUS_LABEL[s]; node.append(d); return node; }
function stateIcon(name, label) { const w = el('span', undefined, 'seat-icon is-muted'); w.setAttribute('role', 'img'); w.setAttribute('aria-label', label); w.title = label; w.append(icon(name)); return w; }
function renderNav() {
  for (const id of ['channels', 'voices', 'dms']) $('#' + id).replaceChildren();
  for (const c of channels) {
    const target = c.kind === 'voice' ? '#voices' : c.kind === 'dm' ? '#dms' : '#channels';
    const b = el('button', undefined, c.id === current ? 'selected' : '');
    if (c.kind === 'dm') { const other = user(JSON.parse(c.members).find(id => id !== me.id)); b.append(statusDot(avatarNode(other), other), el('span', titleFor(c))); }
    else { const mark = el('span', c.kind === 'voice' ? undefined : '#', 'nav-icon'); if (c.kind === 'voice') mark.append(icon('room')); b.append(mark, el('span', titleFor(c))); }
    // One click on a voice room joins it, like sitting down at the table.
    b.onclick = attempt(async () => { await selectChannel(c.id); if (c.kind === 'voice' && call.room !== c.id && !call.joining) await call.join(c.id, rtcConfig); });
    const n = unread?.count(c.id) ?? 0;
    if (n) { b.classList.add('has-unread'); b.setAttribute('aria-label', `${titleFor(c)}, ${n} não lidas`); b.append(el('span', badgeText(n), 'unread-count')); }
    $(target).append(b);
    const seated = c.kind === 'voice' ? presence.filter(p => p.room === c.id) : [];
    if (!seated.length) continue;
    const seats = el('div', undefined, 'voice-seats');
    for (const p of seated) {
      const u = user(p.userId), m = p.media || {}, seat = el('div', undefined, 'voice-seat'), av = avatarNode(u), states = el('span', undefined, 'seat-icons');
      if (m.speaking) av.classList.add('speaking');
      // The live badge counts who is watching; clicking it sits down in the room and opens the stream.
      if (m.screen) { const live = el('button', m.viewers ? `AO VIVO · 👁 ${m.viewers}` : 'AO VIVO', 'live-badge'); live.type = 'button'; live.title = `${u.name} está transmitindo · clique para assistir`; live.onclick = attempt(async () => { call.watchUser = u.id; if (call.room !== c.id) { await selectChannel(c.id); if (!call.joining) await call.join(c.id, rtcConfig); } else { await selectChannel(c.id); for (const peer of call.peers.values()) call.autoWatch(peer); } }); states.append(live); }
      if (m.deafened || !m.mic) states.append(stateIcon('mic', 'Microfone desligado')); if (m.deafened) states.append(stateIcon('headphones', 'Áudio desligado'));
      seat.dataset.callUser = u.id; seat.append(av, el('span', u.name), states); seats.append(seat);
    }
    $(target).append(seats);
  }
}
function renderPeople() {
  const states = new Map(users.map(u => [u.id, statusOf(u)]));
  const on = users.filter(u => states.get(u.id) !== 'offline'), off = users.filter(u => states.get(u.id) === 'offline');
  $('#people').replaceChildren(); $('#people-count').textContent = users.length; $('#online-summary').textContent = `${on.length} online`;
  for (const [title, list] of [['Na taverna', on], ['Fora', off]]) {
    if (list.length) $('#people').append(el('div', `${title} — ${list.length}`, 'people-group'));
    for (const u of list) {
      const s = states.get(u.id), room = presence.find(p => p.userId === u.id && p.room), c = room && channels.find(x => x.id === room.room);
      const b = el('button', undefined, `person ${s === 'offline' ? 'offline' : ''}`), info = el('span');
      info.append(el('strong', u.name + (u.id === me.id ? ' (você)' : '')), el('small', c ? (c.kind === 'voice' ? `Em ${c.name}` : 'Em chamada') : STATUS_LABEL[s]));
      b.dataset.callUser = u.id; b.append(statusDot(avatarNode(u), u), info); b.onclick = () => profile(u); $('#people').append(b);
    }
  }
  statusDot(paintAvatar($('#my-avatar'), me), me); $('#my-status').textContent = STATUS_LABEL[statusOf(me)];
}
async function selectChannel(id) {
  saveDraft(); draftUser = me.id; draftChannel = id; $('#message-input').value = drafts.read(me.id, id); $('#message-input').style.height = '';
  attachmentUpload++;uploadPending=false;composerGeneration++;current = id; searchRequest++; searchQuery = ''; messageSearch.reset(); pinnedMessages.reset(); attachment = null; $('#attachment-preview').hidden = true;
  const c = channels.find(c => c.id === id); $('#channel-title').textContent = titleFor(c);
  $('#welcome-title').textContent = c.kind === 'dm' ? `Sua conversa com ${titleFor(c)}` : c.kind === 'voice' ? c.name : `Boas-vindas ao canal #${c.name}`;
  $('#channel-subtitle').textContent = c.kind === 'dm' ? 'Uma conversa entre vocês.' : c.kind === 'voice' ? 'Chat da sala de voz' : '';
  $('#message-input').placeholder = c.kind === 'dm' ? `Conversar com ${titleFor(c)}` : c.kind === 'voice' ? `Conversar na ${c.name}` : `Conversar em #${c.name}`;
  $('#typing').textContent = ''; renderNav(); updateCall(); await refreshMessages(true); markCurrentRead();
}
// Socket events that land while a history request is in flight are replayed over its answer.
let historyLog = null, historyEpoch = 0;
const olderLogs = new Set();
function recordHistory(event) { historyLog?.push(event); for (const log of olderLogs) log.push(event); }
async function refreshMessages(toEnd = false) {
  historyEpoch++; olderLogs.clear();
  const id = current, q = searchQuery, log = historyLog = [];
  try {
    const data = await api(`/channels/${id}/messages?q=${encodeURIComponent(q)}`); if (id !== current || log !== historyLog) return;
    messages = data; for (const e of log) messages = e.deleted ? messages.filter(m => m.id !== e.id) : messages.some(m => m.id === e.message.id) ? messages.map(m => m.id === e.message.id ? e.message : m) : !messages.length || e.message.created >= messages.at(-1).created ? [...messages, e.message] : messages;
    $('#load-older').hidden = data.length < 100; renderMessages(true, toEnd);
  } finally { if (log === historyLog) historyLog = null; }
}
$('#load-older').onclick = attempt(async () => {
  if (!messages.length) return;
  const id = current, q = searchQuery, epoch = historyEpoch, owner = me.id, connection = ws, log = [], anchor = messages[0]; olderLogs.add(log);
  try {
    let older = await api(`/channels/${id}/messages?before=${anchor.created}${anchor.historyCursor?'&cursor='+encodeURIComponent(anchor.historyCursor):''}&q=${encodeURIComponent(q)}`);
    if (id !== current || q !== searchQuery || epoch !== historyEpoch || owner !== me?.id || connection !== ws || connection.readyState !== WebSocket.OPEN) return;
    const count = older.length;
    for (const e of log) older = e.deleted ? older.filter(m => m.id !== e.id) : older.map(m => m.id === e.message.id ? e.message : m);
    const have = new Set(messages.map(m => m.id)); messages = [...older.filter(m => !have.has(m.id)), ...messages]; $('#load-older').hidden = count < 100; renderMessages();
  } finally { olderLogs.delete(log); }
});
// Rows are rebuilt only when what they show changes, so images are not decoded again.
const messageRows = new Map();
function renderMessages(scroll = false, force = false) {
  const nearBottom = $('#chat').scrollHeight - $('#chat').scrollTop - $('#chat').clientHeight < 180;
  $('#welcome').hidden = !!searchQuery || messages.length > 0;
  const rows = []; let previous = null;
  for (const m of messages) {
    if (searchQuery && !m.content.toLowerCase().includes(searchQuery.toLowerCase())) continue;
    // Consecutive messages from the same person within five minutes share one header.
    const grouped = previous?.user_id === m.user_id && m.created - previous.created < 300000; previous = m;
    const u = user(m.user_id), key = JSON.stringify([grouped, m.content, m.edited, m.pinned, m.reactions, m.file, u.name, u.avatar, u.avatarUrl, me.id, me.role]);
    const cached = messageRows.get(m.id);
    if (cached?.key === key) { rows.push(cached.row); continue; }
    const row = el('article', undefined, grouped ? 'message grouped' : 'message'); row.dataset.id = m.id; messageRows.set(m.id, { key, row }); rows.push(row);
    const body = el('div', undefined, 'message-body'); const meta = el('div', undefined, 'message-meta');
    const author = el('button', undefined, 'message-author'); author.type = 'button'; author.append(el('strong', u.name)); author.onclick = () => profile(user(m.user_id));
    meta.append(author, el('time', new Date(m.created).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })));
    if (m.edited) meta.append(el('small', 'editada')); if (m.pinned) meta.append(el('span', 'FIXADA', 'badge'));
    body.append(meta, messageText(m.content));
    if (m.file) { const a = el('a', `↓ ${m.file.name} · ${(m.file.size / 1024).toFixed(0)} KB`, 'file-link'); a.href = '/api/files/' + m.file.id; a.download = m.file.name; body.append(a); }
    const reactions = el('div', undefined, 'message-reactions'), actions = el('div', undefined, 'message-actions');
    for (const emoji of [...new Set(m.reactions.map(r => r.emoji))]) button(reactions, `${emoji} ${m.reactions.filter(r => r.emoji === emoji).length}`, () => api(`/messages/${m.id}/reactions`, 'POST', { emoji }), m.reactions.some(r => r.emoji === emoji && r.user_id === me.id) ? 'reacted' : '');
    if (reactions.children.length) body.append(reactions);
    const react = button(actions, '☺', () => openEmojiPicker(react, emoji => api(`/messages/${m.id}/reactions`, 'POST', { emoji }).catch(e => toast(e.message)))); react.title = 'Reagir'; react.setAttribute('aria-label', 'Reagir');
    button(actions, 'Citar', () => quoteMessage(m));
    if (m.user_id === me.id) button(actions, 'Editar', () => { const box = modal('Editar mensagem'); const f = el('form'); const input = field(f, 'Mensagem', 'content', m.content, 'textarea'); input.maxLength = 8000; const b = el('button', 'Salvar', 'primary'); f.append(b); f.onsubmit = attempt(async e => { e.preventDefault(); await api(`/messages/${m.id}`, 'PATCH', { content: input.value }); $('#modal').close(); }); box.append(f); });
    if (m.user_id === me.id || me.role === 'admin') button(actions, 'Apagar', () => { const box = modal('Apagar mensagem?'); box.append(el('p', 'Esta mensagem será removida para todos.')); button(box, 'Apagar', async () => { await api(`/messages/${m.id}`, 'DELETE'); $('#modal').close(); }, 'danger'); });
    if (me.role === 'admin') button(actions, m.pinned ? 'Desafixar' : 'Fixar', () => api(`/messages/${m.id}`, 'PATCH', { pinned: !m.pinned }));
    // A server started before the image flag existed omits it: keep trying the preview then.
    if(m.file&&m.file.image!==false){
      const img=el('img',undefined,'chat-image');img.alt=m.file.name;img.loading='eager';img.decoding='async';
      img.onload=()=>{if(scroll&&nearBottom)$('#chat').scrollTop=$('#chat').scrollHeight;};
      img.onerror=()=>{img.hidden=true;};
      img.tabIndex=0;img.setAttribute('role','button');img.setAttribute('aria-label','Abrir imagem: '+m.file.name);
      img.onclick=()=>openImageLightbox(img,m.file);img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openImageLightbox(img,m.file);}};
      img.src='/api/files/'+m.file.id+'/preview';body.insertBefore(img,body.querySelector('.file-link'));
    }
    const face = avatarNode(u, 'button'); face.type = 'button'; face.tabIndex = -1; face.setAttribute('aria-label', `Perfil de ${u.name}`); face.onclick = () => profile(user(m.user_id));
    body.append(actions); row.append(face, body);
  }
  $('#messages').replaceChildren(...rows);
  messageSearch.update(rows, searchQuery); pinnedMessages.update();
  const shown = new Set(messages.map(m => m.id)); for (const id of messageRows.keys()) if (!shown.has(id)) messageRows.delete(id);
  if (scroll && (force || nearBottom)) $('#chat').scrollTop = $('#chat').scrollHeight;
}
function quoteMessage(m) {
  // Rows of the previous conversation stay on screen while the next one loads.
  if (m.channel_id !== current) return;
  const input = $('#message-input'), text = quoteDraft(input.value, m, user(m.user_id).name);
  if (text === null) throw new Error('A citação não cabe: a mensagem passaria de 8000 caracteres.');
  input.value = text; input.dispatchEvent(new Event('input')); input.focus(); input.setSelectionRange(text.length, text.length); input.scrollTop = input.scrollHeight;
}
$('#composer').onsubmit = attempt(async e => {
  e.preventDefault();if(submitting)return;if(uploadPending)throw new Error('Aguarde o envio do anexo terminar.'); const input = $('#message-input'); const content = input.value, channel = current, owner = me.id, sentAttachment = attachment, generation = composerGeneration; if (!content.trim() && !sentAttachment) return; saveDraft(); const revision = drafts.version(owner, channel);
  const b = $('#composer button[type="submit"]'); submitting=true;b.disabled=true;
  try {
    if (!await music.command(content, sentAttachment)) await api(`/channels/${channel}/messages`, 'POST', { content, attachment: sentAttachment?.id });
    const cleared = drafts.sent(owner, channel, content, revision);
    if (me?.id === owner && current === channel) { if (cleared && input.value === content) { input.value = ''; input.style.height = ''; } if (generation === composerGeneration && attachment === sentAttachment) { attachment = null; $('#attachment-preview').hidden = true; } }
  } finally { submitting=false;b.disabled=false; }
});
let lastTyping = 0;
$('#message-input').oninput = () => { saveDraft(true); const input = $('#message-input'); input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 140) + 'px'; if (Date.now() - lastTyping > 1500 && ws?.readyState === 1) { send({ type: 'typing', channelId: current }); lastTyping = Date.now(); } };
$('#message-input').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#composer').requestSubmit(); } };
$('#emoji-button').onclick = attempt(() => openEmojiPicker($('#emoji-button'), emoji => { const input = $('#message-input'), at = input.selectionStart ?? input.value.length; input.setRangeText(emoji, at, input.selectionEnd ?? at, 'end'); input.dispatchEvent(new Event('input')); input.focus(); }));
$('#attach-button').onclick = () => $('#file-input').click();
let attachmentUpload=0,uploadPending=false;
async function uploadFile(channel, file) {
  const r = await fetch(`/api/channels/${channel}/files`, { method: 'POST', headers: { 'X-Roda-Request': '1', 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) }, body: file });
  const data = await r.json(); if (!r.ok) throw new Error(data.error); return data;
}
async function attachFile(file) {
  if (!file) return; if (file.size > 20 * 1024 * 1024) throw new Error('O limite por arquivo é 20 MB nesta versão.');
  const upload=++attachmentUpload;
  uploadPending=true;try {
  const id = current, owner = me.id; const data = await uploadFile(id, file); if (me?.id !== owner || current !== id || upload !== attachmentUpload) return;
  attachment = data; $('#attachment-preview').replaceChildren(el('span', `Anexo: ${file.name}`)); button($('#attachment-preview'), '× Remover', () => { attachment = null; $('#attachment-preview').hidden = true; }); $('#attachment-preview').hidden = false;
  }finally{if(upload===attachmentUpload)uploadPending=false;}
}
$('#file-input').onchange=attempt(async e=>{await attachFile(e.target.files[0]);e.target.value='';});
$('#message-input').addEventListener('paste',e=>{const files=[...(e.clipboardData?.items||[])].filter(i=>i.kind==='file'&&i.type.startsWith('image/')).map(i=>i.getAsFile()).filter(Boolean);if(!files.length)return;e.preventDefault();attempt(()=>attachFile(files[0]))();});
const conversationMenu = el('button', '⋯'); conversationMenu.type = 'button'; conversationMenu.title = 'Opções da conversa'; conversationMenu.setAttribute('aria-label', 'Opções da conversa'); conversationMenu.setAttribute('aria-haspopup', 'dialog'); $('#search-button').before(conversationMenu);
conversationMenu.onclick = () => {
  if (!me) return; const id = current, owner = me.id, c = channels.find(c => c.id === id); if (!c) return;
  const box = modal('Opções da conversa'), muted = channelMute.muted(owner, id); box.append(el('p', titleFor(c)));
  button(box, muted ? 'Reativar notificações' : 'Silenciar notificações', () => { if (me?.id !== owner) return; channelMute.set(owner, id, !muted); $('#modal').close(); toast(muted ? 'Notificações reativadas.' : 'Conversa silenciada neste aparelho.'); });
  box.append(el('p', 'Só neste aparelho. As mensagens continuam contando como não lidas.'));
};
$('#new-channel').onclick = () => { const box = modal('Novo canal'); const f = el('form'); const n = field(f, 'Nome', 'name'); const l = el('label','Tipo'); const s = el('select'); for (const [v,t] of [['text','Texto'],['voice','Voz e vídeo']]) { const o = el('option',t); o.value=v; s.append(o); } l.append(s); f.append(l); const b = el('button','Criar canal','primary'); f.append(b); f.onsubmit = attempt(async e => { e.preventDefault(); const c = await api('/channels','POST',{name:n.value,kind:s.value}); channels = await api('/channels'); $('#modal').close(); await selectChannel(c.id); }); box.append(f); };
$('#invite').onclick = attempt(async () => { const d = await api('/invites','POST',{}); const box = modal('Chama mais um amigo'); if(d.requireInvite===false){box.append(el('p','Com o Tailscale conectado à rede do grupo, abra este endereço e escolha Criar conta.'),el('p',d.url,'invite-code'));button(box,'Copiar endereço',async()=>{await navigator.clipboard.writeText(d.url);toast('Endereço copiado.');},'primary');return;} box.append(el('p','Este convite vale por 24 horas e permite criar uma conta. Envie também o endereço privado do seu servidor.'),el('p',d.invite,'invite-code')); button(box,'Copiar convite',async () => { await navigator.clipboard.writeText(d.invite); toast('Convite copiado.'); },'primary'); });
function cardNode(u, bannerSrc) {
  const card=el('div',undefined,'profile-card'), face=avatarNode(u,'div'), info=el('div',undefined,'profile-card-info');
  face.classList.add('profile-card-avatar');
  info.append(el('h3',u.name,'profile-card-name'),el('p',u.title||'','profile-card-title'),el('p',`@${u.username}`,'profile-card-handle'));
  card.append(paintBanner(el('div',undefined,'profile-banner'),u,bannerSrc),face,info);return card;
}
function profile(u) {
  const box = modal(u.name); $('#modal').classList.add('card-mode');
  const card = cardNode(u), info = card.querySelector('.profile-card-info'), s = statusOf(u);
  statusDot(card.querySelector('.profile-card-avatar'), u); info.querySelector('.profile-card-title').hidden = !u.title;
  info.append(el('p', u.id === me.id ? STATUS_LABEL[s] : STATUS_LABEL[s === 'invisible' ? 'offline' : s], 'profile-card-status'), el('p', u.bio || 'Ainda sem bio.', 'profile-card-bio'));
  const actions = el('div', undefined, 'profile-card-actions'); card.append(actions); box.append(card);
  if (u.id === me.id) return button(actions, 'Editar perfil', () => openSettings('perfil'), 'primary');
  button(actions,'Enviar mensagem',async () => { const c=await api('/dm','POST',{userId:u.id}); channels=await api('/channels'); $('#modal').close(); await selectChannel(c.id); },'primary');
  if(me.role==='admin') button(actions,'Remover acesso',() => { const b=modal(`Remover ${u.name}?`); b.append(el('p','A pessoa perderá acesso às conversas e chamadas.')); button(b,'Remover acesso',async()=>{await api(`/users/${u.id}`,'DELETE');$('#modal').close();},'danger'); },'danger');
}
function profilePage(box) {
  const f=el('form');
  let photo, removePhoto=false, previewUrl, selection=0, banner, removeBanner=false, bannerPreview, bannerSelection=0, colorChosen=!!me.bannerColor;
  const card=cardNode(me);card.classList.add('editor-preview');f.append(card);
  const preview=card.querySelector('.profile-card-avatar'), bannerNode=card.querySelector('.profile-banner');
  const draft=()=>({...me,bannerColor:colorChosen?color.value:null});
  const repaintBanner=()=>paintBanner(bannerNode,draft(),removeBanner?null:bannerPreview||me.bannerUrl);
  const picker=field(f,'Foto de perfil','photo','','file','Escolher foto');picker.accept='image/png,image/jpeg,image/webp,image/gif';
  f.append(el('small','PNG, JPG, WebP ou GIF até 10 MB. Recorte central quadrado; GIF permanece animado (até 5 MB e 1024×1024).'));
  const clearPreview=()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;};
  const clearBanner=()=>{if(bannerPreview)URL.revokeObjectURL(bannerPreview);bannerPreview=null;};
  modalLeave.push(()=>{selection++;bannerSelection++;clearPreview();clearBanner();});
  const remove=button(f,'Remover foto personalizada',()=>{selection++;clearPreview();photo=null;removePhoto=true;picker.value='';paintAvatar(preview,{...me,avatar:avatar.value,avatarUrl:null});remove.hidden=true;b.disabled=false;});
  remove.hidden=!me.customAvatar;
  const bannerPicker=field(f,'Banner','banner','','file','Escolher banner');bannerPicker.accept='image/png,image/jpeg,image/webp,image/gif';
  f.append(el('small','Imagem recortada em 5:2 (960×384). GIF permanece animado (até 5 MB e 1500×1000).'));
  const removeBannerButton=button(f,'Remover banner',()=>{bannerSelection++;clearBanner();banner=null;removeBanner=true;bannerPicker.value='';repaintBanner();removeBannerButton.hidden=true;b.disabled=false;});
  removeBannerButton.hidden=!me.bannerUrl;
  const color=field(f,'Cor do banner (sem imagem)','bannerColor',me.bannerColor||'#4a3428','color');
  color.oninput=()=>{colorChosen=true;repaintBanner();defaultColor.hidden=false;};
  const defaultColor=button(f,'Usar cor padrão',()=>{colorChosen=false;repaintBanner();defaultColor.hidden=true;});defaultColor.hidden=!colorChosen;
  const name=field(f,'Nome','name',me.name);name.maxLength=40;
  name.oninput=()=>{card.querySelector('.profile-card-name').textContent=name.value;};
  const title=field(f,'Título (opcional)','title',me.title||'');title.maxLength=40;title.placeholder='Barda de nível 7';
  title.oninput=()=>{card.querySelector('.profile-card-title').textContent=title.value;};
  const avatar=field(f,'Avatar alternativo (emoji)','avatar',me.avatar);avatar.type='hidden';
  const avatarLabel=avatar.closest('label'),chooseAvatar=button(f,`${me.avatar||'🌿'} Escolher emoji`,()=>openEmojiPicker(chooseAvatar,e=>{avatar.value=e;chooseAvatar.textContent=`${e} Escolher emoji`;avatar.oninput?.();b.disabled=false;}));chooseAvatar.classList.add('emoji-choice');avatarLabel.after(chooseAvatar);
  avatar.oninput=()=>{if(!photo&&(removePhoto||!me.avatarUrl))paintAvatar(preview,{avatar:avatar.value});};
  field(f,'Bio','bio',me.bio,'textarea').maxLength=300;
  const l=el('label','Status'); const s=el('select'); s.name='status'; for(const [v,t] of [['online','Online'],['away','Ausente'],['dnd','Não perturbe'],['invisible','Invisível']]) {const o=el('option',t);o.value=v;o.selected=v===me.status;s.append(o);} l.append(s);f.append(l);
  const b=el('button','Salvar perfil','primary');f.append(b);
  picker.onchange=attempt(async()=>{
    const file=picker.files[0],version=++selection;if(!file)return;
    b.disabled=true;
    try {
      if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)||file.size>10*1024*1024)throw new Error('Escolha PNG, JPG, WebP ou GIF de até 10 MB.');
      let blob;
      if(file.type==='image/gif'){if(file.size>5*1024*1024)throw new Error('Use um GIF de até 5 MB.');blob=file;}else{
      const bitmap=await createImageBitmap(file);
      try {
        const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
        const size=Math.min(bitmap.width,bitmap.height);
        canvas.getContext('2d').drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,512,512);
        blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      } finally {bitmap.close();}
      }
      if(!blob||(blob.type!=='image/gif'&&blob.size>1024*1024))throw new Error('Não foi possível preparar essa foto. Escolha outra imagem.');
      if(version!==selection)return;
      clearPreview();photo=blob;removePhoto=false;previewUrl=URL.createObjectURL(blob);
      const img=el('img');img.src=previewUrl;img.alt='Prévia da foto de perfil';preview.replaceChildren(img);remove.hidden=false;
    } finally {if(version===selection)b.disabled=false;}
  });
  bannerPicker.onchange=attempt(async()=>{
    const file=bannerPicker.files[0],version=++bannerSelection;if(!file)return;
    b.disabled=true;
    try {
      if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)||file.size>10*1024*1024)throw new Error('Escolha PNG, JPG, WebP ou GIF de até 10 MB.');
      let blob;
      if(file.type==='image/gif'){if(file.size>5*1024*1024)throw new Error('Use um GIF de até 5 MB.');blob=file;}else{
      const bitmap=await createImageBitmap(file);
      try {
        const canvas=document.createElement('canvas');canvas.width=960;canvas.height=384;
        const w=Math.min(bitmap.width,bitmap.height*2.5),h=w/2.5;
        canvas.getContext('2d').drawImage(bitmap,(bitmap.width-w)/2,(bitmap.height-h)/2,w,h,0,0,960,384);
        blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      } finally {bitmap.close();}
      }
      if(!blob||(blob.type!=='image/gif'&&blob.size>2*1024*1024))throw new Error('Não foi possível preparar esse banner. Escolha outra imagem.');
      if(version!==bannerSelection)return;
      clearBanner();banner=blob;removeBanner=false;bannerPreview=URL.createObjectURL(blob);repaintBanner();removeBannerButton.hidden=false;
    } finally {if(version===bannerSelection)b.disabled=false;}
  });
  f.onsubmit=attempt(async e=>{
    e.preventDefault();b.disabled=true;picker.disabled=true;remove.disabled=true;
    try {
      const data=Object.fromEntries(new FormData(f));delete data.photo;delete data.banner;data.bannerColor=colorChosen?color.value:'';
      me=await api('/profile','PATCH',data);
      if(photo){
        const response=await fetch('/api/profile/photo',{method:'PUT',headers:{'Content-Type':photo.type,'X-Roda-Request':'1'},body:photo});
        const result=await response.json();if(!response.ok)throw new Error(result.error||'Não foi possível salvar a foto.');me=result;
      }else if(removePhoto)me=await api('/profile/photo','DELETE');
      if(banner){
        const response=await fetch('/api/profile/banner',{method:'PUT',headers:{'Content-Type':banner.type,'X-Roda-Request':'1'},body:banner});
        const result=await response.json();if(!response.ok)throw new Error(response.status===404?'O servidor ainda não aceita banner. Peça para reiniciá-lo.':result.error||'Não foi possível salvar o banner.');me=result;
      }else if(removeBanner&&me.bannerUrl)me=await api('/profile/banner','DELETE');
      $('#my-name').textContent=me.name;statusDot(paintAvatar($('#my-avatar'),me),me);toast('Perfil salvo.');
    }finally{b.disabled=false;picker.disabled=false;remove.disabled=false;}
  });box.append(f);
}
function accountPage(box) {
  const who=el('div',undefined,'account-summary');who.append(avatarNode(me,'div'));const text=el('div');text.append(el('strong',me.name),el('p',`@${me.username}`));who.append(text);box.append(who);
  box.append(el('p',{local:'Entrada com usuário e senha do TAV.',test:'Perfil de teste deste computador, sem senha.'}[me.authProvider]||''));
  if(me.authProvider!=='local')return;
  box.append(el('h3','Trocar senha'));
  const f=el('form');field(f,'Senha atual','current','','password');field(f,'Nova senha (8 caracteres ou mais)','password','','password').minLength=8;
  f.append(el('small','As outras sessões abertas serão encerradas.'));
  const b=el('button','Trocar senha','primary');f.append(b);f.onsubmit=attempt(async e=>{e.preventDefault();await api('/password','POST',Object.fromEntries(new FormData(f)));$('#modal').close();toast('Senha alterada. Entre novamente.');showLoggedOut();});box.append(f);
}
$('#my-profile').onclick=()=>openSettings('perfil');
// Every control applies at once; changes run one after another so the microphone is not reopened in parallel.
let applying=Promise.resolve();
function applySetting(patch,sync,auto){if(!auto)call.noteManual?.(Object.keys(patch));applying=applying.then(async()=>{const errors=await call.configure(patch);if(errors?.length)sync?.();}).catch(e=>toast(e.message));return applying;}
function settingControls(f){
  const sync=()=>{for(const n of f.querySelectorAll('[name]'))if(n.name in call.settings){if(n.type==='checkbox')n.checked=!!call.settings[n.name];else if(n.type!=='file'){n.value=call.settings[n.name];const shown=n.type==='range'&&n.parentNode.querySelector('output');if(shown)shown.textContent=String(call.settings[n.name]);}}};
  const apply=patch=>applySetting(patch,sync);
  return {apply,sync,
    select(label,key,entries){const l=el('label',label),node=el('select');node.name=key;for(const [v,t]of entries){const o=el('option',t);o.value=v;o.selected=String(call.settings[key])===v;node.append(o);}node.onchange=()=>apply({[key]:node.value});l.append(node);f.append(l);return node;},
    check(title,key){const l=el('label',undefined,'checkbox-label'),i=el('input');i.type='checkbox';i.name=key;i.checked=!!call.settings[key];i.onchange=()=>apply({[key]:i.checked});l.append(i,document.createTextNode(title));f.append(l);return i;},
    range(title,key,min,max,step=1){const l=el('label',title+' '),output=el('output',String(call.settings[key])),i=el('input');let timer;i.type='range';i.name=key;i.min=min;i.max=max;i.step=step;i.value=call.settings[key];i.oninput=()=>{output.textContent=i.value;clearTimeout(timer);timer=setTimeout(()=>apply({[key]:i.value}),200);};l.append(output,i);f.append(l);return i;},
    section(title){f.append(el('h3',title));},
    note(text){f.append(el('p',text));}};
}
async function voicePage(f){
  let processor,meterTimer,opening=false,generation=0;const stop=()=>{generation++;processor?.close();processor=null;clearInterval(meterTimer);};modalLeave.push(stop);
  let devices=[];try{devices=await navigator.mediaDevices.enumerateDevices();}catch{}
  if(generation||!f.isConnected)return;
  const c=settingControls(f);
  const help=el('div');f.append(help);
  c.section('Dispositivos');
  if(window.rodaCall?.postMessage) c.check('Viva-voz (alto-falante do celular)','speakerphone');
  c.select('Microfone','micDevice',[['','Padrão'],...devices.filter(d=>d.kind==='audioinput').map((d,i)=>[d.deviceId,d.label||`Microfone ${i+1}`])]);
  c.select('Saída de áudio','outputDevice',[['','Padrão'],...devices.filter(d=>d.kind==='audiooutput').map((d,i)=>[d.deviceId,d.label||`Saída ${i+1}`])]);
  c.range('Volume do microfone (%)','inputVolume',0,200);c.range('Volume recebido (%)','outputVolume',0,400);
  if(window.rodaCall?.postMessage) c.range('Amplificação das vozes no celular (%)','mobileVoiceBoost',100,300);
  c.section('Teste do microfone');c.note('Testa a voz: fale algo e veja o medidor subir.');
  const meter=el('meter');meter.min=-100;meter.max=0;meter.value=-100;meter.setAttribute('aria-label','Nível do microfone');
  const test=button(f,'Testar microfone',async()=>{
    if(opening)return;
    if(processor){stop();meter.value=-100;test.textContent='Testar microfone';return;}
    opening=true;const token=generation;let raw,mic;
    try {
      const cfg={...call.settings};raw=await navigator.mediaDevices.getUserMedia({audio:{deviceId:cfg.micDevice?{exact:cfg.micDevice}:undefined,noiseSuppression:noiseEngine(cfg)==='standard'&&cfg.noise,channelCount:1,echoCancellation:browserNoiseFallback(cfg)||cfg.echo,autoGainControl:cfg.autoGain}});
      if(token!==generation||!$('#modal').open||!f.isConnected){release(raw);return;}
      processor=mic=new Microphone(raw,cfg,()=>{},toast);await mic.start();
      if(token!==generation||!$('#modal').open||!f.isConnected){mic.close();return;}
      meterTimer=setInterval(()=>meter.value=processor?.level??-100,100);test.textContent='Parar teste';
    } catch(e){mic?.close();release(raw);if(processor===mic)processor=null;if(token===generation)throw e;}
    finally{opening=false;}
  });f.append(meter);
  duckingControls(c);
  c.section('Processamento da voz');
  c.check('Nivelar volume das vozes recebidas','voiceLeveler');
  c.note('Deixa a voz de cada pessoa num volume alto e parecido, mesmo com microfone fraco.');
  const engine=c.select('Filtro de ruído','noiseEngine',[['standard','Padrão do navegador'],['rnnoise','RNNoise'],['deepfilter','DeepFilterNet 3']]);
  c.note('RNNoise e DeepFilterNet processam o microfone neste aparelho. DeepFilterNet usa mais processamento e baixa o modelo na primeira utilização.');
  const effective=el('p');effective.id='noise-effective';effective.setAttribute('role','status');f.append(effective);
  const paintNoise=()=>{const mic=processor||call.mic?.rodaMicrophone,actual=mic?mic.effectiveEngine:noiseEngine(call.settings),blocked=blockedNoise(call.settings),off=mic?actual==='standard'&&mic.raw.getAudioTracks()[0]?.getSettings().noiseSuppression!==true:!call.settings.noise;effective.textContent=`${mic?'Filtro efetivo':'Filtro ao iniciar'}: ${off?'Supressão desligada':actual?noiseNames[actual]:'Alternando…'}.${blocked.length?' Evitados neste aparelho: '+blocked.map(e=>noiseNames[e]).join(', ')+'.':''}`;};
  window.addEventListener('roda-noise-changed',paintNoise);modalLeave.push(()=>window.removeEventListener('roda-noise-changed',paintNoise));paintNoise();
  button(f,'Tentar filtros novamente',async()=>{const testing=!!processor;if(testing){stop();meter.value=-100;test.textContent='Testar microfone';}await c.apply({noiseFallback:{blocked:[]}});if(testing&&f.isConnected)await test.onclick();paintNoise();});

  const noise=c.check('Supressão de ruído','noise');c.check('Cancelamento de eco','echo');c.check('Ajuste automático do ganho','autoGain');
  engine.onchange=async()=>{noise.checked=true;await c.apply({noiseEngine:engine.value,noise:true});paintNoise();};
  noise.onchange=async()=>{await c.apply({noise:noise.checked});paintNoise();};
  c.check('Compressor (reduzir picos de voz e gritos)','compressor');
  c.note('O compressor reduz os trechos altos do seu microfone. Para testar sem variações automáticas de volume, desligue o ajuste automático do ganho.');
  button(f,'Voz estável (sem ganho automático)',async()=>{const patch={autoGain:false,noise:false,voiceActivity:false,echo:true};for(const [k,v]of Object.entries(patch))f.querySelector(`[name=${k}]`).checked=v;await c.apply(patch);toast('Voz estável aplicada.');});
  c.section('Ativação');
  c.check('Ativar microfone por detecção de voz','voiceActivity');c.range('Sensibilidade de voz (dB)','sensitivity',-70,-15);
  c.section('Qualidade');
  c.select('Qualidade de áudio','audioBitrate',[['64','64 kbps'],['128','128 kbps'],['256','256 kbps'],['384','384 kbps']]);
  c.section('Privacidade');
  c.check('Permitir minha voz nas gravações dos amigos','allowClips');
  callDiagnostics(f);
  // The headset adjustment may change options while this tab is open.
  const applied=()=>{c.sync();paintNoise();};window.addEventListener('roda-voice-applied',applied);modalLeave.push(()=>window.removeEventListener('roda-voice-applied',applied));
  import('./voice-help.js').then(m=>{if(help.isConnected)m.voiceHelpSection(help,{android:!!window.rodaCall?.postMessage,settings:call.settings,report:toast,apply:async patch=>{await c.apply(patch);applied();}});}).catch(()=>{help.textContent='Não foi possível carregar a ajuda de voz.';});
}
// The report goes through the same upload as any attachment, without touching what is being written.
function callDiagnostics(f){
  const box=el('div');f.append(box);const c=channels.find(c=>c.id===current),dm=c?.kind==='dm',name=!c?'':dm||c.kind==='voice'?titleFor(c):'#'+titleFor(c);
  import('./call-diagnostics.js').then(m=>{if(!box.isConnected)return;m.diagnosticsSection(box,{flush:()=>call.diagnostics?.save(),conversation:name,report:toast,send:async file=>{
    const data=await uploadFile(c.id,file);await api(`/channels/${c.id}/messages`,'POST',{content:'Diagnóstico da chamada',attachment:data.id});
    toast(dm?`Diagnóstico enviado na conversa com ${name}.`:`Diagnóstico enviado em ${name}.`);
  }});}).catch(()=>{box.textContent='Não foi possível carregar o diagnóstico da chamada.';});
}
async function cameraPage(f){
  let preview,pending,opening=false,generation=0;const stop=()=>{generation++;release(preview);release(pending);preview=pending=null;};modalLeave.push(stop);
  let devices=[];try{devices=await navigator.mediaDevices.enumerateDevices();}catch{}
  if(generation||!f.isConnected)return;
  const c=settingControls(f);
  c.note('Qualidade sem assinatura. A resolução e o FPS entregues dependem da câmera e da conexão.');
  c.select('Câmera','cameraDevice',[['','Padrão'],...devices.filter(d=>d.kind==='videoinput').map((d,i)=>[d.deviceId,d.label||`Câmera ${i+1}`])]);
  c.select('Resolução da câmera','height',RESOLUTIONS);c.select('FPS da câmera','fps',[['15','15 fps'],['30','30 fps'],['60','60 fps']]);
  c.select('Bitrate máximo da câmera','videoBitrate',[['2','2 Mbps'],['4','4 Mbps'],['8','8 Mbps'],['16','16 Mbps'],['32','32 Mbps']]);
  c.section('Fundo');
  const background=c.select('Fundo da câmera','background',[['none','Original'],['blur','Desfocar fundo'],['solid','Cor lisa'],['image','Imagem escolhida']]);
  const picker=field(f,'Imagem de fundo (JPEG, PNG ou WebP, até 2 MB)','backgroundFile','','file','Escolher imagem');picker.accept='image/jpeg,image/png,image/webp';
  picker.onchange=attempt(async()=>{const file=picker.files[0];if(!file)return;if(file.size>2*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Escolha JPEG, PNG ou WebP de até 2 MB.');const backgroundImage=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Não foi possível ler a imagem.'));reader.readAsDataURL(file);});background.value='image';await c.apply({backgroundImage,background:'image'});});
  c.note('Efeitos de fundo são processados neste computador e limitados a 30 fps.');
  c.section('Sua imagem');
  c.check('Espelhar minha prévia','mirror');c.check('Ocultar minha câmera na grade','hideSelf');
  const video=el('video',undefined,'camera-preview');video.muted=true;video.autoplay=true;video.playsInline=true;video.hidden=true;
  const toggle=button(f,'Prévia da câmera',async()=>{
    if(opening)return;
    if(preview){stop();video.srcObject=null;video.hidden=true;toggle.textContent='Prévia da câmera';return;}
    opening=true;const token=generation;let raw,stream;
    try {
      await applying;if(token!==generation||!f.isConnected)return;
      const cfg={...call.settings};raw=await navigator.mediaDevices.getUserMedia({video:{deviceId:cfg.cameraDevice?{exact:cfg.cameraDevice}:undefined,height:{ideal:720}},audio:false});
      if(token!==generation||!$('#modal').open||!f.isConnected){release(raw);return;}
      pending=raw;stream=await cameraBackground(raw,cfg,e=>toast(e.message));pending=null;
      if(token!==generation||!$('#modal').open||!f.isConnected){release(stream);return;}
      preview=stream;video.srcObject=preview;video.classList.toggle('mirror',cfg.mirror);video.hidden=false;toggle.textContent='Encerrar prévia';await video.play();
    } catch(e){release(stream);release(raw);pending=null;if(preview===stream)preview=null;if(token===generation)throw e;}
    finally{opening=false;}
  });f.append(video);
}
const RESOLUTIONS=[['720','720p'],['1080','1080p'],['1440','1440p'],['2160','4K (2160p)']];
function screenPage(f){
  const c=settingControls(f);
  c.select('Resolução da tela','screenHeight',[['0','Original da fonte'],...RESOLUTIONS]);c.select('FPS da tela','screenFps',[['15','15 fps'],['30','30 fps'],['60','60 fps']]);
  c.select('Bitrate máximo da tela por participante','screenBitrate',[['2','2 Mbps'],['4','4 Mbps'],['8','8 Mbps'],['16','16 Mbps'],['32','32 Mbps'],['50','50 Mbps']]);
  c.select('Prioridade da imagem','contentHint',[['detail','Texto e detalhes'],['motion','Movimento e jogos']]);c.check('Incluir áudio disponibilizado pela fonte','screenAudio');
  c.note('A inclusão de áudio vale na próxima seleção de tela. A tela só é enviada para quem clica em Assistir; cada pessoa assistindo usa uma parte do seu upload.');
  c.section('Quem está assistindo');
  c.select('Mostrar na sua tela','viewerDisplay',[['eye','Olhinho com o número (nomes ao passar o mouse)'],['faces','Fotos de quem assiste']]);
  c.range('Tamanho das fotos (px)','viewerSize',20,56);c.range('Transparência das fotos (%)','viewerOpacity',0,80);
}
async function shortcutsPage(f){
  const c=settingControls(f);
  c.section('Falar');
  c.check('Pressionar tecla para falar','ptt');c.select('Tecla para falar','pttKey',[['Space','Espaço'],['KeyV','V'],['KeyB','B'],['F8','F8']]);
  c.note('A tecla funciona com o TAV em foco e fora de campos de texto.');
  c.section('Painel de sons');
  c.note('Atalhos valem neste aparelho. Com o app de computador funcionam até jogando; a combinação escolhida fica só para o TAV e o jogo deixa de receber essa tecla.');
  const sounds=await api('/sounds');if(!f.isConnected)return;
  const nameOf=id=>id==='stop'?'Parar meu som':sounds.find(s=>s.id===id)?.name||'outro som';
  for(const [id,name]of [['stop','Parar meu som'],...sounds.map(s=>[s.id,s.name])]){const row=el('div',undefined,'shortcut-row');row.append(el('span',name),shortcutControl({id,nameOf,toast}));f.append(row);}
  if(!sounds.length)c.note('Nenhum som salvo ainda. Adicione sons pelo painel de sons da chamada.');
}
function soundsPage(f){
  const c=settingControls(f);
  c.check('Sons ao mutar, entrar e sair da chamada','callSounds');
}
function appearancePage(f){
  f.append(el('h3','Chat durante a chamada'));
  const dock=el('div',undefined,'dock-choices');dock.setAttribute('role','radiogroup');dock.setAttribute('aria-label','Posição do chat');
  for(const [value,label]of [['bottom','Embaixo'],['left','À esquerda'],['right','À direita']]){
    const l=el('label',undefined,'dock-choice '+value),i=el('input');i.type='radio';i.name='chatDock';i.value=value;i.checked=layoutControls.dock===value;
    i.onchange=()=>layoutControls.setDock(value);l.append(i,el('span',undefined,'dock-drawing'),el('span',label));dock.append(l);
  }
  f.append(dock);
  const check=(title,checked,onchange)=>{const l=el('label',undefined,'checkbox-label'),i=el('input');i.type='checkbox';i.checked=checked;i.onchange=()=>onchange(i.checked);l.append(i,document.createTextNode(title));f.append(l);};
  check('Abrir o chat sozinho quando chega mensagem',layoutControls.autoOpen,v=>layoutControls.setAutoOpen(v));
  f.append(el('h3','Mensagens'));
  check('Notificações de mensagens',notifySettings().messages,v=>{setNotifySetting('messages',v);if(v)notifier.requestPermission();});
  check('Som de mensagem',notifySettings().sound,v=>setNotifySetting('sound',v));
  f.append(el('h3','Movimento'));
  check('Reduzir movimento (sem brilho de vela nem animações)',document.documentElement.classList.contains('reduce-motion'),v=>{document.documentElement.classList.toggle('reduce-motion',v);try{localStorage.setItem('roda-reduce-motion',String(v));}catch{}});
}
const SETTINGS_PAGES=[
  ['Você',[['conta','Minha conta',accountPage],['perfil','Perfil',profilePage]]],
  ['Chamada',[['voz','Voz e vídeo',voicePage],['camera','Câmera',cameraPage],['transmissao','Transmissão',screenPage],['atalhos','Atalhos',shortcutsPage],['sons','Sons',soundsPage]]],
  ['TAV',[['aparencia','Aparência',appearancePage]]],
];
function openSettings(page='voz'){
  modal('');const dialog=$('#modal');dialog.classList.add('settings-mode');
  const nav=el('nav',undefined,'settings-nav');nav.setAttribute('aria-label','Páginas das configurações');
  const buttons=new Map();
  for(const [group,pages]of SETTINGS_PAGES){nav.append(el('p',group,'settings-group'));for(const [id,label,render]of pages){const b=button(nav,label,()=>show(id));b.dataset.page=id;buttons.set(id,[label,render,b]);}}
  button(nav,'Sair da conta',async()=>{$('#modal').close();deliberateLogout=true;call.leave();await api('/logout','POST',{});showLoggedOut();},'danger settings-logout');
  dialog.prepend(nav);
  async function show(id){
    leaveModal();const [label,render]=buttons.get(id)||buttons.get('voz');
    for(const [key,[,,b]]of buttons)if(key===id)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    $('#modal-title').textContent=label;const box=$('#modal-content');box.replaceChildren();box.scrollTop=0;
    await render(box);
  }
  return show(page);
}
function participantControls(id){
  const box=modal('Áudio de '+user(id).name); fillParticipantControls(id,box);
}
function fillParticipantControls(id,box){
  box.append(el('strong',user(id).name),el('p','Só para você · não altera o áudio dos outros.'));
  const pref=call.listening(id);
  for(const [key,title]of [['volume','Voz (%)'],['screenVolume','Áudio da tela (%)'],['soundVolume','Sons do painel (%)']]){
    const l=el('label',title),out=el('output',String(pref[key])),i=el('input');i.type='range';i.min=0;i.max=200;i.value=pref[key];i.oninput=()=>{out.textContent=i.value;call.setListening(id,{[key]:Number(i.value)});};l.append(out,i);box.append(l);
  }
  for(const [key,title]of [['muted','Silenciar esta pessoa para mim'],['hideVideo','Ocultar vídeo desta pessoa'],['soundsMuted','Silenciar sons do painel desta pessoa']]){
    const l=el('label',undefined,'checkbox-label'),i=el('input');i.type='checkbox';i.checked=pref[key];i.onchange=()=>call.setListening(id,{[key]:i.checked});l.append(i,document.createTextNode(title));box.append(l);
  }
}
call.onParticipant=participantControls;
function callParticipants(){const box=modal('Participantes da chamada');const ids=[...new Set([...call.peers.values()].map(p=>p.userId))];if(!ids.length)box.append(el('p','Você está sozinho nesta chamada.'));for(const id of ids)button(box,user(id).name,()=>participantControls(id));}
async function callStatistics(){const box=modal('Conexão e qualidade');const text=el('pre',undefined,'call-stats');box.append(text);const refresh=async()=>{const rows=await call.statistics();if(!text.isConnected)return;text.textContent=rows.length?rows.map(r=>`${r.name} · ${r.direction} · ${r.kind} · ${r.codec}\n${r.width?`${r.width}×${r.height} · ${r.fps??'?'} fps · `:''}${r.rtt??'?'} ms · ${Math.round(r.bytes/1024)} KB${r.lost!==undefined?' · perdidos: '+r.lost:''}`).join('\n\n'):'Aguardando conexão com outro participante.';};await refresh();button(box,'Atualizar',refresh);}
function soundboard(){openSoundboard({modal,api,call,toast,me,user});}
$('#settings-button').onclick=attempt(()=>openSettings('voz'));
function updateCall() {
  rejoinStatus.update(rejoin);
  syncShortcuts(!!call.room);
  music.changed();
  if(!me)return;const c=channels.find(c=>c.id===current);const supports=c&&['voice','dm'].includes(c.kind);$('#call-panel').hidden=!supports;
  $('#call-title').textContent=titleFor(c);$('#join-call').hidden=call.room===current;$('#join-call').disabled=!!call.joining;
  $('#videos').hidden=call.room!==current;$('#call-controls').hidden=call.room!==current;
  $('#call-network').textContent=rtcConfig?.network==='private'?'Conexão pela rede local ou privada':'Conexão WebRTC';
  $('#active-call').hidden=!call.room||call.room===current;$('#active-call-label').textContent=call.room?`Em chamada · ${titleFor(channels.find(c=>c.id===call.room))}`:'';
  $('#call-hint').hidden=call.room===current;$('#call-alone').hidden=call.room!==current||call.peers.size>0;
  callControls.update(call);
  const micOn = !!call.mic?.getAudioTracks()[0]?.enabled;
  $('#self-mic').classList.toggle('is-muted', !!call.room && !micOn); $('#self-mic').setAttribute('aria-pressed', String(!!call.room && !micOn));
  $('#self-deafen').classList.toggle('is-muted', call.deafened); $('#self-deafen').setAttribute('aria-pressed', String(call.deafened));
  layoutControls.updateCall(supports);
  androidCall.update(call, titleFor(channels.find(c => c.id === (call.room || call.pendingRoom))));
}
$('#join-call').onclick=attempt(()=>{cancelRejoin();return call.join(current,rtcConfig);});$('#leave-call').onclick=()=>{cancelRejoin();call.leave();updateCall();};$('#mic-toggle').onclick=attempt(()=>call.toggleMic());$('#camera-switch').onclick=attempt(()=>call.switchCamera());$('#camera-toggle').onclick=attempt(()=>call.toggleCamera());$('#screen-toggle').onclick=attempt(()=>call.toggleScreen());$('#deafen-toggle').onclick=()=>call.toggleDeafen();$('#return-call').onclick=attempt(()=>selectChannel(call.room));
$('#call-recording').onclick=attempt(()=>{if(call.recording)return call.toggleRecording();const box=modal('Gravar câmera ou tela');box.append(el('p','Grava até 2 minutos da sua tela (ou câmera), com seu microfone e áudio da fonte. Vozes dos amigos só são incluídas se eles permitirem. A chamada exibe um aviso enquanto você grava. O vídeo é salvo neste computador.'));button(box,'Iniciar gravação',async()=>{await call.toggleRecording();$('#modal').close();});});
$('#change-screen').onclick=attempt(()=>call.changeScreen());
$('#call-settings').onclick=attempt(()=>openSettings('voz'));$('#call-participants').onclick=callParticipants;$('#call-statistics').onclick=attempt(callStatistics);$('#call-soundboard').onclick=soundboard;
window.addEventListener('beforeunload',()=>{saveDraft();call.leave();});
async function restoreSession(){
  try{me=await api('/me');$('#auth-submit').disabled=false;await start();}
  catch(e){if(e.status===401){$('#auth-submit').disabled=false;await showAuth();}else{$('#auth-submit').disabled=true;$('#auth-error').textContent='Aguardando conexão com o TAV. Confira o Tailscale; tentaremos novamente automaticamente.';setTimeout(restoreSession,5000);}}
}
void restoreSession();
