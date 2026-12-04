// Фон первого экрана: дуга-«солнце» с каймой, лучами, свечением и звёздами.
// Своя реализация приёма: чистая генерация буфера отделена от canvas и тестируется в node.

export const MAX_PIXELS = 4_400_000;
const MIN_SCALE = 0.5;
const MAX_SCALE = 2;
const PIXEL_SCALE = 1;
const FRAME_INTERVAL = 1000 / 30;
const BREATH_PERIOD = 8000;
const GLOW_PERIOD = 5000;
const SPARKS_PER_MEGAPIXEL = 2400;
const WIDE_LAYOUT_MIN_WIDTH = 960;
const SAGITTA_RATIO = 0.05;
const DEFAULT_SEED = 1;
const QUIET_FADE = 48;
const LIFT_HEIGHT = 150;

const COLOR = {
  base: [11, 11, 14],
  rim: [176, 196, 255],
  core: [236, 118, 214],
  medium: [158, 64, 226],
  wide: [92, 32, 168],
  halo: [130, 150, 240],
  star: [235, 240, 255],
};
const DECAY = { rim: 2.5, core: 14, medium: 120, wide: 600, halo: 8, spray: 180, twinkle: 250 };
const STRENGTH = { core: 0.95, medium: 0.6, wide: 0.5, halo: 0.9 };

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

function falloff(distance, tau) {
  return FALLOFF[Math.min(1000, (distance * 100) / tau | 0)];
}

// Детерминированный «случайный» пиксель: перемешивание координат и seed, без Math.random.
function hashPixel(x, y, seed) {
  let h = Math.imul(x + 0x9e37, 0x85ebca6b) ^ Math.imul(y + 0x7f4a, 0xc2b2ae35) ^ Math.imul(seed + 0x27d4, 0x27d4eb2f);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return h >>> 0;
}

const random = { chance: 0, brightness: 0, noise: 0 };

// «Тихие зоны» — текст героя и блоки сцены: звёзды сходят на нет в 48 px от них, чтобы не мельтешить под строками.
function quietFade(px, py, quiet) {
  let fade = 1;
  for (const zone of quiet) {
    const dx = Math.max(zone.left - px, px - zone.right, 0);
    const dy = Math.max(zone.top - py, py - zone.bottom, 0);
    fade = Math.min(fade, Math.hypot(dx, dy) / QUIET_FADE);
  }
  return Math.min(1, fade);
}

function splitHash(h) {  random.chance = (h & 1023) / 1024;
  random.brightness = ((h >>> 10) & 1023) / 1023;
  random.noise = ((h >>> 20) & 255) / 255 - 0.5;
}

// Свет над поверхностью — одна сплошная волна: без столбиков и ряби, ровный градиент от каймы вверх,
// высота плавно дышит по дуге и медленно ползёт вдоль неё.
function glowLift(time) {
  return 0.72 + 0.28 * Math.sin((time / GLOW_PERIOD) * Math.PI * 2);
}

const shade = { red: 0, green: 0, blue: 0, pulse: 0, phase: 0 };

const sky = { red: 0, green: 0, blue: 0, star: 0 };

// Цвет неба без гало на высоте above над каймой: звёзды гуще и ярче у каймы, зерно ±10 уровней;
// в тихих зонах (текст героя) звёзд нет. random уже разделён вызовом splitHash.
function skyTone(above, px, py, quiet) {
  const calm = quietFade(px, py, quiet);
  sky.star = random.chance < (0.033 + 0.15 * falloff(above, DECAY.spray)) * calm
    ? (0.55 + 0.45 * random.brightness) * (0.55 + 0.45 * falloff(above, DECAY.twinkle)) * calm
    : 0;
  const grain = random.noise * 10;
  sky.red = COLOR.base[0] + COLOR.star[0] * sky.star + grain;
  sky.green = COLOR.base[1] + COLOR.star[1] * sky.star + grain;
  sky.blue = COLOR.base[2] + COLOR.star[2] * sky.star + grain;
}

