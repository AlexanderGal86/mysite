// Снежинки-искры героя: прозрачный слой поверх сцены и текста без масок тихих зон; без DOM и canvas.
import { COLOR, DEFAULT_SEED, PIXEL_SCALE, arcGeometry, hashPixel } from './hero-backdrop-geometry.js';

const SPARKS_PER_MEGAPIXEL = 2400;
const SPARK_FADE_IN = 0.15;
const SPARK_LIFE_MIN = 6.4;
const SPARK_LIFE_SPAN = 9.6;
const SPARK_RISE_MIN = 40;
const SPARK_RISE_SPAN = 110;
const WANDER_MIN = 8;
const WANDER_SPAN = 22;
const WANDER_MIN_CYCLES = 1.1;
const WANDER_CYCLE_SPAN = 1.6;
const SPARK_ALPHA_MIN = 0.08;
const SPARK_SIZE_DIVISOR = 3;
const SPARK_ALONG_SALT = 7919;
const SPARK_WANDER_SALT = 15485863;

// Искра: точка на дуге у нижнего края, срок жизни, размер, подъём и параметры бокового блуждания; детерминирована seed.
function createSpark(k, arc, samples, seed) {
  const h = hashPixel(k, SPARK_ALONG_SALT, seed);
  const along = (((h % 1000) / 1000) + (k % samples) / samples) % 1;
  const x = along * arc.endX;
  const y = arc.cy - Math.sqrt(Math.max(0, arc.radius ** 2 - (x - arc.cx) ** 2));
  const angle = Math.atan2(y - arc.cy, x - arc.cx);
  const wander = hashPixel(k, SPARK_WANDER_SALT, seed);
  return {
    angle, x, y, lift: 0,
    life: SPARK_LIFE_MIN + ((h >>> 10) % 1000) / 1000 * SPARK_LIFE_SPAN,
    size: (h >>> 20) % SPARK_SIZE_DIVISOR === 0 ? 2 : 1,
    rise: SPARK_RISE_MIN + ((h >>> 14) % 1000) / 1000 * SPARK_RISE_SPAN,
    offset: ((h >>> 4) % 1000) / 1000,
    wanderAmplitude: WANDER_MIN + ((wander & 1023) / 1023) * WANDER_SPAN,
    wanderCycles: WANDER_MIN_CYCLES + (((wander >>> 10) & 1023) / 1023) * WANDER_CYCLE_SPAN,
    wanderPhase: (((wander >>> 20) & 1023) / 1023) * Math.PI * 2,
  };
}

// Снежинки рождаются на дуге по всей ширине героя без исключений по тексту и плашкам; количество зависит от площади.
export function createSnowField(width, height, { scale = PIXEL_SCALE, seed = DEFAULT_SEED } = {}) {
  const arc = arcGeometry(width / scale, height / scale);
  const total = Math.round((width * height / 1_000_000) * SPARKS_PER_MEGAPIXEL);
  const samples = Math.min(total, 64);
  const sparks = [];
  for (let k = 0; k < total; k += 1) sparks.push(createSpark(k, arc, samples, seed));
  return { width, height, scale, seed, arc, sparks };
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

function sparkPoint(spark, arc, time) {
  const { rise, alpha, lateral } = sparkPosition(spark, time);
  const radius = arc.radius - 2 - rise - (spark.lift ?? 0);
  return {
    x: arc.cx + Math.cos(spark.angle) * radius - Math.sin(spark.angle) * lateral,
    y: arc.cy + Math.sin(spark.angle) * radius + Math.cos(spark.angle) * lateral,
    alpha,
  };
}

// Снежинка полупрозрачная: цвет звезды в RGB, яркость — только в альфа-канале прозрачного холста.
function addSnowPixel(image, x, y, alpha) {
  if (x < 0 || x >= image.width || y < 0 || y >= image.height) return;
  const at = (y * image.width + x) * 4;
  image.data[at] = COLOR.star[0];
  image.data[at + 1] = COLOR.star[1];
  image.data[at + 2] = COLOR.star[2];
  image.data[at + 3] = Math.max(image.data[at + 3], Math.round(255 * Math.min(1, alpha)));
}

function paintSpark(image, field, spark, time) {
  const point = sparkPoint(spark, field.arc, time);
  if (point.alpha < SPARK_ALPHA_MIN) return;
  const x = Math.round(point.x * field.scale);
  const y = Math.round(point.y * field.scale);
  for (let dy = 0; dy < spark.size; dy += 1) {
    for (let dx = 0; dx < spark.size; dx += 1) addSnowPixel(image, x + dx, y + dy, point.alpha);
  }
}

// Кадр снежного слоя в прозрачный ImageData-подобный буфер: фон очищается, затем рисуются только искры.
export function paintSnow(image, field, time = 0) {
  image.data.fill(0);
  for (const spark of field.sparks) paintSpark(image, field, spark, time);
}
