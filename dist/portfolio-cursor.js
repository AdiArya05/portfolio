const preference = matchMedia('(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)');
const root = document.documentElement;
const cursor = document.createElement('div');
cursor.className = 'portfolio-pointer';
cursor.setAttribute('aria-hidden', 'true');
document.body.append(cursor);

const nativeControls = 'iframe, :is(video, audio)[controls], input, textarea, select, [contenteditable]:not([contenteditable="false"]), .island-globe';
const links = 'a[href], button, summary, label[for], [role="button"], [role="tab"]';
const supportsPopover = typeof cursor.showPopover === 'function';
const overlaySelector = supportsPopover ? 'dialog[open], :popover-open' : 'dialog[open]';
const range = document.createRange();
const reach = 5;
const nearby = [[-reach, 0], [reach, 0], [0, -reach], [0, reach]];
let target = null;
let selectionHeight = null;
let frame = 0;
let checkedTarget = null;
let position = null;
let lastFrame = 0;
let cursorLayer = null;

function textHeight(x, y, hit) {
  const caret = document.caretPositionFromPoint?.(x, y) ?? document.caretRangeFromPoint?.(x, y);
  const text = caret?.offsetNode ?? caret?.startContainer;
  if (text?.nodeType !== Node.TEXT_NODE || !text.data.trim()) return null;

  const parent = text.parentElement;
  if (!parent || !hit.contains(parent) || parent.closest(`${nativeControls}, ${links}`)) return null;
  const style = getComputedStyle(parent);
  if (style.userSelect === 'none' || style.visibility !== 'visible') return null;

  range.selectNodeContents(text);
  const line = Array.from(range.getClientRects()).find(rect =>
    x >= rect.left - reach && x <= rect.right + reach && y >= rect.top - reach && y <= rect.bottom + reach);
  return line ? (Number.parseFloat(style.lineHeight) || line.height) : null;
}

function hitAt(x, y) {
  const hit = document.elementFromPoint(x, y);
  if (!hit || hit.closest(nativeControls) || document.fullscreenElement) return { mode: 'native' };
  const layer = hit.closest(overlaySelector);
  if (layer && !supportsPopover) return { mode: 'native' };
  if (selectionHeight) return { mode: 'text', height: selectionHeight, layer };
  if (hit.closest(links)) return { mode: 'link', layer };

  let height = textHeight(x, y, hit);
  for (const [dx, dy] of nearby) {
    if (height) break;
    const next = document.elementFromPoint(x + dx, y + dy);
    if (next && !next.closest(`${nativeControls}, ${links}`)) height = textHeight(x + dx, y + dy, next);
  }
  return height ? { mode: 'text', height, layer } : { mode: 'idle', layer };
}

function placeCursor(layer) {
  if (cursorLayer && cursorLayer !== layer && cursor.matches(':popover-open')) cursor.hidePopover();
  if (layer && !cursor.matches(':popover-open')) {
    cursor.setAttribute('popover', 'manual');
    cursor.showPopover();
  }
  if (!layer && cursorLayer) cursor.removeAttribute('popover');
  cursorLayer = layer;
}

function render(now) {
  frame = 0;
  if (!target) return;

  if (checkedTarget !== target) {
    checkedTarget = target;
    const { mode, height, layer = null } = hitAt(target.x, target.y);
    placeCursor(layer);
    root.classList.toggle('has-portfolio-pointer', mode !== 'native');
    if (mode === 'native') {
      position = null;
      return;
    }
    cursor.dataset.mode = mode;
    if (height) cursor.style.setProperty('--pointer-line-height', `${Math.round(height * 10) / 10}px`);
  }

  const elapsed = Math.min(now - lastFrame, 34);
  const amount = selectionHeight ? 1 : 1 - Math.exp(-elapsed / 30);
  lastFrame = now;
  position ??= { ...target };
  position.x += (target.x - position.x) * amount;
  position.y += (target.y - position.y) * amount;
  const moving = Math.hypot(target.x - position.x, target.y - position.y) > .15;
  if (!moving) position = { ...target };
  cursor.style.transform = `translate3d(${position.x.toFixed(2)}px, ${position.y.toFixed(2)}px, 0) translate(-50%, -50%)`;
  if (moving) frame = requestAnimationFrame(render);
}

function schedule() {
  if (!frame) {
    lastFrame = performance.now();
    frame = requestAnimationFrame(render);
  }
}

function refresh() {
  if (target) {
    checkedTarget = null;
    schedule();
  }
}

function hide() {
  root.classList.remove('has-portfolio-pointer');
  placeCursor(null);
  target = checkedTarget = position = null;
  selectionHeight = null;
  cancelAnimationFrame(frame);
  frame = 0;
}

document.addEventListener('pointermove', event => {
  if (!preference.matches || event.pointerType !== 'mouse') return hide();
  target = { x: event.clientX, y: event.clientY };
  schedule();
}, { passive: true, capture: true });

document.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse') return hide();
  if (!target || event.button !== 0) return;
  const hit = hitAt(event.clientX, event.clientY);
  selectionHeight = hit.mode === 'text' ? hit.height : null;
}, { passive: true, capture: true });

window.addEventListener('pointerup', () => { selectionHeight = null; refresh(); }, { passive: true, capture: true });
document.addEventListener('pointerout', event => { if (!event.relatedTarget) hide(); }, { passive: true });
document.addEventListener('pointercancel', hide);
document.addEventListener('dragstart', hide);
document.addEventListener('toggle', event => { if (event.target !== cursor) refresh(); }, true);
document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); });
window.addEventListener('blur', hide);
window.addEventListener('pagehide', hide);
window.addEventListener('scroll', refresh, { passive: true, capture: true });
window.addEventListener('resize', refresh, { passive: true });
preference.addEventListener('change', hide);
