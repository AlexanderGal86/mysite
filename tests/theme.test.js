import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const theme = readFileSync(new URL('../css/theme.css', import.meta.url), 'utf8');
const hero = readFileSync(new URL('../css/hero.css', import.meta.url), 'utf8');
const sections = readFileSync(new URL('../css/sections.css', import.meta.url), 'utf8');

const REQUIRED_VARIABLES = [
  '--color-bg',
  '--color-surface',
  '--color-border',
  '--color-text',
  '--color-text-muted',
  '--color-accent',
  '--color-accent-ink',
  '--color-hero-bg',
  '--space-1',
  '--space-4',
  '--space-7',
  '--text-step-0',
  '--text-step-1',
  '--text-step-2',
  '--text-step-3',
];

// Только #rrggbb: у шестизначного hex не может быть альфа-канала.
const OPAQUE_COLOR = /^#[0-9a-f]{6}$/u;

function themeVariables(css) {
  return [...css.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/gu)].map(([, name, value]) => [
    name,
    value.trim(),
  ]);
}

describe('story: e01s01 — тема css/theme.css и герой css/hero.css', () => {
  test('стили подключены ссылками css/theme.css и css/hero.css', () => {
    assert.match(html, /<link\s+rel="stylesheet"\s+href="css\/theme\.css"\s*>/u);
    assert.match(html, /<link\s+rel="stylesheet"\s+href="css\/hero\.css"\s*>/u);
  });

  test('переменные цветов, отступов и размеров объявлены в :root', () => {
    const rootBlock = theme.match(/:root\s*\{([\s\S]*?)\}/u)?.[1];
    assert.ok(rootBlock, 'нет блока :root');
    const declared = new Map(themeVariables(rootBlock));
    for (const name of REQUIRED_VARIABLES) {
      assert.ok(declared.has(name), `в :root нет ${name}`);
    }
  });

  test('цвета темы заданы непрозрачным hex без альфа-канала', () => {
    const colors = themeVariables(theme).filter(([name]) => name.startsWith('--color-'));
    assert.ok(colors.length >= 8);
    for (const [name, value] of colors) {
      assert.match(value, OPAQUE_COLOR, `${name}: ${value} — ожидался #rrggbb`);
    }
  });

  test('в стилях нет прозрачности, сырых hex в герое и внешних ресурсов', () => {
    for (const css of [theme, hero]) {
      assert.doesNotMatch(css, /rgba?\(|hsla?\(|transparent/iu);
      assert.doesNotMatch(css, /https?:\/\/|@import/u);
    }
    assert.doesNotMatch(hero, /#[0-9a-f]{3,8}\b/iu, 'css/hero.css: цвета только из переменных темы');
  });

  test('вертикальная схема зависит от ширины сцены: @container + container-type', () => {
    assert.match(hero, /@container \(width < 36rem\)/u);
    assert.match(hero, /\.hero__stage \{[^}]*container-type: inline-size/u);
  });

  test('метки сцены и схема героя лежат на непрозрачных плашках цвета фона героя', () => {
    assert.match(hero, /\.hero__stage \.preview > \.label\s*\{[^}]*background-color: var\(--color-hero-bg\)/u);
    assert.match(hero, /\.hero__stage \.scheme\s*\{[^}]*background-color: var\(--color-hero-bg\)/u);
  });

  test('акцентная строка заголовка бирюзовая, UI-акцент остаётся --color-accent; флаговое гало не попадает в тему', () => {
    assert.match(hero, /\.hero__accent\s*\{[^}]*display: block;[^}]*color: var\(--color-accent\)/u);
    assert.match(theme, /--color-accent:\s*#2fd3bd;/u);
    assert.doesNotMatch([theme, hero].join('\n'), /#3c78e6|#d63840|#600b2f|rgb\(60,\s*120,\s*230\)/iu);
  });

  test('сцена героя: моноширинные подписи панели и hairline-рамка панели из переменных темы', () => {
    assert.match(hero, /\.hero__stage \.panel\s*\{[^}]*border: 1px solid var\(--color-border\)/u);
    assert.match(hero, /\.hero__stage \.panel__title,\s*\.hero__stage \.panel__tag\s*\{[^}]*font-family: var\(--font-mono\)/u);
  });

  test('шапка закреплена сверху с непрозрачным фоном, якоря учитывают её высоту', () => {
    assert.match(theme, /\.site-header\s*\{[^}]*position: sticky;[^}]*top: 0;[^}]*z-index: 20;[^}]*background-color: var\(--color-bg\)/u);
    assert.match(theme, /html\s*\{[^}]*scroll-padding-top: 5\.5rem;/u);
    assert.match(theme, /@media \(max-width: 47\.99rem\)\s*\{\s*html\s*\{[^}]*scroll-padding-top: 10rem;/u);
  });

  test('разделы и карточки оформлены техническими фреймами из переменных темы', () => {
    assert.match(sections, /\.section > \.container\s*\{[^}]*position: relative;[^}]*padding: var\(--space-7\);[^}]*border: 1px solid var\(--color-border\);[^}]*background-color: var\(--color-surface-sunken\);[^}]*box-shadow:/u);
    assert.match(sections, /\.section > \.container::before\s*\{[^}]*content: "";[^}]*inset: var\(--space-2\);[^}]*border: 1px solid var\(--color-border\)/u);
    assert.match(sections, /\.section > \.container::after\s*\{[^}]*background-color: var\(--color-accent\)/u);
    assert.match(sections, /\.card\s*\{[^}]*position: relative;/u);
    assert.match(sections, /\.card::before\s*\{[^}]*background-color: var\(--color-accent\)/u);
  });
});
