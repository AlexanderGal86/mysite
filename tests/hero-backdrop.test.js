import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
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
      if ([[0, 0], [1, 0], [0, 1], [1, 1]].every(([dx, dy]) => isPlumPixel(pixelAt(image, x + dx, y + dy)))) cells += 1;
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

// Высота видимой (верхней) дуги круга в колонке x.
function rimHeight(arc, x) {
  return arc.cy - Math.sqrt(Math.max(0, arc.radius ** 2 - (x - arc.cx) ** 2));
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

  test('arcGeometry: дуга у нижнего края — широкая от 94 % слева до 64 px справа, узкая от 140 до 72 px', () => {
    const layouts = [
      { width: 1440, height: 736, start: [0, 736 * 0.94], end: [1440, 672], mirrored: true },
      { width: 1024, height: 736, start: [0, 736 * 0.94], end: [1024, 672], mirrored: true },
      { width: 1024, height: 2000, start: [0, 2000 * 0.94], end: [1024, 1936], mirrored: false },
      { width: 768, height: 1110, start: [0, 1110 - 140], end: [768, 1110 - 72], mirrored: false },
      { width: 390, height: 844, start: [0, 844 - 140], end: [390, 844 - 72], mirrored: false },
      { width: 360, height: 1226, start: [0, 1226 - 140], end: [360, 1226 - 72], mirrored: false },
    ];
    for (const { width, height, start, end, mirrored } of layouts) {
      const arc = arcGeometry(width, height);
      const label = `${width}×${height}`;
      assert.equal(arc.endX, end[0], `${label}: endX`);
      assert.equal(arc.mirrored, mirrored, `${label}: mirrored`);
      assert.ok(arc.cy > height, `${label}: центр ${arc.cy} не ниже нижнего края`);
      assert.ok(Math.abs(rimHeight(arc, start[0]) - start[1]) <= 1, `${label}: начало дуги ${rimHeight(arc, start[0])}`);
      assert.ok(Math.abs(rimHeight(arc, end[0]) - end[1]) <= 1, `${label}: конец дуги ${rimHeight(arc, end[0])}`);
      const chord = Math.hypot(end[0] - start[0], end[1] - start[1]);
      assert.ok(Math.abs(arc.radius - chord / (8 * 0.05)) < 1e-6, `${label}: радиус ${arc.radius} при хорде ${chord}`);
      for (let step = 0; step <= 10; step += 1) {
        const y = rimHeight(arc, (width * step) / 10);
        assert.ok(y >= 0 && y <= height, `${label}: дуга на шаге ${step} вне холста: ${y.toFixed(1)}`);
      }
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

  test('яркость: свечение у дуги заметно ярче дальнего угла, небо около базового цвета', () => {
    const { image } = renderFixture(7);
    const arc = arcGeometry(1000, 600);
    // CSS-точка x=150: кайма на высоте rim, свечение на 6 CSS px ниже неё (canvas — половина CSS-координат).
    const rim = rimHeight(arc, 150);
    const glow = blockLuminance(image, 70, Math.round((rim + 6) * 0.5), 80, Math.round((rim + 6) * 0.5) + 6);
    const sky = blockLuminance(image, 20, 4, 46, 30);
    assert.ok(glow > 0.25, `свечение у дуги слишком тусклое: ${glow.toFixed(3)}`);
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
    assert.equal(field.arc.mirrored, true);
    assert.ok(field.phase[0] > field.phase[field.width - 1], 'на зеркальной дуге волна не развёрнута');
    const narrow = createBackdrop(250, 300, { scale: 0.5, seed: 7 });
    assert.equal(narrow.arc.mirrored, false);
    assert.ok(narrow.phase[0] < narrow.phase[narrow.width - 1], 'на узкой дуге волна идёт не слева направо');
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
