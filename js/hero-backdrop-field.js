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
const FLAG_RED_SLOPE = 1.8;
const HALO_GAIN = 3;
const HALO_CEILING = 0.9;
const HALO_DENSITY = 0.62;
const HALO_INTENSITY = 0.84;
const DENSE_HALO_END = 0.74;
const DENSE_HALO_FADE = 0.1;
const BLUE_MIX_RATIO = 0.35;
const PSEUDO_SHIFT_DX = 17;
const PSEUDO_SHIFT_DY = 31;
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
  // Звёзды рисуются по всему небу до каймы: в гало они лежат на заднем плане и замещаются цветом.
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
  // База под гало без звезды: закрашенный пиксель гало полностью замещает звёздный фон.
  skyTone(0);
  const pick = (hashPixel(x, y, field.seed ^ COLOR_ROLL_SALT) & 1023) / 1024;
  const fillPick = (hashPixel(x + PSEUDO_SHIFT_DX, y + PSEUDO_SHIFT_DY, field.seed ^ COLOR_ROLL_SALT) & 1023) / 1024;
  const shine = (hashPixel(x, y, field.seed ^ SHINE_SALT) & 1023) / 1024;
  const phase = px * SHINE_SPATIAL + py * SHINE_SLOPE;
  return [
    (y * field.width + x) * 4, above, sky.red, sky.green, sky.blue, y % 3 === 2 ? 0.9 : 1, cell.threshold, pick,
    quietFade(px, py, field.quiet), plateMask(px, py, field.plates), shine, phase, fillPick,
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
  const red = Math.max(0, 1 - u * FLAG_RED_SLOPE);
  const white = Math.max(0, u * FLAG_RED_SLOPE - 0.8);
  const blue = Math.max(0, 1 - red - white);
  if (roll < red) return COLOR.flagRed;
  if (roll < red + blue) return COLOR.flagBlue;
  return COLOR.flagWhite;
}

// Профиль яркости: полка у каймы и мягкое затухание к верху, чтобы белая полоса оставалась видимой.
function haloProfile(u) {
  return Math.min(HALO_CEILING, (1 - u) * HALO_GAIN);
}

// Синяя/красная зона заполняется плотно; пустоты берут цвет по псевдо-смещённому hash.
function haloDense(u) {
  return Math.max(0, Math.min(1, (DENSE_HALO_END - u) / DENSE_HALO_FADE));
}

// Псевдо-смешение в плотной зоне: часть синих пикселей переводится в красные, чтобы синий не был сплошным.
function haloMixColor(u, roll, jitter, dense) {
  const color = pickFlagColor(u, roll);
  if (color === COLOR.flagBlue && dense > 0 && jitter < BLUE_MIX_RATIO * dense) return COLOR.flagRed;
  return color;
}

// Перелив яркости красных пикселей: hash-разброс и медленная волна по плоскости красной полосы.
function haloBrightness(color, shine, phase, u, time) {
  if (color !== COLOR.flagRed) return HALO_INTENSITY;
  const sparkle = 0.82 + 0.18 * shine;
  const wave = 0.88 + 0.12 * Math.sin(phase + u * 4 + (time / SHINE_PERIOD) * Math.PI * 2);
  return HALO_INTENSITY * sparkle * wave;
}

function paintRay(image, band, k, envelope, time) {
  const t = band[k + 1];
  if (t >= envelope) return;
  const u = t / envelope;
  const mask = band[k + 8] * band[k + 8] * band[k + 9];
  const visible = haloProfile(u) * HALO_DENSITY * mask;
  const dense = haloDense(u) * mask;
  const threshold = band[k + 6];
  if (threshold >= visible && threshold >= dense) return;
  const roll = threshold >= visible ? band[k + 12] : band[k + 7];
  const jitter = threshold >= visible ? band[k + 7] : band[k + 12];
  const color = haloMixColor(u, roll, jitter, dense);
  const halo = haloBrightness(color, band[k + 10], band[k + 11], u, time) * STRENGTH.halo;
  const scan = band[k + 5]; const i = band[k];
  image.data[i] = Math.min(255, Math.max(0, (band[k + 2] + color[0] * halo) * scan));
  image.data[i + 1] = Math.min(255, Math.max(0, (band[k + 3] + color[1] * halo) * scan));
  image.data[i + 2] = Math.min(255, Math.max(0, (band[k + 4] + color[2] * halo) * scan));
}

function paintRays(image, field, time) {
  const { band } = field;
  const envelope = glowLift(time) * LIFT_HEIGHT;
  for (let k = 0; k < band.length; k += 13) paintRay(image, band, k, envelope, time);
}
