const { app, BrowserWindow, ipcMain, session, dialog, desktopCapturer, Menu, shell, globalShortcut, Notification, nativeImage } = require('electron');
const { validShortcuts } = require('./shortcuts.cjs');
const { openExternalLink } = require('./external-links.cjs');
const { validNotification, validUnread, overlayBitmap } = require('./notify.cjs');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const {windowsCaptureAudio}=require('./capture-audio.cjs');
const screenSources = require('./screen-sources.cjs');
const { fileURLToPath } = require('node:url');
const { randomUUID } = require('node:crypto');
let updater;
let window, serverOrigin = '', approvedMedia = false, connectRetry = null;
const linuxAudio = require('./linux-audio.cjs')({ ipcMain, dialog, getWindow:()=>window, trusted });
const launcher = path.join(__dirname, 'connect.html');
const privateNetwork = require('./private-network.cjs');
function isLauncher(event) {
  return event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame && event.senderFrame.url.startsWith('file:') && fileURLToPath(event.senderFrame.url) === launcher;
}
function normalizeServer(value) {
  const u = new URL(value);
  if (u.username || u.password || u.search || u.hash || u.pathname !== '/') throw new Error('Informe somente o endereço do servidor, sem usuário, senha ou caminho.');
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['localhost','127.0.0.1'].includes(u.hostname))) throw new Error('Use HTTPS para servidores remotos.');
  return u.origin;
}
function trusted(url) { try { return !!serverOrigin && new URL(url).origin === serverOrigin; } catch { return false; } }
function fromPage(event) { return window && event.sender === window.webContents && event.senderFrame === window.webContents.mainFrame && trusted(event.senderFrame.url); }
// The page announces its screen picker once per load; older interfaces never do.
let pickerReady = false;
ipcMain.on('roda:pick-source-ready', event => { if (fromPage(event)) pickerReady = true; });
function askPage(sources, audio) {
  const id = randomUUID(),contents=window.webContents;
  contents.send('roda:pick-source', id, { sources, audio });
  return new Promise(resolve => {
    const timer = setTimeout(() => {try{if(!contents.isDestroyed())contents.send('roda:pick-source-cancel',id);}finally{done(null);}}, 120000);
    const answer = (event, rid, value) => { if (rid === id && fromPage(event)) done(value); };
    function done(value) { clearTimeout(timer); ipcMain.removeListener('roda:pick-source-result', answer); resolve(value); }
    ipcMain.on('roda:pick-source-result', answer);
  });
}
async function connect(value) {
  try{serverOrigin=normalizeServer(value);}catch(e){connectRetry=null;throw e;}approvedMedia=false;
  connectRetry={url:serverOrigin,attempt:connectRetry?.url===serverOrigin?Math.min(20,connectRetry.attempt+1):1};
  await window.loadURL(serverOrigin);connectRetry=null;
  fs.writeFileSync(path.join(app.getPath('userData'), 'server.json'), JSON.stringify({ url: serverOrigin }), { mode: 0o600 });
}
// Wayland only lets apps bind global shortcuts through the desktop portal (KDE asks the person once).
app.commandLine.appendSwitch('enable-features', 'GlobalShortcutsPortal');
// Windows only shows toasts for an app whose id matches its Start Menu shortcut.
const APP_USER_MODEL_ID = 'br.natan.roda';
if (process.platform === 'win32') app.setAppUserModelId(APP_USER_MODEL_ID);
const primaryInstance=app.requestSingleInstanceLock();
if(!primaryInstance)app.quit();
app.on('second-instance',()=>{if(window){if(window.isMinimized())window.restore();window.show();window.focus();}});
app.whenReady().then(async () => {
  if(!primaryInstance)return;
  updater=require('./windows-updater.cjs').installUpdater({app,dialog,getWindow:()=>window});
  session.defaultSession.setPermissionCheckHandler((contents, permission, requestingOrigin) => trusted(requestingOrigin) && (permission === 'media' ? approvedMedia : ['display-capture','fullscreen','speaker-selection'].includes(permission)));
  session.defaultSession.setPermissionRequestHandler(async (contents, permission, callback, details) => {
    if (!trusted(details.requestingUrl || contents.getURL()) || details.isMainFrame === false) return callback(false);
    if (permission === 'fullscreen' || permission === 'speaker-selection') return callback(true);
    if (!['media','display-capture'].includes(permission)) return callback(false);
    if (approvedMedia) return callback(true);
    const { response } = await dialog.showMessageBox(window, { type: 'question', title: 'Microfone e câmera', message: 'Permitir que este servidor use microfone e câmera quando você ativar os controles?', detail: serverOrigin, buttons: ['Permitir nesta sessão', 'Não permitir'], defaultId: 1, cancelId: 1 });
    approvedMedia = response === 0; callback(approvedMedia);
  });
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    try {
      if (!trusted(request.securityOrigin) || !request.userGesture) return callback({});
      const windowsAudio = process.platform === 'win32' && request.audioRequested ? windowsCaptureAudio({requested:true,release:os.release(),include:true}) : undefined;
      let sources = await desktopCapturer.getSources({ types: ['screen','window'], thumbnailSize: { width: 320, height: 180 } });
      const flow = screenSources.flow(sources);
      if (flow === 'cancel') return callback({});
      let source = flow === 'direct' ? sources[0] : null, pageAudio;
      if (!source && pickerReady) {
        // In-page picker with thumbnails; "Atualizar" asks for a fresh list.
        for (;;) {
          const offered = screenSources.forPicker(sources);
          const answer = screenSources.choice(await askPage(offered, process.platform !== 'win32' || !request.audioRequested ? null : windowsAudio ? 'windows' : 'unsupported'), offered);
          if (!answer) return callback({});
          if (answer.refresh) { sources = await desktopCapturer.getSources({ types: ['screen','window'], thumbnailSize: { width: 320, height: 180 } }); if (!sources.length) return callback({}); continue; }
          source = sources.find(s => s.id === answer.id); pageAudio = answer.audio; break;
        }
      } else if (!source) {
        // Web interface without the picker (server not updated yet): previous name-only dialog.
        const choices = sources.slice(0,20);
        const { response } = await dialog.showMessageBox(window, { type: 'question', title: 'Compartilhar tela', message: 'Qual tela ou janela você deseja compartilhar?', buttons: [...choices.map(s => s.name), 'Cancelar'], cancelId: choices.length, defaultId: choices.length });
        if (!choices[response]) return callback({});
        source = choices[response];
      }
      const selected = { video: source };
      if (process.platform === 'linux' && request.audioRequested) linuxAudio.allow();
      if (pageAudio !== undefined) { if (pageAudio && windowsAudio) selected.audio = windowsAudio; }
      else if (process.platform === 'win32' && request.audioRequested) {
        const audio=windowsAudio;
        if(audio){
          const answer=await dialog.showMessageBox(window,{type:'question',title:'Áudio da transmissão',message:'Incluir o som dos outros programas?',detail:'O áudio reproduzido pelo Roda será excluído da captura. Mesmo escolhendo uma janela, o som inclui os outros programas abertos: jogos, navegador e notificações. Feche ou silencie o que não quiser transmitir.',buttons:['Incluir áudio','Somente imagem','Cancelar'],defaultId:1,cancelId:2});
          if(answer.response===2)return callback({});
          if(answer.response===0)selected.audio=audio;
        }else{
          const answer=await dialog.showMessageBox(window,{type:'info',title:'Compartilhamento sem áudio',message:'Esta versão do Windows está abaixo da compatibilidade da captura de áudio.',detail:'A transmissão seguirá sem áudio para evitar retorno da chamada. Este método aceita Windows 10 versão 2004 ou posterior, atualizado, e Windows 11.',buttons:['Continuar sem áudio','Cancelar'],defaultId:0,cancelId:1});
          if(answer.response!==0)return callback({});
        }
      }
      callback(selected);
    } catch { callback({}); }
  }, { useSystemPicker: process.platform === 'darwin' });
  window = new BrowserWindow({ width: 1340, height: 860, minWidth: 700, minHeight: 540, title: 'TAV', icon: path.join(__dirname, 'icon.png'), backgroundColor: '#15191d', webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true } });
  window.webContents.on('did-start-navigation', (_,url,inPlace,isMainFrame)=>{if(isMainFrame){linuxAudio.stop();if(!inPlace){pickerReady=false;globalShortcut.unregisterAll();}}});
  window.on('closed',()=>linuxAudio.stop());
  window.on('focus',()=>window.flashFrame(false));
  window.webContents.setWindowOpenHandler(() => ({action:'deny'}));
  ipcMain.handle('roda:open-external',(event,url)=>{if(!fromPage(event))throw new Error('Origem inválida.');return openExternalLink({url},{shell,allowed:true});});
  window.webContents.on('will-navigate', (event, url) => { if (!trusted(url)) event.preventDefault(); });
  window.webContents.on('will-redirect', (event, url) => { if (!trusted(url)) event.preventDefault(); });
  window.webContents.on('will-attach-webview', event => event.preventDefault());
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: 'TAV', submenu: [
    { label: 'Trocar servidor', click: async () => { connectRetry=null;serverOrigin = ''; approvedMedia = false; await window.loadFile(launcher, {query:{manual:'1'}}); } },
    { label:'Verificar atualizações', click:()=>updater.manual() },
    { type: 'separator' }, { role: 'quit', label: 'Sair' }
  ] }, { label: 'Exibir', submenu: [{role:'reload',label:'Recarregar'},{role:'togglefullscreen',label:'Tela cheia'},{role:'resetzoom',label:'Zoom padrão'},{role:'zoomin',label:'Aumentar'},{role:'zoomout',label:'Diminuir'}] }, { label:'Editar', submenu:[{role:'undo'},{role:'redo'},{role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'}] }]));
  // Soundboard shortcuts chosen in the page; registered globally so they work while gaming.
  ipcMain.handle('roda:shortcuts-set', (event, list) => {
    if (!fromPage(event)) throw new Error('Origem inválida.');
    const wanted = validShortcuts(list), failed = [];
    globalShortcut.unregisterAll();
    for (const { id, accelerator } of wanted) {
      let ok = false;
      try { ok = globalShortcut.register(accelerator, () => { if (window && !window.isDestroyed()) window.webContents.send('roda:shortcut', id); }); } catch {}
      if (!ok) failed.push(id);
    }
    return { failed };
  });
  // Message notifications and unread count requested by the page (rodaDesktopNotify).
  if (process.platform === 'win32') {
    // The installer's shortcut has no id of its own; stamp ours so toasts are attributed to TAV.
    const link = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Roda', 'Roda.lnk');
    try { if (fs.existsSync(link)) shell.writeShortcutLink(link, 'update', { appUserModelId: APP_USER_MODEL_ID }); } catch {}
  }
  const shown = new Set(); let unread = 0, overlay;
  ipcMain.handle('roda:notify-show', (event, value) => {
    if (!fromPage(event)) throw new Error('Origem inválida.');
    const { channelId, title, body, silent } = validNotification(value);
    if (!Notification.isSupported()) return false;
    const note = new Notification({ title, body, icon: path.join(__dirname, 'icon.png'), silent });
    // Keep a reference until it is gone, or the click handler may be collected.
    shown.add(note); note.on('close', () => shown.delete(note));
    note.on('click', () => {
      shown.delete(note);
      if (!window || window.isDestroyed()) return;
      if (window.isMinimized()) window.restore();
      window.show(); window.focus(); window.webContents.send('roda:notify-open', channelId);
    });
    note.show(); return true;
  });
  ipcMain.handle('roda:notify-unread', (event, value) => {
    if (!fromPage(event)) throw new Error('Origem inválida.');
    const total = validUnread(value), rose = total > unread; unread = total;
    app.setBadgeCount(total);
    if (process.platform === 'win32') {
      overlay ||= nativeImage.createFromBitmap(overlayBitmap(16), { width: 16, height: 16 });
      window.setOverlayIcon(total ? overlay : null, total ? `${total} não lidas` : '');
    }
    if (rose && !window.isFocused()) window.flashFrame(true);
    return true;
  });
  ipcMain.handle('roda:connect', async (event, value) => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame || !event.senderFrame.url.startsWith('file:') || fileURLToPath(event.senderFrame.url) !== launcher) throw new Error('Origem inválida.');
    try { await connect(String(value)); return {ok:true}; }
    catch(e) { serverOrigin=''; await window.loadFile(launcher, {query:{failed:'1'}}); return {error:'Não foi possível conectar: '+e.message}; }
  });
  ipcMain.handle('roda:previous', event => {
    if (event.sender !== window.webContents || !event.senderFrame.url.startsWith('file:')) return '';
    try { return JSON.parse(fs.readFileSync(path.join(app.getPath('userData'),'server.json'),'utf8')).url; } catch { return privateNetwork.DEFAULT_SERVER; }
  });
  ipcMain.handle('roda:connect-retry',(event,clear)=>{if(!isLauncher(event))throw new Error('Origem inválida.');if(clear===true)connectRetry=null;return connectRetry?{...connectRetry}:null;});
  ipcMain.handle('roda:network-status', event => {
    if (!isLauncher(event)) throw new Error('Origem inválida.');
    return privateNetwork.status();
  });
  ipcMain.handle('roda:network-connect', event => {
    if (!isLauncher(event)) throw new Error('Origem inválida.');
    return privateNetwork.prepare(shell);
  });
  await window.loadFile(launcher);
});
let linuxExiting=false;
app.on('before-quit',event=>{if(process.platform!=='linux'||linuxExiting)return;event.preventDefault();linuxExiting=true;void linuxAudio.shutdown().finally(()=>app.quit());});
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
