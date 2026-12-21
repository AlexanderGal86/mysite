const DEFAULTS = {
  pattern: 'dither',
  density: 0.62,
  intensity: 0.84,
  height: 190,
  replaceStars: false,
  fillGaps: false,
  blueMix: 0,
  darkRed: 0.16, darkBlue: 0.09, darkWhite: 0.03,
  starRed: 0.45, starBlue: 0.28, starWhite: 0.16,
  midRed: 0.45, midBlue: 0.30, midWhite: 0.2,
  cloudThreshold: 0.5, cloudScale: 24,
  dashPeriod: 18, dashLength: 7,
  pause: true,
  phaseMs: 0,
  blur: 0,
};

window.__haloConfig = { ...DEFAULTS };
const inputs = new Map();
const valueLabels = new Map();
let pendingRedraw = 0;

function requestRedraw() {
  if (pendingRedraw) return;
  pendingRedraw = window.requestAnimationFrame(() => {
    pendingRedraw = 0;
    if (window.__haloRedraw) window.__haloRedraw();
  });
}

function syncJson() {
  const box = document.getElementById('tunerJson');
  if (box) box.value = JSON.stringify(window.__haloConfig, null, 2);
}

function applyVisuals() {
  const blur = window.__haloConfig.blur || 0;
  const filter = blur > 0 ? `blur(${blur}px)` : '';
  document.querySelectorAll('.hero__backdrop, .hero__snow').forEach((canvas) => { canvas.style.filter = filter; });
  const phase = inputs.get('phaseMs');
  if (phase) phase.disabled = window.__haloConfig.pause === false;
}

function setParam(key, value, fromUi = false) {
  window.__haloConfig[key] = value;
  const input = inputs.get(key);
  if (input && !fromUi) {
    if (input.type === 'checkbox') input.checked = Boolean(value);
    else input.value = value;
  }
  const label = valueLabels.get(key);
  if (label) label.textContent = formatValue(key, value);
  applyVisuals();
  syncJson();
  if (key !== 'blur') requestRedraw();
}

function formatValue(key, value) {
  if (key.endsWith('Red') || key.endsWith('Blue') || key.endsWith('White') || ['density', 'blueMix', 'cloudThreshold', 'intensity'].includes(key)) {
    return `${Math.round(Number(value) * 100)}%`;
  }
  if (key === 'height' || key === 'cloudScale' || key === 'dashPeriod' || key === 'dashLength') return `${value} px`;
  if (key === 'phaseMs') return `${value} мс`;
  if (key === 'blur') return `${value} px`;
  return String(value);
}

function addRange(container, { key, label, min, max, step }) {
  const row = document.createElement('label');
  row.className = 'tuner-row tuner-row--range';
  row.innerHTML = `<span class="tuner-row__head"><span>${label}</span><output></output></span><input type="range" min="${min}" max="${max}" step="${step}">`;
  const input = row.querySelector('input');
  const output = row.querySelector('output');
  input.value = window.__haloConfig[key];
  output.textContent = formatValue(key, window.__haloConfig[key]);
  input.addEventListener('input', () => setParam(key, Number(input.value), true));
  inputs.set(key, input);
  valueLabels.set(key, output);
  container.appendChild(row);
}

function addCheck(container, { key, label }) {
  const row = document.createElement('label');
  row.className = 'tuner-row tuner-row--check';
  row.innerHTML = `<input type="checkbox"><span>${label}</span>`;
  const input = row.querySelector('input');
  input.checked = Boolean(window.__haloConfig[key]);
  input.addEventListener('change', () => setParam(key, input.checked, true));
  inputs.set(key, input);
  container.appendChild(row);
  return input;
}

function addSelect(container, { key, label, options }) {
  const row = document.createElement('label');
  row.className = 'tuner-row tuner-row--select';
  row.innerHTML = `<span>${label}</span><select></select>`;
  const select = row.querySelector('select');
  for (const [value, text] of options) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    select.appendChild(option);
  }
  select.value = window.__haloConfig[key];
  select.addEventListener('change', () => {
    setParam(key, select.value, true);
    if (key === 'pattern' && select.value !== 'dither' && !window.__haloConfig.replaceStars) {
      const stars = inputs.get('replaceStars');
      if (stars) stars.checked = true;
      setParam('replaceStars', true, true);
    }
  });
  inputs.set(key, select);
  container.appendChild(row);
}

function group(title, open = true) {
  const details = document.createElement('details');
  details.className = 'tuner-group';
  details.open = open;
  const summary = document.createElement('summary');
  summary.textContent = title;
  details.appendChild(summary);
  return details;
}

