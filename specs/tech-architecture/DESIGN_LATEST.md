---
version: alpha
name: Инженерная студия
colors:
  primary: "#2fd3bd"
  on-primary: "#0b1514"
  surface: "#15181d"
  on-surface: "#eef1f5"
  on-surface-variant: "#a7b0bd"
  surface-container-lowest: "#0b0b0e"
  surface-container-low: "#191d23"
  surface-container: "#1d2127"
  surface-container-high: "#262c34"
  outline: "#66717e"
  outline-variant: "#343b45"
typography:
  headline-lg:
    fontFamily: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif
    fontSize: 56px
    fontWeight: 700
    lineHeight: 61.6px
    letterSpacing: -1.12px
  headline-md:
    fontFamily: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif
    fontSize: 24px
    fontWeight: 700
    lineHeight: 26.4px
  title-lg:
    fontFamily: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif
    fontSize: 20px
    fontWeight: 700
    lineHeight: 22px
  title-md:
    fontFamily: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif
    fontSize: 16px
    fontWeight: 700
    lineHeight: 25.6px
  body-lg:
    fontFamily: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif
    fontSize: 20px
    fontWeight: 400
    lineHeight: 32px
  body-md:
    fontFamily: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif
    fontSize: 16px
    fontWeight: 400
    lineHeight: 25.6px
  body-sm:
    fontFamily: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22.4px
  button-label:
    fontFamily: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif
    fontSize: 16px
    fontWeight: 600
    lineHeight: 25.6px
  label-md:
    fontFamily: ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22.4px
  label-md-strong:
    fontFamily: ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace
    fontSize: 14px
    fontWeight: 700
    lineHeight: 22.4px
  label-md-caps:
    fontFamily: ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22.4px
    letterSpacing: 1.12px
  brand:
    fontFamily: ui-monospace, "SF Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace
    fontSize: 16px
    fontWeight: 700
    lineHeight: 25.6px
    letterSpacing: 1.28px
spacing:
  unit: 4px
  sm: 4px
  md: 8px
  lg: 16px
  xl: 32px
rounded:
  none: 0px
  sm: 8px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sm}"
    padding: "0px 24px"
    height: 44px
  button-primary-hover:
    backgroundColor: "{colors.on-surface}"
    textColor: "{colors.surface}"
    rounded: "{rounded.sm}"
  button-secondary:
    backgroundColor: "{colors.surface-container}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.sm}"
    padding: "0px 24px"
    height: 44px
  button-secondary-hover:
    textColor: "{colors.primary}"
    rounded: "{rounded.sm}"
  card-standard:
    backgroundColor: "{colors.surface-container}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.sm}"
    padding: 24px
  control-demo:
    backgroundColor: "{colors.surface-container-high}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.sm}"
    height: 44px
  control-demo-selected:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sm}"
    height: 44px
---

## Overview

