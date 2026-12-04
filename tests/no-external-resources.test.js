import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// Поставляемые файлы — страница и всё содержимое css/ и js/; документация и скрипты проверок ресурсами сайта не являются.
function shippedFiles(dir) {
  return readdirSync(new URL(`../${dir}/`, import.meta.url), { recursive: true })
    .filter((entry) => /\.(?:css|js)$/u.test(entry))
    .map((entry) => `${dir}/${entry}`);
}

const sources = new Map(
  ['index.html', ...shippedFiles('css'), ...shippedFiles('js')]
    .map((path) => [path, readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')]),
);
const html = sources.get('index.html');

// Локальный адрес: фрагмент, относительный путь или пустой data:-значок; протокол и //host не проходят.
const LOCAL_URL = /^(?!\/\/)(?:#[\w-]*|[\w./-]+|data:,)$/u;
// Адрес без протокола (//host/path) в позиции ресурса; «//» в комментариях JavaScript не считается.
const SCHEME_RELATIVE_URL = /(?:\burl\(\s*["']?|\b(?:from|import)\s*\(?\s*["'])\/\//u;

describe('story: e01s05 — только локальные ресурсы', () => {
  test('ни http://, ни https:// в index.html, css/ и js/', () => {
    for (const [path, source] of sources) {
      assert.doesNotMatch(source, /https?:\/\//iu, `${path}: внешний адрес`);
    }
  });

  test('нет @import и запросов из кода: fetch( и XMLHttpRequest', () => {
    for (const [path, source] of sources) {
      assert.doesNotMatch(source, /@import/u, `${path}: @import`);
      assert.doesNotMatch(source, /\bfetch\s*\(|XMLHttpRequest/u, `${path}: запрос из кода`);
    }
  });

  test('нет адресов относительно протокола (//host/path) в url() и импортах модулей', () => {
    for (const [path, source] of sources) {
      assert.doesNotMatch(source, SCHEME_RELATIVE_URL, `${path}: адрес без протокола`);
    }
  });

  test('каждый href и src в index.html — фрагмент, локальный путь или data:,', () => {
    for (const [, url] of html.matchAll(/\b(?:href|src)="([^"]*)"/gu)) {
      assert.match(url, LOCAL_URL, `внешний или неизвестный адрес: ${url}`);
    }
  });
});
