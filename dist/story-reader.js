(() => {
  const platform = navigator.userAgentData?.platform || navigator.platform;
  const desktopPointer = matchMedia('(pointer: fine)').matches;
  if (!/^Mac/i.test(platform) || !desktopPointer || navigator.maxTouchPoints || !window.PortfolioDialogMotion) return;

  const entries = [...document.querySelectorAll('.story-list > .story-entry')]
    .filter(entry => entry.origin === location.origin);
  if (!entries.length) return;

  const reader = document.createElement('dialog');
  reader.id = 'story-reader';
  reader.setAttribute('aria-label', 'Exploration article');
  reader.innerHTML = `
    <button class="story-reader-close" type="button" aria-label="Close article">Esc to cancel</button>
    <img class="story-reader-cover" alt="" />
    <p class="story-reader-status" role="status">Loading article…</p>
  `;
  document.body.append(reader);
  const cover = reader.querySelector('.story-reader-cover');
  const status = reader.querySelector('.story-reader-status');
  const close = reader.querySelector('.story-reader-close');
  const motion = window.PortfolioDialogMotion(reader);
  let opener;
  let frame;
  let settled = false;
  let ready = false;

  function revealArticle() {
    if (!settled || !ready) return;
    reader.classList.add('is-ready');
    frame.inert = false;
    status.hidden = true;
  }

  for (const entry of entries) {
    entry.setAttribute('aria-haspopup', 'dialog');
    entry.addEventListener('click', event => {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if (reader.open || frame) return;
      event.preventDefault();
      opener = entry;
      const heading = entry.querySelector('.catalog-title').textContent.trim();
      const visual = entry.querySelector('.story-visual');
      entry.setAttribute('data-story-reader-origin', '');
      entry.toggleAttribute('data-story-pointer-focus', event.detail > 0);
      reader.setAttribute('aria-label', heading);
      cover.src = visual.currentSrc || visual.src;
      status.hidden = false;
      settled = ready = false;

      const article = document.createElement('iframe');
      article.className = 'story-reader-frame';
      article.title = heading;
      article.inert = true;
      article.src = entry.href;
      article.addEventListener('load', () => {
        if (frame !== article || !reader.open) return;
        const doc = article.contentDocument;
        if (!doc?.querySelector('main article')) {
          location.assign(entry.href);
          return;
        }
        doc.documentElement.classList.add('story-embedded');
        const images = [...doc.querySelectorAll('main img[srcset]')];
        function sizeArticleImages() {
          const widths = images.map(image => Math.ceil(image.getBoundingClientRect().width));
          images.forEach((image, index) => {
            const width = widths[index];
            if (width && image.sizes !== `${width}px`) image.sizes = `${width}px`;
          });
        }
        sizeArticleImages();
        doc.defaultView.addEventListener('resize', sizeArticleImages);
        for (const link of doc.querySelectorAll('a[href]:not([target])')) {
          if (!link.getAttribute('href').startsWith('#')) link.target = '_top';
        }
        doc.addEventListener('keydown', key => {
          if (key.key !== 'Escape' || key.defaultPrevented || doc.querySelector('dialog[open]')) return;
          key.preventDefault();
          motion.close(key);
        });
        ready = true;
        revealArticle();
      }, {once: true});
      frame = article;
      reader.append(article);

      const origin = visual.getBoundingClientRect().width ? visual : entry;
      motion.open(origin, () => {
        settled = true;
        revealArticle();
      }, {expand: true});
    });
    entry.addEventListener('blur', () => {
      if (!reader.open) entry.removeAttribute('data-story-pointer-focus');
    });
    entry.addEventListener('keydown', () => entry.removeAttribute('data-story-pointer-focus'));
  }

  close.addEventListener('click', motion.close);
  reader.addEventListener('click', event => {
    if (event.target !== reader) return;
    const {left, right, top, bottom} = reader.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) motion.close(event);
  });
  reader.addEventListener('close', () => {
    reader.classList.remove('is-ready');
    frame?.remove();
    frame = null;
    cover.removeAttribute('src');
    opener?.removeAttribute('data-story-reader-origin');
    if (document.activeElement === document.body || reader.contains(document.activeElement)) {
      opener?.focus({preventScroll: true});
    }
    opener = null;
  });
})();
