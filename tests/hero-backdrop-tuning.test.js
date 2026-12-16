import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COLOR, arcGeometry, createBackdrop, paintBackdrop } from '../js/hero-backdrop.js';

const fieldSource = readFileSync(new URL('../js/hero-backdrop-field.js', import.meta.url), 'utf8');
const geometrySource = readFileSync(new URL('../js/hero-backdrop-geometry.js', import.meta.url), 'utf8');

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

function haloMaxBlue(image, arc) {
  let maxBlue = 0;
  let samples = 0;
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const above = Math.hypot((x + 0.5) / 0.5 - arc.cx, (y + 0.5) / 0.5 - arc.cy) - arc.radius;
      if (above < 0 || above > 150) continue;
      const at = (y * image.width + x) * 4;
      const red = image.data[at];
      const green = image.data[at + 1];
      if (red < 100 || red > 180 || green < 110 || green > 200) continue;
      samples += 1;
      maxBlue = Math.max(maxBlue, image.data[at + 2]);
    }
  }
  return { maxBlue, samples };
}

function clearSkyStars(image) {
  let stars = 0;
  for (let y = 0; y < 200; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const at = (y * image.width + x) * 4;
      if (luminance([image.data[at], image.data[at + 1], image.data[at + 2]]) > 0.05) stars += 1;
    }
  }
  return stars;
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
      return Uint8Array.from(image.data);
    };
    const start = frame(0);
    assert.deepEqual([...frame(20000)], [...start], 'дыхание и гало не повторяются через 20 с');
    assert.notDeepEqual([...frame(2500)], [...start], 'за 2.5 с кадр не изменился');
    const changed = changedPixels(frame(1000), frame(1400), field.width, field.height);
    assert.ok(changed >= 500, `свечение почти не меняется за 400 мс: ${changed}`);
  });

  test('гало ярче и без клиппинга: синий канал в полосе свечения 240–254', () => {
    assert.deepEqual(COLOR.halo, [148, 168, 235]);
    assert.match(geometrySource, /halo: 1 \};/u);
    const { image } = renderFixture(7, 625);
    const { maxBlue, samples } = haloMaxBlue(image, arcGeometry(1000, 600));
    assert.ok(samples > 1000, `мало пикселей гало: ${samples}`);
    assert.ok(maxBlue >= 240 && maxBlue <= 254, `яркость гало вне диапазона без клиппинга: ${maxBlue}`);
  });

  test('звёзды втрое реже: плотность в skyTone разделена на 3, звёзды в чистом небе остаются', () => {
    assert.match(fieldSource, /const STAR_DENSITY_DIVISOR = 3;/u);
    const { image } = renderFixture(7, 0);
    const stars = clearSkyStars(image);
    assert.ok(stars >= 1800 && stars <= 2800, `звёзд в чистом небе не втрое меньше: ${stars}`);
  });
});