// Небо над каймой: свет поднимается от поверхности и растворяется к высоте LIFT_HEIGHT.
function shadeSky(above, px, py, quiet, drift) {
  // Ровная пульсация вокруг планеты: высота свечения дышит вся сразу, без волн вдоль дуги
  const lift = LIFT_HEIGHT * drift;
  const halo = above >= lift ? 0 : STRENGTH.halo * (1 - above / lift) ** 2;
  skyTone(above, px, py, quiet);
  shade.red = sky.red + COLOR.halo[0] * halo;
  shade.green = sky.green + COLOR.halo[1] * halo;
  shade.blue = sky.blue + COLOR.halo[2] * halo;
  shade.pulse = 255 * Math.min(1, halo * 0.5 + sky.star * 0.6);
}

// Свечение под каймой: серебристая линия, три масштаба затухания, тёмные крапинки и зерно.
function shadeSun(depth) {
  const ramp = Math.min(1, depth / 6);
  const rim = falloff(depth, DECAY.rim);
  const core = STRENGTH.core * falloff(depth, DECAY.core) * ramp;
  const medium = STRENGTH.medium * falloff(depth, DECAY.medium) * ramp;
  const wide = STRENGTH.wide * falloff(depth, DECAY.wide) * ramp;
  const glow = Math.min(1, core + medium);
  const grain = random.noise * (14 + 40 * glow);
  const speckle = random.chance < 0.10 * glow ? 0.3 : 1;
  shade.red = (COLOR.base[0] + COLOR.rim[0] * rim + COLOR.core[0] * core + COLOR.medium[0] * medium + COLOR.wide[0] * wide + grain) * speckle;
  shade.green = (COLOR.base[1] + COLOR.rim[1] * rim + COLOR.core[1] * core + COLOR.medium[1] * medium + COLOR.wide[1] * wide + grain) * speckle;
  shade.blue = (COLOR.base[2] + COLOR.rim[2] * rim + COLOR.core[2] * core + COLOR.medium[2] * medium + COLOR.wide[2] * wide + grain) * speckle;
  shade.pulse = 255 * glow * 0.8;
}

// Один пиксель в CSS-координатах: знак расстояния до круга решает, небо это или свечение.
function shadePixel(px, py, arc, quiet, h, drift) {
  splitHash(h);
  shade.phase = Math.round(255 * Math.min(1, Math.max(0, arc.mirrored ? 1 - px / arc.endX : px / arc.endX)));
  const depth = arc.radius - Math.hypot(px - arc.cx, py - arc.cy);
  if (depth < 0) shadeSky(-depth, px, py, quiet, drift);
  else shadeSun(depth);
}

// Поле фона: базовый цвет, сила «дыхания» и фаза волны на пиксель; строится один раз на размер.
// quiet — прямоугольники в CSS-пикселях холста (left, top, right, bottom) без звёзд.
export function createBackdrop(width, height, { scale = PIXEL_SCALE, seed = DEFAULT_SEED, quiet = [], plates = [] } = {}) {
  const arc = arcGeometry(width / scale, height / scale);
  const count = width * height;
  const base = new Uint8Array(count * 3);
  const pulse = new Uint8Array(count);
  const phase = new Uint8Array(count);
  for (let y = 0; y < height; y += 1) {
    const py = (y + 0.5) / scale;
    const scanline = y % 3 === 2 ? 0.9 : 1;
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      shadePixel((x + 0.5) / scale, py, arc, quiet, hashPixel(x, y, seed), 0);
      base[i * 3] = Math.min(255, Math.max(0, shade.red * scanline));
      base[i * 3 + 1] = Math.min(255, Math.max(0, shade.green * scanline));
      base[i * 3 + 2] = Math.min(255, Math.max(0, shade.blue * scanline));
      pulse[i] = shade.pulse;
      phase[i] = shade.phase;
    }
  }
  const field = { width, height, scale, seed, quiet, arc, base, pulse, phase, sparks: createSparks(count, arc, plates, seed) };
  field.band = createBand(field);
  return field;
}

