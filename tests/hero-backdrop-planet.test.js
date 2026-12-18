import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COLOR, arcGeometry, createBackdrop, paintBackdrop } from '../js/hero-backdrop.js';
import { planetGridAlpha } from '../js/hero-backdrop-planet.js';

const fieldSource = readFileSync(new URL('../js/hero-backdrop-field.js', import.meta.url), 'utf8');
const planetSource = readFileSync(new URL('../js/hero-backdrop-planet.js', import.meta.url), 'utf8');

function sumAt(image, x, y) {
  const at = (y * image.width + x) * 4;
  return image.data[at] + image.data[at + 1] + image.data[at + 2];
}

describe('фон героя — сетка широты и долготы планеты', () => {
  test('параметры: широкая белая полупрозрачная сетка из сферических широты и долготы', () => {
    assert.deepEqual(COLOR.grid, [244, 247, 252]);
    assert.match(planetSource, /const LAT_STEP = 4\.5 \* DEG;/u);
    assert.match(planetSource, /const LON_STEP = 5 \* DEG;/u);
    assert.match(planetSource, /const LINE_WIDTH = 5\.5;/u);
    assert.match(planetSource, /const LINE_ALPHA = 0\.62;/u);
    assert.match(planetSource, /Math\.asin\(/u);
    assert.match(planetSource, /Math\.atan2\(/u);
    assert.match(planetSource, /arc\.radius/u);
    assert.match(fieldSource, /paintPlanetGrid\(px, py, field\.arc, calm\);/u);
    assert.match(fieldSource, /planetGridAlpha\(px, py, arc, calm\)/u);
  });

  test('сетка есть только на диске планеты, гаснет в тихих зонах и полупрозрачна', () => {
    const arc = arcGeometry(1440, 621);
    assert.equal(planetGridAlpha(720, 200, arc), 0, 'сетка рисуется над планетой');
    assert.equal(planetGridAlpha(800, 610, arc, 0), 0, 'сетка не гаснет вместе с тихой зоной');
    let peak = 0;
    let covered = 0;
    let inside = 0;
    for (let y = 0; y < 621; y += 2) {
      for (let x = 0; x < 1440; x += 2) {
        if (Math.hypot(x + 0.5 - arc.cx, y + 0.5 - arc.cy) >= arc.radius) continue;
        inside += 1;
        const alpha = planetGridAlpha(x + 0.5, y + 0.5, arc);
        peak = Math.max(peak, alpha);
        if (alpha > 0.15) covered += 1;
      }
    }
    assert.ok(peak > 0.6 && peak <= 0.65, `альфа линий вне полупрозрачного диапазона: ${peak}`);
    const ratio = covered / inside;
    assert.ok(ratio > 0.12 && ratio < 0.32, `покрытие сеткой вне диапазона: ${ratio}`);
    assert.equal(planetGridAlpha(100, 580, arc), planetGridAlpha(100, 580, arc));
  });

  test('узкая дуга получает изогнутую сетку без выхода за пределы диска', () => {
    const arc = arcGeometry(390, 844);
    assert.equal(arc.mirrored, false);
    let covered = 0;
    for (let y = 0; y < 844; y += 3) {
      for (let x = 0; x < 390; x += 3) {
        if (Math.hypot(x + 0.5 - arc.cx, y + 0.5 - arc.cy) >= arc.radius) continue;
        if (planetGridAlpha(x + 0.5, y + 0.5, arc) > 0.15) covered += 1;
      }
    }
    assert.ok(covered > 1200, `на узкой дуге сетки слишком мало: ${covered}`);
  });

  test('на пикселях планеты линии светлее фона, но не залиты белым цветом наглухо', () => {
    const width = 500;
    const height = 300;
    const scale = 0.5;
    const field = createBackdrop(width, height, { scale, seed: 7 });
    const image = { width, height, data: new Uint8ClampedArray(width * height * 4) };
    paintBackdrop(image, field, 0);
    let lineSum = 0;
    let lineCount = 0;
    let plainSum = 0;
    let plainCount = 0;
    let opaqueWhite = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const px = (x + 0.5) / scale;
        const py = (y + 0.5) / scale;
        if (Math.hypot(px - field.arc.cx, py - field.arc.cy) >= field.arc.radius) continue;
        const alpha = planetGridAlpha(px, py, field.arc);
        const sum = sumAt(image, x, y);
        if (alpha > 0.5) {
          lineSum += sum;
          lineCount += 1;
          const at = (y * width + x) * 4;
          if (image.data[at] === COLOR.grid[0] && image.data[at + 1] === COLOR.grid[1] && image.data[at + 2] === COLOR.grid[2]) opaqueWhite += 1;
        } else if (alpha < 0.02) {
          plainSum += sum;
          plainCount += 1;
        }
      }
    }
    assert.ok(lineCount > 1000 && plainCount > 1000, `мало пикселей для сравнения: ${lineCount}/${plainCount}`);
    assert.ok(lineSum / lineCount > (plainSum / plainCount) * 1.3, 'линии сетки не выделяются на фоне планеты');
    assert.equal(opaqueWhite, 0, 'линии сетки должны быть полупрозрачными, а не сплошным цветом');
  });
});
