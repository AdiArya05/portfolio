(() => {
  const root = document.documentElement;
  if (!root.classList.contains('is-mac')) return;

  const scroller = document.scrollingElement;
  const footer = document.querySelector('#singapore-footer');
  const surface = document.querySelector('.footer-reveal-surface');
  const panel = document.querySelector('.footer-character-panel');
  const art = panel.querySelector('.footer-character-art');
  const line = panel.querySelector('.footer-character-line');
  const backToTop = document.querySelector('.back-to-top');
  const desktop = matchMedia('(pointer: fine)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const reactionEase = 'cubic-bezier(.2, .9, .25, 1)';
  const gestureGap = 80;
  const activationDistance = 3;
  const reactions = [
    {
      pose: 'portrait', line: 'Nothing down here.',
      from: 'translateY(7px) scale(.99)'
    },
    {
      pose: 'look-revised', line: 'I checked. Still nothing.',
      from: 'translateY(-3px) rotate(-1.4deg)'
    },
    {
      pose: 'double-take', line: 'Wait, you’re still here?',
      from: 'translateX(4px) rotate(1.4deg)'
    },
    {
      pose: 'wave', line: 'See you up there.',
      from: 'translateY(5px) rotate(-1.4deg)'
    }
  ];
  const ready = new Map();

  let reactionIndex = -1;
  let atEnd = false;
  let showingReaction = false;
  let pull = 0;
  let limit = parseFloat(getComputedStyle(panel).height);
  let amount = 0;
  let target = 0;
  let velocity = 0;
  let frame = 0;
  let previousTime = 0;
  let wheelTimer = 0;
  let restTimer = 0;
  let artMotion;
  let lineMotion;
  let startedPreload = false;
  let lastDownWheel = -Infinity;
  let lastDownDelta = 0;
  let arrivedAtEnd = -Infinity;
  let awaitingNewGesture = false;
  let arrivalSlowed = false;

  function updateBoundary() {
    const wasAtEnd = atEnd;
    atEnd = desktop.matches && !footer.hidden && !reduced.matches &&
      scroller.scrollTop >= scroller.scrollHeight - scroller.clientHeight - 2;
    if (atEnd && !wasAtEnd) {
      arrivedAtEnd = performance.now();
      awaitingNewGesture = arrivedAtEnd - lastDownWheel < gestureGap;
      arrivalSlowed = false;
    }
    root.classList.toggle('is-footer-at-end', atEnd);
    if (!atEnd) dismiss();
  }

  const preload = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting || !desktop.matches || reduced.matches) return;
    preload.disconnect();
    startedPreload = true;
    reactions.forEach(async ({ pose }, index) => {
      const image = new Image();
      image.fetchPriority = index === 0 ? 'high' : 'low';
      image.src = '/media/footer-portraits/' + pose + '.webp';
      try {
        await image.decode();
        ready.set(index, image);
        if (showingReaction && reactionIndex === index) {
          showPortrait(image, reactions[index]);
        }
      } catch {
        // The caption is still available if its portrait cannot load.
      }
    });
  }, { rootMargin: '0px 0px 520px' });

  function paint() {
    const active = amount >= .25;
    const offset = amount.toFixed(2) + 'px';
    const sceneProgress = Math.min(1, amount / (limit * .8));
    const opacity = showingReaction ? Math.min(1, Math.max(0, (amount / limit - .22) / .31)) : 0;
    surface.style.setProperty('--footer-pull', offset);
    panel.style.setProperty('--footer-pull', offset);
    panel.style.setProperty('--footer-scene-scale', (.68 + .32 * sceneProgress).toFixed(3));
    panel.style.setProperty('--footer-scene-opacity', opacity.toFixed(3));
    backToTop?.style.setProperty('--footer-pull', active ? offset : '0px');
    surface.classList.toggle('is-revealing', active);
    panel.hidden = !active;
  }

  function animate(time) {
    const dt = Math.max(0, Math.min((time - previousTime) / 1000, .05));
    const frequency = target ? 21 : 32;
    const initialDistance = amount - target;
    const initialRate = velocity + frequency * initialDistance;
    const decay = Math.exp(-frequency * dt);
    const distance = initialDistance + initialRate * dt;
    amount = Math.max(0, target + distance * decay);
    velocity = (initialRate - frequency * distance) * decay;
    previousTime = time;

    if ((!target && !amount) || (Math.abs(amount - target) < .25 && Math.abs(velocity) < 2)) {
      amount = target;
      velocity = 0;
      frame = 0;
    } else {
      frame = requestAnimationFrame(animate);
    }
    paint();
    if (!amount && !target && !pull) showingReaction = false;
  }

  function requestPaint() {
    if (frame || Math.abs(amount - target) < .25) return;
    previousTime = performance.now();
    frame = requestAnimationFrame(animate);
  }

  function showPortrait(image, reaction) {
    art.src = image.src;
    art.hidden = false;
    artMotion?.cancel();
    artMotion = art.animate([{transform: reaction.from}, {transform: 'none'}], {
      duration: 320, delay: 35, easing: reactionEase, fill: 'backwards'
    });
  }

  function revealReaction() {
    reactionIndex = (reactionIndex + 1) % reactions.length;
    const reaction = reactions[reactionIndex];
    const image = ready.get(reactionIndex);
    art.hidden = !image;
    if (image) showPortrait(image, reaction);
    line.textContent = reaction.line;
    lineMotion?.cancel();
    lineMotion = line.animate([{opacity: 0, transform: 'translateY(5px)'}, {opacity: 1, transform: 'none'}], {
      duration: 165, delay: 15, easing: reactionEase, fill: 'backwards'
    });
    showingReaction = true;
  }

  function move(delta) {
    clearTimeout(restTimer);
    pull = Math.max(0, Math.min(2000, pull + delta));
    if (!showingReaction && pull < activationDistance) return;
    if (!showingReaction) revealReaction();
    const readableHeight = Math.min(162, limit * .69);
    const stretch = 1 - Math.exp(-Math.max(0, pull - activationDistance) / 550);
    target = pull >= activationDistance ? readableHeight + (limit - readableHeight) * stretch : 0;
    requestPaint();
  }

  function dismiss() {
    clearTimeout(wheelTimer);
    clearTimeout(restTimer);
    target = pull = 0;
    requestPaint();
  }

  function finishGesture() {
    if (showingReaction && pull >= activationDistance) {
      restTimer = setTimeout(dismiss, 650);
    } else {
      dismiss();
    }
  }

  function reset() {
    showingReaction = false;
    clearTimeout(wheelTimer);
    clearTimeout(restTimer);
    cancelAnimationFrame(frame);
    artMotion?.cancel();
    lineMotion?.cancel();
    limit = parseFloat(getComputedStyle(panel).height);
    amount = velocity = pull = target = frame = 0;
    lastDownWheel = -Infinity;
    lastDownDelta = 0;
    arrivedAtEnd = -Infinity;
    awaitingNewGesture = false;
    arrivalSlowed = false;
    paint();
    updateBoundary();
  }

  window.addEventListener('scroll', updateBoundary, { passive: true });
  window.addEventListener('resize', reset);
  window.addEventListener('blur', reset);
  window.addEventListener('pageshow', event => {
    if (event.persisted) reset();
  });
  new MutationObserver(reset).observe(footer, { attributes: true, attributeFilter: ['hidden'] });
  function updateMotionPreference() {
    if (desktop.matches && !reduced.matches && !startedPreload) preload.observe(footer);
    else preload.disconnect();
    reset();
  }
  reduced.addEventListener('change', updateMotionPreference);
  desktop.addEventListener('change', updateMotionPreference);
  updateMotionPreference();

  window.addEventListener('wheel', event => {
    if (!desktop.matches || reduced.matches || event.defaultPrevented || event.ctrlKey || event.shiftKey ||
      document.body.classList.contains('modal-open')) return;
    if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    updateBoundary();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    const delta = event.deltaY * unit;
    if (delta > 0) {
      const now = performance.now();
      const wheelTime = event.timeStamp > 0 ? Math.min(now, event.timeStamp) : now;
      if (atEnd && awaitingNewGesture) {
        // Momentum can still be sending wheel events when the user starts another pull.
        const gap = wheelTime - lastDownWheel;
        const stillDecaying = delta > activationDistance * 2 && delta < lastDownDelta && delta >= lastDownDelta * .55;
        const separated = gap >= gestureGap && (!stillDecaying || gap >= 130);
        const renewedPull = arrivalSlowed && now - arrivedAtEnd >= 40 &&
          delta - lastDownDelta >= Math.max(2, lastDownDelta * .25);
        if (separated || renewedPull) awaitingNewGesture = false;
        else if (delta <= lastDownDelta * .8 || delta <= activationDistance) arrivalSlowed = true;
      }
      lastDownWheel = wheelTime;
      lastDownDelta = delta;
    }
    if (!atEnd || awaitingNewGesture) return;
    if (delta <= 0 && !pull) return;
    move(delta);
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(finishGesture, 140);
  }, { passive: true });

  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      !['ArrowDown', 'PageDown', 'End', ' '].includes(event.key) ||
      event.target.closest?.('button, input, textarea, select, a, [contenteditable], dialog, [role="dialog"]') ||
      document.body.classList.contains('modal-open')) return;
    updateBoundary();
    if (!atEnd) return;
    event.preventDefault();
    move(40);
    finishGesture();
  });
})();
