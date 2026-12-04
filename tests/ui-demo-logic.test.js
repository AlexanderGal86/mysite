import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { tasks } from '../js/data/tasks-data.js';
import { layoutTasks, toggleView } from '../js/ui-demo-logic.js';

const VIEWS = ['before', 'after'];
const TASK_FIELDS = ['id', 'title', 'status', 'priority', 'assignee'];
// Снимок до любого вызова раскладки: мутация в любом тесте будет видна в финальном сравнении.
const PRISTINE_TASKS = structuredClone(tasks);

describe('story: e01s04 — демо «UI до / после»: данные и логика', () => {
  test('фикстура: непустой набор задач с уникальными id, заполненными полями и повторяющимися статусами', () => {
    assert.ok(Array.isArray(tasks), 'tasks должен быть массивом');
    assert.ok(tasks.length > 0, 'набор задач пуст');
    for (const [index, task] of tasks.entries()) {
      for (const field of TASK_FIELDS) {
        assert.equal(typeof task[field], 'string', `задача ${index + 1}: ${field} должен быть строкой`);
        assert.ok(task[field].trim().length > 0, `задача ${index + 1}: ${field} пуст`);
      }
    }
    assert.equal(new Set(tasks.map((task) => task.id)).size, tasks.length, 'id должны быть уникальны');
    const statuses = new Set(tasks.map((task) => task.status));
    assert.ok(statuses.size >= 2, 'нужно как минимум два разных статуса');
    assert.ok(tasks.length > statuses.size, 'хотя бы один статус должен повторяться');
  });

  test('переключатель: «до» ↔ «после», двойное переключение возвращает исходный вид', () => {
    assert.equal(toggleView('before'), 'after');
    assert.equal(toggleView('after'), 'before');
    assert.equal(toggleView(toggleView('after')), 'after');
  });

  test('вид «до»: одна плоская группа со статусом null и исходным массивом задач в том же порядке', () => {
    const groups = layoutTasks(tasks, 'before');
    assert.equal(groups.length, 1);
    assert.equal(groups[0].status, null);
    assert.equal(groups[0].tasks, tasks, 'группа должна ссылаться на исходный массив, а не на копию');
  });

  test('вид «после»: группы по статусу в порядке первого появления, порядок задач внутри группы сохранён', () => {
    const groups = layoutTasks(tasks, 'after');
    // Ожидание строится из фикстуры: тест не привязан к конкретным названиям и статусам задач.
    const statuses = [...new Set(tasks.map((task) => task.status))];
    assert.deepEqual(groups.map((group) => group.status), statuses);
    for (const group of groups) {
      const expected = tasks.filter((task) => task.status === group.status);
      assert.equal(group.tasks.length, expected.length, `группа «${group.status}»: число задач изменилось`);
      assert.ok(
        group.tasks.every((task, index) => task === expected[index]),
        `группа «${group.status}»: нужны те же объекты задач в исходном порядке`,
      );
    }
  });

  test('после переключений и раскладок набор задач не изменён, id не потеряны и не задвоены', () => {
    const ids = tasks.map((task) => task.id).sort();
    let view = 'before';
    for (let toggle = 0; toggle < 4; toggle += 1) {
      view = toggleView(view);
      const laidOutIds = layoutTasks(tasks, view)
        .flatMap((group) => group.tasks.map((task) => task.id))
        .sort();
      assert.deepEqual(laidOutIds, ids, `вид ${view}: потеряны или повторены id задач`);
    }
    assert.deepEqual(tasks, PRISTINE_TASKS, 'раскладка не должна менять задачи');
  });

  test('пустой результат: пустой набор задач в обоих видах даёт пустой список групп', () => {
    for (const view of VIEWS) {
      assert.deepEqual(layoutTasks([], view), [], `вид ${view}`);
    }
  });
});
