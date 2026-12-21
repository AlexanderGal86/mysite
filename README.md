# Инженерная студия — страница-визитка

[![Первый экран: заголовок, панель инфраструктуры и дизеризованная дуга-планета у нижнего края на звёздном небе](docs/screenshots/desktop.png)](docs/screenshots/desktop.png)

Одностраничный сайт на русском: статические HTML, CSS и JavaScript (ES-модули), без framework, сборщика и зависимостей. Все ресурсы локальные, внешних запросов нет.

Проект проприетарный: код принадлежит владельцу репозитория, использование и распространение — только с его письменного разрешения (см. `LICENSE`). Просмотр и fork ради pull request разрешены.

Страница предлагает три направления работы, показывает порядок работы и приглашает описать задачу. Две демонстрации интерактивны и работают только на синтетических данных: они ничего не выполняют и ничего не сохраняют. Без JavaScript остаются предложение, направления, порядок работы и пометка контакта; у демонстраций видно пояснение о необходимости JavaScript.

## Запуск

Нужен Python 3 (проверено на 3.10). Браузеры блокируют ES-модули по `file:`, поэтому открывайте страницу через локальный сервер, запущенный из корня проекта:

    python3 -m http.server 8000 --bind 127.0.0.1

Затем открыть http://127.0.0.1:8000/

## Проверки

Нужны Node.js 24 (проверено на v24.16.0) и Bash. Все команды — из корня проекта.

| Проверка | Команда |
| --- | --- |
| Все тесты `tests/*.test.js` (`node:test`) | `node --test` |
| Содержание: четыре шага процесса, передача и поддержка, контакт, режим без JavaScript | `node --test tests/content.test.js` |
| Контраст пар текст/фон из переменных темы по WCAG | `node --test tests/contrast.test.js` |
| Только локальные ресурсы: без внешних адресов и запросов | `node --test tests/no-external-resources.test.js` |
| Синтаксис каждого `.js` | `find . -name '*.js' -not -path './.git/*' -not -path './node_modules/*' -not -path './.pi/*' -print0 \| xargs -0 -r -n1 node --check` |
| Preflight — тесты и синтаксис | `bash scripts/preflight.sh` |
| Браузеры Firefox и Chrome через `playwright-cli` | `bash specs/verifications/run-hero-browsers.sh` |

Preflight требует `"type": "module"` в `package.json`, хотя бы один пройденный тест в TAP-выводе (`# pass N`, N ≥ 1) и успешный `node --check` каждого `.js`. Ноль тестов и только пропущенные тесты считаются красным результатом.

Для браузерной проверки нужны Python ≥ 3.9 (в скрипте используется `str.removeprefix`), Bash, `timeout` из coreutils, Node.js 24 и глобальный пакет [`@playwright/cli`](https://www.npmjs.com/package/@playwright/cli) (проверено на `@playwright/cli@0.1.19`), Firefox для Playwright и Google Chrome (проверено на Firefox 155.0 и Chrome 154):

    npm install -g @playwright/cli
    playwright-cli install-browser firefox

Важно: `playwright-cli install-browser` удаляет из `~/.cache/ms-playwright` сборки браузеров, не зарегистрированные ни одной установленной версией Playwright; если там лежат сборки, нужные другим инструментам, запустите его с `PLAYWRIGHT_SKIP_BROWSER_GC=1` или сначала посмотрите список через `--list`. Chrome берётся системный (канал `chrome`), Chromium из кэша не используется. Скрипт запускает Chrome с `--no-sandbox`, поэтому годится и от root. Скрипт сам поднимает HTTP-сервер на loopback, открывает страницу в обоих браузерах на ширинах от 320 до 1440 px и проверяет раскладку, якоря, клавиатуру, контраст, `prefers-reduced-motion`, обе демонстрации, консоль и запросы, а также страницу без JavaScript. Снимки и результаты он кладёт во временный каталог и печатает его путь.

## Структура

- `index.html` — шапка, первый экран, направления, две демонстрации, порядок работы и контакт; без JavaScript разделы остаются доступны.
- `css/theme.css` — непрозрачные цвета, отступы и размеры; `css/hero.css` — раскладка и оформление первого экрана; `css/sections.css` — разделы, карточки и панели; `css/infra-demo.css` и `css/ui-demo.css` — оформление демонстраций.
- `js/` — ES-модули: `hero-backdrop.js` и его модули `hero-backdrop-geometry.js` / `hero-backdrop-field.js` / `hero-backdrop-planet.js` / `hero-backdrop-snow.js` рисуют фон первого экрана (расчёт пикселей на canvas, без файлов-картинок), `infra-demo.js` и `ui-demo.js` отрисовывают демонстрации, `infra-logic.js` и `ui-demo-logic.js` — чистая логика без DOM, `data/` — синтетические данные.
- `tests/` — `node:test` и `node:assert/strict`: читают `index.html`, `css/` и `js/` как текст и проверяют логику демонстраций.
- `scripts/preflight.sh` — обязательная проверка перед слиянием.
- `docs/screenshots/` — снимки первого экрана (рабочий стол и телефон), обновляются вместе с дизайном.
- `specs/HERO_GLOW_PROCESS.md` — журнал разработки свечения hero, флагового гало и сетки планеты.
- `specs/HERO_HALO_TUNING_OPERATION.md` — подробное описание живой настройки гало и исправления «белой полосы».
- `specs/experiments/hero-halo-tuning/` — сохранённая автономная копия сайта #19 со страницей параметров свечения (эксперимент, не подключён к `main`).

## Скриншоты

Первый экран на телефоне:

![Первый экран на телефоне](docs/screenshots/mobile.png)

## Совместная разработка

Правила проекта — в `AGENTS.md` (для agentic-инструментов) и `CONVENTIONS.md`: ветки вместо работы в `main`, Conventional Commits, зелёный Preflight перед слиянием, планировочная документация в `specs/`. Для новой задачи: `git switch main && git pull && git switch -c <type>/<slug>`, после проверки — pull request в `main`.

Два допустимых пути слияния в `main`, оба заканчиваются зелёным Preflight:

1. **Обычный pull request** (для любого разработчика и любой машины): ветка → push → PR → проверки CI зелёные → слияние через GitHub (squash). Ничего, кроме Git и Node.js, не нужно.
2. **Скрипт bigpowers** (только там, где установлен пакет bigpowers, например в агентной среде владельца): после gate-проверок из корня основной копии `bash "${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}/npm/node_modules/bigpowers/scripts/land-branch.sh" <branch> "<сообщение>"`. Он делает squash-коммит и push в `main`; если скрипта нет — используйте путь 1, а не прямой push.

`CONVENTIONS.md` описывает агентный рабочий процесс (bigpowers) и обязательна для agentic-инструментов; для человека путь 1 полностью заменяет его.
