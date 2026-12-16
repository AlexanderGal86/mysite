import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  COLOR,
  MAX_PIXELS,
  arcGeometry,
  backdropSize,
  createBackdrop,
  ditherCell,
  paintBackdrop,
  shouldAnimate,
  sparkPosition,
} from '../js/hero-backdrop.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const theme = readFileSync(new URL('../css/theme.css', import.meta.url), 'utf8');
const source = readFileSync(new URL('../js/hero-backdrop.js', import.meta.url), 'utf8');

// Относительная яркость sRGB по WCAG.
function luminance([red, green, blue]) {
  const [r, g, b] = [red, green, blue]
    .map((value) => value / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function pixelAt(image, x, y) {
  const at = (y * image.width + x) * 4;
  return [...image.data.slice(at, at + 4)];
}

function pixelSum(image, x, y) {
  const [red, green, blue] = pixelAt(image, x, y);
  return red + green + blue;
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

// Plum-акцент тёплый (красный канал заметно выше синего); голубое гало и серое небо этому не отвечают.
function isPlumPixel([red, , blue]) {
  return red - blue > 12 && red > 40;
}

function countPlumPixels(image) {
  let count = 0;
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      if (isPlumPixel(pixelAt(image, x, y))) count += 1;
    }
  }
  return count;
}

function countFullPlumCells(image) {
  let cells = 0;
  for (let y = 0; y < image.height; y += 2) {
    for (let x = 0; x < image.width; x += 2) {
      let full = true;
      for (let dy = 0; dy < 2; dy += 1) {
        for (let dx = 0; dx < 2; dx += 1) {
          if (!isPlumPixel(pixelAt(image, x + dx, y + dy))) full = false;
        }
      }
      if (full) cells += 1;
    }
  }
  return cells;
}

function plumCells(image) {
  const cells = new Set();
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      if (isPlumPixel(pixelAt(image, x, y))) cells.add(`${x >> 1},${y >> 1}`);
    }
  }
  return cells;
}

// Точка на видимой части лимба в CSS-координатах по доле дуги.
function limbPoint(arc, fraction) {
  const angle = arc.angleStart + (arc.angleEnd - arc.angleStart) * fraction;
  return [arc.cx + Math.cos(angle) * arc.radius, arc.cy + Math.sin(angle) * arc.radius];
}

