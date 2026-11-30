(() => {
  const platform = navigator.userAgentData?.platform || navigator.platform;
  if (!/^mac/i.test(platform) || navigator.maxTouchPoints > 1) return;

  const root = document.documentElement;
  const enabled = matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)');
  const wheelScale = .88;
  const glideTime = 48;
  let frame = 0;
  let position, target, lastWritten, lastTime;

  function stop() {
    if (!frame) return;
    cancelAnimationFrame(frame);
    frame = 0;
    root.classList.remove('is-mac-scrolling');
  }

  function scrollLimit() {
    const page = document.scrollingElement;
    return Math.max(0, page.scrollHeight - page.clientHeight);
  }

  function limit(top, max) {
    return Math.max(0, Math.min(top, max));
  }

  function modalOpen() {
    return document.body.classList.contains('modal-open') || document.querySelector('dialog:modal');
  }

  function animate(time) {
    // Yield if focus, an anchor, or another control has already moved the page.
    if (Math.abs(scrollY - lastWritten) > 1 || modalOpen()) {
      stop();
      return;
    }
    target = limit(target, scrollLimit());
    const remaining = target - position;
    const settled = Math.abs(remaining) < .5;
    const elapsed = limit(time - lastTime, 50);
    const blend = 1 - Math.exp(-elapsed / glideTime);
    position = settled ? target : position + remaining * blend;
    lastTime = time;
    window.scrollTo({ top: position, behavior: 'instant' });
    lastWritten = scrollY;
    if (settled) stop();
    else frame = requestAnimationFrame(animate);
  }

  function usesNativeScroll(element) {
    if (element?.closest('dialog, input, select, textarea, [contenteditable]')) return true;
    for (let node = element; node && node !== document.body && node !== root; node = node.parentElement) {
      if (node.scrollHeight > node.clientHeight && /^(auto|scroll|overlay)$/.test(getComputedStyle(node).overflowY)) return true;
    }
    return false;
  }

  function onWheel(event) {
    if (event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey ||
        event.shiftKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX) ||
        modalOpen() || usesNativeScroll(event.target instanceof Element ? event.target : null)) {
      stop();
      return;
    }

    const current = scrollY;
    const max = scrollLimit();
    if (frame && Math.abs(current - lastWritten) > 1) stop();
    if (!frame && (max === 0 || current < 0 || current > max ||
        (event.deltaY < 0 && current <= 0) || (event.deltaY > 0 && current >= max))) return;

    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    const delta = event.deltaY * unit * wheelScale;
    if (!frame) {
      position = target = lastWritten = current;
      lastTime = performance.now();
      root.classList.add('is-mac-scrolling');
      frame = requestAnimationFrame(animate);
    }
    // Discard the previous destination as soon as the user reverses direction.
    if (delta * (target - position) < 0) target = position;
    target = limit(target + delta, max);
    event.preventDefault();
  }

  function update() {
    if (enabled.matches) window.addEventListener('wheel', onWheel, { passive: false });
    else {
      window.removeEventListener('wheel', onWheel);
      stop();
    }
  }

  for (const event of ['pointerdown', 'keydown', 'hashchange', 'pagehide', 'blur']) {
    window.addEventListener(event, stop, { passive: true });
  }
  enabled.addEventListener('change', update);
  update();
})();
