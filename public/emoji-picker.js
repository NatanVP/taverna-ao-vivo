// Emoji picker shared by messages, reactions, the profile and the soundboard. Every standard
// emoji (Unicode/CLDR data in /vendor/emoji), search in Portuguese and the most recent on top.
const RECENT = 'roda-recent-emojis';
let data, loading, panel, current, gallery = null, galleryItems = [];
const load = () => loading ||= fetch('/vendor/emoji/emoji.json').then(r => { if (!r.ok) throw new Error('Não foi possível carregar os emojis.'); return r.json(); }).then(d => { data = d; }, e => { loading = null; throw e; });
const plain = s => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const node = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
function recents() { try { const r = JSON.parse(localStorage.getItem(RECENT) || '[]'); return Array.isArray(r) ? r.filter(x => typeof x === 'string').slice(0, 24) : []; } catch { return []; } }
function remember(emoji) { try { localStorage.setItem(RECENT, JSON.stringify([emoji, ...recents().filter(e => e !== emoji)].slice(0, 24))); } catch {} }

function build() {
  panel = node('div', 'emoji-picker'); panel.popover = 'auto'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Emojis');
  const search = node('input'); search.type = 'search'; search.placeholder = 'Buscar emoji (ex.: risada, fogo, dragão)'; search.setAttribute('aria-label', 'Buscar emoji');
  const tabs = node('div', 'emoji-tabs'); tabs.setAttribute('role', 'tablist');
  const body = node('div', 'emoji-body');
  panel.append(search, tabs, body); document.body.append(panel);
  panel.addEventListener('toggle', e => { if (e.newState === 'closed') current = null; });
  search.oninput = () => paint(search.value);
  panel.parts = { search, tabs, body };
}

// Group gallery (soundboard only): images anyone can reuse; the sender or an admin removes them.
function gallerySection(q) {
  const { api, me, toast } = gallery, section = node('section', 'emoji-gallery'), grid = node('div', 'emoji-grid');
  section.append(node('h4', undefined, 'Imagens do grupo'));
  for (const icon of galleryItems.filter(i => !q || plain(i.name).includes(q))) {
    const cell = node('span', 'gallery-cell'), b = node('button'); b.type = 'button'; b.title = icon.name; b.setAttribute('aria-label', icon.name);
    const img = node('img'); img.src = `/api/sound-icons/${encodeURIComponent(icon.id)}`; img.alt = ''; b.append(img);
    b.onclick = () => { const done = current; panel.hidePopover(); done?.({ icon: icon.id, name: icon.name }); };
    cell.append(b);
    if (icon.user_id === me.id || me.role === 'admin') { const x = node('button', 'gallery-remove', '×'); x.type = 'button'; x.title = 'Remover da galeria'; x.setAttribute('aria-label', 'Remover imagem ' + icon.name); x.onclick = async () => { try { await api('/sound-icons/' + icon.id, 'DELETE'); galleryItems = galleryItems.filter(i => i !== icon); paint(panel.parts.search.value); } catch (e) { toast(e.message); } }; cell.append(x); }
    grid.append(cell);
  }
  const file = node('input'); file.type = 'file'; file.accept = 'image/png,image/jpeg,image/webp,image/gif'; file.hidden = true; file.setAttribute('aria-label', 'Enviar imagem para a galeria');
  const add = node('button', 'gallery-add', '＋ Enviar imagem'); add.type = 'button'; add.title = 'PNG, JPG ou WebP (recortada em quadrado) ou GIF animado até 1 MB'; add.onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files[0]; if (!f) return;
    try {
      let blob = f;
      if (f.type !== 'image/gif') {
        const bitmap = await createImageBitmap(f), canvas = document.createElement('canvas'), size = Math.min(bitmap.width, bitmap.height);
        canvas.width = canvas.height = 128; canvas.getContext('2d').drawImage(bitmap, (bitmap.width - size) / 2, (bitmap.height - size) / 2, size, size, 0, 0, 128, 128); bitmap.close();
        blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
      } else if (f.size > 1024 * 1024) throw new Error('Use um GIF de até 1 MB.');
      const name = f.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'imagem';
      const r = await fetch('/api/sound-icons', { method: 'POST', headers: { 'X-Roda-Request': '1', 'Content-Type': blob.type, 'X-Icon-Name': encodeURIComponent(name) }, body: blob });
      const icon = await r.json(); if (!r.ok) throw new Error(icon.error || 'Não foi possível enviar a imagem.');
      galleryItems.unshift(icon); const done = current; panel.hidePopover(); done?.({ icon: icon.id, name: icon.name });
    } catch (e) { toast(e.message); } finally { file.value = ''; }
  };
  grid.append(add); section.append(grid, file);
  return section;
}

function emojiButton(char, name) {
  const b = node('button', undefined, char); b.type = 'button'; b.title = name; b.setAttribute('aria-label', name);
  b.onclick = () => { const done = current; remember(char); panel.hidePopover(); done?.(char); };
  return b;
}

function paint(query = '') {
  const { tabs, body } = panel.parts, q = plain(query.trim());
  body.replaceChildren(); tabs.replaceChildren();
  if (gallery) body.append(gallerySection(q));
  const all = data.groups.flatMap(([, items]) => items), byChar = new Map(all.map(x => [x[0], x]));
  const sections = q ? [['Resultados', all.filter(([, name, keys = '']) => plain(name + ' ' + keys).includes(q))]]
    : [['Usados recentemente', recents().map(c => byChar.get(c) || [c, c])], ...data.groups];
  for (const [title, items] of sections) {
    const section = node('section', title === 'Usados recentemente' ? 'emoji-recent' : undefined);
    section.append(node('h4', undefined, title));
    const grid = node('div', 'emoji-grid');
    for (const [char, name] of items) grid.append(emojiButton(char, name));
    if (!items.length) grid.append(node('p', 'emoji-empty', q ? 'Nenhum emoji com esse nome.' : 'Os emojis que você usar aparecem aqui.'));
    section.append(grid); body.append(section);
    if (!q) {
      const tab = node('button', undefined, title === 'Usados recentemente' ? '🕘' : items[0]?.[0] || '•'); tab.type = 'button'; tab.title = title; tab.setAttribute('role', 'tab'); tab.setAttribute('aria-label', title);
      tab.onclick = () => section.scrollIntoView({ block: 'start' }); tabs.append(tab);
    }
  }
}

// `options.gallery` = { api, me, toast } adds the group's images (picked as { icon, name }).
export async function openEmojiPicker(anchor, onPick, options = {}) {
  await load();
  gallery = options.gallery || null;
  if (gallery) galleryItems = await gallery.api('/sound-icons').catch(() => []);
  if (!panel) build();
  current = onPick;
  panel.parts.search.value = ''; paint();
  // An open modal dialog makes everything outside it inert, so the picker lives inside it.
  const host = document.querySelector('dialog[open]') || document.body;
  if (panel.parentElement !== host) { if (panel.matches(':popover-open')) panel.hidePopover(); host.append(panel); current = onPick; }
  if (!panel.matches(':popover-open')) panel.showPopover();
  const r = anchor.getBoundingClientRect(), w = panel.offsetWidth, h = panel.offsetHeight, m = 8;
  const narrow = innerWidth < 520;
  panel.style.left = (narrow ? m : Math.min(Math.max(m, r.left), innerWidth - w - m)) + 'px';
  panel.style.top = (narrow ? innerHeight - h - m : r.top - h - m >= m ? r.top - h - m : Math.min(r.bottom + m, innerHeight - h - m)) + 'px';
  panel.parts.body.scrollTop = 0; panel.parts.search.focus();
}
