(() => {
  const root = document.documentElement;
  document.querySelectorAll('.next-project').forEach(link => {
    link.addEventListener('pointerenter', () => window.PortfolioSounds?.play('hover'));
    link.addEventListener('focus', () => window.PortfolioSounds?.play('hover'));
  });
  const lightbox = document.querySelector('.lightbox');
  const enlarged = lightbox.querySelector('img');
  const phone = matchMedia('(max-width:700px)');
  const platform = navigator.userAgentData?.platform || navigator.platform;
  const isMac = /^Mac/i.test(platform) && !navigator.maxTouchPoints;
  if (isMac) root.classList.add('mac-article-page');
  const macLayout = matchMedia('(min-width:701px) and (pointer:fine)');
  const caption = lightbox.querySelector('.article-viewer-caption');
  let opener, openedWithPointer;
  const dialogMotion = window.PortfolioDialogMotion(lightbox, () => {
    if (isMac) opener?.toggleAttribute('data-preview-return-focus', openedWithPointer);
    window.PortfolioSounds?.play('image', 'close');
  });
  phone.addEventListener('change', () => {
    if (phone.matches && lightbox.open) dialogMotion.close();
  });
  document.querySelectorAll('button.image-button').forEach(button => {
    const still = document.createElement('div');
    still.className = button.className;
    function updateImage() {
      const [current, next] = phone.matches ? [button, still] : [still, button];
      if (!current.isConnected) return;
      next.append(...current.childNodes);
      current.replaceWith(next);
    }
    phone.addEventListener('change', updateImage);
    updateImage();
    if (isMac) {
      const clearReturnFocus = () => button.removeAttribute('data-preview-return-focus');
      button.addEventListener('keydown', clearReturnFocus);
      button.addEventListener('blur', () => {
        if (!lightbox.open) clearReturnFocus();
      });
    }
    button.addEventListener('click', event => {
      if (lightbox.open) return;
      const image = button.querySelector('img');
      const width = Number(image.getAttribute('width')) || image.naturalWidth;
      const height = Number(image.getAttribute('height')) || image.naturalHeight;
      const macPreview = isMac && macLayout.matches && width > 0 && height > 0;
      lightbox.classList.toggle('mac-article-viewer', macPreview);
      enlarged.width = width;
      enlarged.height = height;
      enlarged.style.width = macPreview ? '' : `${width}px`;
      if (macPreview) {
        const ratio = image.naturalWidth ? image.naturalWidth / image.naturalHeight : width / height;
        lightbox.style.setProperty('--article-image-width', `${width}px`);
        lightbox.style.setProperty('--article-image-ratio', String(ratio));
        caption.textContent = button.closest('figure')?.querySelector('figcaption')?.textContent.trim() || image.alt;
        openedWithPointer = event.detail > 0;
        button.toggleAttribute('data-preview-return-focus', openedWithPointer);
      }
      const preview = image.currentSrc || image.src;
      enlarged.src = preview;
      if (preview !== image.src) {
        const fullSize = new Image();
        fullSize.src = image.src;
        fullSize.decode().then(() => {
          if (lightbox.open && opener === button && enlarged.src === preview) enlarged.src = fullSize.src;
        }).catch(() => {});
      }
      enlarged.alt = image.alt;
      opener = button;
      window.PortfolioSounds?.play('image', 'open');
      dialogMotion.open(image, undefined, { expand: macPreview });
      root.classList.add('image-open');
    });
  });
  lightbox.querySelector('button').addEventListener('click', () => dialogMotion.close());
  lightbox.addEventListener('click', event => { if (event.target === lightbox) dialogMotion.close(); });
  lightbox.addEventListener('close', () => {
    root.classList.remove('image-open');
    enlarged.removeAttribute('src');
    enlarged.alt = '';
    opener?.focus({ preventScroll: true });
    lightbox.classList.remove('mac-article-viewer');
  });
})();
