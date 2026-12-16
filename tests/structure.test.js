import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

const NAV_ITEMS = [
  ['Направления', 'directions'],
  ['Демонстрации', 'demos'],
  ['Как работаем', 'process'],
  ['Контакт', 'contact'],
];

const SCHEME_STEPS = ['Технология', 'Адаптация', 'Рабочий инструмент'];

function countId(id) {
  return [...html.matchAll(new RegExp(`\\bid="${id}"`, 'g'))].length;
}

function matchExactTag(tag, text) {
  return new RegExp(`<${tag}\\b[^>]*>\\s*${text}\\s*</${tag}>`);
}

describe('story: e01s01 — структура index.html', () => {
  test('lang="ru" и ровно один h1', () => {
    assert.match(html, /<html\s+lang="ru"\s*>/);
    assert.equal([...html.matchAll(/<h1\b/g)].length, 1);
  });

  test('шапка «Инженерная студия» с четырьмя якорями на разделы', () => {
    const header = html.match(/<header\b[\s\S]*?<\/header>/u)?.[0];
    assert.ok(header, 'нет <header>');
    assert.match(header, matchExactTag('p', 'Инженерная студия'));
    for (const [label, id] of NAV_ITEMS) {
      assert.match(header, new RegExp(`<a\\s+href="#${id}"\\s*>${label}</a>`));
      assert.equal(countId(id), 1, `id="${id}" должен встречаться один раз`);
    }
  });

  test('каждая ссылка-якорь ведёт на существующую цель', () => {
    const anchors = [...html.matchAll(/\bhref="#([^"]+)"/g)].map(([, id]) => id);
    assert.ok(anchors.length >= NAV_ITEMS.length + 2);
    for (const id of anchors) {
      assert.equal(countId(id), 1, `цель #${id} не найдена или дублируется`);
    }
  });

  test('первый экран: заголовок, подзаголовок и две кнопки', () => {
    assert.match(html, matchExactTag('p', 'Адаптируем open-source проекты, разрабатываем приложения и создаём удобные интерфейсы для сложных систем'));
    assert.match(html, /<a\s+class="button button--primary"\s+href="#contact"\s*>Обсудить задачу<\/a>/);
    assert.match(html, /<a\s+class="button button--secondary"\s+href="#demos"\s*>Посмотреть демо<\/a>/);
  });

  test('заголовок героя: точный текст сохранён, финальная фраза выделена span-акцентом', () => {
    const title = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/u)?.[1] ?? '';
    const text = title.replace(/<[^>]+>/gu, '').replace(/\s+/gu, ' ').trim();
    assert.equal(text, 'Современное ПО под задачи вашего бизнеса');
    assert.match(title, /<span class="hero__accent">вашего бизнеса<\/span>/u);
  });

  test('схема из трёх шагов по порядку', () => {
    const scheme = html.match(/<ol\s+class="scheme"[\s\S]*?<\/ol>/u)?.[0];
    assert.ok(scheme, 'нет схемы <ol class="scheme">');
    const steps = [...scheme.matchAll(/<li\b[^>]*>([^<]*)<\/li>/gu)].map(([, text]) => text.trim());
    assert.deepEqual(steps, SCHEME_STEPS);
  });

  test('ни одного http:// или https:// и нет внешних ссылок', () => {
    assert.doesNotMatch(html, /https?:\/\//u);
    for (const [, href] of html.matchAll(/<a\s[^>]*?\bhref="([^"]+)"/gu)) {
      assert.match(href, /^#/u);
    }
  });
});
