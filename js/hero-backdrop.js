// Фон первого экрана: публичный API чистых модулей и DOM-монтирование canvas героя.
import { MAX_PIXELS, COLOR, arcGeometry, backdropSize, ditherCell, shouldAnimate } from './hero-backdrop-geometry.js';
import { createBackdrop, paintBackdrop, sparkPosition } from './hero-backdrop-field.js';

export { MAX_PIXELS, COLOR, arcGeometry, backdropSize, createBackdrop, ditherCell, paintBackdrop, shouldAnimate, sparkPosition };

const FRAME_INTERVAL = 1000 / 30;

function zonesFor(selector, origin) {
  return [...document.querySelectorAll(selector)].map((element) => {
    const box = element.getBoundingClientRect();
    return {
      left: box.left - origin.left,
      top: box.top - origin.top,
      right: box.right - origin.left,
      bottom: box.bottom - origin.top,
    };
  });
}

// Плашки сцены героя: панель, схема и подписи на непрозрачных плашках — без звёзд, plum и искр.
function plateZones(origin) {
  return zonesFor('.hero__stage .panel, .hero__stage .scheme, .hero__stage .preview > .label', origin);
}

// Тихие зоны текста — заголовок, подзаголовок и кнопки в координатах холста.
function quietZones(origin) {
  return zonesFor('.hero__title, .hero__subtitle, .hero__actions', origin);
}

function createBackdropState(canvas) {
  return {
    context: canvas.getContext('2d', { alpha: false }),
    startedAt: performance.now(),
    field: null,
    image: null,
    lastPaint: -Infinity,
    resizeTimer: 0,
  };
}

function drawBackdrop(state, time) {
  paintBackdrop(state.image, state.field, time);
  state.context.putImageData(state.image, 0, 0);
}

function renderBackdrop(canvas, state) {
  const box = canvas.getBoundingClientRect();
  const size = backdropSize(box.width, box.height, window.devicePixelRatio);
  canvas.width = size.width;
  canvas.height = size.height;
  state.field = createBackdrop(size.width, size.height, { scale: size.scale, quiet: quietZones(box), plates: plateZones(box) });
  state.image = state.context.createImageData(size.width, size.height);
  drawBackdrop(state, performance.now() - state.startedAt);
}

function stepBackdrop(state, now) {
  if (now - state.lastPaint < FRAME_INTERVAL) return;
  state.lastPaint = now;
  drawBackdrop(state, now - state.startedAt);
}

function scheduleResize(canvas, state) {
  clearTimeout(state.resizeTimer);
  state.resizeTimer = setTimeout(() => renderBackdrop(canvas, state), 150);
}

// DOM-часть: буфер строится один раз на размер, кадры — через rAF не чаще 30 в секунду,
// при prefers-reduced-motion остаётся один статичный кадр без цикла.
function mountBackdrop(canvas) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const state = createBackdropState(canvas);
  let handle = 0;
  function tick(now) {
    handle = window.requestAnimationFrame(tick);
    stepBackdrop(state, now);
  }
  function render() { renderBackdrop(canvas, state); }
  function syncMotion() {
    window.cancelAnimationFrame(handle);
    handle = 0;
    if (shouldAnimate(motion.matches)) handle = window.requestAnimationFrame(tick);
  }
  motion.addEventListener('change', syncMotion);
  window.addEventListener('resize', () => scheduleResize(canvas, state));
  render();
  syncMotion();
}

const canvas = typeof document === 'undefined' ? null : document.querySelector('.hero__backdrop');
if (canvas) mountBackdrop(canvas);
