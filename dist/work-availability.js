(() => {
  const clock = document.querySelector('.clock-island');
  const spotify = clock?.querySelector('.island-spotify');
  if (!spotify) return;

  const mobile = matchMedia('(max-width: 700px)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const mobileHeader = document.querySelector('.portfolio-identity, .explorations-header');
  const calLink = 'aditya-arya/design';
  const calOrigin = 'https://app.cal.com';
  const trigger = document.createElement('button');
  trigger.className = 'availability-trigger';
  trigger.type = 'button';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', 'work-availability');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.innerHTML = '<span class="availability-dot" aria-hidden="true"></span>2 slots open';

  const dialog = document.createElement('dialog');
  dialog.id = 'work-availability';
  dialog.className = 'availability-dialog';
  dialog.setAttribute('aria-labelledby', 'availability-title');
  dialog.innerHTML = `
    <div class="availability-content">
      <header class="availability-header">
        <h2 id="availability-title" tabindex="-1" autofocus><span class="availability-dot" aria-hidden="true"></span><span>Open for work<small>Discovery Call</small></span></h2>
        <a href="https://cal.com/${calLink}" target="_blank" rel="noopener">Open in Cal.com <span aria-hidden="true">↗</span></a>
        <button class="availability-close" type="button" aria-label="Close calendar">
          <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.6"/></svg>
        </button>
      </header>
      <div class="availability-calendar">
        <p class="availability-status" role="status">Loading calendar…</p>
        <div class="availability-embed"></div>
      </div>
    </div>`;
  document.body.append(dialog);

  const closeButton = dialog.querySelector('.availability-close');
  const calendarStatus = dialog.querySelector('.availability-status');
  const calendarHost = dialog.querySelector('.availability-embed');
  let animation;
  let closing = false;
  let calendar;

  function placeTrigger() {
    if (mobile.matches && mobileHeader) {
      mobileHeader.classList.add('availability-mobile-host');
      mobileHeader.append(trigger);
    } else {
      spotify.before(trigger);
    }
    updateCalendarLayout();
  }

  function updateCalendarLayout() {
    calendar?.('ui', { layout: 'month_view', hideEventTypeDetails: mobile.matches });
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
        calendarStatus.textContent = 'The calendar couldn’t load here. Open it in Cal.com to book.';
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
    calendar('on', { action: '__escapeKeyPressed', callback: close });
    calendar('inline', {
      elementOrSelector: calendarHost,
      calLink,
      config: { layout: 'month_view', theme: 'dark' },
    });
    updateCalendarLayout();
  }

  function animatePanel(from, opening) {
    if (reducedMotion.matches) return;
    animation?.cancel();
    const to = dialog.getBoundingClientRect();
    const scaleX = from.width / to.width;
    const scaleY = from.height / to.height;
    const radius = from.height / 2;
    const pill = {
      transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scaleX}, ${scaleY})`,
      borderRadius: `${radius / scaleX}px / ${radius / scaleY}px`,
    };
    const panel = { transform: 'none', borderRadius: 'var(--availability-radius)' };
    animation = dialog.animate(opening ? [pill, panel] : [panel, pill], {
      duration: opening ? 420 : 340,
      easing: opening ? 'cubic-bezier(.2, .84, .25, 1)' : 'cubic-bezier(.45, 0, .18, 1)',
      fill: 'both',
    });
    return animation;
  }

  trigger.addEventListener('click', () => {
    if (dialog.open) return;
    const from = trigger.getBoundingClientRect();
    trigger.setAttribute('aria-expanded', 'true');
    dialog.showModal();
    const opening = animatePanel(from, true);
    requestAnimationFrame(() => {
      if (dialog.open && !closing) dialog.classList.add('is-revealed');
    });
    opening?.finished.then(() => opening.cancel(), () => {});
    loadCalendar();
  });

  async function close() {
    if (closing || !dialog.open) return;
    closing = true;
    dialog.classList.remove('is-revealed');
    if (animation?.playState === 'running') {
      animation.reverse();
      await animation.finished.catch(() => {});
    } else {
      const motion = animatePanel(trigger.getBoundingClientRect(), false);
      await motion?.finished.catch(() => {});
    }
    dialog.close();
    animation?.cancel();
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus({ preventScroll: true });
    closing = false;
  }

  closeButton.addEventListener('click', close);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    close();
  });
  let backdropPressed = false;
  dialog.addEventListener('pointerdown', event => {
    backdropPressed = event.target === dialog;
  });
  dialog.addEventListener('click', event => {
    if (backdropPressed && event.target === dialog) close();
    backdropPressed = false;
  });

  placeTrigger();
  mobile.addEventListener('change', placeTrigger);
})();
