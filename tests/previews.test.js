import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filters } from '../js/data/infra-data.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sections = readFileSync(new URL('../css/sections.css', import.meta.url), 'utf8');
const infraDemoCss = readFileSync(new URL('../css/infra-demo.css', import.meta.url), 'utf8');
const uiDemoCss = readFileSync(new URL('../css/ui-demo.css', import.meta.url), 'utf8');

const DEMO_LABEL = 'Демонстрация · синтетические данные';
const infraDemo = html.match(/<article\b[^>]*\bid="infra-demo"[^>]*>[\s\S]*?<\/article>/u)?.[0] ?? '';
const uiDemo = html.match(/<article\b[^>]*\bid="ui-demo"[^>]*>[\s\S]*?<\/article>/u)?.[0] ?? '';
const staticPage = html.replace(infraDemo, '').replace(uiDemo, '');

// Честные подписи: демо говорят о синтетических данных, контакт — что контакты появятся перед публикацией.
const HONEST_NOTES = [
  'Синтетические данные · демо ничего не выполняют и не сохраняют',
  'Контакты будут добавлены перед публикацией',
];

describe('story: e01s01 — предпросмотры разделов', () => {
  test('герой: статичная картинка-панель с маркировкой синтетических данных', () => {
    const previews = [...staticPage.matchAll(/<(\w+)[^>]*\brole="img"[^>]*>/gu)];
    assert.equal(previews.length, 1, 'ожидается только панель героя');
    for (const [, tag] of previews) {
      assert.match(tag, /^(div|figure)$/u);
    }
    const labels = html.match(new RegExp(DEMO_LABEL, 'gu')) ?? [];
    assert.ok(labels.length >= 3, 'маркировка нужна у панели героя и у обоих демо');
    assert.match(html, /role="img" aria-label="[^"]*синтетических данных/u);
  });

  test('интерактив только у двух демо: остальная страница без кнопок, полей и tabindex', () => {
    assert.ok(infraDemo, 'нет <article id="infra-demo">');
    assert.ok(uiDemo, 'нет <article id="ui-demo">');
    assert.doesNotMatch(staticPage, /<(?:button|input|select|textarea)\b|\btabindex=|role="button"/u);
    assert.equal([...html.matchAll(/<a\s/gu)].length, 6, 'ровно шесть ссылок: четыре в шапке и две кнопки героя');
  });

  test('демо и контакт несут честные подписи', () => {
    for (const note of HONEST_NOTES) {
      assert.ok(html.includes(`<p class="label">${note}</p>`), `нет подписи «${note}»`);
    }
  });

  test('css/sections.css берёт цвета только из переменных темы и ничего не грузит извне', () => {
    assert.doesNotMatch(sections, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|\burl\(|@import|https?:/u);
    assert.match(html, /<link rel="stylesheet" href="css\/sections.css">/u);
  });
});

describe('story: e01s03 — разметка демо «Панель Linux-инфраструктуры»', () => {
  test('управление скрыто в статике и раскрывается только модулем js/infra-demo.js; без JavaScript видно пояснение', () => {
    assert.match(infraDemo, /<h3\s+id="infra-title">Панель Linux-инфраструктуры<\/h3>/u);
    assert.ok(infraDemo.includes(DEMO_LABEL), 'демо сохраняет маркировку синтетических данных');
    assert.match(infraDemo, /<div\s+id="infra-ui"\s+hidden>/u, 'кнопки демо не должны быть видны до активации');
    assert.match(infraDemo, /<noscript>\s*<p class="label">[^<]+<\/p>\s*<\/noscript>/u, 'нужно видимое пояснение без JavaScript');
    assert.match(html, /<script\s+type="module"\s+src="js\/infra-demo\.js"><\/script>/u);
    assert.doesNotMatch(infraDemo, /role="img"/u, 'демо больше не статичная картинка');
  });

  test('фильтры — родные кнопки с id и подписями фикстуры; при старте нажат только первый', () => {
    const group = infraDemo.match(/<div\s+id="infra-filters"[^>]*>([\s\S]*?)<\/div>/u)?.[1] ?? '';
    const buttons = [...group.matchAll(/<button\s+type="button"\s+data-filter="([\w-]+)"\s+aria-pressed="(true|false)">([^<]+)<\/button>/gu)];
    assert.deepEqual(buttons.map(([, id, , label]) => [id, label]), filters.map(({ id, label }) => [id, label]));
    assert.deepEqual(buttons.map(([, , pressed]) => pressed), filters.map(({ id }) => String(id === filters[0].id)));
  });

  test('счётчик — область статуса; есть список, пояснение пустого результата и подробности', () => {
    for (const id of ['infra-services', 'infra-empty', 'infra-details']) {
      assert.match(infraDemo, new RegExp(`id="${id}"`), `нет #${id}`);
    }
    assert.match(infraDemo, /<p\s+id="infra-counter"\s+class="label"\s+role="status"><\/p>/u);
    assert.match(infraDemo, /<p\s+id="infra-empty"[^>]*\bhidden[^>]*>[^<]+<\/p>/u, 'пояснение пустого результата скрыто в статике');
  });

  test('css/infra-demo.css берёт цвета только из переменных темы и ничего не грузит извне', () => {
    assert.doesNotMatch(infraDemoCss, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|\btransparent\b|\burl\(|@import|https?:/u);
    assert.match(html, /<link\s+rel="stylesheet"\s+href="css\/infra-demo\.css"\s*>/u);
  });
});

describe('story: e01s04 — разметка демо «UI до / после»', () => {
  test('заголовок, маркировка и переключатель из двух родных кнопок; при старте нажат «До»', () => {
    assert.match(uiDemo, /<h3\s+id="ui-title">UI до \/ после<\/h3>/u);
    assert.ok(uiDemo.includes(DEMO_LABEL), 'демо сохраняет маркировку синтетических данных');
    const group = uiDemo.match(/<div\s+id="ui-toggle"[^>]*>([\s\S]*?)<\/div>/u)?.[1] ?? '';
    const buttons = [...group.matchAll(/<button\s+type="button"\s+data-view="([\w-]+)"\s+aria-pressed="(true|false)">([^<]+)<\/button>/gu)];
    assert.deepEqual(buttons.map(([, view, pressed, label]) => [view, label, pressed]), [['before', 'До', 'true'], ['after', 'После', 'false']]);
    assert.doesNotMatch(uiDemo, /role="img"/u, 'демо больше не статичная картинка');
  });

  test('управление скрыто в статике и раскрывается только модулем js/ui-demo.js; без JavaScript видно пояснение', () => {
    assert.match(uiDemo, /<div\s+id="ui-body"\s+hidden>/u, 'переключатель не должен быть виден до активации');
    assert.match(uiDemo, /<noscript>\s*<p class="label">Для переключения представлений нужен JavaScript\.<\/p>\s*<\/noscript>/u);
    assert.match(html, /<script\s+type="module"\s+src="js\/ui-demo\.js"><\/script>/u);
  });

  test('css/ui-demo.css берёт цвета только из переменных темы и ничего не грузит извне', () => {
    assert.doesNotMatch(uiDemoCss, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|\btransparent\b|\burl\(|@import|https?:/u);
    assert.match(html, /<link\s+rel="stylesheet"\s+href="css\/ui-demo\.css"\s*>/u);
  });
});
