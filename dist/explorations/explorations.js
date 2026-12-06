(() => {
  const collage = document.querySelector('.work-collage');
  if (collage && window.ResizeObserver) {
    const tiles = [...collage.querySelectorAll('.exploration')];
    const layout = () => {
      if (!collage.clientWidth) return;
      const style = getComputedStyle(collage);
      const unit = Number.parseFloat(style.getPropertyValue('--work-row-unit'));
      const gap = Number.parseFloat(style.getPropertyValue('--work-gap'));
      const spans = tiles.map(tile => Math.ceil((tile.getBoundingClientRect().height + gap) / unit));
      tiles.forEach((tile, index) => {
        const span = String(spans[index]);
        if (tile.style.getPropertyValue('--work-rows') !== span) tile.style.setProperty('--work-rows', span);
      });
      collage.classList.add('is-masonry');
    };
    const observer = new ResizeObserver(layout);
    observer.observe(collage);
    tiles.forEach(tile => observer.observe(tile));
    layout();
  }

  const viewer = document.querySelector('#media-viewer');
  const image = viewer.querySelector('.viewer-stage img');
  const video = viewer.querySelector('.viewer-stage video');
  const original = viewer.querySelector('.viewer-original');
  const phone = matchMedia('(max-width:700px)');
  const previews = [...document.querySelectorAll('.preview-open, .preview-label')];
  function updatePhonePreviews() {
    for (const button of previews) {
      button.disabled = phone.matches;
      if (phone.matches) button.removeAttribute('aria-haspopup');
      else button.setAttribute('aria-haspopup', 'dialog');
    }
    if (phone.matches && viewer.open) dialogMotion.close();
  }
  let opener, priorFocus;
  let keyboardDismissal = false;
  let previewRequest = 0;
  let playbackFrame = 0;
  function stopPreview() {
    previewRequest++;
    cancelAnimationFrame(playbackFrame);
    video.pause();
  }
  const dialogMotion = window.PortfolioDialogMotion(viewer, event => {
    keyboardDismissal = event?.type === 'cancel' || (event?.type === 'click' && event.detail === 0);
    opener?.toggleAttribute('data-preview-return-focus', !keyboardDismissal);
    stopPreview();
    sound('close');
  });
  function sound(direction) {
    window.PortfolioSounds?.play('image', direction);
  }

  phone.addEventListener('change', updatePhonePreviews);
  updatePhonePreviews();
  previews.forEach(button => {
    const clearReturnFocus = () => button.removeAttribute('data-preview-return-focus');
    button.addEventListener('blur', clearReturnFocus);
    button.addEventListener('keydown', clearReturnFocus);
    button.addEventListener('click', () => {
      if (phone.matches || viewer.open) return;
      const piece = button.closest('.exploration');
      const media = piece.querySelector('.card-media');
      const motion = media.tagName === 'VIDEO';
      opener = button;
      priorFocus = document.activeElement;
      keyboardDismissal = false;
      const request = ++previewRequest;
      const isCurrent = () => request === previewRequest && viewer.open;
      const width = (motion ? media.videoWidth : media.naturalWidth) || Number(media.getAttribute('width'));
      const height = (motion ? media.videoHeight : media.naturalHeight) || Number(media.getAttribute('height'));
      viewer.querySelector('.viewer-stage').style.setProperty('--viewer-ratio', width && height ? String(width / height) : '4/3');
      image.hidden = motion;
      video.hidden = !motion;
      original.hidden = true;
      original.onclick = null;
      let onOpened;
      if (motion) {
        window.PortfolioMotionVideo.prepare(video, media, {captureFrame:false});
      } else {
        image.width = width;
        image.height = height;
        const fullSource = media.src;
        const preview = media.currentSrc || fullSource;
        image.src = preview;
        image.alt = media.alt;
        onOpened = () => {
          if (!isCurrent()) return;
          const neededWidth = Math.ceil(image.parentElement.clientWidth * devicePixelRatio);
          const candidate = media.dataset.viewerSrcset?.split(', ')
            .map(value => value.split(' '))
            .find(([, descriptor]) => parseInt(descriptor, 10) >= neededWidth);
          const displaySource = candidate ? new URL(candidate[0], fullSource).href : fullSource;
          const load = async src => {
            const next = new Image();
            next.src = src;
            await next.decode();
            return next.src;
          };

          if (displaySource !== preview) {
            load(displaySource).then(src => {
              if (isCurrent() && image.src === preview) image.src = src;
            }).catch(() => {});
          }
          if (media.hasAttribute('data-full-resolution') && displaySource !== fullSource) {
            original.textContent = 'Load 8K';
            original.disabled = false;
            original.hidden = false;
            original.onclick = async () => {
              original.textContent = 'Loading 8K…';
              original.disabled = true;
              try {
                const src = await load(fullSource);
                if (isCurrent()) {
                  image.src = src;
                  original.textContent = '8K loaded';
                }
              } catch {
                if (isCurrent()) {
                  original.textContent = 'Retry 8K';
                  original.disabled = false;
                }
              }
            };
          }
        };
      }
      dialogMotion.open(media, onOpened);
      window.dispatchEvent(new CustomEvent('portfolio-media-state',{detail:{open:true}}));
      if (motion) {
        playbackFrame = requestAnimationFrame(() => {
          if (isCurrent()) video.play().catch(() => {});
        });
      }
      sound('open');
    });
  });
  viewer.querySelector('.modal-close').addEventListener('click', dialogMotion.close);
  viewer.addEventListener('click', event => { if (event.target === viewer) {
    const box = viewer.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialogMotion.close(event);
  } });
  viewer.addEventListener('close', () => {
    stopPreview();
    original.hidden = true;
    original.onclick = null;
    image.removeAttribute('src');
    image.alt = '';
    window.dispatchEvent(new CustomEvent('portfolio-media-state',{detail:{open:false}}));
    const active = document.activeElement;
    // Native dialog focus may already have been restored or moved by the user.
    const restoreFocus = active !== opener && (active === priorFocus || active === document.body || viewer.contains(active));
    if (opener) {
      opener.toggleAttribute('data-preview-return-focus', !keyboardDismissal && (active === opener || restoreFocus));
      if (restoreFocus) opener.focus({preventScroll:true});
    }
  });
})();
