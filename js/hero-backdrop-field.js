// Пиксельное поле фона героя: свечение, дизеризованное гало, звёзды и искры; без DOM и canvas.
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

const BREATH_PERIOD = 8000;
const GLOW_PERIOD = 5000;
const SPARKS_PER_MEGAPIXEL = 2400;
const LIFT_HEIGHT = 150;
const DITHER_STEPS = 4;
const PLUM_FADE_IN = 5;
const PLUM_CORE_START = 0.68;
const PLUM_CORE_SLOPE = 3.2;
const SPARK_FADE_IN = 0.15;
const SPARK_ATTEMPTS = 12;
const WANDER_MIN = 8;
const WANDER_SPAN = 22;
const WANDER_MIN_CYCLES = 1.1;
const WANDER_CYCLE_SPAN = 1.6;

const random = { chance: 0, brightness: 0, noise: 0 };
const shade = { red: 0, green: 0, blue: 0, pulse: 0, phase: 0 };
const sky = { red: 0, green: 0, blue: 0, star: 0 };
const wave = new Int16Array(256);

function splitHash(h) {
  random.chance = (h & 1023) / 1024;
  random.brightness = ((h >>> 10) & 1023) / 1023;
  random.noise = ((h >>> 20) & 255) / 255 - 0.5;
}

// Свет над поверхностью — одна сплошная волна: без столбиков и ряби, ровный градиент от каймы вверх,
// высота плавно дышит по дуге и медленно ползёт вдоль неё.
function glowLift(time) {
  return 0.72 + 0.28 * Math.sin((time / GLOW_PERIOD) * Math.PI * 2);
}

// Цвет неба без гало на высоте above над каймой: звёзды гуще и ярче у каймы, зерно ±10 уровней;
// в тихих зонах (calm = 0) звёзд нет. random уже разделён вызовом splitHash.
function skyTone(above, calm) {
  sky.star = random.chance < (0.033 + 0.15 * falloff(above, DECAY.spray)) * calm
    ? (0.55 + 0.45 * random.brightness) * (0.55 + 0.45 * falloff(above, DECAY.twinkle)) * calm
    : 0;
  const grain = random.noise * 10;
  sky.red = COLOR.base[0] + COLOR.star[0] * sky.star + grain;
  sky.green = COLOR.base[1] + COLOR.star[1] * sky.star + grain;
  sky.blue = COLOR.base[2] + COLOR.star[2] * sky.star + grain;
}

