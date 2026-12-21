// Пиксельное поле фона героя: свечение, дизеризованное флаговое гало, звёзды; без DOM и canvas.
import {
  COLOR,
  DECAY,
  DEFAULT_SEED,
  PIXEL_SCALE,
  STRENGTH,
  arcGeometry,
  ditherCell,
  falloff,
  hashPixel,
  quietFade,
} from './hero-backdrop-geometry.js';
import { createPlanetGrid, paintPlanetGrid } from './hero-backdrop-planet.js';

const BREATH_PERIOD = 4000;
const GLOW_PERIOD = 2500;
const GLOW_LIFT_BASE = 0.78;
const GLOW_LIFT_AMPLITUDE = 0.22;
const LIFT_HEIGHT = 190;
const HALO_GAIN = 3;
const HALO_CEILING = 0.9;
const HALO_DENSITY = 0.62;
const HALO_INTENSITY = 0.84;
const COLOR_ROLL_SALT = 0x9e3779b9;
const SHINE_SALT = 0x27d4eb2f;
const SHINE_PERIOD = 2000;
const SHINE_SPATIAL = 0.018;
const SHINE_SLOPE = 0.011;
const STAR_BASE_DENSITY = 0.033;
const STAR_SPRAY_DENSITY = 0.15;
const STAR_DENSITY_DIVISOR = 6;
const STAR_DIAMETER = 1;
const STAR_SALT = 0x5bd1e995;

const random = { chance: 0, noise: 0 };
const shade = { red: 0, green: 0, blue: 0, pulse: 0, phase: 0 };
const sky = { red: 0, green: 0, blue: 0, star: 0 };
const wave = new Int16Array(256);

function splitHash(h) {
  random.chance = (h & 1023) / 1024;
  random.noise = ((h >>> 20) & 255) / 255 - 0.5;
}

// Свет над поверхностью — одна сплошная волна: без столбиков и ряби, ровный градиент от каймы вверх,
// высота плавно дышит по дуге и медленно ползёт вдоль неё.
function glowLift(time) {
  return GLOW_LIFT_BASE + GLOW_LIFT_AMPLITUDE * Math.sin((time / GLOW_PERIOD) * Math.PI * 2);
}

// Цвет неба: звёздная яркость уже посчитана полем звёзд (с затуханием у масок), зерно ±10 уровней.
function skyTone(star) {
  const grain = random.noise * 10;
  sky.star = star;
  sky.red = COLOR.base[0] + COLOR.star[0] * sky.star + grain;
  sky.green = COLOR.base[1] + COLOR.star[1] * sky.star + grain;
  sky.blue = COLOR.base[2] + COLOR.star[2] * sky.star + grain;
}

// Небо над каймой: в базовом поле звёзды и зерно; гало и дизеризация — в полосе (createBand/paintRays).
function shadeSky(star) {
  skyTone(star);
  shade.red = sky.red;
  shade.green = sky.green;
  shade.blue = sky.blue;
  shade.pulse = 255 * Math.min(1, sky.star * 0.6);
}

// Свечение под каймой: серебристая линия, три масштаба затухания, тёмные крапинки и зерно.
function shadeSun(depth, calm) {
  const ramp = Math.min(1, depth / 6);
  const rim = falloff(depth, DECAY.rim);
  const core = STRENGTH.core * falloff(depth, DECAY.core) * ramp;
  const medium = STRENGTH.medium * falloff(depth, DECAY.medium) * ramp;
  const wide = STRENGTH.wide * falloff(depth, DECAY.wide) * ramp;
  const glow = Math.min(1, core + medium);
  const grain = random.noise * (14 + 40 * glow);
  const speckle = random.chance < 0.10 * glow ? 0.3 : 1;
  shade.red = (COLOR.base[0] + COLOR.rim[0] * rim + COLOR.core[0] * core + COLOR.medium[0] * medium + COLOR.wide[0] * wide + grain) * speckle * calm;
  shade.green = (COLOR.base[1] + COLOR.rim[1] * rim + COLOR.core[1] * core + COLOR.medium[1] * medium + COLOR.wide[1] * wide + grain) * speckle * calm;
  shade.blue = (COLOR.base[2] + COLOR.rim[2] * rim + COLOR.core[2] * core + COLOR.medium[2] * medium + COLOR.wide[2] * wide + grain) * speckle * calm;
  shade.pulse = 255 * glow * 0.8 * calm;
}

