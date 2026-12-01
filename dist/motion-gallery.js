(() => {
  function originalSource(video) {
    const { src, codec, fallbackSrc } = video.dataset;
    const needsFallback = codec && fallbackSrc && !video.canPlayType(`video/mp4; codecs="${codec}"`);
    return needsFallback ? fallbackSrc : src;
  }

  window.PortfolioMotionVideo = {
    prepare(video, source, {captureFrame = true} = {}) {
      video.width = Number(source.getAttribute('width')) || source.videoWidth;
      video.height = Number(source.getAttribute('height')) || source.videoHeight;
      video.poster = source.poster || source.closest?.('.motion-stage')?.querySelector('.motion-poster')?.currentSrc || source.dataset.poster || '';
      const tileSrc = source.dataset.tileSrc;
      const upgrading = tileSrc && source.getAttribute('src') === tileSrc;
      if ((captureFrame || upgrading) && source.readyState >= 2 && source.videoWidth) {
        const frame = document.createElement('canvas');
        frame.width = Math.min(upgrading ? 1536 : 540, source.videoWidth);
        frame.height = Math.round(frame.width * source.videoHeight / source.videoWidth);
        const context = frame.getContext('2d');
        if (context) {
          context.drawImage(source, 0, 0, frame.width, frame.height);
          video.poster = frame.toDataURL('image/jpeg', upgrading ? .94 : .87);
        }
      }
      video.muted = true;
      const url = tileSrc ? originalSource(source) : source.currentSrc || source.src || source.dataset.src;
      if (video.getAttribute('src') !== url) video.src = url;
      video.currentTime = source.currentTime || 0;
    }
  };

  const videos = [...document.querySelectorAll('.motion-stage video')];
  const workVideos = videos.filter(video => video.closest('main.explorations-page'));
  const phone = matchMedia('(max-width: 700px)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const visible = new Set();
  const choices = new Map();
  let modalOpen = false;
  let workScrolled = false;

  function choice(video) {
    if (!choices.has(video.dataset.src)) choices.set(video.dataset.src, { paused:false, explicit:false });
    return choices.get(video.dataset.src);
  }
  function paint(video) {
    const button = video.closest('.motion-stage').querySelector('.motion-toggle');
    const playing = !video.paused;
    button.dataset.playing = String(playing);
    button.setAttribute('aria-label', `${playing ? 'Pause' : 'Play'} ${video.dataset.name} preview`);
  }
  function sync(video) {
    const state = choice(video);
    const automatic = !reduced.matches && !navigator.connection?.saveData;
    const waitingForScroll = phone.matches && video.dataset.phoneSrc && !video.hasAttribute('data-play-on-open') &&
      !workScrolled && !state.explicit;
    const shouldPlay = !waitingForScroll && visible.has(video) && !video.closest('[data-portfolio-panel][hidden]') &&
      !document.hidden && !modalOpen && !state.paused && (automatic || state.explicit);
    if (shouldPlay) {
      if (!video.hasAttribute('src')) {
        const phoneSource = phone.matches && video.dataset.phoneSrc;
        const desktopTile = !phone.matches && window.devicePixelRatio <= 2.5 && video.dataset.tileSrc;
        video.src = phoneSource || desktopTile || originalSource(video);
      }
      if (video.paused) video.play().catch(() => paint(video));
    } else video.pause();
    paint(video);
  }
  function syncAll() { videos.forEach(sync); }
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting && entry.intersectionRatio >= .15) visible.add(entry.target);
      else visible.delete(entry.target);
      sync(entry.target);
    });
  }, { threshold:[0,.15] });

  function rewindWork() {
    workScrolled = false;
    for (const video of workVideos) {
      visible.delete(video);
      video.pause();
      if (video.dataset.phoneSrc && phone.matches) {
        delete video.dataset.frameReady;
        choice(video).explicit = false;
      }
      if (video.hasAttribute('src')) video.currentTime = 0;
      observer.unobserve(video);
      observer.observe(video);
      paint(video);
    }
  }

  videos.forEach(video => {
    video.muted = true;
    const stage = video.closest('.motion-stage');
    if (stage.querySelector('.motion-poster')) {
      let frameRequest;
      video.addEventListener('playing', () => {
        if (video.hasAttribute('data-frame-ready') || frameRequest !== undefined) return;
        const reveal = () => {
          frameRequest = undefined;
          if (video.readyState >= 2 && !video.error) video.dataset.frameReady = '';
        };
        if (video.requestVideoFrameCallback) frameRequest = video.requestVideoFrameCallback(reveal);
        else reveal();
      });
      const resetPoster = () => {
        if (frameRequest !== undefined) video.cancelVideoFrameCallback(frameRequest);
        frameRequest = undefined;
        delete video.dataset.frameReady;
      };
      video.addEventListener('emptied', resetPoster);
      video.addEventListener('error', () => {
        resetPoster();
        const current = video.getAttribute('src');
        const fallback = current === video.dataset.tileSrc ? originalSource(video) : video.dataset.fallbackSrc;
        if (fallback && current !== fallback) { video.src = fallback; sync(video); }
      });
    }
    video.addEventListener('playing', () => paint(video));
    video.addEventListener('pause', () => paint(video));
    const button = stage.querySelector('.motion-toggle');
    button.addEventListener('click', event => {
      event.stopPropagation();
      const state = choice(video);
      state.paused = !video.paused;
      state.explicit = true;
      syncAll();
    });
    observer.observe(video);
    paint(video);
  });
  window.addEventListener('scroll', () => {
    if (workScrolled || !phone.matches || window.scrollY <= 0 ||
        !workVideos.some(video => video.dataset.phoneSrc && !video.closest('[data-portfolio-panel][hidden]'))) return;
    workScrolled = true;
    syncAll();
  }, {passive: true});
  document.addEventListener('visibilitychange', syncAll);
  window.addEventListener('portfolio-work-leave', rewindWork);
  window.addEventListener('pagehide', rewindWork);
  reduced.addEventListener('change', syncAll);
  window.addEventListener('portfolio-media-state', event => {
    modalOpen = event.detail.open;
    syncAll();
  });
})();
