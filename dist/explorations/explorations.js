(() => {
  const viewer = document.querySelector('#media-viewer');
  const image = viewer.querySelector('.viewer-stage img');
  const video = viewer.querySelector('.viewer-stage video');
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
  let pointerDismissal = false;
  let previewRequest = 0;
  let playbackFrame = 0;
  function stopPreview() {
    previewRequest++;
    cancelAnimationFrame(playbackFrame);
    video.pause();
  }
  const dialogMotion = window.PortfolioDialogMotion(viewer, () => {
    stopPreview();
    sound('close');
  });
  function sound(direction) {
    window.PortfolioSounds?.play('image', direction);
  }

  phone.addEventListener('change', updatePhonePreviews);
  updatePhonePreviews();
  previews.forEach(button => {
    const clearPointerFocus = () => button.removeAttribute('data-preview-pointer-focus');
    button.addEventListener('blur', clearPointerFocus);
    button.addEventListener('keydown', clearPointerFocus);
    button.addEventListener('click', () => {
      if (phone.matches || viewer.open) return;
      const piece = button.closest('.exploration');
      const media = piece.querySelector('.card-media');
      const motion = media.tagName === 'VIDEO';
      opener = button;
      priorFocus = document.activeElement;
      pointerDismissal = false;
      const request = ++previewRequest;
      const isCurrent = () => request === previewRequest && viewer.open;
      const width = (motion ? media.videoWidth : media.naturalWidth) || Number(media.getAttribute('width'));
      const height = (motion ? media.videoHeight : media.naturalHeight) || Number(media.getAttribute('height'));
      viewer.querySelector('.viewer-stage').style.setProperty('--viewer-ratio', width && height ? String(width / height) : '4/3');
      image.hidden = motion;
      video.hidden = !motion;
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
        if (preview !== fullSource) {
          onOpened = () => {
            if (!isCurrent()) return;
            const fullSize = new Image();
            fullSize.src = fullSource;
            fullSize.decode().then(() => {
              if (isCurrent() && image.src === preview) image.src = fullSize.src;
            }).catch(() => {});
          };
        }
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
  function dismissPreview(event) {
    if ((event.detail > 0 || event.pointerType) && !viewer.classList.contains('is-closing')) {
      pointerDismissal = true;
      opener?.setAttribute('data-preview-pointer-focus', '');
    }
    dialogMotion.close();
  }
  viewer.querySelector('.modal-close').addEventListener('click', dismissPreview);
  viewer.addEventListener('click', event => { if (event.target === viewer) {
    const box = viewer.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dismissPreview(event);
  } });
  viewer.addEventListener('close', () => {
    stopPreview();
    image.removeAttribute('src');
    image.alt = '';
    window.dispatchEvent(new CustomEvent('portfolio-media-state',{detail:{open:false}}));
    const active = document.activeElement;
    // Native dialog focus may already have been restored or moved by the user.
    const restoreFocus = active !== opener && (active === priorFocus || active === document.body || viewer.contains(active));
    if (opener) {
      opener.toggleAttribute('data-preview-pointer-focus', pointerDismissal && (active === opener || restoreFocus));
      if (restoreFocus) opener.focus({preventScroll:true});
    }
  });
})();
