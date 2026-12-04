import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
// Страница при включённом JavaScript: содержимое <noscript> не показывается.
const withoutNoscript = html.replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gu, '');
const processSection = withoutNoscript.match(/<section\s+id="process"[^>]*>[\s\S]*?<\/section>/u)?.[0] ?? '';
const contactSection = withoutNoscript.match(/<section\s+id="contact"[^>]*>[\s\S]*?<\/section>/u)?.[0] ?? '';

const CONTACT_NOTE = 'Контакты будут добавлены перед публикацией';
const DEMO_IDS = ['infra-demo', 'ui-demo'];
// Без JavaScript остаются предложение, направления, процесс и контактная пометка.
const STATIC_CONTENT = ['hero-title', 'directions', 'process', 'contact'];
// Шаги процесса из истории e01s05: ключевые слова вместо точных формулировок.
const PROCESS_STEPS = [
  [/обсужд/iu, /задач/iu],
  [/оцен/iu, /подход/iu, /ограничен/iu],
  [/соглас/iu, /объ?[её]м/iu],
  [/реализ/iu, /переда/iu],
];
// Шаблонный контакт: протокол письма или телефона, номер, адрес почты.
const TEMPLATE_CONTACT = /mailto:|tel:|\+7|\b[\w.-]+@[\w-]+\.\w{2,}/iu;
// Ссылка-контакт или мёртвая ссылка: любой протокол, //host, пустой href или «#».
const FALSE_CONTACT_HREF = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#?$)/iu;

// Оба корня в одном предложении: связывает действие с предметом («описать задачу»).
function mentionsBoth(first, second) {
  return new RegExp(`${first}[^.]*${second}|${second}[^.]*${first}`, 'iu');
}

function plainText(fragment) {
  return fragment.replace(/<[^>]+>/gu, ' ').replace(/\s+/gu, ' ').trim();
}

// Предметы приглашения из истории e01s05.
const INVITED = [
  ['задачу', mentionsBoth('опис', 'задач')],
  ['текущую систему', mentionsBoth('текущ', 'систем')],
  ['желаемое улучшение', mentionsBoth('желаем', 'улучшен')],
];

describe('story: e01s05 — порядок работы, контакт и режим без JavaScript', () => {
  test('process: h2 «Как работаем» и нумерованный список из четырёх шагов по порядку', () => {
    assert.match(processSection, /<h2\s+id="process-title"\s*>Как работаем<\/h2>/u);
    const list = processSection.match(/<ol\b[^>]*>([\s\S]*?)<\/ol>/u)?.[1];
    assert.ok(list, 'в process нет <ol>');
    const steps = [...list.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gu)].map(([, step]) => plainText(step));
    assert.equal(steps.length, PROCESS_STEPS.length, `шагов ${steps.length}, ожидалось ${PROCESS_STEPS.length}`);
    for (const [index, keywords] of PROCESS_STEPS.entries()) {
      for (const keyword of keywords) assert.match(steps[index], keyword, `шаг ${index + 1}: нет ${keyword}`);
    }
  });

  test('передача результата включает исходники и инструкции', () => {
    assert.match(plainText(processSection), mentionsBoth('исходн', 'инструкци'), 'в process нет передачи исходников с инструкциями');
  });

  test('условия поддержки согласуются отдельно', () => {
    assert.match(plainText(processSection), mentionsBoth('поддержк', 'отдельн'), 'в process нет отдельного согласования поддержки');
  });

  test('process и contact больше не помечены как черновик', () => {
    for (const [id, section] of [['process', processSection], ['contact', contactSection]]) {
      assert.doesNotMatch(plainText(section), /черновик|в работе|заглушк/iu, `#${id} всё ещё помечен как черновик`);
    }
  });

  test('contact: h2 «Контакт» и приглашение описать задачу, текущую систему и желаемое улучшение', () => {
    assert.match(contactSection, /<h2\s+id="contact-title"\s*>Контакт<\/h2>/u);
    const text = plainText(contactSection);
    for (const [item, pattern] of INVITED) assert.match(text, pattern, `нет приглашения описать: ${item}`);
  });

  test('contact: честная пометка «Контакты будут добавлены перед публикацией»', () => {
    assert.ok(plainText(contactSection).includes(CONTACT_NOTE), `нет пометки «${CONTACT_NOTE}»`);
  });

  test('contact без формы и ложных ссылок; на странице нет шаблонных контактов', () => {
    assert.doesNotMatch(html, TEMPLATE_CONTACT, 'на странице есть шаблонный контакт');
    assert.doesNotMatch(contactSection, /<(?:form|input|select|textarea)\b/u, 'в contact есть форма или поле');
    for (const [, href] of contactSection.matchAll(/\bhref="([^"]*)"/gu)) {
      assert.doesNotMatch(href, FALSE_CONTACT_HREF, `ложная ссылка контакта: href="${href}"`);
    }
  });

  test('Red Hat не подан как подтверждённая специализация', () => {
    assert.doesNotMatch(html, /red\s*hat/iu, 'Red Hat недопустим на странице');
  });

  test('у обоих демо есть <noscript>-пометка про необходимость JavaScript', () => {
    for (const id of DEMO_IDS) {
      const demo = html.match(new RegExp(`<article\\b[^>]*\\bid="${id}"[^>]*>[\\s\\S]*?</article>`, 'u'))?.[0] ?? '';
      assert.match(demo, /<noscript>[\s\S]*?JavaScript[\s\S]*?<\/noscript>/u, `#${id}: нет пояснения про JavaScript`);
    }
  });

  test('без JavaScript доступны предложение, направления, процесс и контактная пометка', () => {
    for (const id of STATIC_CONTENT) {
      assert.match(withoutNoscript, new RegExp(`\\bid="${id}"`), `#${id} есть только внутри <noscript>`);
    }
  });
});
