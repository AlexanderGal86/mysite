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

describe('фон героя — двойная вращающаяся сетка широты и долготы планеты', () => {
  test('параметры: тонкие двойные линии в той же ширине и вращение по долготе', () => {
    assert.deepEqual(COLOR.grid, [244, 247, 252]);
    assert.match(planetSource, /const LAT_STEP = 4\.5 \* DEG;/u);
    assert.match(planetSource, /const LON_STEP = 5 \* DEG;/u);
    assert.match(planetSource, /const LINE_WIDTH = 2;/u);
    assert.match(planetSource, /const LINE_GAP = 1\.5;/u);
    assert.match(planetSource, /const LINE_ALPHA = 0\.68;/u);
    assert.match(planetSource, /const SPIN_PERIOD = 360000;/u);
    assert.match(planetSource, /const STEPS_PER_TURN = \(Math\.PI \* 2\) \/ LON_STEP;/u);
    assert.match(planetSource, /const LAT_STEP_MS = 5000;/u);
    assert.match(planetSource, /Math\.asin\(/u);
    assert.match(planetSource, /Math\.atan2\(/u);
    assert.match(planetSource, /arc\.radius/u);
    assert.match(fieldSource, /field\.planet = createPlanetGrid\(field\);/u);
    assert.match(fieldSource, /paintPlanetGrid\(image, field\.planet, time\);/u);
  });

  test('каждая линия — пара тонких полос с промежутком, а не одна широкая', () => {
    const arc = arcGeometry(1440, 621);
    let pairs = 0;
    const lobeWidths = [];
    for (const y of [560, 590, 610]) {
      const runs = [];
      let run = null;
      for (let x = 0; x < 1440; x += 0.5) {
        const alpha = planetGridAlpha(x + 0.25, y + 0.5, arc, 1, 0);
        if (alpha > 0.3) {
          if (!run) {
            run = { start: x, end: x };
            runs.push(run);
          } else run.end = x;
        } else run = null;
      }
      for (let i = 0; i + 1 < runs.length; i += 1) {
        const gap = runs[i + 1].start - runs[i].end;
        const span = runs[i + 1].end - runs[i].start;
        if (gap >= 0.4 && gap <= 3 && span <= 8) {
          pairs += 1;
          lobeWidths.push(runs[i].end - runs[i].start, runs[i + 1].end - runs[i + 1].start);
        }
      }
    }
    assert.ok(pairs >= 10, `двойных линий слишком мало: ${pairs}`);
    const average = lobeWidths.reduce((sum, width) => sum + width, 0) / lobeWidths.length;
    assert.ok(average < 4, `полосы в паре недостаточно тонкие: ${average}`);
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
    assert.ok(peak > 0.65 && peak <= 0.7, `альфа линий вне полупрозрачного диапазона: ${peak}`);
    const ratio = covered / inside;
    assert.ok(ratio > 0.1 && ratio < 0.25, `покрытие сеткой вне диапазона: ${ratio}`);
  });

  test('широты ползут от горизонта вниз, к зрителю и центру планеты', () => {
    const arc = arcGeometry(1440, 621);
    const pairCenter = (time) => {
      const runs = [];
      let run = null;
      for (let y = 515; y < 550; y += 0.5) {
        const alpha = planetGridAlpha(800.5, y + 0.25, arc, 1, time);
        if (alpha > 0.15) {
          if (!run) {
            run = { start: y, end: y };
            runs.push(run);
          } else run.end = y;
        } else run = null;
      }
      const pair = runs.find((first, i) => runs[i + 1] && runs[i + 1].start - first.end <= 3 && runs[i + 1].end - first.start <= 10);
      return (pair.start + pair.end) / 2;
    };
    const start = pairCenter(0);
    const later = pairCenter(1000);
    assert.ok(later > start + 3, `широтная полоса не сместилась вглубь: ${start} → ${later}`);
  });

  test('сетка ползёт по долготе и широте, повторяя рисунок через 5 и 20 секунд', () => {
    const arc = arcGeometry(1440, 621);
    let moved = 0;
    let periodic = 0;
    let sampled = 0;
    for (let y = 500; y < 621; y += 4) {
      for (let x = 0; x < 1440; x += 4) {
        if (Math.hypot(x + 0.5 - arc.cx, y + 0.5 - arc.cy) >= arc.radius) continue;
        sampled += 1;
        const start = planetGridAlpha(x + 0.5, y + 0.5, arc, 1, 0);
        if (Math.abs(start - planetGridAlpha(x + 0.5, y + 0.5, arc, 1, 2500)) > 0.1) moved += 1;
        if (start !== planetGridAlpha(x + 0.5, y + 0.5, arc, 1, 5000)) periodic += 1;
        if (start !== planetGridAlpha(x + 0.5, y + 0.5, arc, 1, 20000)) periodic += 1;
      }
    }
    assert.ok(moved > 300, `сетка почти не движется за 2.5 с: ${moved} из ${sampled}`);
    assert.equal(periodic, 0, 'рисунок сетки не повторяется через 5 и 20 секунд');
  });

  test('узкая дуга получает двойную сетку без выхода за пределы диска', () => {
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
        const alpha = planetGridAlpha(px, py, field.arc, 1, 0);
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
