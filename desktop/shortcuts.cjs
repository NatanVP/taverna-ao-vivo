// Global soundboard shortcuts requested by the page. Only plain ids and accelerators built from
// known keys reach globalShortcut; anything else is refused.
const MODIFIERS = new Set(['Control', 'Alt', 'Shift', 'Super']);
const NAMED = new Set(['Space', 'Enter', 'Tab', '`', '-', '=', '[', ']', '\\', ';', "'", ',', '.', '/', 'Up', 'Down', 'Left', 'Right', 'Home', 'End', 'PageUp', 'PageDown', 'Insert', 'Delete', 'numadd', 'numsub', 'nummult', 'numdiv', 'numdec']);
const isKey = k => /^[A-Z0-9]$/.test(k) || /^F([1-9]|1[0-9]|2[0-4])$/.test(k) || /^num[0-9]$/.test(k) || NAMED.has(k);

function validAccelerator(value) {
  if (typeof value !== 'string' || !value || value.length > 40) return false;
  const parts = value.split('+'), key = parts.pop();
  // Keys used for typing need Control, Alt or Super: alone they would catch text typed in other programs.
  const free = /^F([1-9]|1[0-9]|2[0-4])$/.test(key) || /^num/.test(key) || ['Up', 'Down', 'Left', 'Right', 'Home', 'End', 'PageUp', 'PageDown', 'Insert', 'Delete'].includes(key);
  return isKey(key) && parts.every(p => MODIFIERS.has(p)) && new Set(parts).size === parts.length && (free || parts.some(p => p !== 'Shift'));
}

function validShortcuts(list) {
  if (!Array.isArray(list) || list.length > 64) throw new Error('Lista de atalhos inválida.');
  return list.map(item => {
    if (!item || typeof item.id !== 'string' || !/^[a-z0-9-]{1,64}$/.test(item.id) || !validAccelerator(item.accelerator)) throw new Error('Atalho inválido.');
    return { id: item.id, accelerator: item.accelerator };
  });
}

module.exports = { validShortcuts };
