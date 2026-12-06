import { paintPortrait, portraitAtlas, portraitCrop } from './portrait-poses.mjs?v=20261206-side-detail';
import { createPortraitDetail, loadPortraitDetail } from './portrait-detail.mjs?v=20261206-mac-release';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function turnAxis(position, velocity, target, frequency, damping, seconds) {
  const offset = position - target;
  const drag = frequency * damping;
  const wave = frequency * Math.sqrt(1 - damping * damping);
  const motion = (velocity + drag * offset) / wave;
  const decay = Math.exp(-drag * seconds);
  const cosine = Math.cos(wave * seconds);
  const sine = Math.sin(wave * seconds);
  const displacement = offset * cosine + motion * sine;
  return [
    target + decay * displacement,
    decay * (wave * (motion * cosine - offset * sine) - drag * displacement),
  ];
}

export function stepLook(look, goal, seconds) {
  const step = clamp(seconds, 0, .15);
  if (step === 0) return true;

  // Ease abrupt pointer changes before they reach the turn, preserving angular velocity.
  const inputRate = 135;
  const inputBlend = -Math.expm1(-inputRate * step);
  const inputAverage = inputBlend / (inputRate * step);
  const previousX = look.inputX ?? look.x;
  const previousY = look.inputY ?? look.y;
  const x = goal.x + (previousX - goal.x) * inputAverage;
  const y = goal.y + (previousY - goal.y) * inputAverage;
  look.inputX = previousX + (goal.x - previousX) * inputBlend;
  look.inputY = previousY + (goal.y - previousY) * inputBlend;

  const distance = Math.min(1, Math.hypot(x - look.x, y - look.y));
  const travel = distance * distance * (3 - 2 * distance);
  // An elevated head eases through wide lateral reversals. Small movements
  // retain their normal response even when looking up.
  const up = clamp((-look.y - .16) / .41, 0, 1);
  const raisedSweep = up * up * (3 - 2 * up) * travel;
  [look.x, look.vx] = turnAxis(look.x, look.vx, x, 25 + 5 * travel - 6 * raisedSweep, .87 + .04 * raisedSweep, step);
  [look.y, look.vy] = turnAxis(look.y, look.vy, y, 22 + 5 * travel, .89, step);

  if (Math.hypot(goal.x - look.x, goal.y - look.y, look.vx, look.vy,
      goal.x - look.inputX, goal.y - look.inputY) > .006) return true;
  Object.assign(look, { x: goal.x, y: goal.y, vx: 0, vy: 0, inputX: goal.x, inputY: goal.y });
  return false;
}

export function portraitOpacity(look) {
  const turn = Math.hypot(look.x, look.y);
  const motion = Math.hypot(look.vx, look.vy) / 22;
  return Math.min((turn + motion) / .045, 1);
}

export function portraitLookAt(x, y, centerX, centerY, width, height) {
  const direction = (position, center, span) => {
    const delta = position - center;
    const edge = delta < 0 ? center : span - center;
    return Math.tanh(delta / Math.max(52, edge * .45));
  };
  return {
    x: .83 * direction(x, centerX, width),
    y: .69 * direction(y, centerY, height),
  };
}

