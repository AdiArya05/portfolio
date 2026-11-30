(() => {
  const clock = document.querySelector('.clock-island');
  const spotify = clock?.querySelector('.island-spotify');
  const toolbar = clock?.closest('header');
  const nav = toolbar?.querySelector('.portfolio-nav');
  if (!spotify || !nav) return;

  const phone = matchMedia('(max-width: 700px), (hover: none) and (pointer: coarse) and (max-height: 700px)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const api = 'https://api.cal.com/v2';
  const eventTypeId = 7897818;
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Singapore';
  const dayName = new Intl.DateTimeFormat('en-SG', { weekday: 'short', timeZone });
  const shortDate = new Intl.DateTimeFormat('en-SG', { day: 'numeric', month: 'short', timeZone });
  const calendarWeekday = new Intl.DateTimeFormat('en-SG', { weekday: 'short', timeZone: 'UTC' });
  const calendarDate = new Intl.DateTimeFormat('en-SG', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const fullDate = new Intl.DateTimeFormat('en-SG', { dateStyle: 'full', timeZone: 'UTC' });
  const timeFormat = new Intl.DateTimeFormat('en-SG', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone });
  const zoneFormat = new Intl.DateTimeFormat('en-SG', { hour: 'numeric', timeZoneName: 'short', timeZone });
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
      <div class="availability-step" data-booking-step="dates">
        <div class="availability-heading">
          <h2>Choose a date</h2><span>30 min · Google Meet</span>
          <div class="availability-paging" hidden>
            <button class="availability-arrow" type="button" data-page="-1" aria-label="Previous dates"></button>
            <button class="availability-arrow" type="button" data-page="1" aria-label="Next dates"></button>
          </div>
        </div>
        <div class="availability-choices" aria-label="Upcoming dates"></div>
        <div class="availability-feedback">
          <p role="status">Checking available dates…</p><button type="button" hidden>Retry</button>
        </div>
      </div>
      <div class="availability-step" data-booking-step="times" hidden>
        <div class="availability-heading">
          <button class="availability-arrow" type="button" data-back="dates" aria-label="Back to dates">‹</button>
          <h2></h2>
          <span class="availability-zone"></span>
          <div class="availability-paging">
            <button class="availability-arrow" type="button" data-page="-1" aria-label="Previous times">‹</button>
            <button class="availability-arrow" type="button" data-page="1" aria-label="Next times">›</button>
          </div>
        </div>
        <div class="availability-choices" aria-label="Available times"></div>
      </div>
      <form class="availability-step availability-details" data-booking-step="details" novalidate hidden>
        <div class="availability-heading">
          <button class="availability-arrow" type="button" data-back="times" aria-label="Back to times">‹</button>
          <h2>Your details</h2>
          <span class="availability-selection"><span></span> <span aria-hidden="true">·</span> <time></time></span>
          <span class="availability-details-status" id="availability-details-status" role="status"></span>
        </div>
        <div class="availability-fields">
          <div class="availability-identity">
            <label class="availability-field">
              <span>Name</span><input name="name" autocomplete="name" maxlength="120" required>
            </label>
            <label class="availability-field">
              <span>Email</span><input name="email" type="email" autocomplete="email" inputmode="email" autocapitalize="none" maxlength="254" required>
            </label>
          </div>
          <label class="availability-field">
            <span>Notes <small>Optional</small></span><input name="notes" maxlength="1000">
          </label>
          <button class="availability-confirm" type="submit">Book call</button>
        </div>
      </form>
      <div class="availability-step availability-result" data-booking-step="result" hidden>
        <h2 role="status"></h2><p></p><button type="button">Done</button>
      </div>
    </div>`;
  toolbar.classList.add('availability-toolbar');
  toolbar.append(dialog);

  const calendarContent = dialog.querySelector('.availability-content');
  const datesStep = dialog.querySelector('[data-booking-step="dates"]');
  const timesStep = dialog.querySelector('[data-booking-step="times"]');
  const detailsStep = dialog.querySelector('[data-booking-step="details"]');
  const resultStep = dialog.querySelector('[data-booking-step="result"]');
  const feedback = datesStep.querySelector('.availability-feedback');
  const datesGrid = datesStep.querySelector('.availability-choices');
  const previousDates = datesStep.querySelector('[data-page="-1"]');
  const nextDates = datesStep.querySelector('[data-page="1"]');
  const timesGrid = timesStep.querySelector('.availability-choices');
  const timeHeading = timesStep.querySelector('h2');
  const previousTimes = timesStep.querySelector('[data-page="-1"]');
  const nextTimes = timesStep.querySelector('[data-page="1"]');
  const detailsStatus = detailsStep.querySelector('[role="status"]');
  const confirm = detailsStep.querySelector('[type="submit"]');
  const [nameField, emailField, notesField] = detailsStep.querySelectorAll('input');
  const selection = detailsStep.querySelector('.availability-selection');
  const selectionDate = selection.querySelector('span');
  const selectionTime = selection.querySelector('time');
  const backToTimes = detailsStep.querySelector('[data-back]');
  const islandStyle = getComputedStyle(clock);
  for (const property of ['--island-duration', '--island-ease']) {
    const value = islandStyle.getPropertyValue(property).trim();
    dialog.style.setProperty(property, value);
  }
  let closeTimer;
  let closing = false;
  let restoreTriggerFocus = true;
  let loadingDates = false;
  let calendarDays = [];
  let datePage = 0;
  let datesPerPage = 5;
  let selectedDay;
  let timesPage = 0;
  let timeColumns = 3;
  let pageSize = 6;
  let selectedTime;
  let submitting = false;
  let bookingAttempt;
  let dismissedResult = false;

  function updateTrigger() {
    clock.hidden = phone.matches;
    if (phone.matches) {
      if (dialog.open) finishClosing();
      trigger.remove();
    } else if (!trigger.isConnected) {
      spotify.before(trigger);
    }
  }

  function showStep(step, focus = true) {
    for (const panel of [datesStep, timesStep, detailsStep, resultStep]) panel.hidden = panel !== step;
    if (focus && dialog.open && !closing) {
      const control = step.querySelector('input, .availability-choices button[aria-pressed="true"]')
        || step.querySelector('.availability-choices button:not(:disabled), button:not([hidden]):not([disabled])');
      (control || calendarContent).focus({ preventScroll: true });
    }
  }

  function setFeedback(message, retry = false) {
    feedback.hidden = !message;
    feedback.querySelector('p').textContent = message;
    feedback.querySelector('button').hidden = !retry;
  }

  async function loadDates() {
    if (loadingDates) return;
    loadingDates = true;
    calendarDays = [];
    datePage = 0;
    renderDates();
    setFeedback('Checking available dates…');
    const now = new Date();
    const end = new Date(now.getTime() + 28 * 86400000);
    const params = new URLSearchParams({
      eventTypeId: String(eventTypeId),
      start: now.toISOString(),
      end: end.toISOString(),
      timeZone,
    });
    try {
      const response = await fetch(`${api}/slots?${params}`, {
        headers: { 'cal-api-version': '2024-09-04' },
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error('Availability request failed');
      const { data } = await response.json();
      const openDays = new Map(Object.entries(data || {})
        .map(([day, slots]) => [day, slots.map(slot => new Date(slot.start)).filter(time => time > now)])
        .filter(([, slots]) => slots.length));
      const keys = [...openDays.keys()].sort();
      if (keys.length) {
        const last = Date.parse(keys.at(-1));
        for (let day = Date.parse(keys[0]); day <= last; day += 86400000) {
          const date = new Date(day);
          calendarDays.push({ date, slots: openDays.get(date.toISOString().slice(0, 10)) || [] });
        }
      }
      renderDates();
      setFeedback(calendarDays.length ? '' : 'No times available in the next four weeks.', !calendarDays.length);
    } catch {
      setFeedback('Couldn’t load availability.', true);
    } finally {
      loadingDates = false;
    }
  }

  function renderDates() {
    const start = datePage * datesPerPage;
    const days = calendarDays.slice(start, start + datesPerPage);
    datesGrid.replaceChildren();
    datesGrid.style.setProperty('--date-columns', String(Math.max(1, days.length)));
    previousDates.disabled = datePage === 0;
    nextDates.disabled = start + datesPerPage >= calendarDays.length;
    nextDates.parentElement.hidden = previousDates.disabled && nextDates.disabled;
    for (const { date, slots } of days) {
      const button = document.createElement('button');
      button.type = 'button';
      button.disabled = !slots.length;
      button.setAttribute('aria-label', fullDate.format(date) + (button.disabled ? ', unavailable' : ''));
      const weekday = document.createElement('span');
      weekday.textContent = calendarWeekday.format(date);
      const label = document.createElement('strong');
      label.textContent = calendarDate.format(date);
      button.append(weekday, label);
      if (button.disabled) {
        const status = document.createElement('span');
        status.className = 'availability-date-status';
        status.textContent = 'Unavailable';
        button.append(status);
      } else {
        button.setAttribute('aria-pressed', String(selectedDay === slots));
        button.addEventListener('click', () => {
          datesGrid.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
          button.setAttribute('aria-pressed', 'true');
          if (selectedDay !== slots) {
            selectedTime = undefined;
            timesPage = 0;
          }
          selectedDay = slots;
          renderTimes();
          showStep(timesStep);
        });
      }
      datesGrid.append(button);
    }
  }

  for (const button of [previousDates, nextDates]) {
    button.addEventListener('click', () => {
      datePage += Number(button.dataset.page);
      renderDates();
      if (button.disabled) {
        (datesGrid.querySelector('button:not(:disabled)') || calendarContent).focus({ preventScroll: true });
      }
    });
  }

  function renderTimes() {
    const date = selectedDay[0];
    const zone = zoneFormat.formatToParts(date).find(part => part.type === 'timeZoneName');
    timeHeading.textContent = `${dayName.format(date)}, ${shortDate.format(date)}`;
    timesStep.querySelector('.availability-zone').textContent = zone?.value || timeZone;
    timesGrid.replaceChildren();
    const offset = timesPage * pageSize;
    const visibleTimes = selectedDay.slice(offset, offset + pageSize);
    const rows = Math.max(1, Math.ceil(visibleTimes.length / timeColumns));
    timesGrid.style.setProperty('--time-rows', String(rows));
    timesGrid.style.setProperty('--time-columns', String(Math.max(1, Math.ceil(visibleTimes.length / rows))));
    for (const slot of visibleTimes) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = timeFormat.format(slot);
      button.setAttribute('aria-pressed', String(selectedTime?.getTime() === slot.getTime()));
      button.addEventListener('click', () => {
        timesGrid.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-pressed', 'true');
        selectedTime = slot;
        selectionDate.textContent = shortDate.format(slot);
        selectionTime.textContent = timeFormat.format(slot);
        selectionTime.dateTime = slot.toISOString();
        clearDetailsError();
        showStep(detailsStep);
      });
      timesGrid.append(button);
    }
    previousTimes.disabled = timesPage === 0;
    nextTimes.disabled = offset + pageSize >= selectedDay.length;
    nextTimes.parentElement.hidden = previousTimes.disabled && nextTimes.disabled;
  }

  feedback.querySelector('button').addEventListener('click', loadDates);
  resultStep.querySelector('button').addEventListener('click', () => {
    dismissedResult = true;
    close();
  });
  timesStep.querySelector('[data-back]').addEventListener('click', () => showStep(datesStep));
  backToTimes.addEventListener('click', () => showStep(timesStep));
  for (const button of [previousTimes, nextTimes]) {
    button.addEventListener('click', () => {
      timesPage += Number(button.dataset.page);
      renderTimes();
      if (button.disabled) timesGrid.firstElementChild?.focus({ preventScroll: true });
    });
  }

  function clearDetailsError() {
    detailsStatus.textContent = '';
    const invalid = detailsStep.querySelector('[aria-invalid="true"]');
    invalid?.removeAttribute('aria-invalid');
    invalid?.removeAttribute('aria-describedby');
  }

  function showFieldError(field, message) {
    detailsStatus.textContent = message;
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', detailsStatus.id);
    field.focus({ preventScroll: true });
  }

  detailsStep.addEventListener('input', () => {
    if (!submitting) clearDetailsError();
  });

  detailsStep.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitting) return;
    clearDetailsError();
    const name = nameField.value.trim();
    const email = emailField.value.trim();
    const notes = notesField.value.trim();
    if (!name) {
      showFieldError(nameField, 'Enter your name.');
      return;
    }
    if (!email || !emailField.validity.valid) {
      showFieldError(emailField, 'Enter a valid email.');
      return;
    }
    const body = JSON.stringify({
      eventTypeId,
      start: selectedTime.toISOString(),
      attendee: { name, email, timeZone },
      ...(notes && { bookingFieldsResponses: { notes } }),
    });
    if (bookingAttempt?.body !== body) bookingAttempt = { body, key: crypto.randomUUID() };
    submitting = true;
    detailsStep.setAttribute('aria-busy', 'true');
    for (const field of [nameField, emailField, notesField]) field.readOnly = true;
    confirm.disabled = true;
    backToTimes.disabled = true;
    confirm.textContent = 'Booking…';
    try {
      const response = await fetch(`${api}/bookings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'cal-api-version': '2026-02-25',
          'Idempotency-Key': bookingAttempt.key,
        },
        body,
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();
      if (!response.ok || result.status !== 'success') {
        const message = result.error?.message?.toString() || '';
        if (response.status === 409 || /no slot|unavailable|not available|already booked/.test(message.toLowerCase())) {
          showStep(datesStep);
          await loadDates();
          setFeedback('That time was taken. Choose another.', !datesGrid.childElementCount);
        } else {
          detailsStatus.textContent = 'Couldn’t book. Try again.';
        }
        return;
      }
      resultStep.querySelector('h2').textContent = result.data?.status === 'pending' ? 'Request sent' : 'Booked';
      resultStep.querySelector('p').textContent = 'Check your email for the meeting details.';
      detailsStep.reset();
      showStep(resultStep);
    } catch {
      detailsStatus.textContent = 'Couldn’t verify. Try again.';
    } finally {
      submitting = false;
      detailsStep.removeAttribute('aria-busy');
      for (const field of [nameField, emailField, notesField]) field.readOnly = false;
      confirm.disabled = false;
      backToTimes.disabled = false;
      confirm.textContent = 'Book call';
    }
  });

  function setCompactBounds(from, toolbarBounds) {
    dialog.style.setProperty('--availability-compact-width', `${from.width}px`);
    dialog.style.setProperty('--availability-compact-height', `${from.height}px`);
    dialog.style.setProperty('--availability-compact-top', `${from.top - toolbarBounds.top}px`);
    dialog.style.setProperty('--availability-compact-inset', `${toolbarBounds.right - from.right}px`);
  }

  function releaseCompactBounds() {
    trigger.style.removeProperty('inset-inline-end');
    spotify.style.removeProperty('width');
  }

  function layoutCalendar() {
    const from = trigger.getBoundingClientRect();
    const toolbarBounds = toolbar.getBoundingClientRect();
    const navBounds = nav.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const rightEdge = Math.min(viewportWidth - 16, Math.max(clock.getBoundingClientRect().right + 24, navBounds.right + 282));
    const besideNav = rightEdge - navBounds.right >= 270;
    const leftEdge = besideNav ? navBounds.right + 12 : 16;
    const rowTop = besideNav ? from.top : navBounds.bottom + 12;
    const viewportBottom = innerHeight - 16;
    const content = document.querySelector('[data-portfolio-panel]:not([hidden]) #intro-heading, .article-header');
    const copy = content?.getBoundingClientRect();
    const regions = copy ? [
      [leftEdge, rightEdge, rowTop, Math.min(viewportBottom, copy.top - 12)],
      [Math.max(leftEdge, copy.right + 12), viewportWidth - 16, rowTop, viewportBottom],
      [leftEdge, rightEdge, Math.max(rowTop, copy.bottom + 12), viewportBottom],
    ] : [[leftEdge, rightEdge, rowTop, viewportBottom]];
    const choices = regions.map(([left, right, top, bottom]) => ({
      right, top,
      width: Math.max(0, Math.min(560, right - left)),
      height: Math.max(0, Math.min(196, bottom - top)),
    }));
    const fitsControls = choices.filter(option => option.width >= 255 && option.height >= 100);
    const anchored = fitsControls.filter(option => option.top === rowTop);
    const { right, top, width, height } = (anchored.length ? anchored : fitsControls.length ? fitsControls : choices)
      .sort((first, second) => second.width * second.height - first.width * first.height)[0];
    const columns = width >= 380 ? 5 : 3;
    if (columns !== datesPerPage) {
      datePage = Math.floor(datePage * datesPerPage / columns);
      datesPerPage = columns;
      renderDates();
    }
    timeColumns = width >= 450 ? 4 : 3;
    const slotsPerPage = timeColumns * (height >= 188 ? 3 : 2);
    dialog.classList.toggle('is-tight', height < 118);
    dialog.classList.toggle('is-roomy', height >= 164);
    if (slotsPerPage !== pageSize) {
      timesPage = Math.floor(timesPage * pageSize / slotsPerPage);
      pageSize = slotsPerPage;
      if (selectedDay && !timesStep.hidden) renderTimes();
    }
    setCompactBounds(from, toolbarBounds);
    const dimensions = {
      width,
      height,
      top: top - toolbarBounds.top,
      inset: toolbarBounds.right - right,
    };
    for (const [name, value] of Object.entries(dimensions)) {
      dialog.style.setProperty('--availability-' + name, `${value}px`);
    }
  }

  trigger.addEventListener('click', () => {
    if (dialog.open) return;
    toolbar.removeAttribute('data-availability-handoff');
    releaseCompactBounds();
    layoutCalendar();
    trigger.setAttribute('aria-expanded', 'true');
    clock.inert = true;
    dialog.show();
    dialog.getBoundingClientRect();
    requestAnimationFrame(() => {
      if (!dialog.open || closing) return;
      dialog.classList.add('is-revealed');
      calendarContent.focus({ preventScroll: true });
    });
    if (!submitting && (resultStep.hidden || dismissedResult)) {
      dismissedResult = false;
      showStep(datesStep, false);
      loadDates();
    }
  });

  function finishClosing() {
    clearTimeout(closeTimer);
    toolbar.setAttribute('data-availability-handoff', '');
    trigger.setAttribute('aria-expanded', 'false');
    dialog.close();
    dialog.classList.remove('is-revealed', 'is-closing');
    clock.inert = false;
    if (restoreTriggerFocus && trigger.isConnected && !phone.matches) {
      trigger.focus({ preventScroll: true });
    }
    // Commit the collapsed toolbar before restoring its hover and press transitions.
    getComputedStyle(trigger).opacity;
    requestAnimationFrame(() => {
      if (dialog.open) return;
      toolbar.removeAttribute('data-availability-handoff');
      releaseCompactBounds();
    });
    closing = false;
  }

  function finishAfterMotion(timer) {
    if (!closing || timer !== closeTimer) return;
    const transitions = [...dialog.getAnimations(), ...clock.getAnimations()]
      .filter(transition => transition.playState === 'running' || transition.pending);
    if (!transitions.length) {
      finishClosing();
      return;
    }
    Promise.allSettled(transitions.map(transition => transition.finished))
      .then(() => finishAfterMotion(timer));
  }

  function close(restoreFocus = true) {
    if (closing || !dialog.open) return;
    closing = true;
    restoreTriggerFocus = restoreFocus;
    if (phone.matches || reducedMotion.matches || !dialog.classList.contains('is-revealed')) {
      finishClosing();
      return;
    }
    // Spotify may change width while playing status refreshes during the return.
    trigger.style.insetInlineEnd = getComputedStyle(trigger).insetInlineEnd;
    spotify.style.width = getComputedStyle(spotify).width;
    setCompactBounds(trigger.getBoundingClientRect(), toolbar.getBoundingClientRect());
    dialog.classList.add('is-closing');
    dialog.classList.remove('is-revealed');
    // Let the closing transition finish even if the tab is backgrounded.
    closeTimer = setTimeout(finishClosing, 580);
    const timer = closeTimer;
    requestAnimationFrame(() => finishAfterMotion(timer));
  }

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
    if (!dialog.open || phone.matches) return;
    if (closing) setCompactBounds(trigger.getBoundingClientRect(), toolbar.getBoundingClientRect());
    else layoutCalendar();
  });

  updateTrigger();
  phone.addEventListener('change', updateTrigger);
})();
