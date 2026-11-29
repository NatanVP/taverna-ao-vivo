// In-page screen picker for the desktop app (Windows, X11). On Wayland the system portal
// chooses instead and the app never asks the page. Resolves {id, audio}, {refresh} or null.
export function openScreenPicker({ modal, sources, audio, requestId }) {
  return new Promise(resolve => {
    const box = modal('Compartilhar tela'), dialog = box.closest('dialog');
    const node = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
    let deadline,done = false, selected = null, tab = sources.some(s => s.kind === 'screen') ? 'screen' : 'window';
    const finish = value => { if(done)return;done=true;clearTimeout(deadline);dialog.removeEventListener('close',closed);window.removeEventListener('roda-screen-picker-cancel',cancelled);const own=tabs.isConnected&&tabs.closest('dialog')===dialog;if(own){dialog.classList.remove('wide');if(dialog.open)dialog.close();}resolve(value); };
    const cancelled=e=>{if(typeof requestId==='string'&&e.detail===requestId)finish(null);};
    window.addEventListener('roda-screen-picker-cancel',cancelled);
    dialog.classList.add('wide');
    // A close event is queued: one left over from the previous picker may arrive after reopening.
    const closed = () => { if (dialog.open) return; dialog.removeEventListener('close', closed); finish(null); };
    dialog.addEventListener('close', closed);

    const tabs = node('div', undefined, 'screen-tabs'); tabs.setAttribute('role', 'tablist');
    const grid = node('div', undefined, 'screen-sources'); grid.setAttribute('role', 'tabpanel'); grid.id = 'screen-sources';
    const share = node('button', 'Compartilhar', 'primary'); share.type = 'button'; share.disabled = true;
    for (const [kind, label] of [['screen', 'Telas'], ['window', 'Janelas']]) {
      const b = node('button', label); b.type = 'button'; b.dataset.kind = kind; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', grid.id);
      b.onclick = () => { tab = kind; paint(); }; tabs.append(b);
    }
    function paint() {
      for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.kind === tab));
      const list = sources.filter(s => s.kind === tab);
      grid.replaceChildren(...list.map(s => {
        const b = node('button', undefined, 'screen-source'); b.type = 'button'; b.setAttribute('aria-pressed', String(s.id === selected));
        if (s.thumbnail) { const img = node('img'); img.src = s.thumbnail; img.alt = ''; b.append(img); } else b.append(node('span', 'Sem prévia', 'no-preview'));
        b.append(node('span', s.name)); b.title = s.name;
        b.onclick = () => { selected = s.id; share.disabled = false; paint(); };
        return b;
      }));
      if (!list.length) grid.append(node('p', tab === 'screen' ? 'Nenhuma tela disponível.' : 'Nenhuma janela aberta para compartilhar.'));
    }
    box.append(tabs, grid);

    let withAudio;
    if (audio === 'windows') {
      const label = node('label', undefined, 'checkbox-label'); withAudio = node('input'); withAudio.type = 'checkbox';
      label.append(withAudio, document.createTextNode('Transmitir som dos outros programas')); box.append(label);
      box.append(node('p', 'O som do TAV fica de fora. Notificações e outros programas abertos entram junto.'));
    } else if (audio === 'unsupported') box.append(node('p', 'Esta versão do Windows não transmite o som. A tela será compartilhada sem áudio.'));

    const actions = node('div', undefined, 'modal-actions');
    const refresh = node('button', 'Atualizar'); refresh.type = 'button'; refresh.onclick = () => finish({ refresh: true });
    share.onclick = () => finish({ id: selected, audio: withAudio?.checked === true });
    actions.append(refresh, share); box.append(actions);
    paint();deadline=setTimeout(()=>finish(null),120000);
  });
}
