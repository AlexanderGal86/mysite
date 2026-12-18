import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COLOR, actionsQuietZone, arcGeometry, createBackdrop, paintBackdrop } from '../js/hero-backdrop.js';
import { quietFade } from '../js/hero-backdrop-geometry.js';

const backdropSource = readFileSync(new URL('../js/hero-backdrop.js', import.meta.url), 'utf8');
const fieldSource = readFileSync(new URL('../js/hero-backdrop-field.js', import.meta.url), 'utf8');

function renderFixture(seed, time = 0) {
  const width = 500;
  const height = 300;
  const field = createBackdrop(width, height, { scale: 0.5, seed });
  const image = { width, height, data: new Uint8ClampedArray(width * height * 4) };
  paintBackdrop(image, field, time);
  return { field, image };
}

function luminance([red, green, blue]) {
  const [r, g, b] = [red, green, blue]
    .map((value) => value / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function changedPixels(before, after, width, height) {
  let changed = 0;
  for (let i = 0; i < width * height; i += 1) {
    const delta = Math.abs((before[i * 4] + before[i * 4 + 1] + before[i * 4 + 2]) - (after[i * 4] + after[i * 4 + 1] + after[i * 4 + 2]));
    if (delta > 12) changed += 1;
  }
  return changed;
}

function classifyHalo(image, arc, field) {
  const result = { red: [], blue: [], white: [], maxChannel: 0, total: 0 };
  const envelope = 0.78 * 190;
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const above = Math.hypot((x + 0.5) / 0.5 - arc.cx, (y + 0.5) / 0.5 - arc.cy) - arc.radius;
      if (above < 0 || above >= envelope) continue;
      result.total += 1;
      const at = (y * image.width + x) * 4;
      const [red, green, blue] = [image.data[at], image.data[at + 1], image.data[at + 2]];
      if (field.stars[y * image.width + x] === 0) result.maxChannel = Math.max(result.maxChannel, red, green, blue);
      const u = above / envelope;
      if (red > green + 25 && red > blue + 10) result.red.push(u);
      else if (blue > red + 20 && blue > green + 10) result.blue.push(u);
      else if (Math.min(red, green, blue) > 60 && Math.max(red, green, blue) - Math.min(red, green, blue) < 30) result.white.push(u);
    }
  }
  return result;
}

function mean(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function starMapCount(field) {
  let stars = 0;
  for (const value of field.stars) if (value > 0) stars += 1;
  return stars;
}

function redShade(image, field, arc) {
  const out = new Map();
  const envelope = 0.78 * 190;
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      if (field.stars[y * image.width + x] > 0) continue;
      const above = Math.hypot((x + 0.5) / 0.5 - arc.cx, (y + 0.5) / 0.5 - arc.cy) - arc.radius;
      if (above < 0 || above >= envelope) continue;
      const at = (y * image.width + x) * 4;
      const [red, green, blue] = [image.data[at], image.data[at + 1], image.data[at + 2]];
      if (red > green + 25 && red > blue + 10) out.set(y * image.width + x, red + green + blue);
    }
  }
  return out;
}

function renderField(width, height, options = {}, time = 0) {
  const field = createBackdrop(width, height, options);
  const image = { width, height, data: new Uint8ClampedArray(width * height * 4) };
  paintBackdrop(image, field, time);
  return { field, image };
}

function litPixel(image, x, y) {
  const at = (y * image.width + x) * 4;
  return luminance([image.data[at], image.data[at + 1], image.data[at + 2]]) > 0.05;
}

function blobSize(image, start, seen, bounds) {
  const queue = [start];
  seen.add(start.y * image.width + start.x);
  const span = { left: start.x, right: start.x, top: start.y, bottom: start.y, count: 0 };
  while (queue.length) {
    const { x, y } = queue.pop();
    span.count += 1;
    span.left = Math.min(span.left, x); span.right = Math.max(span.right, x);
    span.top = Math.min(span.top, y); span.bottom = Math.max(span.bottom, y);
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const nx = x + dx; const ny = y + dy; const key = ny * image.width + nx;
      if (nx < bounds.x0 || nx >= bounds.x1 || ny < bounds.y0 || ny >= bounds.y1 || seen.has(key) || !litPixel(image, nx, ny)) continue;
      seen.add(key); queue.push({ x: nx, y: ny });
    }
  }
  return { width: span.right - span.left + 1, height: span.bottom - span.top + 1, count: span.count };
}

function starBlobs(image, bounds) {
  const seen = new Set();
  const blobs = [];
  for (let y = bounds.y0; y < bounds.y1; y += 1) {
    for (let x = bounds.x0; x < bounds.x1; x += 1) {
      const key = y * image.width + x;
      if (!seen.has(key) && litPixel(image, x, y)) blobs.push(blobSize(image, { x, y }, seen, bounds));
    }
  }
  return blobs;
}

