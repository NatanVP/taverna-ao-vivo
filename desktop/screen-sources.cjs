// Which screen-share flow a getSources() result needs, and the data the in-page picker may see.
// On Wayland the system portal has already asked the person and returns only that source,
// often without a name, so asking again would show an empty button.
const MAX_SOURCES = 40;
function flow(sources) { return !sources.length ? 'cancel' : sources.length === 1 ? 'direct' : 'picker'; }
function forPicker(sources) {
  return sources.slice(0, MAX_SOURCES).map(s => {
    const kind = s.id.startsWith('screen:') ? 'screen' : 'window';
    const empty = !s.thumbnail || s.thumbnail.isEmpty();
    return { id: s.id, name: s.name || (kind === 'screen' ? 'Tela sem nome' : 'Janela sem nome'), kind, thumbnail: empty ? null : s.thumbnail.toDataURL() };
  });
}
// The page answers with a choice; only an offered id is honoured.
function choice(answer, offered) {
  if (!answer || typeof answer !== 'object') return null;
  if (answer.refresh === true) return { refresh: true };
  return offered.some(s => s.id === answer.id) ? { id: answer.id, audio: answer.audio === true } : null;
}
module.exports = { MAX_SOURCES, flow, forPicker, choice };