// Один пиксель в CSS-координатах: знак расстояния до круга решает, небо это или свечение.
function shadePixel(px, py, field, star, h) {
  splitHash(h);
  shade.phase = Math.round(255 * Math.min(1, Math.max(0, field.arc.mirrored ? 1 - px / field.arc.endX : px / field.arc.endX)));
  const depth = field.arc.radius - Math.hypot(px - field.arc.cx, py - field.arc.cy);
  if (depth < 0) shadeSky(star);
  else shadeSun(depth, quietFade(px, py, field.quiet));
}

function shadeBackdropPixel(x, y, field) {
  const px = (x + 0.5) / field.scale;
  const py = (y + 0.5) / field.scale;
  const scanline = y % 3 === 2 ? 0.9 : 1;
  const i = y * field.width + x;
  shadePixel(px, py, field, field.stars[i] / 255, hashPixel(x, y, field.seed));
  field.base[i * 3] = Math.min(255, Math.max(0, shade.red * scanline));
  field.base[i * 3 + 1] = Math.min(255, Math.max(0, shade.green * scanline));
  field.base[i * 3 + 2] = Math.min(255, Math.max(0, shade.blue * scanline));
  field.pulse[i] = shade.pulse;
  field.phase[i] = shade.phase;
}

function fillBase(field) {
  for (let y = 0; y < field.height; y += 1) {
    for (let x = 0; x < field.width; x += 1) shadeBackdropPixel(x, y, field);
  }
}

// Сторона спрайта звезды в пикселях холста: 1×1 при scale 1, 2×2 при scale 2 (~1 CSS px).
function starSize(scale) {
  return Math.max(1, Math.round(STAR_DIAMETER * scale));
}

function addStarPixel(x, y, field, brightness) {
  if (x < 0 || x >= field.width || y < 0 || y >= field.height) return;
  const calm = quietFade((x + 0.5) / field.scale, (y + 0.5) / field.scale, field.avoided);
  const i = y * field.width + x;
  field.stars[i] = Math.max(field.stars[i], Math.round(255 * brightness * calm));
}

function stampStar(x, y, size, field, brightness) {
  for (let dy = 0; dy < size; dy += 1) {
    for (let dx = 0; dx < size; dx += 1) addStarPixel(x + dx, y + dy, field, brightness);
  }
}

// Детерминированный левый верхний пиксель спрайта в ячейке: не чаще одной на ячейку, спрайт не наезжает на соседей.
function plantStar(field, col, row, cell, size) {
  const h = hashPixel(col, row, field.seed ^ STAR_SALT);
  const x = col * cell + ((h >>> 10) % 3);
  const y = row * cell + ((h >>> 12) % 3);
  if (x >= field.width || y >= field.height) return;
  const px = (x + size / 2) / field.scale;
  const py = (y + size / 2) / field.scale;
  const above = Math.hypot(px - field.arc.cx, py - field.arc.cy) - field.arc.radius;
  if (above < 0) return;
  const density = (STAR_BASE_DENSITY + STAR_SPRAY_DENSITY * falloff(above, DECAY.spray)) / (STAR_DENSITY_DIVISOR * Math.max(1, field.scale * field.scale));
  if ((h & 1023) / 1024 >= density * cell * cell) return;
  const brightness = (0.55 + 0.45 * (((h >>> 14) & 1023) / 1023)) * (0.55 + 0.45 * falloff(above, DECAY.twinkle));
  stampStar(x, y, size, field, brightness);
}

function createStars(field) {
  const size = starSize(field.scale);
  const cell = size + 3;
  field.stars = new Uint8Array(field.width * field.height);
  for (let row = 0; row * cell < field.height; row += 1) {
    for (let col = 0; col * cell < field.width; col += 1) plantStar(field, col, row, cell, size);
  }
}

