import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const theme = readFileSync(new URL('../css/theme.css', import.meta.url), 'utf8');
const styles = readdirSync(new URL('../css/', import.meta.url))
  .filter((name) => name.endsWith('.css'))
  .map((name) => readFileSync(new URL(`../css/${name}`, import.meta.url), 'utf8'))
  .join('\n');

// Учитываются только непрозрачные #rrggbb из :root: яркость остальных значений без браузера не определить.
const rootBlock = theme.match(/:root\s*\{([\s\S]*?)\}/u)?.[1] ?? '';
const colors = new Map(
  [...rootBlock.matchAll(/(--color-[\w-]+)\s*:\s*(#[0-9a-f]{6})\s*;/gu)].map(([, name, hex]) => [name, hex]),
);

// Крупному тексту хватает 3:1, но все текстовые пары проверяем по строгому порогу.
const TEXT = 4.5;
// Границы управления, обводка фокуса и выбранное состояние — значимые нетекстовые индикаторы.
const INDICATOR = 3;

// Пары повторяют правила css/: текст наследует цвет, а фон берёт у ближайшего закрашенного предка.
const PAIRS = [
  ['основной текст на фоне страницы', '--color-text', '--color-bg', TEXT],
  ['основной текст на карточке и панели', '--color-text', '--color-surface', TEXT],
  ['основной текст на шапке панели и строке внимания', '--color-text', '--color-surface-raised', TEXT],
  ['основной текст в подробностях панели', '--color-text', '--color-surface-sunken', TEXT],
  ['вторичный текст на фоне страницы', '--color-text-muted', '--color-bg', TEXT],
  ['вторичный текст на карточке и панели', '--color-text-muted', '--color-surface', TEXT],
  ['вторичный текст на шапке панели и строке внимания', '--color-text-muted', '--color-surface-raised', TEXT],
  ['вторичный текст в подробностях панели', '--color-text-muted', '--color-surface-sunken', TEXT],
  ['метки и схема героя на фоне героя', '--color-text-muted', '--color-hero-bg', TEXT],
  ['заголовок и подзаголовок героя на фоне героя', '--color-text', '--color-hero-bg', TEXT],
  ['акцентный текст на фоне страницы', '--color-accent', '--color-bg', TEXT],
  ['акцентный текст на карточке и панели', '--color-accent', '--color-surface', TEXT],
  ['акцентный текст на шапке панели и строке внимания', '--color-accent', '--color-surface-raised', TEXT],
  ['последний шаг схемы на фоне героя', '--color-accent', '--color-hero-bg', TEXT],
  ['текст акцентной и выбранной кнопок на заливке', '--color-accent-ink', '--color-accent', TEXT],
  ['первичная кнопка при наведении', '--color-bg', '--color-text', TEXT],
  ['обводка фокуса на фоне страницы', '--color-accent', '--color-bg', INDICATOR],
  ['обводка фокуса и граница выбранной кнопки демо на фоне панели', '--color-accent', '--color-surface', INDICATOR],
  ['граница вторичной кнопки героя на фоне героя', '--color-border-control', '--color-hero-bg', INDICATOR],
  ['граница кнопок демо на фоне панели', '--color-border-control', '--color-surface', INDICATOR],
  ['выбранная кнопка рядом с невыбранной; метка «требует внимания»', '--color-accent', '--color-surface-raised', INDICATOR],
];

// Относительная яркость sRGB по WCAG.
function luminance(name) {
  const hex = colors.get(name);
  assert.ok(hex, `${name}: в :root нет непрозрачного #rrggbb`);
  const [red, green, blue] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

// Коэффициент контраста WCAG: (L1 + 0.05) / (L2 + 0.05), светлое к тёмному.
function contrast(foreground, background) {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

describe('story: e01s05 — контраст по переменным темы', () => {
  test('пары взяты из непрозрачных переменных :root, которые css/ реально использует', () => {
    const names = new Set(PAIRS.flatMap(([, foreground, background]) => [foreground, background]));
    for (const name of names) {
      assert.ok(colors.has(name), `${name}: в :root нет непрозрачного #rrggbb`);
      assert.ok(styles.includes(`var(${name})`), `${name}: не используется в css/`);
    }
  });

  test('текст ≥ 4.5:1; границы управления, обводка фокуса и выбранное состояние ≥ 3:1', () => {
    for (const [label, foreground, background, minimum] of PAIRS) {
      const ratio = contrast(foreground, background);
      assert.ok(
        ratio >= minimum,
        `${label}: ${colors.get(foreground)} на ${colors.get(background)} — ${ratio.toFixed(2)}:1, нужно ≥ ${minimum}:1`,
      );
    }
  });
});