// Искры: точки на кайме, каждая живёт свой срок, поднимается от каймы и гаснет; детерминированы seed.
function createSparks(count, arc, quiet, seed) {
  const total = Math.round((count / 1_000_000) * SPARKS_PER_MEGAPIXEL);
  const sparks = [];
  // Видимая часть дуги: от левого края до endX; точки распределены равномерно по горизонтали
  const samples = Math.min(total, 64);
  let placed = 0;
  for (let k = 0; placed < total && k < total * 4; k += 1) {
    const h = hashPixel(k, 7919, seed);
    const x = (((h % 1000) / 1000) + (k % samples) / samples) % 1 * arc.endX;
    const y = arc.cy - Math.sqrt(Math.max(0, arc.radius ** 2 - (x - arc.cx) ** 2));
    const a = Math.atan2(y - arc.cy, x - arc.cx);
    const sx = x;
    const sy = y;
    // Если кайма под плашкой — искра рождается над нижним краем плашки, а не под ней
    let lift = 0;
    for (const zone of quiet) {
      if (sx > zone.left && sx < zone.right && sy > zone.top - 8 && sy < zone.bottom + 14) lift = Math.max(lift, sy - zone.bottom + 12);
    }
    placed += 1;
    sparks.push({
      angle: a,
      x: sx,
      lift,
      life: 1.6 + ((h >>> 10) % 1000) / 1000 * 2.4,
      size: (h >>> 20) % 3 === 0 ? 2 : 1,
      rise: 40 + ((h >>> 14) % 1000) / 1000 * 110,
      offset: ((h >>> 4) % 1000) / 1000,
    });
  }
  return sparks;
}

// Волна «дыхания»: ±12 % яркости, бежит слева направо вдоль дуги за 8 секунд.
const wave = new Int16Array(256);

function breathWave(time) {
  for (let c = 0; c < 256; c += 1) wave[c] = Math.round(31 * Math.sin(2 * Math.PI * (time / BREATH_PERIOD + c / 256)));
  return wave;
}

// Кадр в ImageData-подобный буфер {width, height, data}: волна «дыхания» поверх базового цвета, затем искры; alpha = 255.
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

// Точка искры в момент: поднявшись от каймы на высоту height, она гаснет по мере подъёма.
export function sparkPosition(spark, time) {
  const cycle = ((time / 1000 + spark.offset * spark.life) % spark.life) / spark.life;
  // Замедляется по мере подъёма и тает квадратично: у поверхности ярко, в небе — растворяется
  return { rise: spark.rise * (1 - (1 - cycle) ** 2), alpha: (1 - cycle) ** 2 };
}

// Полоса неба над каймой: звёзды и зерно в ней статичны и посчитаны заранее (band), каждый кадр
// двигается только огибающая свечения — ровная пульсация вокруг планеты, без волн вдоль дуги.
// band хранит для каждого пикселя полосы: индекс в image, высоту над каймой (CSS px), цвет неба без гало.
function createBand(field) {
  const { width, height, scale, quiet, arc, seed } = field;
  const band = [];
  for (let y = 0; y < height; y += 1) {
    const py = (y + 0.5) / scale;
    for (let x = 0; x < width; x += 1) {
      const px = (x + 0.5) / scale;
      const above = Math.hypot(px - arc.cx, py - arc.cy) - arc.radius;
      if (above < 0 || above >= LIFT_HEIGHT) continue;
      splitHash(hashPixel(x, y, seed));
      skyTone(above, px, py, quiet);
      band.push((y * width + x) * 4, above, sky.red, sky.green, sky.blue, y % 3 === 2 ? 0.9 : 1);
    }
  }
  return Float32Array.from(band);
}

function paintRays(image, field, time) {
  const { band } = field;
  const envelope = glowLift(time) * LIFT_HEIGHT;
  for (let k = 0, n = band.length; k < n; k += 6) {
    const i = band[k];
    const t = band[k + 1];
    const halo = t >= envelope ? 0 : STRENGTH.halo * (1 - t / envelope) ** 2;
    const scan = band[k + 5];
    image.data[i] = Math.min(255, Math.max(0, (band[k + 2] + COLOR.halo[0] * halo) * scan));
    image.data[i + 1] = Math.min(255, Math.max(0, (band[k + 3] + COLOR.halo[1] * halo) * scan));
    image.data[i + 2] = Math.min(255, Math.max(0, (band[k + 4] + COLOR.halo[2] * halo) * scan));
  }
}