// Поле фона: базовый цвет, звёздная карта, сила «дыхания» и фаза волны на пиксель; строится один раз на размер.
// quiet — прямоугольники в CSS-пикселях холста (left, top, right, bottom) без звёзд и гало; plates — плашки сцены, без звёзд и гало.
export function createBackdrop(width, height, { scale = PIXEL_SCALE, seed = DEFAULT_SEED, quiet = [], plates = [] } = {}) {
  const avoided = plates.length ? [...quiet, ...plates] : quiet;
  const arc = arcGeometry(width / scale, height / scale);
  const count = width * height;
  const base = new Uint8Array(count * 3);
  const pulse = new Uint8Array(count);
  const phase = new Uint8Array(count);
  const field = { width, height, scale, seed, quiet, plates, avoided, arc, base, pulse, phase };
  createStars(field);
  fillBase(field);
  field.planet = createPlanetGrid(field);
  field.band = createBand(field);
  return field;
}

// Волна «дыхания»: ±12 % яркости, бежит слева направо вдоль дуги за 4 секунды.
function breathWave(time) {
  for (let c = 0; c < 256; c += 1) wave[c] = Math.round(31 * Math.sin(2 * Math.PI * (time / BREATH_PERIOD + c / 256)));
  return wave;
}

// Кадр в ImageData-подобный буфер {width, height, data}: волна «дыхания» поверх базового цвета, затем лучи; alpha = 255.
export function paintBackdrop(image, field, time = 0) {
  const { width, height, base, pulse, phase } = field;
  const table = breathWave(time);
  for (let i = 0, n = width * height; i < n; i += 1) {
    const factor = 256 + ((table[phase[i]] * pulse[i]) / 256 | 0);
    image.data[i * 4] = Math.min(255, (base[i * 3] * factor) / 256 | 0);
    image.data[i * 4 + 1] = Math.min(255, (base[i * 3 + 1] * factor) / 256 | 0);
    image.data[i * 4 + 2] = Math.min(255, (base[i * 3 + 2] * factor) / 256 | 0);
    image.data[i * 4 + 3] = 255;
  }
  paintPlanetGrid(image, field.planet, time);
  paintRays(image, field, time);
}

// Жёсткая маска плашек: под непрозрачной плашкой гало не рисуется, вокруг неё затухания нет.
function plateMask(px, py, plates) {
  for (const zone of plates) {
    if (px >= zone.left && px <= zone.right && py >= zone.top && py <= zone.bottom) return 0;
  }
  return 1;
}

// Полоса неба над каймой: для каждого пикселя заранее посчитаны небо без гало, высота над каймой,
// 2×2-маска дизеризации, цветовой/яркостный hash-roll, фаза перелива и затухание в тихих зонах и на плашках.
function bandEntry(x, y, field) {
  const px = (x + 0.5) / field.scale;
  const py = (y + 0.5) / field.scale;
  const above = Math.hypot(px - field.arc.cx, py - field.arc.cy) - field.arc.radius;
  if (above < 0 || above >= LIFT_HEIGHT) return null;
  const cell = ditherCell(x, y, field.seed);
  splitHash(hashPixel(x, y, field.seed));
  skyTone(field.stars[y * field.width + x] / 255);
  const pick = (hashPixel(x, y, field.seed ^ COLOR_ROLL_SALT) & 1023) / 1024;
  const shine = (hashPixel(x, y, field.seed ^ SHINE_SALT) & 1023) / 1024;
  const phase = px * SHINE_SPATIAL + py * SHINE_SLOPE;
  return [
    (y * field.width + x) * 4, above, sky.red, sky.green, sky.blue, y % 3 === 2 ? 0.9 : 1, cell.threshold, pick,
    quietFade(px, py, field.quiet), plateMask(px, py, field.plates), shine, phase,
  ];
}

function createBand(field) {
  const band = [];
  for (let y = 0; y < field.height; y += 1) {
    for (let x = 0; x < field.width; x += 1) {
      const entry = bandEntry(x, y, field);
      if (entry) band.push(...entry);
    }
  }
  return Float32Array.from(band);
}

// Цвет пикселя флагового гало: полосы перекрываются, пиксели соседних цветов чередуются по hash.
function pickFlagColor(u, roll) {
  const red = Math.max(0, 1 - u * 1.8);
  const white = Math.max(0, u * 1.8 - 0.8);
  const blue = Math.max(0, 1 - red - white);
  if (roll < red) return COLOR.flagRed;
  if (roll < red + blue) return COLOR.flagBlue;
  return COLOR.flagWhite;
}

