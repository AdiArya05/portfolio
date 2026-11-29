(() => {
  const clock = document.querySelector('.clock-island');
  const spotify = clock?.querySelector('.island-spotify');
  const toolbar = clock?.closest('header');
  const nav = toolbar?.querySelector('.portfolio-nav');
  if (!spotify || !nav) return;

  const phone = matchMedia('(max-width: 700px), (hover: none) and (pointer: coarse) and (max-height: 700px)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const calLink = 'aditya-arya/design';
  const calOrigin = 'https://app.cal.com';
  const trigger = document.createElement('button');
  trigger.className = 'availability-trigger';
  trigger.type = 'button';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', 'work-availability');
  trigger.setAttribute('aria-expanded', 'false');
  const pillFace = '<span class="availability-dot" aria-hidden="true"></span>2 slots open';
  trigger.innerHTML = pillFace;

  const dialog = document.createElement('dialog');
  dialog.id = 'work-availability';
  dialog.className = 'availability-dialog';
  dialog.setAttribute('aria-label', 'Discovery Call calendar');
  dialog.innerHTML = `
    <div class="availability-face" aria-hidden="true">${pillFace}</div>
    <div class="availability-content" tabindex="-1">
      <p class="availability-status" role="status">Loading calendar…</p>
      <div class="availability-embed"></div>
    </div>`;
  toolbar.classList.add('availability-toolbar');
  toolbar.append(dialog);

  const spacer = document.createElement('div');
  spacer.className = 'availability-spacer';
  spacer.setAttribute('aria-hidden', 'true');
  const calendarContent = dialog.querySelector('.availability-content');
  const calendarStatus = dialog.querySelector('.availability-status');
  const calendarHost = dialog.querySelector('.availability-embed');
  const islandStyle = getComputedStyle(clock);
  for (const property of ['--island-duration', '--island-ease']) {
    const value = islandStyle.getPropertyValue(property).trim();
    dialog.style.setProperty(property, value);
    spacer.style.setProperty(property, value);
  }
  let closeTimer;
  let closing = false;
  let restoreTriggerFocus = true;
  let calendar;

  function updateTrigger() {
    clock.hidden = phone.matches;
    if (phone.matches) {
      if (dialog.open) finishClosing();
      trigger.remove();
    } else if (!trigger.isConnected) {
      spotify.before(trigger);
    }
  }

  function loadCalendar() {
    if (calendar) return;
    let fallbackFrame;
    let timeout = setTimeout(loadDirectCalendar, 8000);

    function ready() {
      clearTimeout(timeout);
      calendarStatus.hidden = true;
    }

    function loadDirectCalendar() {
      if (fallbackFrame) return;
      clearTimeout(timeout);
      fallbackFrame = document.createElement('iframe');
      fallbackFrame.title = 'Book a Discovery Call';
      fallbackFrame.allow = 'payment';
      fallbackFrame.src = `https://cal.com/${calLink}?theme=dark&layout=month_view`;
      fallbackFrame.addEventListener('load', ready, { once: true });
      calendarHost.replaceChildren(fallbackFrame);
      timeout = setTimeout(() => {
        calendarStatus.textContent = 'The calendar couldn’t load. Try again in a moment.';
      }, 8000);
    }

    // Queue the official Cal.com inline commands until its embed script takes over.
    if (!window.Cal) {
      const cal = function (...args) {
        if (args[0] === 'init') {
          const namespace = args[1];
          const queued = (...command) => queued.q.push(command);
          queued.q = [];
          cal.ns[namespace] = queued;
          queued.q.push(args);
          cal.q.push(['initNamespace', namespace]);
        } else {
          cal.q.push(args);
        }
      };
      cal.q = [];
      cal.ns = {};
      cal.loaded = true;
      window.Cal = cal;
      const script = document.createElement('script');
      script.src = `${calOrigin}/embed/embed.js`;
      script.addEventListener('error', loadDirectCalendar, { once: true });
      document.head.append(script);
    }

    window.Cal('init', 'portfolioDiscovery', { origin: calOrigin });
    calendar = window.Cal.ns.portfolioDiscovery;
    calendar('on', { action: 'linkReady', callback: () => {
      if (!fallbackFrame) ready();
    } });
    calendar('on', { action: 'linkFailed', callback: loadDirectCalendar });
    calendar('on', { action: '__escapeKeyPressed', callback: () => close() });
    calendar('inline', {
      elementOrSelector: calendarHost,
      calLink,
      config: { layout: 'month_view', theme: 'dark', 'ui.autoscroll': 'false' },
    });
    calendar('ui', { hideEventTypeDetails: true, layout: 'month_view' });
  }

  function layoutCalendar() {
    const from = trigger.getBoundingClientRect();
    const toolbarBounds = toolbar.getBoundingClientRect();
    const navBounds = nav.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const right = Math.min(viewportWidth - 16, Math.max(clock.getBoundingClientRect().right, navBounds.right + 332));
    const widthBesideNav = right - navBounds.right - 12;
    const besideNav = widthBesideNav >= 320;
    const top = besideNav ? from.top : navBounds.bottom + 12;
    const width = Math.min(460, besideNav ? widthBesideNav : right - 16);
    const height = Math.min(360, Math.max(160, innerHeight - top - 16));
    const dimensions = {
      'compact-width': from.width,
      'compact-height': from.height,
      'compact-top': from.top - toolbarBounds.top,
      'compact-inset': toolbarBounds.right - from.right,
      width,
      height,
      top: top - toolbarBounds.top,
      inset: toolbarBounds.right - right,
    };
    for (const [name, value] of Object.entries(dimensions)) {
      dialog.style.setProperty('--availability-' + name, `${value}px`);
    }

    const main = document.querySelector('[data-portfolio-panel]:not([hidden])') || document.querySelector('main');
    if (!main) return;
    if (spacer.nextElementSibling !== main) main.before(spacer);
    const content = (main.querySelector('#intro-heading') || main).getBoundingClientRect();
    const contentTop = content.top - spacer.getBoundingClientRect().height;
    const overlaps = right - width < content.right && right > content.left;
    const clearance = overlaps ? Math.max(0, top + height + 12 - contentTop) : 0;
    spacer.style.setProperty('--availability-clearance', `${clearance}px`);
  }

  trigger.addEventListener('click', () => {
    if (dialog.open) return;
    layoutCalendar();
    trigger.setAttribute('aria-expanded', 'true');
    dialog.show();
    dialog.getBoundingClientRect();
    requestAnimationFrame(() => {
      if (!dialog.open || closing) return;
      dialog.classList.add('is-revealed');
      spacer.classList.add('is-revealed');
      calendarContent.focus({ preventScroll: true });
    });
    loadCalendar();
  });

  function finishClosing() {
    clearTimeout(closeTimer);
    dialog.classList.remove('is-revealed');
    spacer.classList.remove('is-revealed');
    spacer.remove();
    dialog.close();
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreTriggerFocus && !phone.matches) trigger.focus({ preventScroll: true });
    closing = false;
  }

  function close(restoreFocus = true) {
    if (closing || !dialog.open) return;
    closing = true;
    restoreTriggerFocus = restoreFocus;
    if (phone.matches || reducedMotion.matches) {
      finishClosing();
      return;
    }
    dialog.classList.remove('is-revealed');
    spacer.classList.remove('is-revealed');
    // A hidden window can suspend transition events.
    closeTimer = setTimeout(finishClosing, 490);
  }

  dialog.addEventListener('transitionend', event => {
    if (closing && event.target === dialog && event.propertyName === 'width') finishClosing();
  });
  document.addEventListener('keydown', event => {
    if (dialog.open && event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault();
      close();
    }
  });
  document.addEventListener('pointerdown', event => {
    if (dialog.open && !dialog.contains(event.target) && !trigger.contains(event.target)) close(false);
  });
  window.addEventListener('resize', () => {
    if (dialog.open && !closing && !phone.matches) layoutCalendar();
  });

  updateTrigger();
  phone.addEventListener('change', updateTrigger);
})();