function paintSparks(image, field, time) {
  const { width, height, scale, sparks, arc } = field;
  for (const spark of sparks) {
    const { rise, alpha } = sparkPosition(spark, time);
    if (alpha < 0.08) continue;
    // Искры идут вниз, внутрь солнца (так просил владелец): на верхней дуге «ниже каймы» — меньший радиус
    const radius = arc.radius - 2 - rise - spark.lift;
    const px = arc.cx + Math.cos(spark.angle) * radius;
    const py = arc.cy + Math.sin(spark.angle) * radius;
    const x = Math.round(px * scale);
    const y = Math.round(py * scale);
    // Короткий хвост: чуть ярче у головки, тусклее ниже
    for (let dy = 0; dy < spark.size; dy += 1) {
      for (let dx = 0; dx < spark.size; dx += 1) {
        const at = (y + dy) * width + x + dx;
        if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue;
        image.data[at * 4] = Math.min(255, image.data[at * 4] + COLOR.star[0] * alpha);
        image.data[at * 4 + 1] = Math.min(255, image.data[at * 4 + 1] + COLOR.star[1] * alpha);
        image.data[at * 4 + 2] = Math.min(255, image.data[at * 4 + 2] + COLOR.star[2] * alpha);
      }
    }
  }
}

// DOM-часть: буфер строится один раз на размер, кадры — через rAF не чаще 30 в секунду,
// при prefers-reduced-motion остаётся один статичный кадр без цикла.
function mountBackdrop(canvas) {
  const context = canvas.getContext('2d', { alpha: false });
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const startedAt = performance.now();
  let field = null;
  let image = null;
  let handle = 0;
  let lastPaint = -Infinity;
  let resizeTimer = 0;

  function draw(time) {
    paintBackdrop(image, field, time);
    context.putImageData(image, 0, 0);
  }

  function render() {
    const box = canvas.getBoundingClientRect();
    const size = backdropSize(box.width, box.height, window.devicePixelRatio);
    canvas.width = size.width;
    canvas.height = size.height;
    field = createBackdrop(size.width, size.height, { scale: size.scale, quiet: quietZones(box), plates: plateZones(box) });
    image = context.createImageData(size.width, size.height);
    draw(performance.now() - startedAt);
  }

  // Тихие зоны — заголовок, подзаголовок, кнопки и блоки сцены в координатах холста.
  function plateZones(origin) {
    return [...document.querySelectorAll('.hero__stage .panel, .hero__stage .scheme')].map((element) => {
      const box = element.getBoundingClientRect();
      return { left: box.left - origin.left, top: box.top - origin.top, right: box.right - origin.left, bottom: box.bottom - origin.top };
    });
  }

  function quietZones(origin) {
    return [...document.querySelectorAll('.hero__title, .hero__subtitle, .hero__actions')].map((element) => {
      const box = element.getBoundingClientRect();
      return { left: box.left - origin.left, top: box.top - origin.top, right: box.right - origin.left, bottom: box.bottom - origin.top };
    });
  }

  function tick(now) {
    handle = window.requestAnimationFrame(tick);
    if (now - lastPaint < FRAME_INTERVAL) return;
    lastPaint = now;
    draw(now - startedAt);
  }

  function syncMotion() {
    window.cancelAnimationFrame(handle);
    handle = 0;
    if (shouldAnimate(motion.matches)) handle = window.requestAnimationFrame(tick);
  }

  motion.addEventListener('change', syncMotion);
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(render, 150);
  });
  render();
  syncMotion();
}

const canvas = typeof document === 'undefined' ? null : document.querySelector('.hero__backdrop');
if (canvas) mountBackdrop(canvas);
