// Фон первого экрана: публичный API чистых модулей и DOM-монтирование двух canvas героя.
import { MAX_PIXELS, COLOR, arcGeometry, backdropSize, ditherCell, shouldAnimate } from './hero-backdrop-geometry.js';
import { createBackdrop, paintBackdrop } from './hero-backdrop-field.js';
import { createSnowField, paintSnow, sparkPosition } from './hero-backdrop-snow.js';

export { MAX_PIXELS, COLOR, arcGeometry, backdropSize, createBackdrop, createSnowField, ditherCell, paintBackdrop, paintSnow, shouldAnimate, sparkPosition };

const FRAME_INTERVAL = 1000 / 30;
const ACTIONS_FADE = 16;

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

// Плашки сцены героя: панель, схема и подписи на непрозрачных плашках — без звёзд и флагового гало на базовом слое.
function plateZones(origin) {
  return zonesFor('.hero__stage .panel, .hero__stage .scheme, .hero__stage .preview > .label', origin);
}

// Кнопки CTA: общий прямоугольник только видимых кнопок с коротким затуханием, чтобы не гасить фон на всю колонку.
export function actionsQuietZone(boxes, origin) {
  const visible = boxes.filter((box) => box.width > 0 && box.height > 0);
  if (!visible.length) return null;
  const left = Math.min(...visible.map((box) => box.left));
  const top = Math.min(...visible.map((box) => box.top));
  const right = Math.max(...visible.map((box) => box.right));
  const bottom = Math.max(...visible.map((box) => box.bottom));
  return { left: left - origin.left, top: top - origin.top, right: right - origin.left, bottom: bottom - origin.top, fade: ACTIONS_FADE };
}

// Тихие зоны текста — заголовок, подзаголовок (48 px) и кнопки CTA (16 px) в координатах холста.
function quietZones(origin) {
  const zones = zonesFor('.hero__title, .hero__subtitle', origin);
  const boxes = [...document.querySelectorAll('.hero__actions .button')].map((element) => element.getBoundingClientRect());
  const actions = actionsQuietZone(boxes, origin);
  return actions ? [...zones, actions] : zones;
}

function createLayerState(backdrop, snow) {
  return {
    backdrop,
    snow,
    context: backdrop.getContext('2d', { alpha: false }),
    snowContext: snow.getContext('2d'),
    startedAt: performance.now(),
    field: null,
    snowField: null,
    image: null,
    snowImage: null,
    lastPaint: -Infinity,
    resizeTimer: 0,
  };
}

function drawLayers(state, time) {
  const cfg = window.__haloConfig || {};
  const paintTime = cfg.pause ? (cfg.phaseMs || 0) : time;
  paintBackdrop(state.image, state.field, paintTime);
  state.context.putImageData(state.image, 0, 0);
  paintSnow(state.snowImage, state.snowField, paintTime);
  state.snowContext.putImageData(state.snowImage, 0, 0);
}

function renderLayers(state) {
  const box = state.backdrop.getBoundingClientRect();
  const size = backdropSize(box.width, box.height, window.devicePixelRatio);
  state.backdrop.width = size.width;
  state.backdrop.height = size.height;
  state.snow.width = size.width;
  state.snow.height = size.height;
  state.field = createBackdrop(size.width, size.height, { scale: size.scale, quiet: quietZones(box), plates: plateZones(box) });
  state.snowField = createSnowField(size.width, size.height, { scale: size.scale });
  state.image = state.context.createImageData(size.width, size.height);
  state.snowImage = state.snowContext.createImageData(size.width, size.height);
  drawLayers(state, performance.now() - state.startedAt);
}

function stepLayers(state, now) {
  if (now - state.lastPaint < FRAME_INTERVAL) return;
  state.lastPaint = now;
  if ((window.__haloConfig || {}).pause) return;
  drawLayers(state, now - state.startedAt);
}

function scheduleResize(state) {
  clearTimeout(state.resizeTimer);
  state.resizeTimer = setTimeout(() => renderLayers(state), 150);
}

// DOM-часть: буферы строятся один раз на размер, кадры — через rAF не чаще 30 в секунду,
// при prefers-reduced-motion остаётся один статичный кадр обоих слоёв без цикла.
function mountBackdrop(backdrop, snow) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const state = createLayerState(backdrop, snow);
  let handle = 0;
  function tick(now) {
    handle = window.requestAnimationFrame(tick);
    stepLayers(state, now);
  }
  function render() { renderLayers(state); }
  function syncMotion() {
    window.cancelAnimationFrame(handle);
    handle = 0;
    if (shouldAnimate(motion.matches)) handle = window.requestAnimationFrame(tick);
  }
  motion.addEventListener('change', syncMotion);
  window.addEventListener('resize', () => scheduleResize(state));
  window.__haloRedraw = () => drawLayers(state, performance.now() - state.startedAt);
  render();
  syncMotion();
}

const backdrop = typeof document === 'undefined' ? null : document.querySelector('.hero__backdrop');
const snow = typeof document === 'undefined' ? null : document.querySelector('.hero__snow');
if (backdrop && snow) mountBackdrop(backdrop, snow);
