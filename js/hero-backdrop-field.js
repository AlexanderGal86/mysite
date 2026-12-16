// Пиксельное поле фона героя: свечение, дизеризованное гало, звёзды и plum без искр; без DOM и canvas.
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

const BREATH_PERIOD = 4000;
const GLOW_PERIOD = 2500;
const GLOW_LIFT_BASE = 0.78;
const GLOW_LIFT_AMPLITUDE = 0.22;
const LIFT_HEIGHT = 190;
const DITHER_STEPS = 4;
const PLUM_FADE_IN = 5;
const PLUM_CORE_START = 0.68;
const PLUM_CORE_SLOPE = 3.2;
const STAR_BASE_DENSITY = 0.033;
const STAR_SPRAY_DENSITY = 0.15;
const STAR_DENSITY_DIVISOR = 6;
const STAR_DIAMETER = 3;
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

// Радиус спрайта звезды в пикселях холста: 3×3 при scale 1, ~3 CSS px на других масштабах.
function starRadius(scale) {
  return Math.max(0, Math.round((STAR_DIAMETER * scale - 1) / 2));
}

function addStarPixel(x, y, field, brightness) {
  if (x < 0 || x >= field.width || y < 0 || y >= field.height) return;
  const calm = quietFade((x + 0.5) / field.scale, (y + 0.5) / field.scale, field.avoided);
  const i = y * field.width + x;
  field.stars[i] = Math.max(field.stars[i], Math.round(255 * brightness * calm));
}

function stampStar(x, y, radius, field, brightness) {
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) addStarPixel(x + dx, y + dy, field, brightness);
  }
}

// Детерминированный центр звезды в ячейке: не чаще одной на ячейку, спрайт не наезжает на соседей.
function plantStar(field, col, row, cell, radius) {
  const h = hashPixel(col, row, field.seed ^ STAR_SALT);
  const x = col * cell + radius + ((h >>> 10) % 3);
  const y = row * cell + radius + ((h >>> 12) % 3);
  if (x >= field.width || y >= field.height) return;
  const px = (x + 0.5) / field.scale;
  const py = (y + 0.5) / field.scale;
  const above = Math.hypot(px - field.arc.cx, py - field.arc.cy) - field.arc.radius;
  if (above < 0) return;
  const density = (STAR_BASE_DENSITY + STAR_SPRAY_DENSITY * falloff(above, DECAY.spray)) / (STAR_DENSITY_DIVISOR * Math.max(1, field.scale * field.scale));
  if ((h & 1023) / 1024 >= density * cell * cell) return;
  const brightness = (0.55 + 0.45 * (((h >>> 14) & 1023) / 1023)) * (0.55 + 0.45 * falloff(above, DECAY.twinkle));
  stampStar(x, y, radius, field, brightness);
}

function createStars(field) {
  const radius = starRadius(field.scale);
  const cell = radius * 2 + 4;
  field.stars = new Uint8Array(field.width * field.height);
  for (let row = 0; row * cell < field.height; row += 1) {
    for (let col = 0; col * cell < field.width; col += 1) plantStar(field, col, row, cell, radius);
  }
}

// Поле фона: базовый цвет, звёздная карта, сила «дыхания» и фаза волны на пиксель; строится один раз на размер.
// quiet — прямоугольники в CSS-пикселях холста (left, top, right, bottom) без звёзд и гало; plates — плашки сцены, без звёзд и plum.
export function createBackdrop(width, height, { scale = PIXEL_SCALE, seed = DEFAULT_SEED, quiet = [], plates = [] } = {}) {
  const avoided = plates.length ? [...quiet, ...plates] : quiet;
  const arc = arcGeometry(width / scale, height / scale);
  const count = width * height;
  const base = new Uint8Array(count * 3);
  const pulse = new Uint8Array(count);
  const phase = new Uint8Array(count);
  const field = { width, height, scale, seed, quiet, avoided, arc, base, pulse, phase };
  createStars(field);
  fillBase(field);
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
  paintRays(image, field, time);
}

// Полоса неба над каймой: для каждого пикселя полосы заранее посчитаны небо без гало, высота над каймой,
// маска дизеризации 2×2 и затухание в тихих зонах; каждый кадр двигается только огибающая свечения.
function bandEntry(x, y, field) {
  const px = (x + 0.5) / field.scale;
  const py = (y + 0.5) / field.scale;
  const above = Math.hypot(px - field.arc.cx, py - field.arc.cy) - field.arc.radius;
  if (above < 0 || above >= LIFT_HEIGHT) return null;
  const cell = ditherCell(x, y, field.seed);
  const calmDecor = quietFade(px, py, field.avoided);
  splitHash(hashPixel(x, y, field.seed));
  skyTone(field.stars[y * field.width + x] / 255);
  return [
    (y * field.width + x) * 4, above, sky.red, sky.green, sky.blue,
    y % 3 === 2 ? 0.9 : 1, cell.threshold, cell.plum ? 1 : 0,
    quietFade(px, py, field.quiet), calmDecor,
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

function paintRay(image, band, k, envelope) {
  const t = band[k + 1];
  const strength = t >= envelope ? 0 : (1 - t / envelope) ** 2 * band[k + 8];
  const lit = Math.min(1, Math.max(0, Math.floor(strength * DITHER_STEPS + band[k + 6]) / DITHER_STEPS));
  const plumFade = Math.min(1, strength * PLUM_FADE_IN) * Math.max(0, 1 - Math.max(0, strength - PLUM_CORE_START) * PLUM_CORE_SLOPE);
  const plum = band[k + 7] * band[k + 9] * plumFade;
  const halo = lit * (1 - plum) * STRENGTH.halo;
  const scan = band[k + 5];
  const i = band[k];
  image.data[i] = Math.min(255, Math.max(0, (band[k + 2] + COLOR.halo[0] * halo + COLOR.plum[0] * plum) * scan));
  image.data[i + 1] = Math.min(255, Math.max(0, (band[k + 3] + COLOR.halo[1] * halo + COLOR.plum[1] * plum) * scan));
  image.data[i + 2] = Math.min(255, Math.max(0, (band[k + 4] + COLOR.halo[2] * halo + COLOR.plum[2] * plum) * scan));
}

function paintRays(image, field, time) {
  const { band } = field;
  const envelope = glowLift(time) * LIFT_HEIGHT;
  for (let k = 0; k < band.length; k += 10) paintRay(image, band, k, envelope);
}