function buildPanel() {
  const fab = document.createElement('button');
  fab.type = 'button';
  fab.id = 'tunerFab';
  fab.className = 'tuner-fab';
  fab.textContent = 'Скрыть параметры';
  document.body.appendChild(fab);

  const panel = document.createElement('aside');
  panel.id = 'tunerPanel';
  panel.className = 'tuner-panel';
  panel.setAttribute('aria-label', 'Параметры свечения');
  panel.innerHTML = `
    <div class="tuner-top">
      <a class="tuner-back" href="README.md">← Инструкция к странице параметров</a>
      <h1>Параметры свечения</h1>
      <p class="tuner-lead">Живая настройка на реальном герое (текущая основа #19, seed=1). Пауза по умолчанию включена; снимите её, чтобы включить пульсацию.</p>
    </div>
  `;
  const body = document.createElement('div');
  body.className = 'tuner-content';
  panel.appendChild(body);

  const modeGroup = group('Режим и основа');
  addSelect(modeGroup, {
    key: 'pattern',
    label: 'Режим рисунка',
    options: [
      ['dither', '#19 · разреженная дизеризация'],
      ['raster', 'A · цветной растр'],
      ['engraving', 'B · орбитальная гравюра'],
      ['clouds', 'C · пиксельные облака'],
    ],
  });
  addRange(modeGroup, { key: 'density', label: 'Плотность ярких пикселей', min: 0, max: 1, step: 0.01 });
  addRange(modeGroup, { key: 'intensity', label: 'Яркость гало', min: 0.2, max: 1.5, step: 0.01 });
  addRange(modeGroup, { key: 'height', label: 'Высота гало', min: 60, max: 190, step: 1 });
  addRange(modeGroup, { key: 'blueMix', label: 'Синий → красный', min: 0, max: 0.8, step: 0.01 });
  body.appendChild(modeGroup);

  const fillGroup = group('Промежутки и звёзды');
  addCheck(fillGroup, { key: 'replaceStars', label: 'Заменить белые звёзды цветным полутоном внутри свечения' });
  addCheck(fillGroup, { key: 'fillGaps', label: 'Заполнять тёмные промежутки (для режима #19)' });
  addRange(fillGroup, { key: 'darkRed', label: 'Промежутки: красный', min: 0, max: 0.8, step: 0.005 });
  addRange(fillGroup, { key: 'darkBlue', label: 'Промежутки: синий (глубже красного)', min: 0, max: 0.8, step: 0.005 });
  addRange(fillGroup, { key: 'darkWhite', label: 'Промежутки: белый', min: 0, max: 0.8, step: 0.005 });
  addRange(fillGroup, { key: 'starRed', label: 'Звёзды → полутон: красный', min: 0, max: 1, step: 0.005 });
  addRange(fillGroup, { key: 'starBlue', label: 'Звёзды → полутон: синий', min: 0, max: 1, step: 0.005 });
  addRange(fillGroup, { key: 'starWhite', label: 'Звёзды → полутон: белый', min: 0, max: 1, step: 0.005 });
  addRange(fillGroup, { key: 'midRed', label: 'Полутон/штрихи/облака: красный', min: 0, max: 1, step: 0.005 });
  addRange(fillGroup, { key: 'midBlue', label: 'Полутон/штрихи/облака: синий', min: 0, max: 1, step: 0.005 });
  addRange(fillGroup, { key: 'midWhite', label: 'Полутон/штрихи/облака: белый', min: 0, max: 1, step: 0.005 });
  body.appendChild(fillGroup);

  const patternGroup = group('Параметры рисунка', false);
  addRange(patternGroup, { key: 'dashPeriod', label: 'Гравюра: период штриха', min: 6, max: 36, step: 1 });
  addRange(patternGroup, { key: 'dashLength', label: 'Гравюра: длина штриха', min: 1, max: 18, step: 1 });
  addRange(patternGroup, { key: 'cloudThreshold', label: 'Облака: порог', min: 0.2, max: 0.8, step: 0.01 });
  addRange(patternGroup, { key: 'cloudScale', label: 'Облака: размер ячейки', min: 10, max: 48, step: 1 });
  body.appendChild(patternGroup);

  const viewGroup = group('Просмотр');
  addCheck(viewGroup, { key: 'pause', label: 'Пауза пульсации' });
  addRange(viewGroup, { key: 'phaseMs', label: 'Фаза пульсации', min: 0, max: 4000, step: 10 });
  addRange(viewGroup, { key: 'blur', label: 'Размытие для оценки баланса', min: 0, max: 16, step: 1 });
  body.appendChild(viewGroup);

  const actions = document.createElement('div');
  actions.className = 'tuner-actions';
  actions.innerHTML = `
    <button type="button" id="tunerReset">Сбросить к #19</button>
    <button type="button" id="tunerCopy">Скопировать JSON</button>
    <button type="button" id="tunerPng">Скачать PNG</button>
  `;
  body.appendChild(actions);

  const jsonBox = document.createElement('textarea');
  jsonBox.id = 'tunerJson';
  jsonBox.readOnly = true;
  jsonBox.spellcheck = false;
  jsonBox.setAttribute('aria-label', 'Текущие параметры JSON');
  body.appendChild(jsonBox);
  const status = document.createElement('p');
  status.id = 'tunerStatus';
  status.className = 'tuner-status';
  body.appendChild(status);

  document.body.appendChild(panel);

  fab.addEventListener('click', () => {
    const closed = panel.classList.toggle('is-closed');
    fab.textContent = closed ? 'Параметры' : 'Скрыть параметры';
    fab.setAttribute('aria-expanded', String(!closed));
  });
  fab.setAttribute('aria-expanded', 'true');

  document.getElementById('tunerReset').addEventListener('click', () => {
    window.__haloConfig = { ...DEFAULTS };
    for (const [key, input] of inputs) {
      if (input.type === 'checkbox') input.checked = Boolean(window.__haloConfig[key]);
      else input.value = window.__haloConfig[key];
      const label = valueLabels.get(key);
      if (label) label.textContent = formatValue(key, window.__haloConfig[key]);
    }
    applyVisuals();
    syncJson();
    requestRedraw();
    status.textContent = 'Возвращён эталон #19.';
  });

  document.getElementById('tunerCopy').addEventListener('click', async () => {
    syncJson();
    try {
      await navigator.clipboard.writeText(jsonBox.value);
      status.textContent = 'JSON скопирован в буфер обмена.';
    } catch {
      jsonBox.select();
      document.execCommand('copy');
      status.textContent = 'JSON выделен и скопирован (Ctrl+C, если не сработало).';
    }
  });

  document.getElementById('tunerPng').addEventListener('click', () => {
    const canvas = document.querySelector('.hero__backdrop');
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = 'halo-tuning.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
    status.textContent = 'PNG сохраняется из текущего кадра.';
  });

  applyVisuals();
  syncJson();
  requestRedraw();
}

buildPanel();
