// Sizes the call tiles to fit the area they have: the largest tile that fits
// every participant without scrolling, capped at a medium size. Focus mode keeps its own layout.
const GAP = 10, RATIO = 16 / 10, MAX = 640, MIN = 120;

export function tileWidth(width, height, count) {
  if (!count || width <= 0) return MAX;
  let best = 0;
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const w = Math.min((width - GAP * (cols - 1)) / cols, (height - GAP * (rows - 1)) / rows * RATIO);
    if (w > best) best = w;
  }
  return Math.floor(Math.max(MIN, Math.min(MAX, best)));
}

export function fitCallGrid(container) {
  let frame = 0;
  const fit = () => {
    frame = 0;
    if (container.classList.contains('has-focus')) return container.style.removeProperty('--tile-w');
    const count = [...container.children].filter(t => t.classList.contains('video-tile') && !t.hidden && getComputedStyle(t).display !== 'none').length;
    container.style.setProperty('--tile-w', tileWidth(container.clientWidth, container.clientHeight, count) + 'px');
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(fit); };
  new ResizeObserver(schedule).observe(container);
  new MutationObserver(schedule).observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  fit();
}