function renderFixture(seed, options = {}, time = 0) {
  const size = { width: 500, height: 300 };
  const field = createBackdrop(size.width, size.height, { scale: 0.5, seed, ...options });
  const image = { width: size.width, height: size.height, data: new Uint8ClampedArray(size.width * size.height * 4) };
  paintBackdrop(image, field, time);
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

  test('arcGeometry: диагональный лимб планеты у правого края пересекает правый и нижний края', () => {
    const layouts = [
      { width: 1440, height: 736 },
      { width: 1024, height: 736 },
      { width: 768, height: 1110 },
      { width: 360, height: 1226 },
    ];
    for (const { width, height } of layouts) {
      const arc = arcGeometry(width, height);
      const label = `${width}×${height}`;
      assert.ok(arc.cx > width, `${label}: центр ${arc.cx} не справа от края`);
      assert.ok(arc.cy > arc.rightY, `${label}: центр ${arc.cy} не ниже правого конца лимба`);
      assert.ok(arc.bottomX > width * 0.6 && arc.bottomX < width, `${label}: нижний конец ${arc.bottomX}`);
      assert.ok(arc.rightY > 0 && arc.rightY < height * 0.7, `${label}: правый конец ${arc.rightY}`);
      assert.ok(arc.rightY < height && arc.bottomX < width, `${label}: лимб должен быть диагональным`);
      // Концы лимба лежат на окружности и на правом/нижнем краях холста.
      assert.ok(Math.abs(Math.hypot(width - arc.cx, arc.rightY - arc.cy) - arc.radius) < 1e-6, `${label}: правый конец не на окружности`);
      assert.ok(Math.abs(Math.hypot(arc.bottomX - arc.cx, height - arc.cy) - arc.radius) < 1e-6, `${label}: нижний конец не на окружности`);
      // Видимая дуга между концами не выходит за холст и короче полуокружности.
      assert.ok(arc.angleEnd > arc.angleStart && arc.angleEnd - arc.angleStart < Math.PI, `${label}: угол дуги`);
      for (let step = 0; step <= 10; step += 1) {
        const [x, y] = limbPoint(arc, step / 10);
        assert.ok(x >= -1 && x <= width + 1 && y >= -1 && y <= height + 1, `${label}: точка лимба (${x.toFixed(1)}, ${y.toFixed(1)}) вне холста`);
      }
      // Тело планеты — справа внизу, небо — слева вверху.
      assert.ok(Math.hypot(width - arc.cx, height - arc.cy) < arc.radius, `${label}: правый нижний угол не внутри планеты`);
      assert.ok(Math.hypot(0 - arc.cx, 0 - arc.cy) > arc.radius, `${label}: левый верхний угол не в небе`);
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

  test('яркость: свечение у лимба заметно ярче дальнего угла, небо около базового цвета', () => {
    const { image } = renderFixture(7);
    const arc = arcGeometry(1000, 600);
    // Середина видимого лимба плюс 6 CSS px внутрь планеты.
    const [limbX, limbY] = limbPoint(arc, 0.5);
    const distance = Math.hypot(arc.cx - limbX, arc.cy - limbY);
    const glowX = Math.round((limbX + ((arc.cx - limbX) / distance) * 6) * 0.5);
    const glowY = Math.round((limbY + ((arc.cy - limbY) / distance) * 6) * 0.5);
    const glow = blockLuminance(image, glowX - 5, glowY - 3, glowX + 5, glowY + 3);
    const sky = blockLuminance(image, 20, 4, 46, 30);
    assert.ok(glow > 0.25, `свечение у лимба слишком тусклое: ${glow.toFixed(3)}`);
    assert.ok(glow > 20 * sky, `контраст свечения к небу: ${glow.toFixed(3)} против ${sky.toFixed(4)}`);
    assert.ok(sky < 0.02, `небо не тёмное: ${sky.toFixed(4)}`);
  });

  test('тихие зоны: под текстом и плашками нет звёзд и plum, вне зон звёзды и plum остаются', () => {
    const quiet = [{ left: 20, top: 20, right: 420, bottom: 120 }];
    const plates = [
      { left: 520, top: 20, right: 800, bottom: 80 },
      { left: 740, top: 160, right: 1000, bottom: 430 },
    ];
    const clear = renderFixture(7, { quiet });
    let underText = 0;
    let plumUnderText = 0;
    let starsAround = 0;
    for (let y = 0; y < 150; y += 1) {
      for (let x = 0; x < 250; x += 1) {
        const pixel = pixelAt(clear.image, x, y);
        const lum = luminance(pixel);
        if (x >= 10 && x < 210 && y >= 10 && y < 60) {
          underText = Math.max(underText, lum);
          if (isPlumPixel(pixel)) plumUnderText += 1;
        } else if (y >= 90 && lum > 0.05) {
          starsAround += 1;
        }
      }
    }
    assert.ok(underText < 0.012, `под тихой зоной есть звёзды: ${underText}`);
    assert.equal(plumUnderText, 0, 'под текстом есть plum-акцент');
    assert.ok(starsAround > 20, `вне тихой зоны звёзд слишком мало: ${starsAround}`);
    assert.ok(countPlumPixels(clear.image) > 20, 'вне тихих зон нет plum-акцента');

    const plated = renderFixture(7, { quiet, plates });
    let plateLuminance = 0;
    let platePlum = 0;
    for (let y = 10; y < 40; y += 1) {
      for (let x = 260; x < 400; x += 1) {
        const pixel = pixelAt(plated.image, x, y);
        plateLuminance = Math.max(plateLuminance, luminance(pixel));
        if (isPlumPixel(pixel)) platePlum += 1;
      }
    }
    let haloPlatePlum = 0;
    for (let y = 80; y < 215; y += 1) {
      for (let x = 370; x < 500; x += 1) {
        if (isPlumPixel(pixelAt(plated.image, x, y))) haloPlatePlum += 1;
      }
    }
    assert.ok(plateLuminance < 0.012, `под плашкой остались звёзды: ${plateLuminance}`);
    assert.equal(platePlum, 0, 'под плашкой в небе есть plum');
    assert.equal(haloPlatePlum, 0, 'под плашкой в гало есть plum');
    assert.ok(countPlumPixels(plated.image) > 0, 'вне плашек plum исчез полностью');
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
});

describe('фон героя — 2×2-дизеризация и plum-акцент', () => {
  test('COLOR.plum и ditherCell: ячейка 2×2 общая, результат детерминирован по seed', () => {
    assert.deepEqual(COLOR.plum, [96, 11, 47]);
    const cell = ditherCell(20, 30, 7);
    assert.deepEqual(ditherCell(20, 30, 7), cell);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      assert.deepEqual(ditherCell(20 + dx, 30 + dy, 7), cell, 'пиксели одной 2×2-ячейки должны делить маску');
    }
    let differs = false;
    for (let i = 0; i < 32; i += 1) {
      const a = ditherCell(i * 2, i, 7);
      const b = ditherCell(i * 2, i, 8);
      if (a.threshold !== b.threshold || a.plum !== b.plum) differs = true;
    }
    assert.ok(differs, 'маска дизеризации не зависит от seed');
  });

  test('plum-пиксели в гало: 2×2-блоки, детерминизм по seed', () => {
    const first = renderFixture(7);
    const second = renderFixture(7);
    const other = renderFixture(8);
    assert.deepEqual([...first.image.data], [...second.image.data]);
    assert.notDeepEqual([...first.image.data], [...other.image.data]);
    assert.ok(countPlumPixels(first.image) > 50, `plum-пикселей слишком мало: ${countPlumPixels(first.image)}`);
    assert.ok(countFullPlumCells(first.image) > 5, `нет целых 2×2 plum-ячеек: ${countFullPlumCells(first.image)}`);
  });

  test('маска дизеризации переживает paintRays и повторяется на тех же кадрах', () => {
    const { field, image } = renderFixture(7);
    paintBackdrop(image, field, 1250);
    const first = plumCells(image);
    paintBackdrop(image, field, 3750);
    const second = plumCells(image);
    paintBackdrop(image, field, 1250);
    const repeat = plumCells(image);
    assert.ok(first.size > 10 && second.size > 10, `plum-ячеек мало: ${first.size}, ${second.size}`);
    assert.deepEqual([...repeat].sort(), [...first].sort());
    assert.ok([...first].some((cell) => second.has(cell)), 'маска дизеризации не сохраняется при смене огибающей в paintRays');
  });
});

describe('фон героя — искры: распределение, блуждание и затухание', () => {
  test('распределение: искры рождаются на видимом лимбе у правого края и обходят тихие зоны', () => {
    const field = createBackdrop(500, 300, { scale: 0.5, seed: 7 });
    const { arc } = field;
    assert.ok(field.sparks.length > 0, 'нет искр');
    for (const spark of field.sparks) {
      assert.ok(spark.angle >= arc.angleStart - 1e-9 && spark.angle <= arc.angleEnd + 1e-9, `угол искры ${spark.angle} вне видимого лимба`);
      const x = arc.cx + Math.cos(spark.angle) * arc.radius;
      const y = arc.cy + Math.sin(spark.angle) * arc.radius;
      assert.ok(x >= 0 && x <= 1000 && y >= 0 && y <= 600, `искра родилась вне холста: ${x.toFixed(1)}, ${y.toFixed(1)}`);
      assert.ok(spark.wanderAmplitude >= 8, 'у искры нет бокового блуждания');
    }
    const blocked = createBackdrop(500, 300, { scale: 0.5, seed: 7, quiet: [{ left: 0, top: 0, right: 1000, bottom: 600 }] });
    assert.equal(blocked.sparks.length, 0, 'искры рождаются в тихой зоне');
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

  test('направление искр: точка уходит от лимба внутрь планеты', () => {
    const size = { width: 400, height: 300 };
    const field = createBackdrop(size.width, size.height, { scale: 0.5, seed: 7 });
    const { arc } = field;
    const angle = (arc.angleStart + arc.angleEnd) / 2;
    const spark = {
      angle,
      x: arc.cx + Math.cos(angle) * arc.radius,
      y: arc.cy + Math.sin(angle) * arc.radius,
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
    const positionAt = (time) => {
      const { rise, lateral } = sparkPosition(spark, time);
      const radius = arc.radius - 2 - rise - spark.lift;
      const px = arc.cx + Math.cos(angle) * radius - Math.sin(angle) * lateral;
      const py = arc.cy + Math.sin(angle) * radius + Math.cos(angle) * lateral;
      return { x: Math.round(px * 0.5), y: Math.round(py * 0.5), alpha: sparkPosition(spark, time).alpha };
    };
    const start = positionAt(300);
    const end = positionAt(1200);
    assert.ok(start.alpha > 0.5 && end.alpha > 0.08, 'искра не видна на выбранных кадрах');
    const image = { width: size.width, height: size.height, data: new Uint8ClampedArray(size.width * size.height * 4) };
    const base = { width: size.width, height: size.height, data: new Uint8ClampedArray(size.width * size.height * 4) };
    paintBackdrop(image, alone, 300);
    paintBackdrop(base, empty, 300);
    assert.ok(pixelSum(image, start.x, start.y) - pixelSum(base, start.x, start.y) > 60, 'искра не видна в начале цикла');
    paintBackdrop(image, alone, 1200);
    paintBackdrop(base, empty, 1200);
    assert.ok(pixelSum(image, end.x, end.y) - pixelSum(base, end.x, end.y) > 60, 'искра не видна в середине цикла');
    assert.ok(end.y > start.y + 4 && end.x > start.x + 5, `искра не сместилась внутрь планеты: (${start.x}, ${start.y}) → (${end.x}, ${end.y})`);
    assert.ok(
      Math.hypot(end.x * 2 - arc.cx, end.y * 2 - arc.cy) < Math.hypot(start.x * 2 - arc.cx, start.y * 2 - arc.cy),
      'искра не приблизилась к центру планеты',
    );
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

  test('уменьшенное движение: статичный кадр без цикла rAF; лимиты кадров и пикселей сохранены', () => {
    assert.match(source, /const FRAME_INTERVAL = 1000 \/ 30;/u);
    assert.match(source, /const MAX_PIXELS = 4_400_000;/u);
    assert.match(source, /if \(shouldAnimate\(motion\.matches\)\) handle = window\.requestAnimationFrame\(tick\);/u);
    assert.match(source, /window\.cancelAnimationFrame\(handle\);/u);
    assert.match(source, /render\(\);\s+syncMotion\(\);/u);
  });
});