// Профиль яркости: полка у каймы и мягкое затухание к верху, чтобы белая полоса оставалась видимой.
function haloProfile(u) {
  return Math.min(HALO_CEILING, (1 - u) * HALO_GAIN);
}

// Перелив яркости красных пикселей: hash-разброс и медленная волна по плоскости красной полосы.
function haloBrightness(color, shine, phase, u, time) {
  if (color !== COLOR.flagRed) return HALO_INTENSITY;
  const sparkle = 0.82 + 0.18 * shine;
  const wave = 0.88 + 0.12 * Math.sin(phase + u * 4 + (time / SHINE_PERIOD) * Math.PI * 2);
  return HALO_INTENSITY * sparkle * wave;
}

const TUNER_DEFAULTS = {
  pattern: 'dither',
  density: HALO_DENSITY,
  intensity: HALO_INTENSITY,
  height: LIFT_HEIGHT,
  replaceStars: false,
  fillGaps: false,
  blueMix: 0,
  darkRed: 0.16, darkBlue: 0.09, darkWhite: 0.03,
  starRed: 0.45, starBlue: 0.28, starWhite: 0.16,
  midRed: 0.45, midBlue: 0.30, midWhite: 0.2,
  cloudThreshold: 0.5, cloudScale: 24,
  dashPeriod: 18, dashLength: 7,
};
const CLOUD_SALT = 0x85ebca6b;
const DASH_SALT = 0x6d2b79f5;

function haloConfig() {
  const raw = typeof window === 'undefined' ? null : window.__haloConfig;
  return Object.assign({}, TUNER_DEFAULTS, raw || {});
}

function colorKey(color) {
  if (color === COLOR.flagRed) return 'red';
  if (color === COLOR.flagBlue) return 'blue';
  return 'white';
}

function mixBlue(color, jitter, ratio) {
  return color === COLOR.flagBlue && jitter < ratio ? COLOR.flagRed : color;
}

function smoothNoise(t) { return t * t * (3 - 2 * t); }
function lerp(a, b, t) { return a + (b - a) * t; }

function cloudAt(px, above, cfg, seed) {
  const bx = Math.floor(px / 2) * 2 + 1;
  const ba = Math.floor(above / 2) * 2 + 1;
  const scale = Math.max(8, cfg.cloudScale);
  const gx = bx / scale, gy = ba / (scale * 0.46);
  const x0 = Math.floor(gx), y0 = Math.floor(gy);
  const tx = smoothNoise(gx - x0), ty = smoothNoise(gy - y0);
  const h = (ix, iy) => (hashPixel(ix, iy, seed ^ CLOUD_SALT) & 1023) / 1024;
  const n = lerp(lerp(h(x0, y0), h(x0 + 1, y0), tx), lerp(h(x0, y0 + 1), h(x0 + 1, y0 + 1), tx), ty);
  return n > cfg.cloudThreshold;
}

function dashAt(px, py, above, arc, cfg, seed) {
  const stripe = Math.floor(above / 3);
  const roll = (hashPixel(stripe, 7, seed ^ DASH_SALT) & 1023) / 1024;
  const radius = arc.radius + above;
  const theta = Math.atan2(py - arc.cy, px - arc.cx);
  const period = Math.max(4, cfg.dashPeriod);
  const shifted = theta * radius + roll * period;
  const pos = ((shifted % period) + period) % period;
  const di = Math.floor(shifted / period);
  return { on: pos < cfg.dashLength, stripe, roll, di };
}

function toneOf(tones, family, key) { return tones[family][key]; }

