(() => {
  const collage = document.querySelector('.work-collage');
  if (collage && window.ResizeObserver) {
    const tiles = [...collage.querySelectorAll('.exploration')].map(element => {
      const [width, height] = element.style.getPropertyValue('--work-ratio').split('/').map(Number);
      return {element, ratio: width / height || 4 / 3};
    });
    let previousWidth = 0;
    let previousColumns = 0;
    const layout = () => {
      const width = collage.getBoundingClientRect().width;
      const style = getComputedStyle(collage);
      const columns = Number.parseInt(style.getPropertyValue('--work-columns'), 10);
      const gap = Number.parseFloat(style.getPropertyValue('--work-gap'));
      const unit = Number.parseFloat(style.getPropertyValue('--work-row-unit'));
      if (!width || !columns || !Number.isFinite(gap) || !(unit > 0) ||
        (width === previousWidth && columns === previousColumns)) return;
      previousWidth = width;
      previousColumns = columns;

      const columnWidth = (width - (columns - 1) * gap) / columns;
      const endRows = Array(columns).fill(1);
      const place = ({element, ratio}, column, row) => {
        const span = Math.ceil((columnWidth / ratio + gap) / unit);
        element.style.setProperty('--work-column', column + 1);
        element.style.setProperty('--work-row', row);
        element.style.setProperty('--work-rows', span);
        endRows[column] = row + span;
      };

      // Pack the columns continuously, keeping enough overlap between the last tiles
      // to avoid an isolated tile when the item count changes.
      const lastGroupSize = Math.max(2, tiles.length % columns || columns);
      const lastGroupStart = Math.max(0, tiles.length - lastGroupSize);
      for (const tile of tiles.slice(0, lastGroupStart)) {
        const row = Math.min(...endRows);
        place(tile, endRows.indexOf(row), row);
      }
      const lastColumns = endRows.map((_, index) => index)
        .sort((a, b) => endRows[a] - endRows[b])
        .slice(0, tiles.length - lastGroupStart);
      const lastGroup = tiles.slice(lastGroupStart);
      const shortestTile = Math.min(...lastGroup.map(tile => columnWidth / tile.ratio));
      const stagger = Math.floor(shortestTile / (2 * unit));
      const earliestRow = endRows[lastColumns.at(-1)] - stagger;
      lastGroup.forEach((tile, index) => {
        const column = lastColumns[index];
        place(tile, column, Math.max(endRows[column], earliestRow));
      });
      collage.classList.add('is-masonry');
    };
    new ResizeObserver(() => requestAnimationFrame(layout)).observe(collage);
    layout();
  }

  const viewer = document.querySelector('#media-viewer');
  const image = viewer.querySelector('.viewer-stage img');
  const video = viewer.querySelector('.viewer-stage video');
  const original = viewer.querySelector('.viewer-original');
  const heading = viewer.querySelector('#work-viewer-title');
  const description = viewer.querySelector('.viewer-description');
  const icon = viewer.querySelector('.viewer-icon');
  const actions = viewer.querySelector('.viewer-actions');
  const action = actions.querySelector('.viewer-action');
  const caseStudy = actions.querySelector('.viewer-case-study');
  const previews = [...collage.querySelectorAll('.preview-open')];
  let opener, priorFocus;
  let openedWithPointer = false;
  let previewRequest = 0;
  let playbackFrame = 0;
  function stopPreview() {
    previewRequest++;
    cancelAnimationFrame(playbackFrame);
    video.pause();
  }
  const dialogMotion = window.PortfolioDialogMotion(viewer, () => {
    opener?.toggleAttribute('data-preview-return-focus', openedWithPointer);
    stopPreview();
    sound('close');
  });
  function sound(direction) {
    window.PortfolioSounds?.play('image', direction);
  }

  function showDetails(piece, media) {
    const { title, viewerTitle, viewerDescription, viewerIcon, viewerLink, viewerAction, viewerCaseStudy } = piece.dataset;
    heading.textContent = viewerTitle || title;
    description.textContent = viewerDescription || media.alt || '';
    description.hidden = !description.textContent;
    icon.hidden = !viewerIcon;
    if (viewerIcon) icon.src = viewerIcon;
    else icon.removeAttribute('src');
    actions.hidden = !viewerLink && !viewerCaseStudy;
    caseStudy.hidden = !viewerCaseStudy;
    if (viewerCaseStudy) caseStudy.href = viewerCaseStudy;
    else caseStudy.removeAttribute('href');
    action.hidden = !viewerLink;
    if (viewerLink) {
      action.href = viewerLink;
      action.querySelector('span').textContent = viewerAction;
      action.target = action.origin === location.origin ? '_self' : '_blank';
      action.rel = 'noopener';
    } else action.removeAttribute('href');
  }

  previews.forEach(button => {
    const clearReturnFocus = () => button.removeAttribute('data-preview-return-focus');
    button.addEventListener('blur', () => {
      if (!viewer.open) clearReturnFocus();
    });
    button.addEventListener('keydown', clearReturnFocus);
    button.addEventListener('click', event => {
      if (viewer.open) return;
      const piece = button.closest('.exploration');
      const media = piece.querySelector('.card-media');
      const motion = media.tagName === 'VIDEO';
      showDetails(piece, media);
      opener = button;
      priorFocus = document.activeElement;
      openedWithPointer = event.detail > 0;
      button.toggleAttribute('data-preview-return-focus', openedWithPointer);
      const request = ++previewRequest;
      const isCurrent = () => request === previewRequest && viewer.open;
      const width = (motion ? media.videoWidth : media.naturalWidth) || Number(media.getAttribute('width'));
      const height = (motion ? media.videoHeight : media.naturalHeight) || Number(media.getAttribute('height'));
      viewer.style.setProperty('--viewer-ratio', width && height ? String(width / height) : '1.333333');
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
  viewer.querySelector('.viewer-close').addEventListener('click', dialogMotion.close);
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
      opener.toggleAttribute('data-preview-return-focus', openedWithPointer && (active === opener || restoreFocus));
      if (restoreFocus) opener.focus({preventScroll:true});
    }
  });
})();
