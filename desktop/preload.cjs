const { contextBridge, ipcRenderer } = require('electron');
if (location.protocol === 'file:') contextBridge.exposeInMainWorld('rodaDesktop', {
  connect: value => ipcRenderer.invoke('roda:connect', value),
  previous: () => ipcRenderer.invoke('roda:previous'),
  retryState: clear => ipcRenderer.invoke('roda:connect-retry',clear===true),
  networkStatus: () => ipcRenderer.invoke('roda:network-status'),
  connectNetwork: () => ipcRenderer.invoke('roda:network-connect')
});
// Popups stay denied. Only a real anchor click in the top document uses this IPC.
if(process.isMainFrame && ['http:','https:'].includes(location.protocol)){
  const external=event=>{
    if(!event.isTrusted||event.defaultPrevented||event.button>1)return;
    const link=event.target?.closest?.('a[href]');if(link?.target!=='_blank')return;
    event.preventDefault();void ipcRenderer.invoke('roda:open-external',link.href).catch(()=>{});
  };
  document.addEventListener('click',external,true);document.addEventListener('auxclick',external,true);
}
if (location.protocol === 'http:' || location.protocol === 'https:') contextBridge.exposeInMainWorld('rodaShortcuts', {
  set: list => ipcRenderer.invoke('roda:shortcuts-set', list),
  onTrigger: handler => { ipcRenderer.removeAllListeners('roda:shortcut'); ipcRenderer.on('roda:shortcut', (_, id) => handler(String(id))); }
});
if (location.protocol === 'http:' || location.protocol === 'https:') contextBridge.exposeInMainWorld('rodaDesktopNotify', {
  show: value => ipcRenderer.invoke('roda:notify-show', value),
  setUnread: total => ipcRenderer.invoke('roda:notify-unread', total),
  onOpen: handler => { ipcRenderer.removeAllListeners('roda:notify-open'); ipcRenderer.on('roda:notify-open', (_, id) => handler(String(id))); }
});
if (location.protocol === 'http:' || location.protocol === 'https:') contextBridge.exposeInMainWorld('rodaMedia', {
  linuxAudio: process.platform === 'linux',
  screenAudioMode: process.platform === 'win32' ? 'exclude-roda' : '',
  version: '0.3.8',
  startSystemAudio: () => ipcRenderer.invoke('roda:loopback-start'),
  stopSystemAudio: id => ipcRenderer.invoke('roda:loopback-stop', id),
  onPickSource: handler => {
    const pending=new Map();
    ipcRenderer.removeAllListeners('roda:pick-source');ipcRenderer.removeAllListeners('roda:pick-source-cancel');
    ipcRenderer.on('roda:pick-source-cancel',(_,id)=>{
      const own=pending.get(id);if(!own)return;
      window.dispatchEvent(new CustomEvent('roda-screen-picker-cancel',{detail:id}));
      // Old web clients do not know the event; close only the panel captured for this request.
      if(own.panel?.isConnected&&own.panel.closest('dialog')===own.dialog&&own.dialog.open)own.dialog.close();
    });
    ipcRenderer.on('roda:pick-source', async (_, id, request) => {
      let answer=null;
      try{const result=handler({...request,requestId:id}),panel=document.querySelector('#modal .screen-sources');pending.set(id,{panel,dialog:panel?.closest('dialog')});answer=await result;}catch{}
      finally{pending.delete(id);}
      ipcRenderer.send('roda:pick-source-result', id, answer);
    });
    ipcRenderer.send('roda:pick-source-ready');
  },
  onSystemAudio: (data, ended) => {
    const receive = (_, id, bytes) => data(id, bytes), finish = (_, id) => ended(id);
    ipcRenderer.on('roda:loopback-data', receive); ipcRenderer.on('roda:loopback-ended', finish);
    return () => { ipcRenderer.removeListener('roda:loopback-data', receive); ipcRenderer.removeListener('roda:loopback-ended', finish); };
  }
});