function paintRay(image, field, band, k, envelope, time, cfg, tones) {
  const t = band[k + 1];
  if (t >= envelope) return;
  const u = t / envelope;
  const mask = band[k + 8] * band[k + 8] * band[k + 9];
  if (mask <= 0) return;
  const visible = haloProfile(u) * cfg.density * mask;
  const bright = band[k + 6] < visible;
  const pattern = cfg.pattern;
  const pixel = band[k] / 4;
  const starRaw = field.stars[pixel];
  if (!bright && starRaw > 0 && !cfg.replaceStars) return;
  if (!bright && pattern === 'dither' && !cfg.fillGaps && starRaw === 0) return;
  const x = pixel % field.width;
  const y = Math.floor(pixel / field.width);
  const cssX = (x + 0.5) / field.scale;
  const cssY = (y + 0.5) / field.scale;
  const scan = band[k + 5];
  const i = band[k];
  const star = starRaw / 255;
  const starTrim = cfg.replaceStars ? star : 0;
  const skyR = band[k + 2] - COLOR.star[0] * starTrim;
  const skyG = band[k + 3] - COLOR.star[1] * starTrim;
  const skyB = band[k + 4] - COLOR.star[2] * starTrim;
  const roll = (hashPixel(x + 17, y + 31, field.seed ^ COLOR_ROLL_SALT) & 1023) / 1024;
  const gain = cfg.intensity / HALO_INTENSITY;
  const profileFade = haloProfile(u) / HALO_CEILING;
  let color;
  let factor;
  if (bright) {
    color = pickFlagColor(u, band[k + 7]);
    color = mixBlue(color, roll, cfg.blueMix);
    factor = haloBrightness(color, band[k + 10], band[k + 11], u, time) * STRENGTH.halo * gain;
  } else if (pattern === 'engraving') {
    const dash = dashAt(cssX, cssY, t, field.arc, cfg, field.seed);
    if (dash.on) {
      const dr = (hashPixel(dash.di, dash.stripe, field.seed ^ COLOR_ROLL_SALT) & 1023) / 1024;
      color = mixBlue(pickFlagColor(u, dr), roll, cfg.blueMix);
      factor = toneOf(tones, 'mid', colorKey(color)) * (0.86 + 0.22 * dash.roll);
    } else if (starRaw > 0) {
      color = mixBlue(pickFlagColor(u, roll), roll, cfg.blueMix);
      factor = toneOf(tones, 'star', colorKey(color)) * (0.64 + 0.28 * star);
    } else {
      color = mixBlue(pickFlagColor(u, roll), roll, cfg.blueMix);
      factor = toneOf(tones, 'dark', colorKey(color)) * 0.45;
    }
    factor *= profileFade * mask * gain;
  } else if (pattern === 'clouds') {
    color = mixBlue(pickFlagColor(u, roll), roll, cfg.blueMix);
    const key = colorKey(color);
    if (starRaw > 0) factor = toneOf(tones, 'star', key) * (0.78 + 0.22 * star);
    else if (cloudAt(cssX, t, cfg, field.seed)) factor = toneOf(tones, 'mid', key) * (0.8 + 0.35 * roll);
    else factor = toneOf(tones, 'dark', key) * 0.6 * (0.85 + 0.3 * roll);
    factor *= profileFade * mask * gain;
  } else if (pattern === 'dither' && !cfg.fillGaps) {
    color = mixBlue(pickFlagColor(u, roll), roll, cfg.blueMix);
    factor = toneOf(tones, 'star', colorKey(color)) * (0.72 + 0.28 * star) * profileFade * mask * gain;
  } else {
    color = mixBlue(pickFlagColor(u, roll), roll, cfg.blueMix);
    const key = colorKey(color);
    factor = starRaw > 0 ? toneOf(tones, 'star', key) * (0.72 + 0.28 * star) : toneOf(tones, 'dark', key) * (0.86 + 0.28 * roll);
    factor *= profileFade * mask * gain;
  }
  image.data[i] = Math.min(255, Math.max(0, (skyR + color[0] * factor) * scan));
  image.data[i + 1] = Math.min(255, Math.max(0, (skyG + color[1] * factor) * scan));
  image.data[i + 2] = Math.min(255, Math.max(0, (skyB + color[2] * factor) * scan));
}

function paintRays(image, field, time) {
  const { band } = field;
  const cfg = haloConfig();
  const envelope = glowLift(time) * Math.max(60, Math.min(LIFT_HEIGHT, cfg.height));
  const tones = {
    dark: { red: cfg.darkRed, blue: cfg.darkBlue, white: cfg.darkWhite },
    star: { red: cfg.starRed, blue: cfg.starBlue, white: cfg.starWhite },
    mid: { red: cfg.midRed, blue: cfg.midBlue, white: cfg.midWhite },
  };
  for (let k = 0; k < band.length; k += 12) paintRay(image, field, band, k, envelope, time, cfg, tones);
}
