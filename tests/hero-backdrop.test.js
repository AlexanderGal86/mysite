import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MAX_PIXELS,
  arcGeometry,
  backdropSize,
  createBackdrop,
  paintBackdrop,
  shouldAnimate,
  sparkPosition,
} from '../js/hero-backdrop.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const theme = readFileSync(new URL('../css/theme.css', import.meta.url), 'utf8');

// Относительная яркость sRGB по WCAG.
function luminance([red, green, blue]) {
  const [r, g, b] = [red, green, blue]
    .map((value) => value / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Высота видимой (верхней) дуги круга в колонке x.
function rimHeight(arc, x) {
  return arc.cy - Math.sqrt(arc.radius ** 2 - (x - arc.cx) ** 2);
}

function pixelAt(image, x, y) {
  const at = (y * image.width + x) * 4;
  return [...image.data.slice(at, at + 4)];
}

// Средняя яркость каналов кадра в прямоугольнике canvas-пикселей.
function blockLuminance(image, x0, y0, x1, y1) {
  let total = 0;
  let count = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      total += luminance(pixelAt(image, x, y));
      count += 1;
    }
  }
  return total / count;
}

function renderFixture(seed) {
  const size = { width: 500, height: 300 };
  const field = createBackdrop(size.width, size.height, { scale: 0.5, seed });
  const image = { ...size, data: new Uint8ClampedArray(size.width * size.height * 4) };
  paintBackdrop(image, field, 0);
  return { field, image };
}

describe('фон героя — геометрия и параметры (js/hero-backdrop.js)', () => {
  test('shouldAnimate: анимация только без prefers-reduced-motion', () => {
    assert.equal(shouldAnimate(true), false);
    assert.equal(shouldAnimate(false), true);
  });

  test('backdropSize: масштаб не выше 2 и не больше 4.4 МП пикселей при любом размере', () => {
    const budget = (w, h) => Math.sqrt(MAX_PIXELS / (w * h));
    const cases = [
      [1440, 736, 1, 1],
      [1440, 736, 2, 2],
      [390, 1300, 1.5, 1.5],
      [390, 1300, 3, 2],
      [2560, 1400, 2, budget(2560, 1400)],
      [8000, 4000, 1, budget(8000, 4000)],
    ];
    for (const [cssWidth, cssHeight, dpr, expected] of cases) {
      const size = backdropSize(cssWidth, cssHeight, dpr);
      assert.ok(Math.abs(size.scale - expected) < 1e-6, `${cssWidth}×${cssHeight}@${dpr}: масштаб ${size.scale}`);
      assert.ok(size.scale > 0 && size.scale <= 2, `масштаб вне (0, 2]: ${size.scale}`);
      assert.ok(Math.abs(size.width - cssWidth * size.scale) < 1 && Math.abs(size.height - cssHeight * size.scale) < 1, `${cssWidth}×${cssHeight}@${dpr}: размер ${size.width}×${size.height}`);
      assert.ok(size.width * size.height <= MAX_PIXELS, `${size.width}×${size.height} больше 4.4 МП`);
    }
    for (const [w, h] of [[8001, 4001], [12345, 678], [997, 9973], [3000, 3000], [1, 1]]) {
      const size = backdropSize(w, h, 4);
      assert.ok(size.width * size.height <= MAX_PIXELS, `${w}×${h}: ${size.width}×${size.height} больше 4.4 МП`);
    }
  });

  test('arcGeometry: центр под нижним краем, дуга выше слева и поднимается вправо', () => {
    // Широкий макет (≥ 960): дуга из левого края на 94 % высоты на правый край в 64 px от низа —
    // свечение лежит полосой у нижнего края, ниже схемы, текст остаётся на тёмном небе;
    // узкий — пологий горизонт в 140 px от низа слева и в 72 px справа (ниже отступа сцены).
    const layouts = [
      { width: 1440, height: 736, start: [0, 691.84], end: [1440, 672] },
      { width: 1024, height: 736, start: [0, 691.84], end: [1024, 672] },
      { width: 768, height: 1110, start: [0, 970], end: [768, 1038] },
      { width: 360, height: 1226, start: [0, 1086], end: [360, 1154] },
    ];
    for (const { width, height, start, end } of layouts) {
      const arc = arcGeometry(width, height);
      const label = `${width}×${height}`;
      assert.ok(arc.cy > height, `${label}: центр ${arc.cy} не ниже нижнего края`);
      assert.equal(arc.mirrored, start[1] > end[1], `${label}: признак зеркальной дуги`);
      assert.ok(Math.abs(rimHeight(arc, start[0]) - start[1]) <= 1, `${label}: начало дуги ${rimHeight(arc, start[0])}`);
      assert.ok(Math.abs(rimHeight(arc, end[0]) - end[1]) <= 1, `${label}: конец дуги ${rimHeight(arc, end[0])}`);
      assert.ok(start[1] > end[1] ? rimHeight(arc, 0) > rimHeight(arc, width) : rimHeight(arc, 0) < rimHeight(arc, width), `${label}: наклон дуги`);
      // Пологая дуга: радиус ≈ 2.5 длины хорды между краями (стрела ≈ 5 % хорды).
      const chord = Math.hypot(end[0] - start[0], end[1] - start[1]);
      assert.ok(Math.abs(arc.radius / chord - 2.5) < 1e-6, `${label}: радиус ${arc.radius} при хорде ${chord}`);
    }
  });
});

