import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

const section = html.match(/<section\s+id="directions"[^>]*>[\s\S]*?<\/section>/u)?.[0] ?? '';
const cards = [...section.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gu)].map(([, card]) => card);

const CARD_TITLES = [
  'Адаптация open-source',
  'Заказная разработка',
  'Интерфейсы и панели управления',
];
const NUMBER_MARKS = ['01', '02', '03'];

function matchFirst(fragment, pattern) {
  return fragment.match(pattern)?.[1];
}

describe('story: e01s02 — раздел «Направления»', () => {
  test('раздел directions: h2 «Направления» и три карточки article → h3 с номерами 01–03', () => {
    assert.ok(section, 'нет <section id="directions">');
    assert.match(section, /<h2\s+id="directions-title"\s*>Направления<\/h2>/u);
    assert.deepEqual(cards.map((card) => matchFirst(card, /<h3\s*>([^<]*)<\/h3>/u)), CARD_TITLES);
    assert.deepEqual(
      cards.map((card) => matchFirst(card, /<p\s+class="label"\s*>([^<]*)<\/p>/u)),
      NUMBER_MARKS,
    );
  });

  test('уровни заголовков без пропусков (h2 → h3), раздел больше не черновик', () => {
    const levels = [...section.matchAll(/<h([1-6])\b/gu)].map(([, level]) => Number(level));
    assert.deepEqual(levels, [2, 3, 3, 3]);
    assert.doesNotMatch(section, /Черновик|в работе/u, 'раздел всё ещё помечен как черновик');
  });

  test('в каждой карточке 2–3 примера задач и ровно один «Результат» с содержанием', () => {
    for (const [index, card] of cards.entries()) {
      const tasks = card.match(/<ul\b[^>]*>([\s\S]*?)<\/ul>/u)?.[1];
      assert.ok(tasks, `карточка ${index + 1}: нет списка примеров задач`);
      const count = [...tasks.matchAll(/<li\b/gu)].length;
      assert.ok(count >= 2 && count <= 3, `карточка ${index + 1}: примеров задач ${count}, ожидалось 2–3`);
      assert.equal([...card.matchAll(/Результат/gu)].length, 1, `карточка ${index + 1}: «Результат» ровно один`);
      assert.match(
        card,
        /<dt>Результат<\/dt>\s*<dd>[^<]*\S[^<]*<\/dd>/u,
        `карточка ${index + 1}: результат должен быть подписан и содержателен`,
      );
    }
  });

  test('пометка про GitHub: источник технологий, а не гарантия; проверка лицензии, зрелости и соответствия', () => {
    assert.match(section, /GitHub[^<]*не гарантия/u, 'нет пометки, что GitHub — не гарантия качества');
    for (const token of ['лицензи', 'зрелост', 'соответств']) {
      assert.ok(section.includes(token), `нет проверки: ${token}`);
    }
  });

  test('нет Red Hat, выдуманных клиентов, кейсов и метрик, шаблонных обещаний', () => {
    assert.doesNotMatch(
      html,
      /red\s+hat|кейс|отзыв|сертификат|внедрил/iu,
      'Red Hat, кейсы, отзывы, сертификаты и завершённые внедрения недопустимы',
    );
    assert.doesNotMatch(section, /[0-9]+\s*(%|лет|года|проектов|клиентов|дней|недел)/u, 'цифры-показатели без источника недопустимы');
    assert.doesNotMatch(section, /гарантируем|круглосуточн|сопровождени|поддержк/u, 'шаблонные обещания недопустимы');
  });
});
