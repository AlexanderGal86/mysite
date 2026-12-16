import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createBackdrop,
  createSnowField,
  paintBackdrop,
  paintSnow,
  sparkPosition,
} from '../js/hero-backdrop.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const hero = readFileSync(new URL('../css/hero.css', import.meta.url), 'utf8');
const source = readFileSync(new URL('../js/hero-backdrop.js', import.meta.url), 'utf8');
const geometrySource = readFileSync(new URL('../js/hero-backdrop-geometry.js', import.meta.url), 'utf8');
const snowSource = readFileSync(new URL('../js/hero-backdrop-snow.js', import.meta.url), 'utf8');

function blankImage(width, height) {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

function alphaAt(image, x, y) {
  if (x < 0 || x >= image.width || y < 0 || y >= image.height) return 0;
  return image.data[(y * image.width + x) * 4 + 3];
}

// Точка на видимой (верхней) дуге в CSS-координатах по доле ширины героя.
function arcPoint(arc, fraction) {
  const x = arc.endX * fraction;
  const y = arc.cy - Math.sqrt(Math.max(0, arc.radius ** 2 - (x - arc.cx) ** 2));
  return { x, y, angle: Math.atan2(y - arc.cy, x - arc.cx) };
}

// Точка снежинки в CSS-координатах и пикселе буфера; повторяет формулу paintSpark для проверки вклада.
function sparkPoint(field, spark, time) {
  const { rise, lateral, alpha } = sparkPosition(spark, time);
  const radius = field.arc.radius - 2 - rise - spark.lift;
  const x = field.arc.cx + Math.cos(spark.angle) * radius - Math.sin(spark.angle) * lateral;
  const y = field.arc.cy + Math.sin(spark.angle) * radius + Math.cos(spark.angle) * lateral;
  return { x, y, canvasX: Math.round(x * field.scale), canvasY: Math.round(y * field.scale), alpha };
}

function syntheticSpark(arc, fraction = 0.5) {
  const { x, y, angle } = arcPoint(arc, fraction);
  return { angle, x, y, lift: 0, life: 2, size: 1, rise: 60, offset: 0, wanderAmplitude: 0, wanderCycles: 0, wanderPhase: 0 };
}

describe('фон героя — снежинки: распределение, срок жизни и прозрачный слой', () => {
  test('распределение: снежинки рождаются на всей дуге без масок текста и плашек, количество прежнее', () => {
    const field = createSnowField(500, 300, { scale: 0.5, seed: 7 });
    const { arc } = field;
    assert.equal(field.sparks.length, 360, 'плотность снежинок изменилась');
    const thirds = [0, 0, 0];
    for (const spark of field.sparks) {
      assert.ok(spark.x >= 0 && spark.x <= arc.endX, `снежинка вне дуги по x: ${spark.x}`);
      const rim = arcPoint(arc, spark.x / arc.endX);
      assert.ok(Math.abs(spark.y - rim.y) < 1e-6, `снежинка не на нижней дуге: ${spark.y} против ${rim.y}`);
      assert.ok(spark.y > 400 && spark.y < 600, `снежинка родилась не у нижнего края: ${spark.y.toFixed(1)}`);
      assert.ok(spark.wanderAmplitude >= 8, 'у снежинки нет бокового блуждания');
      thirds[Math.min(2, Math.floor((spark.x / arc.endX) * 3))] += 1;
    }
    assert.ok(thirds.every((count) => count >= 10), `снежинки не распределены по ширине дуги: ${thirds}`);
    const zone = [{ left: 0, top: 0, right: 1000, bottom: 600 }];
    const masked = createSnowField(500, 300, { scale: 0.5, seed: 7, quiet: zone, plates: zone });
    assert.equal(masked.sparks.length, field.sparks.length, 'тихие зоны и плашки отменили снежинки');
    assert.deepEqual(masked.sparks.map((spark) => spark.x), field.sparks.map((spark) => spark.x));
  });

  test('срок жизни снежинок удвоен до 6.4–16 с: движение и блуждание вдвое медленнее', () => {
    const field = createSnowField(500, 300, { scale: 0.5, seed: 7 });
    const lives = field.sparks.map((spark) => spark.life);
    assert.ok(Math.min(...lives) >= 6.4 && Math.max(...lives) <= 16, `срок жизни вне 6.4–16 с: ${Math.min(...lives)}–${Math.max(...lives)}`);
    assert.ok(Math.min(...lives) < 7.2 && Math.max(...lives) > 15.5, `диапазон сроков жизни сузился: ${Math.min(...lives)}–${Math.max(...lives)}`);
    assert.match(snowSource, /const SPARK_LIFE_MIN = 6\.4;/u);
    assert.match(snowSource, /const SPARK_LIFE_SPAN = 9\.6;/u);
    const spark = { ...syntheticSpark(field.arc), life: 16 };
    const slow = sparkPosition(spark, 400).rise;
    const fast = sparkPosition({ ...spark, life: 8 }, 400).rise;
    assert.ok(fast > slow * 1.8, `скорость подъёма не замедлилась вдвое: ${fast} против ${slow}`);
  });

  test('боковое синусоидальное блуждание и плавное появление-затухание', () => {
    const spark = { life: 2, rise: 60, offset: 0, wanderAmplitude: 24, wanderCycles: 1.5, wanderPhase: 0.4 };
    const at = (cycle) => sparkPosition(spark, cycle * spark.life * 1000);
    const samples = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map(at);
    assert.ok(samples.some(({ lateral }) => lateral > 5) && samples.some(({ lateral }) => lateral < -5), 'латераль не меняет знак');
    assert.ok(Math.abs(samples[0].lateral - samples[6].lateral) < 1e-6, 'латераль не периодичен по циклу');
    assert.ok(samples[0].alpha < 0.01 && samples[6].alpha < 0.01, 'нет плавного появления и затухания');
    assert.ok(Math.max(...samples.map(({ alpha }) => alpha)) > 0.4, 'искра слишком тусклая в середине жизни');
    assert.ok(samples[3].alpha > 0 && samples[3].alpha < 0.5, 'затухание не плавное');
    assert.deepEqual(sparkPosition(spark, 1234), sparkPosition(spark, 1234));
  });

  test('направление снежинок: точка уходит от дуги внутрь планеты вниз', () => {
    const field = createSnowField(400, 300, { scale: 0.5, seed: 7 });
    const { arc } = field;
    const spark = syntheticSpark(arc);
    const alone = { ...field, sparks: [spark] };
    const image = blankImage(400, 300);
    const positionAt = (time) => sparkPoint(field, spark, time);
    const start = positionAt(300);
    const end = positionAt(1200);
    assert.ok(start.alpha > 0.5 && end.alpha > 0.08, 'снежинка не видна на выбранных кадрах');
    paintSnow(image, alone, 300);
    assert.ok(alphaAt(image, start.canvasX, start.canvasY) > 150, 'снежинка не видна в начале цикла');
    paintSnow(image, alone, 1200);
    assert.ok(alphaAt(image, end.canvasX, end.canvasY) > 30, 'снежинка не видна в середине цикла');
    assert.equal(alphaAt(image, start.canvasX, start.canvasY), 0, 'старый след снежинки не очищен');
    assert.ok(end.canvasY > start.canvasY + 4, `снежинка не сместилась вниз внутрь планеты: (${start.canvasX}, ${start.canvasY}) → (${end.canvasX}, ${end.canvasY})`);
    assert.ok(
      Math.hypot(end.canvasX * 2 - arc.cx, end.canvasY * 2 - arc.cy) < Math.hypot(start.canvasX * 2 - arc.cx, start.canvasY * 2 - arc.cy),
      'снежинка не приблизилась к центру планеты',
    );
  });

  test('маски: снежинка внутри тихой зоны и плашки не подавлена, вне зоны тоже видна', () => {
    const size = { width: 500, height: 300 };
    const field = createSnowField(size.width, size.height, { scale: 0.5, seed: 7 });
    const spark = syntheticSpark(field.arc, 0.5);
    const outsideSpark = syntheticSpark(field.arc, 0.2);
    const time = 300;
    const inside = sparkPoint(field, spark, time);
    const outside = sparkPoint(field, outsideSpark, time);
    const zone = [{ left: 0, top: 0, right: 1000, bottom: 600 }];
    const plate = { left: inside.x - 8, top: inside.y - 8, right: inside.x + 8, bottom: inside.y + 8 };
    const maskedField = { ...field, sparks: [spark, outsideSpark], quiet: zone, plates: [plate], avoided: [plate] };
    const withSnow = blankImage(size.width, size.height);
    const withoutSnow = blankImage(size.width, size.height);
    paintSnow(withSnow, maskedField, time);
    paintSnow(withoutSnow, { ...maskedField, sparks: [] }, time);
    assert.ok(alphaAt(withSnow, inside.canvasX, inside.canvasY) > 100, 'снежинка внутри плашки и тихой зоны подавлена');
    assert.ok(alphaAt(withSnow, outside.canvasX, outside.canvasY) > 100, 'снежинка вне плашки не видна');
    assert.equal(alphaAt(withoutSnow, inside.canvasX, inside.canvasY), 0, 'пустой снежный слой не прозрачен');
  });

  test('снежный слой: прозрачный фон, детерминизм seed, база остаётся непрозрачной и без снежинок', () => {
    const field = createSnowField(500, 300, { scale: 0.5, seed: 7 });
    const image = blankImage(500, 300);
    paintSnow(image, field, 1000);
    let transparent = 0;
    let visible = 0;
    let opaque = 0;
    for (let at = 3; at < image.data.length; at += 4) {
      if (image.data[at] === 0) transparent += 1;
      else visible += 1;
      if (image.data[at] === 255) opaque += 1;
    }
    assert.ok(transparent > 500 * 300 * 0.95, `фон снежного слоя не прозрачный: ${transparent}`);
    assert.ok(visible > 100, `снежинок слишком мало: ${visible}`);
    assert.equal(opaque, 0, 'снежинки не должны быть полностью непрозрачными');
    const repeat = blankImage(500, 300);
    paintSnow(repeat, field, 1000);
    assert.deepEqual([...repeat.data], [...image.data]);
    const different = blankImage(500, 300);
    paintSnow(different, createSnowField(500, 300, { scale: 0.5, seed: 8 }), 1000);
    assert.notDeepEqual([...different.data], [...image.data]);
    const baseField = createBackdrop(500, 300, { scale: 0.5, seed: 7 });
    const baseImage = blankImage(500, 300);
    paintBackdrop(baseImage, baseField, 1000);
    for (let at = 3; at < baseImage.data.length; at += 4) assert.equal(baseImage.data[at], 255);
    assert.equal(Object.hasOwn(baseField, 'sparks'), false, 'базовый слой не должен рисовать снежинки');
  });

  test('движение снежинок: за 400 мс пиксели появляются и гаснут, след очищается', () => {
    const field = createSnowField(500, 300, { scale: 0.5, seed: 7 });
    const image = blankImage(500, 300);
    const frame = (time) => {
      paintSnow(image, field, time);
      return Uint8Array.from(image.data);
    };
    const a = frame(1000);
    const b = frame(1400);
    let appeared = 0;
    let vanished = 0;
    for (let at = 0; at < a.length; at += 4) {
      const ma = (a[at] + a[at + 1] + a[at + 2]) * a[at + 3] / 255;
      const mb = (b[at] + b[at + 1] + b[at + 2]) * b[at + 3] / 255;
      if (mb - ma > 60) appeared += 1;
      if (ma - mb > 60) vanished += 1;
    }
    assert.ok(appeared >= 20 && vanished >= 20, `снежинки не движутся: появилось ${appeared}, погасло ${vanished}`);
  });
});

describe('фон героя — разметка и стили двух холстов', () => {
  test('canvas: базовый первый ребёнок .hero, снежный — последний; оба скрыты от скринридера', () => {
    const heroMarkup = html.match(/<section\s+class="hero"[^>]*>[\s\S]*?<\/section>/u)?.[0];
    assert.ok(heroMarkup, 'нет секции .hero');
    const firstCanvas = heroMarkup.match(/^<section[^>]*>\s*(<canvas\b[^>]*><\/canvas>)/u)?.[1];
    assert.equal(firstCanvas, '<canvas class="hero__backdrop" aria-hidden="true"></canvas>');
    const lastCanvas = heroMarkup.match(/(<canvas\b[^>]*><\/canvas>)\s*<\/section>$/u)?.[1];
    assert.equal(lastCanvas, '<canvas class="hero__snow" aria-hidden="true"></canvas>');
    assert.match(html, /<script\s+type="module"\s+src="js\/hero-backdrop\.js"><\/script>/u);
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/u, 'inline-скрипты недопустимы');
  });

  test('слои: база z-index 0 под содержимым, снег z-index 2 поверх текста и сцены, без перехвата указателя', () => {
    assert.match(hero, /\.hero\s*\{[^}]*position: relative;[^}]*background-color: var\(--color-hero-bg\)/u);
    assert.match(hero, /\.hero__backdrop\s*\{[^}]*position: absolute;[^}]*inset: 0;[^}]*z-index: 0;[^}]*width: 100%;[^}]*height: 100%;[^}]*pointer-events: none;[^}]*image-rendering: pixelated;/u);
    assert.match(hero, /\.hero__snow\s*\{[^}]*position: absolute;[^}]*inset: 0;[^}]*z-index: 2;[^}]*width: 100%;[^}]*height: 100%;[^}]*pointer-events: none;[^}]*image-rendering: pixelated;/u);
    assert.doesNotMatch(hero.match(/\.hero__snow\s*\{[^}]*\}/u)?.[0] ?? '', /background/u, 'у снежного слоя не должно быть заливки');
    assert.match(hero, /\.hero__text\s*\{[^}]*position: relative;[^}]*z-index: 1;/u);
    assert.match(hero, /\.hero__stage\s*\{[^}]*position: relative;[^}]*z-index: 1;[^}]*container-type: inline-size;/u);
    assert.doesNotMatch(hero, /--color-grid|--grid-size|linear-gradient\(/u);
  });

  test('уменьшенное движение: статичный кадр без цикла rAF; лимиты кадров и пикселей сохранены', () => {
    assert.match(source, /const FRAME_INTERVAL = 1000 \/ 30;/u);
    assert.match(geometrySource, /const MAX_PIXELS = 4_400_000;/u);
    assert.match(source, /if \(shouldAnimate\(motion\.matches\)\) handle = window\.requestAnimationFrame\(tick\);/u);
    assert.match(source, /window\.cancelAnimationFrame\(handle\);/u);
    assert.match(source, /render\(\);\s+syncMotion\(\);/u);
    assert.match(source, /export \{ MAX_PIXELS, COLOR, arcGeometry, backdropSize, createBackdrop, createSnowField, ditherCell, paintBackdrop, paintSnow, shouldAnimate, sparkPosition \};/u);
    assert.match(source, /paintSnow\(state\.snowImage, state\.snowField, time\);/u);
  });
});
