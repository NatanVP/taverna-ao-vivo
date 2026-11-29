// Message notifications requested by the page. Only short plain text and simple channel ids reach the
// system; the unread total is a bounded integer.
const TITLE_MAX = 80, BODY_MAX = 160, UNREAD_MAX = 9999;
const AMBER = [0x4f, 0xa9, 0xe3]; // #e3a94f as BGR

function validNotification(value) {
  if (!value || typeof value !== 'object') throw new Error('Notificação inválida.');
  const { channelId, title, body } = value;
  if (typeof channelId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(channelId)) throw new Error('Notificação inválida: canal.');
  if (typeof title !== 'string' || typeof body !== 'string') throw new Error('Notificação inválida: texto.');
  return { channelId, title: title.slice(0, TITLE_MAX), body: body.slice(0, BODY_MAX), silent: value.silent === true };
}

function validUnread(total) {
  if (!Number.isInteger(total) || total < 0 || total > UNREAD_MAX) throw new Error('Total de não lidas inválido.');
  return total;
}

// Filled amber circle in BGRA, for nativeImage.createFromBitmap (Windows taskbar overlay).
function overlayBitmap(size) {
  const bytes = Buffer.alloc(size * size * 4), r = size / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if ((x + 0.5 - r) ** 2 + (y + 0.5 - r) ** 2 > r * r) continue;
    bytes.set([...AMBER, 255], (y * size + x) * 4);
  }
  return bytes;
}

module.exports = { validNotification, validUnread, overlayBitmap };