describe('фон героя — генерация буфера без canvas', () => {
  test('детерминированность: одинаковый seed даёт одинаковый буфер, другой seed — другой', () => {
    const first = renderFixture(7);
    const second = renderFixture(7);
    assert.deepEqual([...first.image.data], [...second.image.data]);
    const other = renderFixture(8);
    assert.notDeepEqual([...first.image.data], [...other.image.data]);
  });

  test('непрозрачность: alpha = 255 в каждом пикселе', () => {
    const { image } = renderFixture(7);
    for (let at = 3; at < image.data.length; at += 4) assert.equal(image.data[at], 255);
  });

  test('яркость: свечение у каймы заметно ярче дальнего угла, небо около базового цвета', () => {
    const { image } = renderFixture(7);
    const arc = arcGeometry(1000, 600);
    // CSS-точка x=150: кайма на высоте rim, свечение на 6 px ниже неё (canvas — половина CSS-координат).
    const rim = rimHeight(arc, 150);
    const glow = blockLuminance(image, 70, Math.round((rim + 6) * 0.5), 80, Math.round((rim + 6) * 0.5) + 6);
    const sky = blockLuminance(image, 20, 4, 46, 30);
    assert.ok(glow > 0.25, `свечение у каймы слишком тусклое: ${glow.toFixed(3)}`);
    assert.ok(glow > 20 * sky, `контраст свечения к небу: ${glow.toFixed(3)} против ${sky.toFixed(4)}`);
    assert.ok(sky < 0.02, `небо не тёмное: ${sky.toFixed(4)}`);
  });

  test('тихие зоны: под прямоугольником текста звёзд нет, вне его звёзды остаются', () => {
    const quiet = [{ left: 20, top: 20, right: 420, bottom: 120 }];
    const field = createBackdrop(500, 300, { scale: 0.5, seed: 7, quiet });
    const image = { width: 500, height: 300, data: new Uint8ClampedArray(500 * 300 * 4) };
    paintBackdrop(image, field, 0);
    let underText = 0;
    let starsAround = 0;
    for (let y = 0; y < 150; y += 1) {
      for (let x = 0; x < 250; x += 1) {
        const lum = luminance(pixelAt(image, x, y));
        if (x >= 10 && x < 210 && y >= 10 && y < 60) underText = Math.max(underText, lum);
        else if (y >= 90 && lum > 0.05) starsAround += 1;
      }
    }
    assert.ok(underText < 0.012, `под тихой зоной есть звёзды: ${underText}`);
    assert.ok(starsAround > 20, `вне тихой зоны звёзд слишком мало: ${starsAround}`);
  });

  test('анимация: время меняет свечение, но буфер остаётся непрозрачным и воспроизводимым', () => {
    const { field, image } = renderFixture(7);
    const still = [...image.data];
    paintBackdrop(image, field, 3000);
    const moved = [...image.data];
    assert.notDeepEqual(still, moved);
    for (let at = 3; at < moved.length; at += 4) assert.equal(moved[at], 255);
    paintBackdrop(image, field, 0);
    assert.deepEqual([...image.data], still);
  });

  test('движение: между кадрами в 400 мс меняются не только яркость, но и положения искр и лучей', () => {
    const { field, image } = renderFixture(7);
    const frame = (time) => {
      paintBackdrop(image, field, time);
      return Uint8Array.from(image.data);
    };
    const a = frame(1000);
    const b = frame(1400);
    // Пиксели, которые были светлыми (искра/луч) в кадре a и погасли в b, или наоборот.
    const n = field.width * field.height;
    let appeared = 0;
    let vanished = 0;
    for (let i = 0; i < n; i += 1) {
      const la = a[i * 4] + a[i * 4 + 1] + a[i * 4 + 2];
      const lb = b[i * 4] + b[i * 4 + 1] + b[i * 4 + 2];
      if (lb - la > 60) appeared += 1;
      if (la - lb > 60) vanished += 1;
    }
    assert.ok(appeared >= 3 && vanished >= 3, `искры не движутся: появилось ${appeared}, погасло ${vanished}`);
    const { rise } = sparkPosition(field.sparks[0], 0);
    const later = sparkPosition(field.sparks[0], 400).rise;
    assert.ok(later !== rise, 'искра не поднимается');
  });

  test('направление искр: отрисованная точка между кадрами смещается вниз, внутрь солнца', () => {
    // Проверяется сам paintBackdrop с полем из одной искры: в начале цикла она на кайме, к концу — ниже, в теле солнца.
    const size = { width: 400, height: 300 };
    const field = createBackdrop(size.width, size.height, { scale: 0.5, seed: 7 });
    const arc = field.arc;
    const x = arc.endX / 2;
    const rimY = arc.cy - Math.sqrt(arc.radius ** 2 - (x - arc.cx) ** 2);
    const spark = { angle: Math.atan2(rimY - arc.cy, x - arc.cx), x, lift: 0, life: 1, size: 1, rise: 60, offset: 0 };
    const alone = { ...field, sparks: [spark] };
    const image = { ...size, data: new Uint8ClampedArray(size.width * size.height * 4) };
    const luminous = (time) => {
      paintBackdrop(image, alone, time);
      const px = Math.round((arc.cx + Math.cos(spark.angle) * (arc.radius - 2 - sparkPosition(spark, time).rise)) * 0.5);
      let top = null;
      for (let y = 0; y < size.height; y += 1) {
        const at = (y * size.width + px) * 4;
        if (image.data[at] + image.data[at + 1] + image.data[at + 2] > 540) { top = y; break; }
      }
      return { top, px };
    };
    const start = luminous(50);
    const end = luminous(900);
    assert.ok(start.top !== null && end.top !== null, 'искра не видна на кадрах');
    assert.ok(end.top > start.top + 10, `искра не ушла вниз: ${start.top} → ${end.top}`);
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
    assert.match(theme, /\.hero\s*\{[^}]*position: relative;[^}]*background-color: var\(--color-hero-bg\)/u);
    assert.match(theme, /\.hero__backdrop\s*\{[^}]*position: absolute;[^}]*inset: 0;[^}]*z-index: 0;[^}]*width: 100%;[^}]*height: 100%;[^}]*pointer-events: none;[^}]*image-rendering: pixelated;/u);
    assert.match(theme, /\.hero__text\s*\{[^}]*position: relative;[^}]*z-index: 1;/u);
    assert.match(theme, /\.hero__stage\s*\{[^}]*position: relative;[^}]*z-index: 1;[^}]*container-type: inline-size;/u);
    assert.doesNotMatch(theme, /--color-grid|--grid-size|linear-gradient\(/u);
  });
});
