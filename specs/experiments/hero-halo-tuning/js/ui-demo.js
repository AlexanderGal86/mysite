// story: e01s04 — отрисовка демо «UI до / после»: состояние живёт только в памяти страницы.
import { tasks } from './data/tasks-data.js';
import { layoutTasks, toggleView } from './ui-demo-logic.js';

const CAPTIONS = {
  before: 'До: задачи идут одним списком, у названия, статуса, приоритета и исполнителя одинаковый вид',
  after: 'После: задачи сгруппированы по статусу, название выделено, статус подписан, приоритет и исполнитель приглушены',
};

const controls = document.querySelector('#ui-body');
const viewButtons = [...document.querySelectorAll('#ui-toggle button')];
const caption = document.querySelector('#ui-caption');
const taskBoard = document.querySelector('#ui-tasks');

const state = { view: 'before' };

function node(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

// Строки задач строятся один раз: переключение вида только раскладывает их по спискам, поэтому задачи не плодятся.
function createTaskItem(task) {
  const meta = node('span', 'task__meta', '');
  meta.replaceChildren(
    node('span', 'task__status', task.status),
    node('span', 'task__priority', task.priority),
    node('span', 'task__assignee', task.assignee),
  );
  const item = node('li', '', '');
  item.dataset.taskId = task.id;
  item.replaceChildren(node('span', 'task__title', task.title), meta);
  return item;
}

const taskItems = new Map(tasks.map((task) => [task.id, createTaskItem(task)]));

function taskList(groupTasks) {
  const list = node('ul', 'panel__list', '');
  list.append(...groupTasks.map((task) => taskItems.get(task.id)));
  return list;
}

function renderBoard(groups) {
  taskBoard.replaceChildren(...groups.flatMap((group) => {
    const heading = group.status === null ? [] : [node('h4', '', group.status)];
    return [...heading, taskList(group.tasks)];
  }));
}

function render() {
  for (const button of viewButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.view === state.view));
  }
  caption.textContent = CAPTIONS[state.view];
  taskBoard.classList.toggle('ui--after', state.view === 'after');
  renderBoard(layoutTasks(tasks, state.view));
}

for (const button of viewButtons) {
  button.addEventListener('click', () => {
    if (button.dataset.view !== state.view) state.view = toggleView(state.view);
    render();
  });
}

render();
controls.hidden = false;
