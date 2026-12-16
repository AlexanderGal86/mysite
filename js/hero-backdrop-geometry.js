// Геометрия фона первого экрана: размеры, диагональный лимб, дизеризация и затухание у тихих зон.
export const MAX_PIXELS = 4_400_000;
const MIN_SCALE = 0.5;
const MAX_SCALE = 2;
export const PIXEL_SCALE = 1;
const WIDE_LAYOUT_MIN_WIDTH = 960;
export const DEFAULT_SEED = 1;
const QUIET_FADE = 48;
const LIMB_BOTTOM_X = 0.82;
const WIDE_LIMB_RIGHT_Y = 0.18;
const NARROW_LIMB_RIGHT_Y = 0.34;
const LIMB_RADIUS_RATIO = 2;
const DITHER_CELL_SHIFT = 1;
const DITHER_SALT = 0x51ed270b;
const PLUM_DENSITY = 0.28;

export const COLOR = {
  base: [11, 11, 14],
  rim: [176, 196, 255],
  core: [236, 118, 214],
  medium: [158, 64, 226],
  wide: [92, 32, 168],
  halo: [130, 150, 240],
  plum: [96, 11, 47],
  star: [235, 240, 255],
};
export const DECAY = { rim: 2.5, core: 14, medium: 120, wide: 600, halo: 8, spray: 180, twinkle: 250 };
export const STRENGTH = { core: 0.95, medium: 0.6, wide: 0.5, halo: 0.9 };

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

function arcCenter(width, height, bottomX, rightY) {
  const dx = width - bottomX;
  const dy = rightY - height;
  const chord = Math.hypot(dx, dy);
  const radius = chord * LIMB_RADIUS_RATIO;
  const offset = Math.sqrt(radius * radius - (chord * chord) / 4);
  return {
    cx: (width + bottomX) / 2 + (-dy * offset) / chord,
    cy: (height + rightY) / 2 + (dx * offset) / chord,
    radius,
  };
}

function arcAngles(arc, width, height, bottomX, rightY) {
  const full = Math.PI * 2;
  const rightAngle = (Math.atan2(rightY - arc.cy, width - arc.cx) + full) % full;
  const bottomAngle = (Math.atan2(height - arc.cy, bottomX - arc.cx) + full) % full;
  return { angleStart: Math.min(rightAngle, bottomAngle), angleEnd: Math.max(rightAngle, bottomAngle) };
}

// Диагональный лимб планеты у правого края: круг с центром за правым нижним углом пересекает правый край
// и нижний край правее середины; тело планеты — справа и снизу, небо и текст остаются слева и сверху.
export function arcGeometry(width, height) {
  const ratio = width >= WIDE_LAYOUT_MIN_WIDTH ? WIDE_LIMB_RIGHT_Y : NARROW_LIMB_RIGHT_Y;
  const bottomX = width * LIMB_BOTTOM_X;
  const rightY = height * ratio;
  const center = arcCenter(width, height, bottomX, rightY);
  const angles = arcAngles(center, width, height, bottomX, rightY);
  return { ...center, bottomX, rightY, endX: width, ...angles };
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

// «Тихие зоны» — текст героя и блоки сцены: звёзды сходят на нет в 48 px от них, чтобы не мельтешить под строками.
export function quietFade(px, py, quiet) {
  let fade = 1;
  for (const zone of quiet) {
    const dx = Math.max(zone.left - px, px - zone.right, 0);
    const dy = Math.max(zone.top - py, py - zone.bottom, 0);
    fade = Math.min(fade, Math.hypot(dx, dy) / QUIET_FADE);
  }
  return Math.min(1, fade);
}