<!-- AGENT NOTE: uncertain — validate during grill-me. Evidence: dark palette and type measured in Puppeteer at 1440×900 (body #15181d, text #eef1f5, accent #2fd3bd); light and dark passes identical; "utilitarian / restrained" personality is inferred from the measured palette and type. -->

Инженерная студия — одностраничный русскоязычный сайт-визитка: три направления работы, два интерактивных демо на синтетических данных, порядок работы и контакт. Визуальный язык — тёмная тема с одним бирюзовым акцентом, системным sans-serif для текста и monospace для подписей, скруглением 8px и шагом сетки 4px. Оба прохода извлечения (`prefers-color-scheme: light` и `dark`) дали одинаковые вычисленные цвета: страница объявляет `color-scheme: dark` и не содержит светлой темы.

## Colors

<!-- AGENT NOTE: uncertain — validate during grill-me. Evidence: auto-classifier ranked accent #2fd3bd as tertiary; agent mapped it to primary because it fills primary CTAs and selected demo controls; surface levels mapped from computed backgrounds (hero #0b0b0e, panel details #191d23, cards/panel #1d2127, panel bar/demo controls #262c34); light and dark passes produced the same 11 distinct colors. -->

Палитра построена на непрозрачных тёмных поверхностях и одном ярком акценте:

- **Primary (#2fd3bd):** бирюзовый акцент для основной кнопки, выбранных контролов демо, акцентных рамок и текста.
- **On Primary (#0b1514):** тёмный текст и иконки на primary-поверхности.
- **Surface (#15181d):** фон страницы и базовый слой.
- **On Surface (#eef1f5):** основной текст.
- **On Surface Variant (#a7b0bd):** приглушённый текст, подписи и метаданные.
- **Surface Container Lowest (#0b0b0e):** фон первого экрана и непрозрачные плашки под метками.
- **Surface Container Low (#191d23):** утопленная область подробностей внутри панели.
- **Surface Container (#1d2127):** карточки, тело панели и вторичная кнопка.
- **Surface Container High (#262c34):** шапка панели, контролы демо и строка, требующая внимания.
- **Outline (#66717e):** рамки элементов управления.
- **Outline Variant (#343b45):** тонкие рамки карточек и разделителей.

Пары текста и фона проверяются тестом контраста; при изменении темы сохраняйте их не ниже WCAG AA.

## Typography

<!-- AGENT NOTE: uncertain — validate during grill-me. Evidence: Puppeteer computed tuples at 1440×900: 56/700, 24/700, 20/700, 20/400, 16/400, 16/600, 16/700 sans and 14/400, 14/700 mono; token role names (`headline-*`, `title-*`, `label-*`, `button-label`, `brand`) are assigned by agent; hero title uses clamp(2rem, 1.2rem + 2.6vw, 3.5rem) and changes with viewport. -->

- **Headline-lg:** 56px / 700, line-height 61.6px, letter-spacing −1.12px — заголовок первого экрана.
- **Headline-md:** 24px / 700, line-height 26.4px — заголовки разделов `h2`.
- **Title-lg:** 20px / 700, line-height 22px — заголовки карточек `h3`.
- **Title-md:** 16px / 700, line-height 25.6px — заголовки панелей.
- **Body-lg:** 20px / 400, line-height 32px — подзаголовок первого экрана и вводный текст.
- **Body-md:** 16px / 400, line-height 25.6px — основной текст.
- **Body-sm:** 14px / 400, line-height 22.4px — мелкий текст sans-serif.
- **Button-label:** 16px / 600, line-height 25.6px — надписи кнопок.
- **Label-md:** 14px / 400, line-height 22.4px — monospace-подписи и метаданные.
- **Label-md-strong:** 14px / 700, line-height 22.4px — акцентные monospace-статусы.
- **Label-md-caps:** 14px / 400, line-height 22.4px, letter-spacing 1.12px — заголовки внутри панели, верхний регистр.
- **Brand:** 16px / 700, line-height 25.6px, letter-spacing 1.28px — monospace-название студии в шапке, верхний регистр.

Основное семейство — `system-ui` с fallback-стеком без внешних шрифтов; служебные подписи — `ui-monospace` с локальным fallback.

## Layout

Раскладка строится на шаге 4px. Контейнер ограничен 75rem (1200px) и имеет боковые поля 1.25rem (20px); при ширине окна 1440px вычисленная ширина контейнера — 1240px. Направления выводятся сеткой из трёх колонок (3×384px), демо — из двух (2×588px), шаги процесса — из четырёх (4×288px). Шкала отступов: `sm` 4px, `md` 8px, `lg` 16px, `xl` 32px; в стилях также используются промежуточные значения 12px, 24px и 48px.

## Elevation & Depth

Глубина преимущественно тональная: непрозрачные слои поверхности и рамки 1px `outline` / `outline-variant`. Панель `.panel` добавляет непрозрачную смещённую тень без размытия и альфа-канала: `8px 8px 0 0 #191d23, 8px 8px 0 1px #343b45`. Карточки плоские, с рамкой 1px; строка, требующая внимания, отмечена внутренней полосой 4px цвета primary. Первый экран использует canvas-фон с дугой и свечением, который лежит под контентом и не перехватывает указатель. Полупрозрачных слоёв и `backdrop-filter` нет.

## Shapes

Прямоугольные поверхности скруглены на 8px (`--radius: 0.5rem`): кнопки, карточки, панели, метки и контролы демо. Острые углы (`0px`) остаются у разделителей и областей без скругления; формы «таблетка» (`9999px`) не используются.

## Components

<!-- AGENT NOTE: uncertain — validate during grill-me. Evidence: auto-detector misclassified 209–212px-wide buttons as `card-*` because the card heuristic triggers above 200px; Puppeteer probe confirmed `.button--primary`/`.button--secondary` are `<a>` controls 44px high, `.card` is `<article>` with 24px padding, and `.panel` has the offset shadow; hover/focus-visible values captured via forced CSS pseudo-states after 250ms transition settle; `:active` matched rest state. -->

- **Buttons:** `button-primary` — фон primary, текст on-primary, высота 44px, горизонтальные отступы 24px, радиус 8px, 16px/600. При hover фон становится on-surface, текст — surface. `button-secondary` — фон surface-container, текст on-surface, рамка 1px outline; при hover текст и рамка становятся primary, фон не меняется. `:focus-visible` для обеих кнопок — внешняя обводка 2px primary с отступом 3px; отдельного `:active`-стиля нет.
- **Demo controls:** кнопки фильтров, переключателя и выбора сервиса имеют высоту 44px, радиус 8px и рамку 1px; невыбранное состояние — фон surface-container-high, текст on-surface; выбранное состояние `aria-pressed="true"` — фон primary, текст on-primary, рамка primary (у выбранного сервиса — primary-рамка при сохранении фона). Hover в замере не меняет вычисленные стили; `:focus-visible` — та же обводка 2px primary с отступом 3px. `aria-pressed` — сохраняемое состояние контрола, а не hover.
- **Cards:** `.card` — фон surface-container, текст on-surface, рамка 1px outline-variant, радиус 8px, внутренний отступ 24px, без тени.
- **Panels:** `.panel` — фон surface-container, рамка 1px outline, радиус 8px, тень со смещением 8px; шапка `.panel__bar` — фон surface-container-high и отступы 12px 16px; область подробностей `.panel__details` — фон surface-container-low и отступы 12px 16px 16px.
- **Labels and tags:** `.label` — 14px monospace, цвет on-surface-variant; метки поверх первого экрана лежат на плашке surface-container-lowest с отступами 4px 8px и радиусом 8px. `.panel__tag` — primary-текст и рамка 1px primary, радиус 8px.
- **Navigation:** ссылки шапки — on-surface 16px/400; при hover цвет становится primary и появляется подчёркивание; фокус-кольцо — 2px primary с отступом 3px.

## Do's and Don'ts

<!-- AGENT NOTE: uncertain — validate during grill-me. Evidence: rules derived from measured tokens and forced pseudo-states; these are recommendations for future design work, while contrast is additionally covered by tests/contrast.test.js. -->

- Do использовать primary #2fd3bd только для основной кнопки, выбранных контролов и акцентных деталей.
- Do сохранять контраст текста и фона не ниже WCAG AA при изменении токенов.
- Do использовать радиус 8px для кнопок, карточек, панелей и меток.
- Do оставлять monospace для меток, статусов и служебных подписей.
- Do сохранять `:focus-visible` в виде обводки 2px primary с отступом 3px.
- Don't вводить светлую тему или второй акцентный цвет: измеренная палитра тёмная и содержит один акцент.
- Don't использовать альфа-прозрачность и размытые тени для цветов темы: глубина строится на непрозрачных слоях и смещённой тени панели.
- Don't путать кнопку с карточкой: у кнопки высота 44px и горизонтальные отступы 24px, у карточки внутренний отступ 24px по всем сторонам.
- Don't полагаться только на hover: выбранное состояние контролов демо задаётся `aria-pressed`, а фокус должен оставаться видимым с клавиатуры.
