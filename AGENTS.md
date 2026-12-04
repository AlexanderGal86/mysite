# Инженерная студия — AI Agents

> **Multi-agent context** — This file is the canonical project context for Cline, Aider, OpenCode and other AGENTS.md-native tools. Claude Code and Cursor read it via the `CLAUDE.md` symlink.

Read CONVENTIONS.md before any GitHub or git operation.

<!-- BEGIN bigpowers:context-routing -->
## Context Routing
Подкаталогных AGENTS.md нет; контекст один — этот файл для `specs/**`, `css/**`, `js/**`, `tests/**`.
<!-- END bigpowers:context-routing -->

<!-- BEGIN bigpowers:learned-preferences -->
## Learned User Preferences
- Код сайта пишет субагент `worker` на модели `zai/glm-5.4`; родительская сессия планирует, проверяет и коммитит (решение владельца, 2026-12-04).

## Workspace Facts
- Node.js v24.16.0, Python 3.10.12; браузеры через глобальный `playwright-cli` (Firefox 155, Chrome 154); `file:` URL заблокирован — нужен локальный HTTP-сервер.
<!-- END bigpowers:learned-preferences -->

<!-- BEGIN bigpowers:project -->
## Project
Одностраничный сайт-визитка на русском. Три направления работы студии, два интерактивных демо на синтетических данных. Порядок работы и контакт; статические HTML, CSS и JavaScript без зависимостей.
Stack: HTML5, CSS, JavaScript (ES-модули); Node.js 24 только для тестов; Python 3 только для локального сервера; без framework, сборщика и зависимостей.

## Commands

| Action | Command |
|--------|---------|
| Run | `python3 -m http.server 8000 --bind 127.0.0.1` → http://127.0.0.1:8000/ |
| Test | `node --test` — файлы `tests/*.test.js` |
| Build | нет — статический сайт, сборки нет |
| Lint | `find . -name '*.js' -not -path './.git/*' -not -path './node_modules/*' -not -path './.pi/*' -print0 \| xargs -0 -r -n1 node --check` |
| Preflight | `bash scripts/preflight.sh` (появится в e01s01) |
| CI | нет; при появлении PR — `gh pr checks` |

## Preflight
`bash scripts/preflight.sh` требует хотя бы один пройденный тест и успешную проверку синтаксиса. Выполнять из корня проекта.
До создания первого теста действует ограниченный bootstrap e01s01 из CONVENTIONS.md.
## Test
node --test
## Lint
find . -name '*.js' -not -path './.git/*' -not -path './node_modules/*' -not -path './.pi/*' -print0 | xargs -0 -r -n1 node --check
Линтера нет. `"type": "module"` в `package.json` обязателен для проверки синтаксиса ES-модулей.

## Architecture
- `index.html` — семантические разделы и точки монтирования демо; `css/` — тема на CSS-переменных и раскладка; `tests/*.test.js` — `node:test` + `node:assert/strict`.
- `js/` — ES-модули: модуль отрисовки на демо, отдельные модули данных, чистая логика без DOM (фильтрация, выбор, переключение); `README.md` — запуск и проверки.

## Domain Language
| Термин | Значение |
|--------|----------|
| Инженерная студия | Рабочее название и текст шапки страницы |
| Направление | Одна из трёх равноправных карточек услуг |
| Демонстрация · синтетические данные | Обязательная маркировка обоих демо |
| Панель Linux-инфраструктуры | Демо 1: четыре сервиса, фильтры, счётчик, подробности |
| UI «до / после» | Демо 2: один набор данных, переключатель представления |
| Рабочий инструмент | Третий шаг схемы «Технология → Адаптация → Рабочий инструмент» |

## Conventions
- Семантический HTML, `lang="ru"`, заголовки без пропуска уровней, настоящие кнопки и ссылки, видимый фокус; тексты на русском, обращение «вы».
- Цвета и типографика — CSS-переменные в одном файле; без альфа-прозрачности в цветах текста и фона (для автопроверки контраста).
- Импорты ES-модулей с явным расширением `.js`; `package.json` содержит `"type": "module"`.
- Логика демо — чистые функции без DOM в отдельном модуле; данные демо определяются один раз, отдельно от отрисовки.
- Комментарии — одна строка и только там, где причина не видна. Полный глоссарий: `specs/product/GLOSSARY_LATEST.yaml`.

## Never
- Never dismiss reproducible gate failures as pre-existing or out of scope
- Красный Preflight блокирует работу вне первого bootstrap и циклов TDD. Провалы за пределами текущего цикла — `quick-fix` или `fix-bug`.
- Никаких выдуманных отзывов, клиентов, кейсов, метрик, сертификатов, завершённых внедрений и фиктивных контактов; Red Hat не подавать как подтверждённую специализацию.
- Никаких внешних ресурсов и запросов: CDN, удалённые шрифты, аналитика, cookies, сторонние API, зависимости и сборщики.
- Не публиковать сайт (GitHub Pages, хостинг, домен) без отдельного решения владельца. Демо не выполняют реальных действий и ничего не сохраняют.
- Не менять решения `PLAN.md` без явного решения владельца; не коммитить и не пушить в `main` напрямую — только ветка и `land-branch.sh` (для человека — pull request, см. README).
- Не хранить секреты, адреса хостов и описания машин в репозитории.

## Agent Rules
- **Workflow Mandate:** Use bigpowers skills (e.g. `plan-work`, `develop-tdd`) for structured work.
- **Always Green:** перед переходом к следующей истории Preflight и настроенный CI должны пройти.
- Read specs/ and CONVENTIONS.md before writing code.
- Write the minimum code that solves the stated problem.
- Run tests after every change. Show evidence before declaring done.
- All planning output goes in specs/.

## Token Economy — Minimal Footprint
1. **Check existing dependencies first.** DO inspect existing modules before adding a file.
2. **Prefer mature, maintained libraries.** Here: none — the project forbids dependencies.
3. **Copy validated patterns.** DO follow patterns already used in this repo.
4. **Keep the simplest working implementation.** NEVER add preventive abstraction or unused config layers.
<!-- END bigpowers:project -->