describe('фон героя — настройка свечения и звёзд', () => {
  test('свечение мерцает вдвое быстрее: дыхание 4 с, гало 2.5 с; кадр повторяется через 20 с', () => {
    assert.match(fieldSource, /const BREATH_PERIOD = 4000;/u);
    assert.match(fieldSource, /const GLOW_PERIOD = 2500;/u);
    assert.match(fieldSource, /const GLOW_LIFT_BASE = 0\.78;/u);
    assert.match(fieldSource, /const GLOW_LIFT_AMPLITUDE = 0\.22;/u);
    assert.match(fieldSource, /const LIFT_HEIGHT = 190;/u);
    const { field, image } = renderFixture(7);
    const frame = (time) => {
      paintBackdrop(image, field, time);
      return Buffer.from(image.data);
    };
    const start = frame(0);
    assert.ok(frame(20000).equals(start), 'дыхание и гало не повторяются через 20 с');
    assert.ok(!frame(2500).equals(start), 'за 2.5 с кадр не изменился');
    const changed = changedPixels(frame(1000), frame(1400), field.width, field.height);
    assert.ok(changed >= 500, `свечение почти не меняется за 400 мс: ${changed}`);
  });

  test('красные пиксели переливаются по яркости по плоскости и во времени', () => {
    assert.match(fieldSource, /const SHINE_PERIOD = 2000;/u);
    assert.match(fieldSource, /if \(color !== COLOR\.flagRed\) return HALO_INTENSITY;/u);
    const { field, image } = renderFixture(7, 0);
    const arc = arcGeometry(1000, 600);
    const at = (time) => {
      paintBackdrop(image, field, time);
      return redShade(image, field, arc);
    };
    const first = at(0);
    const values = [...first.values()];
    assert.ok(values.length > 1000, `красных пикселей слишком мало: ${values.length}`);
    assert.ok(new Set(values).size > 50, `нет чередования яркости: ${new Set(values).size} уровней`);
    assert.ok(Math.max(...values) - Math.min(...values) >= 40, 'разброс яркости красных пикселей слишком мал');
    const quarters = [0, 1, 2, 3].map((q) => {
      const part = [...first.entries()].filter(([key]) => Math.floor((key % field.width) / field.width * 4) === q).map(([, value]) => value);
      return part.reduce((sum, value) => sum + value, 0) / part.length;
    });
    assert.ok(Math.max(...quarters) - Math.min(...quarters) >= 4, `яркость не меняется по плоскости: ${quarters}`);
    const later = at(5000);
    let total = 0;
    let diff = 0;
    for (const [key, value] of first) {
      if (!later.has(key)) continue;
      total += 1;
      diff += Math.abs(later.get(key) - value);
    }
    assert.ok(total > 1000 && diff / total >= 5, `красный перелив не меняется во времени: ${total}, ${diff / total}`);
  });

  test('гало — перемешанные пиксели белого, синего и красного с порядком белый-синий-красный', () => {
    assert.deepEqual(COLOR.flagWhite, [235, 235, 235]);
    assert.deepEqual(COLOR.flagBlue, [60, 120, 230]);
    assert.deepEqual(COLOR.flagRed, [214, 56, 64]);
    assert.match(fieldSource, /const HALO_DENSITY = 0\.62;/u);
    assert.match(fieldSource, /const HALO_INTENSITY = 0\.84;/u);
    assert.match(fieldSource, /function pickFlagColor\(u, roll\)/u);
    const { field, image } = renderFixture(7, 0);
    const halo = classifyHalo(image, arcGeometry(1000, 600), field);
    assert.ok(halo.red.length > 500 && halo.blue.length > 500 && halo.white.length > 500, `мало пикселей полос: ${JSON.stringify({ red: halo.red.length, blue: halo.blue.length, white: halo.white.length })}`);
    assert.ok(mean(halo.red) < 1 / 3 && mean(halo.blue) >= 1 / 3 && mean(halo.blue) < 2 / 3 && mean(halo.white) > 2 / 3, 'нарушен порядок полос белый-синий-красный');
    assert.ok(mean(halo.white) > mean(halo.blue) && mean(halo.blue) > mean(halo.red));
    assert.ok(halo.blue.some((u) => u < 1 / 3) && halo.red.some((u) => u >= 1 / 3), 'красные и синие пиксели не перемешиваются');
    assert.ok(halo.white.some((u) => u < 2 / 3), 'белые пиксели не примешиваются к синим');
    const coverage = (halo.red.length + halo.blue.length + halo.white.length) / halo.total;
    assert.ok(coverage > 0.55 && coverage < 0.68, `общее покрытие гало вне диапазона: ${coverage}`);
    assert.ok(halo.maxChannel <= 254 && halo.maxChannel >= 190, `яркость полос вне диапазона: ${halo.maxChannel}`);
  });

  test('красная кайма плотная, синяя зона — разреженная дизеризация с тёмными промежутками', () => {
    const patterns = [/const DENSE_HALO_END = 0\.42;/u, /const DENSE_HALO_FADE = 0\.16;/u, /const PSEUDO_SHIFT_DX = 17;/u, /const PSEUDO_SHIFT_DY = 31;/u, /function haloDense\(u\)/u, /band\[k \+ 12\]/u, /k \+= 13/u];
    for (const pattern of patterns) assert.match(fieldSource, pattern);
    assert.doesNotMatch(fieldSource, /BLUE_MIX_RATIO|haloMixColor/u);
    const { image } = renderFixture(7, 0); const arc = arcGeometry(1000, 600);
    const count = { redTotal: 0, redColored: 0, blueTotal: 0, blueColored: 0, blueBright: 0 };
    for (let y = 0; y < image.height; y += 1) {
      for (let x = 0; x < image.width; x += 1) {
        const above = Math.hypot((x + 0.5) / 0.5 - arc.cx, (y + 0.5) / 0.5 - arc.cy) - arc.radius;
        const u = above / (0.78 * 190);
        if (above < 0 || u >= 0.66) continue;
        const at = (y * image.width + x) * 4;
        const [r, g, b] = image.data.slice(at, at + 3);
        const isRed = r > g + 25 && r > b + 10; const isBlue = b > r + 20 && b > g + 10;
        const isWhite = Math.min(r, g, b) > 60 && Math.max(r, g, b) - Math.min(r, g, b) < 30;
        const colored = isRed || isBlue || isWhite;
        if (u < 0.24) { count.redTotal += 1; if (colored) count.redColored += 1; } else if (u >= 0.46) { count.blueTotal += 1; if (colored) count.blueColored += 1; if (isBlue) count.blueBright += 1; }
      }
    }
    assert.ok(count.redTotal > 3000, `мало пикселей красной зоны: ${count.redTotal}`);
    assert.equal(count.redColored, count.redTotal, `в красной зоне остались пустоты: ${count.redTotal - count.redColored}`);
    const blueCoverage = count.blueColored / count.blueTotal;
    assert.ok(blueCoverage > 0.38 && blueCoverage < 0.65, `синяя зона не разреженная: ${blueCoverage}`);
    assert.ok(count.blueBright > 400, `ярких синих пикселей мало: ${count.blueBright}`);
  });

  test('звёзды ещё вдвое реже: делитель 6, плотность неба вдвое ниже прежней', () => {
    assert.match(fieldSource, /const STAR_DENSITY_DIVISOR = 6;/u);
    const { field } = renderFixture(7, 0);
    const stars = starMapCount(field);
    assert.ok(stars >= 1400 && stars <= 2200, `звёзд на небе вне диапазона: ${stars}`);
  });

  test('звёзды лежат на заднем плане: есть под гало, но закрашенное гало их полностью замещает', () => {
    assert.match(fieldSource, /if \(above < 0\) return;/u);
    assert.match(fieldSource, /skyTone\(0\);/u);
    const { field } = renderFixture(7, 0);
    let starsInHalo = 0;
    let maxSky = 0;
    for (let k = 0; k < field.band.length; k += 13) {
      const pixel = field.band[k] / 4;
      if (field.stars[pixel] === 0) continue;
      starsInHalo += 1;
      maxSky = Math.max(maxSky, field.band[k + 2], field.band[k + 3], field.band[k + 4]);
    }
    assert.ok(starsInHalo > 800, `под гало мало звёзд: ${starsInHalo}`);
    assert.ok(maxSky < 40, `в базе гало остался свет звезды: ${maxSky}`);
  });

  test('звёзды — одиночные пиксели 1×1 при scale 1: детерминированные', () => {
    assert.match(fieldSource, /const STAR_DIAMETER = 1;/u);
    assert.match(fieldSource, /function starSize\(scale\)/u);
    assert.match(fieldSource, /shadePixel\(px, py, field, field\.stars\[i\] \/ 255/u);
    const { field, image } = renderField(400, 400, { scale: 1, seed: 7 });
    const blobs = starBlobs(image, { x0: 0, y0: 0, x1: 390, y1: 60 });
    assert.ok(blobs.length >= 200 && blobs.length <= 360, `звёзд в полосе неба слишком мало или много: ${blobs.length}`);
    assert.ok(blobs.every((blob) => blob.width === 1 && blob.height === 1 && blob.width * blob.height === 1 && blob.count === 1), `звёзды не одиночные пиксели 1×1: ${JSON.stringify(blobs.find((b) => b.width !== 1 || b.height !== 1 || b.count !== 1))}`);
    const repeat = renderField(400, 400, { scale: 1, seed: 7 });
    const other = renderField(400, 400, { scale: 1, seed: 8 });
    assert.deepEqual([...field.stars], [...repeat.field.stars], 'звёзды не детерминированы по seed');
    assert.notDeepEqual([...field.stars], [...other.field.stars], 'другой seed не меняет звёзды');
  });

  test('спрайты звёзд масштабируются: 2×2 при scale 2 (~1 CSS px)', () => {
    const { image } = renderField(800, 800, { scale: 2, seed: 7 });
    const blobs = starBlobs(image, { x0: 0, y0: 0, x1: 784, y1: 119 });
    assert.ok(blobs.length >= 200 && blobs.length <= 360, `звёзд при scale 2 слишком мало или много: ${blobs.length}`);
    assert.ok(blobs.every((blob) => blob.width === 2 && blob.height === 2 && blob.width * blob.height === 4 && blob.count === 4), `звёзды не спрайты 2×2 при scale 2: ${JSON.stringify(blobs.find((b) => b.width !== 2 || b.height !== 2 || b.count !== 4))}`);
  });

  test('тихая зона кнопок CTA: объединение видимых кнопок с затуханием 16 px, а не вся колонка', () => {
    const origin = { left: 0, top: 0 };
    const first = { left: 120, top: 626, right: 330, bottom: 670, width: 210, height: 44 };
    const second = { left: 342, top: 626, right: 553, bottom: 670, width: 211, height: 44 };
    assert.deepEqual(actionsQuietZone([first, second], origin), { left: 120, top: 626, right: 553, bottom: 670, fade: 16 });
    const wrapped = actionsQuietZone([first, second, { ...first, top: 682, bottom: 726 }], origin);
    assert.deepEqual(wrapped, { left: 120, top: 626, right: 553, bottom: 726, fade: 16 });
    const shifted = actionsQuietZone([first, { ...second, right: 700, width: 0 }, { ...first, left: 0, width: 0 }], { left: 100, top: 10 });
    assert.deepEqual(shifted, { left: 20, top: 616, right: 230, bottom: 660, fade: 16 });
    assert.equal(actionsQuietZone([{ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }], origin), null);
    assert.match(backdropSource, /querySelectorAll\('\.hero__actions \.button'\)/u);
    assert.doesNotMatch(backdropSource, /zonesFor\('\.hero__title, \.hero__subtitle, \.hero__actions'/u);
  });

  test('quietFade: без fade зона гаснет на 48 px, с fade — на заданном расстоянии', () => {
    const zone = { left: 100, top: 100, right: 300, bottom: 140 };
    assert.equal(quietFade(308, 100, [zone]), 8 / 48);
    assert.equal(quietFade(308, 100, [{ ...zone, fade: 16 }]), 0.5);
    assert.equal(quietFade(500, 100, [zone]), 1);
    assert.equal(quietFade(150, 120, [zone]), 0);
  });

  test('спрайты звёзд не появляются под тихими зонами и плашками, вне масок звёзды есть', () => {
    const quiet = [{ left: 20, top: 20, right: 180, bottom: 140 }];
    const plates = [{ left: 180, top: 20, right: 380, bottom: 140 }];
    const { field, image } = renderField(400, 400, { scale: 1, seed: 7, quiet, plates });
    let maskedMax = 0;
    let maskedStarMap = 0;
    for (let y = 20; y < 60; y += 1) {
      for (let x = 20; x < 380; x += 1) {
        maskedMax = Math.max(maskedMax, luminance([image.data[(y * 400 + x) * 4], image.data[(y * 400 + x) * 4 + 1], image.data[(y * 400 + x) * 4 + 2]]));
      }
    }
    for (let y = 20; y < 140; y += 1) for (let x = 20; x < 380; x += 1) maskedStarMap += field.stars[y * 400 + x];
    assert.ok(maskedMax < 0.012, `под тихой зоной или плашкой есть звёзды: ${maskedMax}`);
    assert.equal(maskedStarMap, 0, 'карта звёзд не очищена под тихими зонами и плашками');
    const starsOutside = [...field.stars.slice(0, 20 * 400)].filter((value) => value > 0).length;
    assert.ok(starsOutside > 60, `вне масок звёзд слишком мало: ${starsOutside}`);
  });
});
