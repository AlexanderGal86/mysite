import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createBackdrop,
  paintBackdrop,
  sparkPosition,
} from '../js/hero-backdrop.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const theme = readFileSync(new URL('../css/theme.css', import.meta.url), 'utf8');
const hero = readFileSync(new URL('../css/hero.css', import.meta.url), 'utf8');
const source = readFileSync(new URL('../js/hero-backdrop.js', import.meta.url), 'utf8');
const geometrySource = readFileSync(new URL('../js/hero-backdrop-geometry.js', import.meta.url), 'utf8');

function pixelSum(image, x, y) {
  const at = (y * image.width + x) * 4;
  return image.data[at] + image.data[at + 1] + image.data[at + 2];
}

// Точка на видимой (верхней) дуге в CSS-координатах по доле ширины героя.
function arcPoint(arc, fraction) {
  const x = arc.endX * fraction;
  const y = arc.cy - Math.sqrt(Math.max(0, arc.radius ** 2 - (x - arc.cx) ** 2));
  return { x, y, angle: Math.atan2(y - arc.cy, x - arc.cx) };
}

// Точка искры в CSS-координатах и пикселе буфера; повторяет формулу paintSparks для проверки вклада.
function sparkPoint(field, spark, time) {
  const { rise, lateral, alpha } = sparkPosition(spark, time);
  const radius = field.arc.radius - 2 - rise - spark.lift;
  const x = field.arc.cx + Math.cos(spark.angle) * radius - Math.sin(spark.angle) * lateral;
  const y = field.arc.cy + Math.sin(spark.angle) * radius + Math.cos(spark.angle) * lateral;
  return { x, y, canvasX: Math.round(x * field.scale), canvasY: Math.round(y * field.scale), alpha };
}

