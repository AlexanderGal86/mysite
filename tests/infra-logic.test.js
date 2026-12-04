import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { filters, services } from '../js/data/infra-data.js';
import { countByStatus, filterServices, nextSelectedId } from '../js/infra-logic.js';

const STATUSES = ['running', 'attention'];
const FILTER_LABELS = { all: 'Все', running: 'Работают', attention: 'Требуют внимания' };
const VISIBLE_BY_FILTER = { all: 4, running: 3, attention: 1 };
// Спецификация называет четыре сервиса: обратный прокси, приложение, база данных, резервное копирование.
const ROLE_TOKENS = ['прокси', 'приложени', 'баз', 'резервн'];
const IDS = ['proxy', 'app', 'db', 'backup'];

// Метрики и события могут быть массивом, объектом или строкой — важна только непустота.
function isNonEmpty(value) {
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return typeof value === 'object' && value !== null && Object.keys(value).length > 0;
}

describe('story: e01s03 — демо «Панель Linux-инфраструктуры»: данные и логика', () => {
  test('фикстура: четыре сервиса с уникальными id и назначениями, имя и назначение заполнены', () => {
    assert.equal(services.length, 4);
    for (const [index, service] of services.entries()) {
      for (const key of ['id', 'role', 'name']) {
        assert.equal(typeof service[key], 'string', `сервис ${index + 1}: ${key} должен быть строкой`);
        assert.ok(service[key].trim().length > 0, `сервис ${index + 1}: ${key} пуст`);
      }
    }
    assert.equal(new Set(services.map((service) => service.id)).size, 4, 'id должны быть уникальны');
    assert.equal(new Set(services.map((service) => service.role)).size, 4, 'назначения должны быть уникальны');
    const roles = services.map((service) => `${service.role} ${service.name}`.toLowerCase());
    for (const token of ROLE_TOKENS) {
      assert.ok(roles.some((role) => role.includes(token)), `нет сервиса «${token}»`);
    }
  });

  test('у каждого сервиса допустимое состояние, uptime, метрики и события', () => {
    for (const [index, service] of services.entries()) {
      assert.ok(STATUSES.includes(service.status), `сервис ${index + 1}: недопустимое состояние «${service.status}»`);
      assert.ok(service.uptime, `сервис ${index + 1}: uptime пуст`);
      assert.ok(isNonEmpty(service.metrics), `сервис ${index + 1}: нет метрик`);
      assert.ok(isNonEmpty(service.events), `сервис ${index + 1}: нет событий`);
    }
  });

  test('фильтры: id all, running, attention с подписями «Все», «Работают», «Требуют внимания»', () => {
    assert.deepEqual(
      filters.map((filter) => [filter.id, filter.label]),
      Object.entries(FILTER_LABELS),
    );
  });

  test('фильтрация: «Все» — 4, «Работают» — 3, «Требуют внимания» — 1, данные не изменяются', () => {
    const snapshot = structuredClone(services);
    for (const [filterId, visibleCount] of Object.entries(VISIBLE_BY_FILTER)) {
      const visible = filterServices(services, filterId);
      assert.equal(visible.length, visibleCount, `фильтр ${filterId}`);
      if (filterId !== 'all') {
        assert.ok(visible.every((service) => service.status === filterId), `фильтр ${filterId}: попался чужой статус`);
      }
    }
    assert.deepEqual(filterServices(services, 'all'), services);
    assert.deepEqual(services, snapshot, 'фильтрация не должна менять сервисы');
  });

  // На фиксированных данных пустой результат не возникает — проверяем на пустом входе.
  test('пустой результат: пустой вход и фильтр без совпадений дают пустой список', () => {
    assert.deepEqual(filterServices([], 'all'), []);
    assert.deepEqual(filterServices([], 'running'), []);
    assert.deepEqual(filterServices(services.filter((service) => service.status === 'attention'), 'running'), []);
  });

  test('счётчик: на фикстере 3 работают и 1 требует внимания, на пустом входе — нули', () => {
    assert.deepEqual(countByStatus(services), { running: 3, attention: 1 });
    assert.deepEqual(countByStatus([]), { running: 0, attention: 0 });
    assert.deepEqual(countByStatus(filterServices(services, 'attention')), { running: 0, attention: 1 });
  });

  test('выбор сохраняется, пока выбранный сервис остаётся видимым', () => {
    assert.equal(nextSelectedId('app', IDS), 'app');
    assert.equal(nextSelectedId('backup', IDS), 'backup');
  });

  test('скрытый или отсутствующий выбор заменяется первым видимым сервисом', () => {
    assert.equal(nextSelectedId('app', ['proxy', 'db']), 'proxy');
    assert.equal(nextSelectedId(null, IDS), 'proxy');
  });

  test('пустой список видимых даёт null — выбор и подробности очищаются', () => {
    assert.equal(nextSelectedId('app', []), null);
    assert.equal(nextSelectedId(null, []), null);
  });

  test('фильтр, скрывший выбранный сервис «требует внимания», выбирает первый видимый', () => {
    const visibleIds = filterServices(services, 'running').map((service) => service.id);
    const hiddenId = services.find((service) => service.status === 'attention').id;
    assert.equal(nextSelectedId(hiddenId, visibleIds), visibleIds[0]);
    assert.equal(nextSelectedId(visibleIds[0], visibleIds), visibleIds[0]);
  });
});
