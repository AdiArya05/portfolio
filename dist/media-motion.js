/* Thumbnail-to-viewer motion. Recent-style 360ms, bounce .15 spring.
   Duration-defined underdamped response, as used by Motion (MIT):
   https://github.com/motiondivision/motion/blob/main/packages/motion-dom/src/animation/generators/spring.ts */
(() => {
  const duration = 360;
  const damping = .85;
  const root = Math.sqrt(1 - damping * damping);
  const frequency = -Math.log(.001 * root / damping) / (damping * duration / 1000);
  const springAt = progress => {
    if (progress <= 0) return 0;
    if (progress >= 1) return 1;
    const time = progress * duration / 1000;
    const angle = frequency * root * time;
    return 1 - Math.exp(-damping * frequency * time) * (Math.cos(angle) + damping / root * Math.sin(angle));
  };
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const contentBox = (element, rect = element.getBoundingClientRect(), fitCover = false) => {
    const width = element.videoWidth || element.naturalWidth || element.width;
    const height = element.videoHeight || element.naturalHeight || element.height;
    const style = getComputedStyle(element);
    const cover = fitCover && style.objectFit === 'cover';
    if ((!cover && style.objectFit !== 'contain') || !width || !height) return rect;
    const scale = (cover ? Math.max : Math.min)(rect.width / width, rect.height / height);
    const fittedWidth = width * scale, fittedHeight = height * scale;
    const position = cover ? style.objectPosition.split(/\s+/) : [];
    const offset = (space, value) => value?.endsWith('%') ? space * parseFloat(value) / 100 : space / 2;
    return {
      left: rect.left + offset(rect.width - fittedWidth, position[0]),
      top: rect.top + offset(rect.height - fittedHeight, position[1]),
      width: fittedWidth,
      height: fittedHeight,
    };
  };
  const noClip = [0,0,0,0];
  const curvedClip = (radius, [top, right, bottom, left]) => {
    const l = `${left}px`, t = `${top}px`;
    const r = `calc(100% - ${right}px)`, b = `calc(100% - ${bottom}px)`;
    const x1 = `${left + radius}px`, y1 = `${top + radius}px`;
    const x2 = `calc(100% - ${right + radius}px)`, y2 = `calc(100% - ${bottom + radius}px)`;
    return `shape(from ${x1} ${t}, hline to ${x2}, curve to ${r} ${y1} with ${r} ${t} / ${r} ${t},
      vline to ${y2}, curve to ${x2} ${b} with ${r} ${b} / ${r} ${b},
      hline to ${x1}, curve to ${l} ${y2} with ${l} ${b} / ${l} ${b},
      vline to ${y1}, curve to ${x1} ${t} with ${l} ${t} / ${l} ${t}, close)`;
  };
  const create = (panel, {openDuration = duration, closeDuration = duration, fitCover = false} = {}) => {
    const nativeCorners = fitCover && globalThis.CSS?.supports('corner-shape', 'squircle');
    const shapeCorners = fitCover && !nativeCorners &&
      globalThis.CSS?.supports('clip-path', 'shape(from 0 0, line to 100% 0, close)');
    const cornerRadius = element => {
      const style = getComputedStyle(element);
      return parseFloat(shapeCorners ? style.getPropertyValue('--work-corner-size') : style.borderRadius);
    };
    let animation, sampleFrame, detailAnimation, timer, generation = 0;
    let finishAnimation, onFinish, openingFrame, returning = false;
    let source, sourceLayer, sourceVisibility, base, mediaBox;
    const details = panel.querySelector('.modal-details');
    const syncSourceVideo = () => {
      if (source?.tagName !== 'VIDEO') return;
      const video = panel.querySelector('video:not([hidden])');
      if (!video || (fitCover && Math.abs(source.currentTime - video.currentTime) < .04)) return;
      try { source.currentTime = video.currentTime; } catch {}
    };
    const restoreSource = () => {
      if (source) {
        syncSourceVideo();
        sourceLayer.style.visibility = sourceVisibility;
      }
      source = sourceLayer = null;
    };
    const frameCovers = new WeakMap();
    const coverPendingVideoFrame = () => {
      const thumbnail = source;
      if (thumbnail?.tagName !== 'VIDEO' || !thumbnail.currentSrc || sourceLayer === thumbnail) return;
      frameCovers.get(thumbnail)?.();
      const video = panel.querySelector('video:not([hidden])');
      const ready = () => !thumbnail.seeking && thumbnail.readyState >= 2;
      if (thumbnail.error || !(video?.readyState >= 2) || !video.videoWidth || ready()) return;
      // Leave the paused preview frame on the tile until its own player can present it.
      const frame = document.createElement('canvas');
      frame.width = Math.min(video.videoWidth, 1280);
      frame.height = Math.round(frame.width * video.videoHeight / video.videoWidth);
      const context = frame.getContext('2d');
      if (!context) return;
      try { context.drawImage(video, 0, 0, frame.width, frame.height); } catch { return; }
      const style = getComputedStyle(thumbnail);
      frame.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:1;pointer-events:none';
      frame.style.objectFit = style.objectFit;
      frame.style.objectPosition = style.objectPosition;
      frame.style.maskImage = style.maskImage;
      frame.setAttribute('aria-hidden', 'true');
      frame.setAttribute('data-preview-frame', '');
      sourceLayer.append(frame);
      let frameRequest;
      const cleanup = () => {
        if (frameCovers.get(thumbnail) !== cleanup) return;
        if (frameRequest !== undefined) thumbnail.cancelVideoFrameCallback(frameRequest);
        thumbnail.removeEventListener('seeked', onSeeked);
        thumbnail.removeEventListener('loadeddata', onSeeked);
        thumbnail.removeEventListener('emptied', cleanup);
        thumbnail.removeEventListener('error', cleanup);
        window.removeEventListener('portfolio-work-leave', cleanup);
        window.removeEventListener('pagehide', cleanup);
        frame.remove();
        frameCovers.delete(thumbnail);
      };
      const onSeeked = () => { if (ready()) cleanup(); };
      frameCovers.set(thumbnail, cleanup);
      thumbnail.addEventListener('emptied', cleanup);
      thumbnail.addEventListener('error', cleanup);
      window.addEventListener('portfolio-work-leave', cleanup);
      window.addEventListener('pagehide', cleanup);
      if (thumbnail.requestVideoFrameCallback) {
        const checkFrame = (_, metadata) => {
          if (frameCovers.get(thumbnail) !== cleanup) return;
          frameRequest = undefined;
          if (ready() && Math.abs(metadata.mediaTime - thumbnail.currentTime) < .1) cleanup();
          else frameRequest = thumbnail.requestVideoFrameCallback(checkFrame);
        };
        frameRequest = thumbnail.requestVideoFrameCallback(checkFrame);
      } else {
        thumbnail.addEventListener('seeked', onSeeked);
        thumbnail.addEventListener('loadeddata', onSeeked);
      }
    };
    const stop = () => {
      generation++;
      clearTimeout(timer);
      animation?.cancel();
      detailAnimation?.cancel();
      animation = detailAnimation = null;
      sampleFrame = null;
      finishAnimation = onFinish = null;
      returning = false;
    };
    const run = (from, to, milliseconds, done, isReturn = false) => {
      stop();
      const id = generation;
      if (reduced() || !panel.animate) { done?.(); return; }
      onFinish = done;
      returning = fitCover && isReturn;
      const interpolate = (start, end, progress) => ({
        x: start.x + (end.x - start.x) * progress,
        y: start.y + (end.y - start.y) * progress,
        sx: start.sx + (end.sx - start.sx) * progress,
        sy: start.sy + (end.sy - start.sy) * progress,
        radius: Math.max(0, start.radius + (end.radius - start.radius) * progress),
        clip: start.clip.map((value, index) => Math.max(0, value + (end.clip[index] - value) * progress)),
      });
      const startRadius = from.radius * Math.min(from.sx, from.sy);
      const endRadius = to.radius * Math.min(to.sx, to.sy);
      const geometry = Array.from({length:61}, (_, index) => {
        const offset = index / 60;
        const frame = interpolate(from, to, springAt(offset));
        if (nativeCorners || shapeCorners) {
          const rounding = offset * offset * (3 - 2 * offset);
          const visibleRadius = startRadius + (endRadius - startRadius) * rounding;
          frame.radius = visibleRadius / Math.min(frame.sx, frame.sy);
        }
        return frame;
      });
      const frames = geometry.map((frame, index) => {
        const clip = frame.clip.map(value => `${value}px`).join(' ');
        // Leave the native curve visible, with a smaller radius on cropped media edges.
        const clipRadius = nativeCorners ? frame.radius * .5 * Math.min(1, Math.max(...frame.clip) / 8) : frame.radius;
        return {
          offset: index / 60,
          transform: `translate3d(${frame.x}px,${frame.y}px,0) scale(${frame.sx},${frame.sy})`,
          clipPath: shapeCorners ? curvedClip(frame.radius, frame.clip) : `inset(${clip} round ${clipRadius}px)`,
          ...(nativeCorners ? {borderRadius: `${frame.radius}px`} : {}),
        };
      });
      panel.classList.add('media-morphing');
      animation = panel.animate(frames,{duration:milliseconds,easing:'linear',fill:'both'});
      sampleFrame = () => {
        const index = (animation.effect?.getComputedTiming().progress ?? 0) * 60;
        const step = Math.floor(index);
        return interpolate(geometry[step], geometry[Math.min(60, step + 1)], index - step);
      };
      const finish = () => {
        if (id !== generation) return;
        const complete = onFinish;
        if (returning) {
          // Keep the landing frame applied until the native dialog has left the top layer.
          generation++;
          clearTimeout(timer);
          onFinish = null;
          coverPendingVideoFrame();
          complete?.();
          return;
        }
        stop();
        panel.classList.remove('media-morphing');
        complete?.();
      };
      finishAnimation = finish;
      animation.finished.then(finish,()=>{});
      timer = setTimeout(finish,milliseconds+60);
    };
    const identity = radius => ({x:0,y:0,sx:1,sy:1,radius,clip:noClip});
    const sourceFrame = () => {
      if (!source?.isConnected || !base?.width || !base.height || !mediaBox?.width || !mediaBox.height) return null;
      const bounds = source.getBoundingClientRect();
      const rect = contentBox(source, bounds, fitCover);
      if (!rect.width || !rect.height || bounds.bottom <= 0 || bounds.top >= innerHeight) return null;
      const offsetX = mediaBox.left-base.left, offsetY = mediaBox.top-base.top;
      const sx = rect.width/mediaBox.width, sy = rect.height/mediaBox.height;
      const frame = source.closest('.motion-stage') || source.closest('.card,.preview-open') || (fitCover && source.closest('.image-button')) || source;
      const radius = cornerRadius(frame);
      const fillsFrame = rect.width >= bounds.width - .1 && rect.height >= bounds.height - .1;
      return {
        x: rect.left - base.left - offsetX * sx,
        y: rect.top - base.top - offsetY * sy,
        sx, sy,
        radius: fitCover && !fillsFrame ? 0 : (Number.isFinite(radius) ? radius : 4) / Math.min(sx, sy),
        clip: [
          offsetY + Math.max(0, bounds.top - rect.top) / sy,
          base.width - offsetX - mediaBox.width + Math.max(0, rect.left + rect.width - bounds.left - bounds.width) / sx,
          base.height - offsetY - mediaBox.height + Math.max(0, rect.top + rect.height - bounds.top - bounds.height) / sy,
          offsetX + Math.max(0, bounds.left - rect.left) / sx,
        ],
      };
    };
    return {
      open(origin, done) {
        stop(); restoreSource();
        source = origin;
        sourceLayer = source?.closest('.preview-open') || (fitCover && source?.closest('.image-button')) || source;
        sourceVisibility = sourceLayer?.style.visibility || '';
        base = panel.getBoundingClientRect();
        const media = panel.querySelector('img:not([hidden]),video:not([hidden])') || panel;
        mediaBox = contentBox(media);
        const radius = cornerRadius(panel) || 0;
        const from = sourceFrame();
        if (!from || reduced() || !panel.animate) { done?.(); return; }
        openingFrame = from;
        sourceLayer.style.visibility = 'hidden';
        run(from,identity(radius),openDuration,done);
        if (details) detailAnimation = details.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}],{duration:200,delay:90,easing:'cubic-bezier(.2,0,0,1)',fill:'both'});
      },
      close(done) {
        if (!animation) {
          base = panel.getBoundingClientRect();
          const media = panel.querySelector('img:not([hidden]),video:not([hidden])') || panel;
          mediaBox = contentBox(media);
        }
        const to = sourceFrame();
        const finish = () => { restoreSource(); done(); };
        if (!to || reduced()) { stop(); panel.classList.remove('media-morphing'); finish(); return; }
        const progress = animation?.effect?.getComputedTiming().progress;
        const sameTarget = openingFrame && ['x','y','sx','sy'].every(
          key => Math.abs(openingFrame[key] - to[key]) < .01
        );
        if (fitCover && sameTarget && animation?.reverse && animation.updatePlaybackRate &&
            progress > 0 && progress < 1) {
          // Keep the compositor's current transform and mask when dismissing during entry.
          onFinish = finish;
          returning = true;
          animation.reverse();
          animation.updatePlaybackRate(-openDuration / closeDuration);
          clearTimeout(timer);
          timer = setTimeout(finishAnimation, closeDuration + 60);
          return;
        }
        const style = getComputedStyle(panel);
        const transform = style.transform;
        const from = sampleFrame?.() || identity(cornerRadius(panel) || 0);
        if (sampleFrame && transform !== 'none') {
          const matrix = new DOMMatrixReadOnly(transform);
          Object.assign(from, {x:matrix.e, y:matrix.f, sx:matrix.a, sy:matrix.d});
        }
        const detailOpacity = details ? Number(getComputedStyle(details).opacity) : 0;
        run(from,to,closeDuration,finish,true);
        if (details) detailAnimation = details.animate([{opacity:detailOpacity},{opacity:0}],{duration:140,easing:'ease-out',fill:'both'});
      },
      prepareReturn: syncSourceVideo,
      reset() { stop(); restoreSource(); panel.classList.remove('media-morphing'); },
    };
  };
  window.PortfolioMediaMotion = {create,springAt,duration};
})();