function installPortraitMotion() {
  const avatar = document.querySelector('.portfolio-avatar img');
  if (!avatar) return;

  const styles = document.createElement('style');
  styles.textContent = [
    '.portfolio-avatar { position: relative; }',
    '.portfolio-portrait-motion { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: inherit; pointer-events: none; }',
    '.portfolio-portrait-motion[hidden] { display: none; }',
  ].join(' ');
  document.head.append(styles);

  const capable = matchMedia('(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)');
  const look = { x: 0, y: 0, vx: 0, vy: 0, inputX: 0, inputY: 0 };
  const neutral = { x: 0, y: 0 };
  let goal = neutral;
  let pointer = null;
  let renderer = null;
  let portrait = null;
  let loadingPoses = false;
  let detail = null;
  let frame = 0;
  let lastFrame = 0;
  let bounds = null;

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    pointer = null;
    bounds = null;
    goal = neutral;
    Object.assign(look, neutral, { vx: 0, vy: 0, inputX: 0, inputY: 0 });
    if (renderer) renderer.canvas.hidden = true;
  }

  function refreshBounds() {
    const rect = avatar.getBoundingClientRect();
    bounds = rect.width && rect.bottom > 0 && rect.top < innerHeight && avatar.naturalWidth ? rect : null;
    if (bounds) renderer?.resize(bounds.width);
  }

  function prepareRenderer() {
    if (renderer || !portrait || !capable.matches) return;
    refreshBounds();
    if (!bounds) return;
    try {
      renderer = detail && createPortraitDetail(bounds.width, portrait, detail, () => {
        renderer.canvas.remove();
        renderer = null;
        prepareRenderer();
        if (pointer) schedule();
      });
      if (renderer) mountPortraitCanvas(avatar, renderer.canvas);
    } catch {
      // The same pose artwork is available in Canvas when WebGL cannot initialize.
    }
    detail = null;
    if (!renderer) renderer = createRenderer(avatar, bounds.width, portrait);
  }

  function render() {
    frame = 0;
    const now = performance.now();
    if (!bounds) refreshBounds();
    if (!bounds) return reset();
    if (!renderer && pointer) prepareRenderer();
    if (!renderer) return;
    goal = pointer
      ? portraitLookAt(pointer.x, pointer.y, bounds.left + bounds.width / 2, bounds.top + bounds.height / 2, innerWidth, innerHeight)
      : neutral;

    const moving = stepLook(look, goal, (now - lastFrame) / 1000);
    lastFrame = now;
    const { canvas } = renderer;
    const opacity = portraitOpacity(look);
    canvas.hidden = opacity < .04;
    if (!canvas.hidden) {
      canvas.style.opacity = opacity;
      renderer.paint(look.x, look.y);
    }
    if (moving) frame = requestAnimationFrame(render);
  }

  function schedule() {
    if (frame) return;
    lastFrame = performance.now();
    frame = requestAnimationFrame(render);
  }

  function prepare() {
    if (loadingPoses || !capable.matches) return;
    loadingPoses = true;
    Promise.all([loadPortraitPoses(), loadPortraitDetail().catch(() => null)]).then(([poses, textures]) => {
      portrait = poses;
      detail = textures;
      prepareRenderer();
      if (pointer && capable.matches) schedule();
    }).catch(() => {
      // A missing motion asset leaves the original img visible.
    });
  }

  if (window.requestIdleCallback) {
    window.requestIdleCallback(prepare, { timeout: 500 });
  } else if (document.readyState === 'complete') {
    prepare();
  } else {
    window.addEventListener('load', prepare, { once: true });
  }

  window.addEventListener('pointermove', event => {
    if (!capable.matches || event.pointerType === 'touch') return;
    if (!pointer) bounds = null;
    pointer = { x: event.clientX, y: event.clientY };
    prepare();
    schedule();
  }, { passive: true });
  document.addEventListener('pointerout', event => {
    if (!event.relatedTarget && pointer) {
      pointer = null;
      schedule();
    }
  }, { passive: true });
  function invalidateBounds() {
    bounds = null;
    if (pointer) schedule();
  }
  window.addEventListener('scroll', invalidateBounds, { passive: true });
  window.addEventListener('resize', invalidateBounds, { passive: true });
  new ResizeObserver(invalidateBounds).observe(avatar);
  window.addEventListener('blur', reset);
  window.addEventListener('pagehide', reset);
  capable.addEventListener('change', reset);
}

async function loadPortraitPoses() {
  const atlas = new Image();
  atlas.src = '/media/aditya-portrait-tone-matched.webp';
  await atlas.decode();
  if (atlas.naturalWidth !== portraitCrop.width * portraitAtlas.columns
      || atlas.naturalHeight !== portraitCrop.height * portraitAtlas.rows) {
    throw new Error('Unexpected portrait atlas size');
  }
  return atlas;
}

function mountPortraitCanvas(image, canvas) {
  canvas.className = 'portfolio-portrait-motion';
  canvas.hidden = true;
  canvas.setAttribute('aria-hidden', 'true');
  image.after(canvas);
}

function createRenderer(image, width, portrait) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return null;
  function resize(displayWidth) {
    const size = Math.round(clamp(displayWidth * Math.max(2, devicePixelRatio), 80, 512));
    if (canvas.width === size && canvas.height === size) return;
    canvas.width = canvas.height = size;
    context.imageSmoothingQuality = 'high';
  }
  resize(width);
  mountPortraitCanvas(image, canvas);
  return { canvas, resize, paint: (x, y) => paintPortrait(context, portrait, x, y) };
}

if (typeof document !== 'undefined') installPortraitMotion();
