/* Share the thumbnail spring across native phone and case-study viewers. */
(() => {
  window.PortfolioDialogMotion = (dialog, onClosing) => {
    let closing = false;
    const panel = dialog.classList.contains('lightbox') ? dialog.querySelector('img') : dialog;
    const workPreview = dialog.id === 'media-viewer';
    const motion = window.PortfolioMediaMotion.create(panel, workPreview
      ? { openDuration: 280, closeDuration: 220, fitCover: true }
      : undefined);
    const close = (event) => {
      if (!dialog.open || closing) return;
      closing = true;
      motion.close(() => dialog.close());
      if (dialog.open) dialog.classList.add('is-closing');
      onClosing?.(event);
      if (workPreview && dialog.open) motion.prepareReturn();
    };
    dialog.classList.add('animated-media-dialog');
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(event); });
    dialog.addEventListener('close', () => {
      motion.reset();
      closing = false;
      dialog.classList.remove('is-closing');
    });
    return {open(origin, onOpened) {
      if (dialog.open || closing) return;
      dialog.showModal();
      motion.open(origin, onOpened);
    },close};
  };
})();
