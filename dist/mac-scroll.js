(() => {
  const platform = navigator.userAgentData?.platform || navigator.platform;
  if (!/^mac/i.test(platform) || navigator.maxTouchPoints > 1) return;

  const root = document.documentElement;
  const page = document.scrollingElement;
  const enabled = matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)');
  const wheelScale = .88;
  const response = 1 / 32;
  let frame = 0;
  let position, target, velocity, max, lastWritten, lastTime;

  function stop() {
    if (!frame) return;
    cancelAnimationFrame(frame);
    frame = 0;
    root.classList.remove('is-mac-scrolling');
  }

  function limit(top, max) {
    return Math.max(0, Math.min(top, max));
  }

  function modalOpen() {
    return document.body.classList.contains('modal-open') || document.querySelector('dialog:modal');
  }

  function movedExternally(current) {
    return Math.abs(current - lastWritten) > 1 && Math.abs(current - position) > 1;
  }

  function animate(time) {
    // Yield if focus, an anchor, or another control has already moved the page.
    if (movedExternally(scrollY) || modalOpen()) {
      stop();
      return;
    }

    // Keep velocity between frames so new wheel deltas don't restart the easing.
    const elapsed = limit(time - lastTime, 50);
    const offset = position - target;
    const momentum = velocity + offset * response;
    const decay = Math.exp(-elapsed * response);
    position = limit(target + (offset + momentum * elapsed) * decay, max);
    velocity = (velocity - momentum * elapsed * response) * decay;
    const settled = Math.abs(target - position) < .5 && Math.abs(velocity) < .025;
    if (settled) position = target;
    lastTime = time;
    if (Math.abs(position - lastWritten) >= .5) {
      window.scrollTo({ top: position, behavior: 'instant' });
      lastWritten = scrollY;
    }
    if (settled) stop();
    else frame = requestAnimationFrame(animate);
  }

  function usesNativeScroll(element) {
    if (element?.closest('dialog, input, select, textarea, [contenteditable]')) return true;
    for (let node = element; node && node !== document.body && node !== root; node = node.parentElement) {
      if (/^(auto|scroll|overlay)$/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight) return true;
    }
    return false;
  }

  function onWheel(event) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || modalOpen()) {
      stop();
      return;
    }
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    if (!event.cancelable || usesNativeScroll(event.target instanceof Element ? event.target : null)) {
      stop();
      return;
    }

    const current = scrollY;
    if (frame && movedExternally(current)) stop();
    if (!frame) {
      max = Math.max(0, page.scrollHeight - page.clientHeight);
      if (max === 0 || current < 0 || current > max ||
          (event.deltaY < 0 && current <= 0) || (event.deltaY > 0 && current >= max)) return;
      position = target = lastWritten = current;
      velocity = 0;
      lastTime = performance.now();
      root.classList.add('is-mac-scrolling');
      frame = requestAnimationFrame(animate);
    }
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    const delta = event.deltaY * unit * wheelScale;
    // A deliberate reversal takes over immediately. Small trackpad corrections
    // just adjust the destination of the current glide.
    if (delta * (target - position) < 0 && Math.abs(delta) >= 6) {
      target = position;
      velocity = 0;
    }
    target = limit(target + delta, max);
    event.preventDefault();
  }

  function update() {
    root.classList.toggle('has-mac-glide', enabled.matches);
    if (enabled.matches) window.addEventListener('wheel', onWheel, { passive: false });
    else {
      window.removeEventListener('wheel', onWheel);
      stop();
    }
  }

  for (const event of ['pointerdown', 'keydown', 'hashchange', 'pagehide', 'blur', 'resize']) {
    window.addEventListener(event, stop, { passive: true });
  }
  enabled.addEventListener('change', update);
  update();
})();
