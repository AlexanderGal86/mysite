// story: e01s03 — отрисовка демо «Панель Linux-инфраструктуры»: состояние живёт только в памяти страницы.
import { filters, services } from './data/infra-data.js';
import { filterServices, nextSelectedId } from './infra-logic.js';

const STATUS_LABELS = { running: 'работает', attention: 'требует внимания' };

const controls = document.querySelector('#infra-ui');
const filterButtons = [...document.querySelectorAll('#infra-filters button')];
const servicesGroup = document.querySelector('#infra-services');
const counter = document.querySelector('#infra-counter');
const emptyNote = document.querySelector('#infra-empty');
const details = document.querySelector('#infra-details');

const state = { filterId: filters[0].id, selectedId: null };

function node(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

// Кнопки строятся один раз: фильтры и выбор меняют только атрибуты, поэтому фокус остаётся на месте.
function createServiceButton(service) {
  const button = node('button', service.status === 'attention' ? 'service--attention' : '', '');
  button.type = 'button';
  button.dataset.service = service.id;
  button.replaceChildren(
    node('span', 'service__name', service.name),
    node('span', 'service__role', service.role),
    node('span', 'service__state', STATUS_LABELS[service.status]),
  );
  button.addEventListener('click', () => {
    state.selectedId = service.id;
    render();
  });
  return button;
}

function termList(entries) {
  const list = node('dl', 'facts', '');
  for (const [term, value] of Object.entries(entries)) {
    list.append(node('dt', '', term), node('dd', '', value));
  }
  return list;
}

function showDetails(service) {
  details.replaceChildren();
  details.hidden = service === null;
  if (service === null) return;
  const events = node('ul', 'infra__events', '');
  events.append(...service.events.map((event) => node('li', '', event)));
  details.append(
    node('p', 'label panel__heading', 'Подробности'),
    termList({ Сервис: service.name, Назначение: service.role, Состояние: STATUS_LABELS[service.status], Uptime: service.uptime }),
    node('p', 'label', 'Метрики'),
    termList(service.metrics),
    node('p', 'label', 'Последние события'),
    events,
  );
}

function render() {
  const visible = filterServices(services, state.filterId);
  const visibleIds = visible.map((service) => service.id);
  state.selectedId = nextSelectedId(state.selectedId, visibleIds);
  for (const button of filterButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === state.filterId));
  }
  for (const button of serviceButtons) {
    button.hidden = !visibleIds.includes(button.dataset.service);
    button.setAttribute('aria-pressed', String(button.dataset.service === state.selectedId));
  }
  counter.textContent = `Показано ${visible.length} из ${services.length} сервисов`;
  emptyNote.hidden = visible.length > 0;
  showDetails(visible.find((service) => service.id === state.selectedId) ?? null);
}

const serviceButtons = services.map(createServiceButton);

for (const button of filterButtons) {
  button.addEventListener('click', () => {
    state.filterId = button.dataset.filter;
    render();
  });
}

servicesGroup.append(...serviceButtons);
render();
controls.hidden = false;