// Небо над каймой: в базовом поле только звёзды и зерно; гало и дизеризация — в полосе (createBand/paintRays).
function shadeSky(above, calm) {
  skyTone(above, calm);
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
function shadePixel(px, py, arc, calmSun, calmDecor, h) {
  splitHash(h);
  shade.phase = Math.round(255 * Math.min(1, Math.max(0, arc.mirrored ? 1 - px / arc.endX : px / arc.endX)));
  const depth = arc.radius - Math.hypot(px - arc.cx, py - arc.cy);
  if (depth < 0) shadeSky(-depth, calmDecor);
  else shadeSun(depth, calmSun);
}

function shadeBackdropPixel(x, y, field) {
  const px = (x + 0.5) / field.scale;
  const py = (y + 0.5) / field.scale;
  const scanline = y % 3 === 2 ? 0.9 : 1;
  const i = y * field.width + x;
  shadePixel(px, py, field.arc, quietFade(px, py, field.quiet), quietFade(px, py, field.avoided), hashPixel(x, y, field.seed));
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

// Поле фона: базовый цвет, сила «дыхания» и фаза волны на пиксель; строится один раз на размер.
// quiet — прямоугольники в CSS-пикселях холста (left, top, right, bottom) без звёзд; plates — плашки сцены, тоже без звёзд и plum.
export function createBackdrop(width, height, { scale = PIXEL_SCALE, seed = DEFAULT_SEED, quiet = [], plates = [] } = {}) {
  const avoided = plates.length ? [...quiet, ...plates] : quiet;
  const arc = arcGeometry(width / scale, height / scale);
  const count = width * height;
  const base = new Uint8Array(count * 3);
  const pulse = new Uint8Array(count);
  const phase = new Uint8Array(count);
  const field = { width, height, scale, seed, quiet, avoided, arc, base, pulse, phase };
  fillBase(field);
  field.sparks = createSparks(count, arc, avoided, seed);
  field.band = createBand(field);
  return field;
}

function pointBlocked(x, y, avoided) {
  return avoided.some((zone) => x > zone.left - 4 && x < zone.right + 4 && y > zone.top - 4 && y < zone.bottom + 4);
}

// Искра: точка на дуге у нижнего края, срок жизни, размер, подъём и параметры бокового блуждания; детерминирована seed.
function createSpark(k, arc, samples, seed) {
  const h = hashPixel(k, 7919, seed);
  const along = (((h % 1000) / 1000) + (k % samples) / samples) % 1;
  const x = along * arc.endX;
  const y = arc.cy - Math.sqrt(Math.max(0, arc.radius ** 2 - (x - arc.cx) ** 2));
  const angle = Math.atan2(y - arc.cy, x - arc.cx);
  const wander = hashPixel(k, 15485863, seed);
  return {
    angle, x, y, lift: 0,
    life: 1.6 + ((h >>> 10) % 1000) / 1000 * 2.4,
    size: (h >>> 20) % 3 === 0 ? 2 : 1,
    rise: 40 + ((h >>> 14) % 1000) / 1000 * 110,
    offset: ((h >>> 4) % 1000) / 1000,
    wanderAmplitude: WANDER_MIN + ((wander & 1023) / 1023) * WANDER_SPAN,
    wanderCycles: WANDER_MIN_CYCLES + (((wander >>> 10) & 1023) / 1023) * WANDER_CYCLE_SPAN,
    wanderPhase: (((wander >>> 20) & 1023) / 1023) * Math.PI * 2,
  };
}

// Искры рождаются на дуге по всей ширине героя вне тихих зон и плашек и гаснут в пути; количество зависит от площади.
function createSparks(count, arc, avoided, seed) {
  const total = Math.round((count / 1_000_000) * SPARKS_PER_MEGAPIXEL);
  const samples = Math.min(total, 64);
  const sparks = [];
  for (let k = 0; sparks.length < total && k < total * SPARK_ATTEMPTS; k += 1) {
    const spark = createSpark(k, arc, samples, seed);
    if (!pointBlocked(spark.x, spark.y, avoided)) sparks.push(spark);
  }
  return sparks;
}

// Волна «дыхания»: ±12 % яркости, бежит слева направо вдоль дуги за 8 секунд.
function breathWave(time) {
  for (let c = 0; c < 256; c += 1) wave[c] = Math.round(31 * Math.sin(2 * Math.PI * (time / BREATH_PERIOD + c / 256)));
  return wave;
}

// Кадр в ImageData-подобный буфер {width, height, data}: волна «дыхания» поверх базового цвета, затем лучи и искры; alpha = 255.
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
  paintSparks(image, field, time);
}

// Точка искры в момент: поднявшись от дуги внутрь на высоту height, она плавно появляется и гаснет,
// а по касательной к дуге её ведёт синусоидальное блуждание.
export function sparkPosition(spark, time) {
  const cycle = (((time / 1000 + spark.offset * spark.life) % spark.life + spark.life) % spark.life) / spark.life;
  const fadeIn = Math.min(1, cycle / SPARK_FADE_IN);
  const fadeInSmooth = fadeIn * fadeIn * (3 - 2 * fadeIn);
  const fadeOut = (1 - cycle) ** 2;
  const rise = spark.rise * (1 - (1 - cycle) ** 2);
  const lateral = (spark.wanderAmplitude ?? 0) * Math.sin((spark.wanderPhase ?? 0) + cycle * (spark.wanderCycles ?? 0) * Math.PI * 2);
  return { rise, alpha: fadeInSmooth * fadeOut, lateral };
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
  skyTone(above, calmDecor);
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

function sparkPoint(spark, arc, time) {
  const { rise, alpha, lateral } = sparkPosition(spark, time);
  const radius = arc.radius - 2 - rise - (spark.lift ?? 0);
  return {
    x: arc.cx + Math.cos(spark.angle) * radius - Math.sin(spark.angle) * lateral,
    y: arc.cy + Math.sin(spark.angle) * radius + Math.cos(spark.angle) * lateral,
    alpha,
  };
}

function addSparkPixel(image, x, y, alpha) {
  if (x < 0 || x >= image.width || y < 0 || y >= image.height) return;
  const at = (y * image.width + x) * 4;
  image.data[at] = Math.min(255, image.data[at] + COLOR.star[0] * alpha);
  image.data[at + 1] = Math.min(255, image.data[at + 1] + COLOR.star[1] * alpha);
  image.data[at + 2] = Math.min(255, image.data[at + 2] + COLOR.star[2] * alpha);
}

function paintSpark(image, field, spark, time) {
  const point = sparkPoint(spark, field.arc, time);
  const alpha = point.alpha * quietFade(point.x, point.y, field.avoided);
  if (alpha < 0.08) return;
  const x = Math.round(point.x * field.scale);
  const y = Math.round(point.y * field.scale);
  for (let dy = 0; dy < spark.size; dy += 1) {
    for (let dx = 0; dx < spark.size; dx += 1) addSparkPixel(image, x + dx, y + dy, alpha);
  }
}

function paintSparks(image, field, time) {
  for (const spark of field.sparks) paintSpark(image, field, spark, time);
}
