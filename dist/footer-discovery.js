(() => {
  const footer = document.querySelector('#singapore-footer');
  const root = document.documentElement;
  let settleTimer = 0;
  let scrolling = false;

  function finishScroll() {
    clearTimeout(settleTimer);
    if (!scrolling) return;
    scrolling = false;
    root.classList.remove('is-page-scrolling');
    window.dispatchEvent(new Event('portfolio-scroll-settled'));
  }

  function beginScroll() {
    if (!scrolling) {
      scrolling = true;
      root.classList.add('is-page-scrolling');
      window.dispatchEvent(new Event('portfolio-scroll-start'));
    }
    clearTimeout(settleTimer);
    settleTimer = setTimeout(finishScroll, 160);
  }

  window.addEventListener('scroll', beginScroll, { passive: true });
  // Nested gallery scrollend events bubble too; they must not resume the
  // expensive footer layers while the document itself is still moving.
  window.addEventListener('scrollend', event => {
    if (event.target === document) finishScroll();
  }, { passive: true });
  window.addEventListener('blur', finishScroll);
  // Only soften the reel's lower edge while the footer is actually in view.
  // The observer does not alter native wheel/touch scrolling or page geometry.
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      root.classList.toggle('is-footer-visible', entries[0].isIntersecting && entries[0].intersectionRatio > 0);
    }, { threshold:.01 }).observe(footer);
  }
})();