describe('фон героя — искры: распределение, блуждание и затухание', () => {
  test('распределение: искры рождаются на нижней дуге по всей ширине героя и обходят тихие зоны и плашки', () => {
    const field = createBackdrop(500, 300, { scale: 0.5, seed: 7 });
    const { arc } = field;
    assert.ok(field.sparks.length > 0, 'нет искр');
    const thirds = [0, 0, 0];
    for (const spark of field.sparks) {
      assert.ok(spark.x >= 0 && spark.x <= arc.endX, `искра вне дуги по x: ${spark.x}`);
      const rim = arcPoint(arc, spark.x / arc.endX);
      assert.ok(Math.abs(spark.y - rim.y) < 1e-6, `искра не на нижней дуге: ${spark.y} против ${rim.y}`);
      assert.ok(spark.y > 400 && spark.y < 600, `искра родилась не у нижнего края: ${spark.y.toFixed(1)}`);
      assert.ok(spark.wanderAmplitude >= 8, 'у искры нет бокового блуждания');
      thirds[Math.min(2, Math.floor((spark.x / arc.endX) * 3))] += 1;
    }
    assert.ok(thirds.every((count) => count >= 10), `искры не распределены по ширине дуги: ${thirds}`);
    const blocked = createBackdrop(500, 300, { scale: 0.5, seed: 7, quiet: [{ left: 0, top: 0, right: 1000, bottom: 600 }] });
    assert.equal(blocked.sparks.length, 0, 'искры рождаются в тихой зоне');
    const plated = createBackdrop(500, 300, { scale: 0.5, seed: 7, plates: [{ left: 0, top: 0, right: 1000, bottom: 600 }] });
    assert.equal(plated.sparks.length, 0, 'искры рождаются в плашке');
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

  test('направление искр: точка уходит от дуги внутрь планеты вниз', () => {
    const size = { width: 400, height: 300 };
    const field = createBackdrop(size.width, size.height, { scale: 0.5, seed: 7 });
    const { arc } = field;
    const { x, y, angle } = arcPoint(arc, 0.5);
    const spark = {
      angle,
      x,
      y,
      lift: 0,
      life: 2,
      size: 1,
      rise: 60,
      offset: 0,
      wanderAmplitude: 0,
      wanderCycles: 0,
      wanderPhase: 0,
    };
    const alone = { ...field, sparks: [spark] };
    const empty = { ...field, sparks: [] };
    const positionAt = (time) => ({ ...sparkPoint(field, spark, time), alpha: sparkPosition(spark, time).alpha });
    const start = positionAt(300);
    const end = positionAt(1200);
    assert.ok(start.alpha > 0.5 && end.alpha > 0.08, 'искра не видна на выбранных кадрах');
    const image = { width: size.width, height: size.height, data: new Uint8ClampedArray(size.width * size.height * 4) };
    const base = { width: size.width, height: size.height, data: new Uint8ClampedArray(size.width * size.height * 4) };
    paintBackdrop(image, alone, 300);
    paintBackdrop(base, empty, 300);
    assert.ok(pixelSum(image, start.canvasX, start.canvasY) - pixelSum(base, start.canvasX, start.canvasY) > 60, 'искра не видна в начале цикла');
    paintBackdrop(image, alone, 1200);
    paintBackdrop(base, empty, 1200);
    assert.ok(pixelSum(image, end.canvasX, end.canvasY) - pixelSum(base, end.canvasX, end.canvasY) > 60, 'искра не видна в середине цикла');
    assert.ok(end.canvasY > start.canvasY + 4, `искра не сместилась вниз внутрь планеты: (${start.canvasX}, ${start.canvasY}) → (${end.canvasX}, ${end.canvasY})`);
    assert.ok(
      Math.hypot(end.canvasX * 2 - arc.cx, end.canvasY * 2 - arc.cy) < Math.hypot(start.canvasX * 2 - arc.cx, start.canvasY * 2 - arc.cy),
      'искра не приблизилась к центру планеты',
    );
  });

  test('плашки: путь искры через плашку подавлен, искра вне плашки остаётся видимой', () => {
    const size = { width: 500, height: 300 };
    const baseField = createBackdrop(size.width, size.height, { scale: 0.5, seed: 7 });
    const { arc } = baseField;
    const { x, y, angle } = arcPoint(arc, 0.5);
    const spark = { angle, x, y, lift: 0, life: 2, size: 1, rise: 60, offset: 0, wanderAmplitude: 0, wanderCycles: 0, wanderPhase: 0 };
    const time = 300;
    const inside = sparkPoint(baseField, spark, time);
    const plate = { left: inside.x - 8, top: inside.y - 8, right: inside.x + 8, bottom: inside.y + 8 };
    const field = createBackdrop(size.width, size.height, { scale: 0.5, seed: 7, plates: [plate] });
    const outsideSpark = { ...spark, ...arcPoint(arc, 0.2) };
    const outside = sparkPoint(field, outsideSpark, time);
    const farFromPlate = outside.x < plate.left - 48 || outside.x > plate.right + 48 || outside.y < plate.top - 48 || outside.y > plate.bottom + 48;
    assert.ok(farFromPlate, 'контрольная искра попала в зону затухания плашки');
    const withSparks = { width: size.width, height: size.height, data: new Uint8ClampedArray(size.width * size.height * 4) };
    const withoutSparks = { width: size.width, height: size.height, data: new Uint8ClampedArray(size.width * size.height * 4) };
    paintBackdrop(withSparks, { ...field, sparks: [spark, outsideSpark] }, time);
    paintBackdrop(withoutSparks, { ...field, sparks: [] }, time);
    assert.equal(pixelSum(withSparks, inside.canvasX, inside.canvasY) - pixelSum(withoutSparks, inside.canvasX, inside.canvasY), 0, 'искра даёт вклад внутри плашки');
    assert.ok(pixelSum(withSparks, outside.canvasX, outside.canvasY) - pixelSum(withoutSparks, outside.canvasX, outside.canvasY) > 60, 'искра вне плашки не видна');
  });
});

describe('фон героя — разметка и стили', () => {
  test('canvas — первый ребёнок .hero, скрыт от скринридера; размер выставляет модуль', () => {
    const firstChild = html.match(/<section\s+class="hero"[^>]*>\s*(<canvas\b[^>]*><\/canvas>)/u)?.[1];
    assert.equal(firstChild, '<canvas class="hero__backdrop" aria-hidden="true"></canvas>');
    assert.match(html, /<script\s+type="module"\s+src="js\/hero-backdrop\.js"><\/script>/u);
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/u, 'inline-скрипты недопустимы');
  });

  test('canvas лежит под содержимым героя и не перехватывает указатель; сетки-линейки больше нет', () => {
    assert.match(hero, /\.hero\s*\{[^}]*position: relative;[^}]*background-color: var\(--color-hero-bg\)/u);
    assert.match(hero, /\.hero__backdrop\s*\{[^}]*position: absolute;[^}]*inset: 0;[^}]*z-index: 0;[^}]*width: 100%;[^}]*height: 100%;[^}]*pointer-events: none;[^}]*image-rendering: pixelated;/u);
    assert.match(hero, /\.hero__text\s*\{[^}]*position: relative;[^}]*z-index: 1;/u);
    assert.match(hero, /\.hero__stage\s*\{[^}]*position: relative;[^}]*z-index: 1;[^}]*container-type: inline-size;/u);
    assert.doesNotMatch(hero + theme, /--color-grid|--grid-size|linear-gradient\(/u);
  });

  test('уменьшенное движение: статичный кадр без цикла rAF; лимиты кадров и пикселей сохранены', () => {
    assert.match(source, /const FRAME_INTERVAL = 1000 \/ 30;/u);
    assert.match(geometrySource, /const MAX_PIXELS = 4_400_000;/u);
    assert.match(source, /if \(shouldAnimate\(motion\.matches\)\) handle = window\.requestAnimationFrame\(tick\);/u);
    assert.match(source, /window\.cancelAnimationFrame\(handle\);/u);
    assert.match(source, /render\(\);\s+syncMotion\(\);/u);
    assert.match(source, /export \{ MAX_PIXELS, COLOR, arcGeometry, backdropSize, createBackdrop, ditherCell, paintBackdrop, shouldAnimate, sparkPosition \};/u);
  });
});
