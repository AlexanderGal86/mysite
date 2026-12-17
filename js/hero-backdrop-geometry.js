// Геометрия фона первого экрана: размеры, дуга у нижнего края, дизеризация и затухание у тихих зон.
export const MAX_PIXELS = 4_400_000;
const MIN_SCALE = 0.5;
const MAX_SCALE = 2;
export const PIXEL_SCALE = 1;
const WIDE_LAYOUT_MIN_WIDTH = 960;
export const DEFAULT_SEED = 1;
const QUIET_FADE = 48;
const SAGITTA_RATIO = 0.05;
const DITHER_CELL_SHIFT = 1;
const DITHER_SALT = 0x51ed270b;
const PLUM_DENSITY = 0.28;

export const COLOR = {
  base: [11, 11, 14],
  rim: [176, 196, 255],
  core: [236, 118, 214],
  medium: [158, 64, 226],
  wide: [92, 32, 168],
  halo: [148, 168, 235],
  plum: [96, 11, 47],
  star: [235, 240, 255],
};
export const DECAY = { rim: 2.5, core: 14, medium: 120, wide: 600, halo: 8, spray: 180, twinkle: 250 };
export const STRENGTH = { core: 0.95, medium: 0.6, wide: 0.5, halo: 1 };

export function shouldAnimate(reducedMotion) {
  return !reducedMotion;
}

// Холст в 1 CSS-пиксель на пиксель (в 2 на retina), не больше 4.4 МП: лимит пикселей сильнее минимального масштаба.
export function backdropSize(cssWidth, cssHeight, devicePixelRatio = 1) {
  const wanted = Math.min(MAX_SCALE, Math.max(MIN_SCALE, PIXEL_SCALE * devicePixelRatio));
  const scale = Math.min(wanted, Math.sqrt(MAX_PIXELS / (cssWidth * cssHeight)));
  // Округление сторон может выйти за лимит на дробном масштабе — добираем целыми пикселями
  let width = Math.round(cssWidth * scale);
  let height = Math.round(cssHeight * scale);
  while (width * height > MAX_PIXELS) {
    if (width / height > cssWidth / cssHeight) width -= 1;
    else height -= 1;
  }
  return { scale, width, height };
}

// Круг дуги: центр всегда ниже нижнего края, поэтому видна только верхняя полудуга.
// Широкий макет — дуга из левого края (94 % высоты) на правый (64 px от низа): пологая дуга, вся ниже схемы и панели, свечение полосой у нижнего края, текст остаётся на тёмном небе;
// узкий — пологий горизонт у нижнего края, ниже отступа сцены.
export function arcGeometry(width, height) {
  const wide = width >= WIDE_LAYOUT_MIN_WIDTH;
  const start = wide ? [0, height * 0.94] : [0, height - 140];
  const end = wide ? [width, height - 64] : [width, height - 72];
  const run = end[0] - start[0];
  const rise = end[1] - start[1];
  const chord = Math.hypot(run, rise);
  const reach = chord * (1 / (8 * SAGITTA_RATIO) - SAGITTA_RATIO);
  return {
    cx: (start[0] + end[0]) / 2 - (reach * rise) / chord,
    cy: (start[1] + end[1]) / 2 + (reach * run) / chord,
    radius: chord / (8 * SAGITTA_RATIO),
    endX: end[0],
    mirrored: wide && rise < 0,
  };
}

// Таблица exp(−u) с шагом 0.01 до u = 10: дальше вклад меньше 0.00005.
const FALLOFF = new Float32Array(1001);
for (let i = 0; i <= 1000; i += 1) FALLOFF[i] = Math.exp(-i / 100);

export function falloff(distance, tau) {
  return FALLOFF[Math.min(1000, (distance * 100) / tau | 0)];
}

// Детерминированный «случайный» пиксель: перемешивание координат и seed, без Math.random.
export function hashPixel(x, y, seed) {
  let h = Math.imul(x + 0x9e37, 0x85ebca6b) ^ Math.imul(y + 0x7f4a, 0xc2b2ae35) ^ Math.imul(seed + 0x27d4, 0x27d4eb2f);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return h >>> 0;
}

// Детерминированная 2×2-ячейка дизеризации: порог и признак plum-акцента общие для четырёх пикселей ячейки.
export function ditherCell(x, y, seed = DEFAULT_SEED) {
  const h = hashPixel(x >> DITHER_CELL_SHIFT, y >> DITHER_CELL_SHIFT, seed ^ DITHER_SALT);
  return { threshold: (h & 1023) / 1024, plum: ((h >>> 10) & 1023) / 1024 < PLUM_DENSITY };
}

// «Тихие зоны» — текст героя и блоки сцены: звёзды сходят на нет за fade px (по умолчанию 48), чтобы не мельтешить под строками.
export function quietFade(px, py, quiet) {
  let fade = 1;
  for (const zone of quiet) {
    const dx = Math.max(zone.left - px, px - zone.right, 0);
    const dy = Math.max(zone.top - py, py - zone.bottom, 0);
    fade = Math.min(fade, Math.hypot(dx, dy) / (zone.fade ?? QUIET_FADE));
  }
  return Math.min(1, fade);
}
