---
version: alpha
name: Инженерная студия
colors:
  primary: "#2fd3bd"
  on-primary: "#0b1514"
  surface: "#15181d"
  on-surface: "#eef1f5"
  on-surface-variant: "#a7b0bd"
  hero-background: "#0b0b0e"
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
  filter-toggle-control:
    backgroundColor: "{colors.surface-container-high}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.sm}"
    height: 44px
  filter-toggle-control-selected:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sm}"
    height: 44px
  label-plate:
    backgroundColor: "{colors.hero-background}"
    textColor: "{colors.on-surface-variant}"
    rounded: "{rounded.sm}"
    padding: "4px 8px"
---

## Overview

<!-- AGENT NOTE: uncertain — validate during grill-me. Evidence: dark palette and type measured in Puppeteer at 1440×900 (body #15181d, text #eef1f5, accent #2fd3bd); light and dark passes identical; "utilitarian / restrained" personality is inferred from the measured palette and type. -->

Инженерная студия — одностраничный русскоязычный сайт-визитка: три направления работы, два интерактивных демо на синтетических данных, порядок работы и контакт. Визуальный язык — тёмная тема с одним бирюзовым акцентом, системным sans-serif для текста и monospace для подписей, скруглением 8px и шагом сетки 4px; в hero — дизеризованная дуга-планета у нижнего края с пиксельным флаговым гало: белые, синие и красные пиксели перемешиваются с преобладанием белого сверху, синего в середине и красного у каймы. Оба прохода извлечения (`prefers-color-scheme: light` и `dark`) при 1440×900 дали одинаковые вычисленные цвета CSS-темы (11 значений); вычисленное `color-scheme` корневого элемента — `dark`, отдельная тёмная палитра в замере не проявилась. Другие цветовые схемы и ширины окна не проверялись.

## Colors

<!-- AGENT NOTE: uncertain — validate during grill-me. Evidence: auto-classifier ranked accent #2fd3bd as tertiary; agent mapped it to primary because it fills primary CTAs and selected demo controls; surface levels mapped from computed backgrounds (panel details #191d23, cards/panel #1d2127, panel bar/demo controls #262c34) and hero #0b0b0e kept as hero-background to stay within three surface-container levels; light and dark passes produced the same 11 distinct colors. -->

Палитра построена на непрозрачных тёмных поверхностях и одном ярком акценте:

- **Primary (#2fd3bd):** бирюзовый акцент для основной кнопки, выбранных контролов демо, акцентных рамок и текста.
- **On Primary (#0b1514):** тёмный текст и иконки на primary-поверхности.
- **Surface (#15181d):** фон страницы и базовый слой.
- **On Surface (#eef1f5):** основной текст.
- **On Surface Variant (#a7b0bd):** приглушённый текст, подписи и метаданные.
- **Hero Background (#0b0b0e):** фон первого экрана и непрозрачные плашки под метками.
- **Surface Container Low (#191d23):** утопленная область подробностей внутри панели.
- **Surface Container (#1d2127):** карточки, тело панели и вторичная кнопка.
- **Surface Container High (#262c34):** шапка панели, контролы демо и строка, требующая внимания.
- **Outline (#66717e):** рамки элементов управления.
- **Outline Variant (#343b45):** тонкие рамки карточек и разделителей.

Декоративный canvas-слой героя использует собственную палитру, не входящую в CSS-токены: rim `#b0c4ff`, core `#ec76d6`, medium `#9e40e2`, wide `#5c20a8`, star `#ebf0ff`, grid `#f4f7fc`, flagWhite `#ebebeb`, flagBlue `#3c78e6`, flagRed `#d63840`. Флаговые цвета задают статистическое преобладание по высоте (белый сверху, синий в середине, красный у каймы), а пиксели цветов чередуются по hash-roll и уступают место тёмному небу; 2×2-ячейка задаёт разреженность. Эти цвета декоративные и не используются в UI-тексте или фоне интерфейса.

Пары текста и фона проверяются тестом контраста; при изменении темы сохраняйте их не ниже WCAG AA.

## Typography

<!-- AGENT NOTE: uncertain — validate during grill-me. Evidence: Puppeteer computed tuples at 1440×900: 56/700 h1, 24/700 h2, 20/700 h3, 20/400 hero subtitle only (`.lead` is 16/400), 16/400 body, 16/600 buttons, 16/700 panel titles, 16/700 mono brand, 14/400 sans, 14/400 and 14/700 mono; token role names (`headline-*`, `title-*`, `label-*`, `button-label`, `brand`) are assigned by agent; hero title uses clamp(2rem, 1.2rem + 2.6vw, 3.5rem) and changes with viewport. -->

- **Headline-lg:** 56px / 700, line-height 61.6px, letter-spacing −1.12px — заголовок первого экрана.
- **Headline-md:** 24px / 700, line-height 26.4px — заголовки разделов `h2`.
- **Title-lg:** 20px / 700, line-height 22px — заголовки карточек `h3`.
- **Title-md:** 16px / 700, line-height 25.6px — заголовки панелей.
- **Body-lg:** 20px / 400, line-height 32px — подзаголовок первого экрана (`.hero__subtitle`).
- **Body-md:** 16px / 400, line-height 25.6px — основной текст и вводный `.lead`.
- **Body-sm:** 14px / 400, line-height 22.4px — мелкий текст sans-serif.
- **Button-label:** 16px / 600, line-height 25.6px — надписи кнопок.
- **Label-md:** 14px / 400, line-height 22.4px — monospace-подписи и метаданные.
- **Label-md-strong:** 14px / 700, line-height 22.4px — акцентные monospace-статусы.
- **Label-md-caps:** 14px / 400, line-height 22.4px, letter-spacing 1.12px — заголовки внутри панели, верхний регистр.
- **Brand:** 16px / 700, line-height 25.6px, letter-spacing 1.28px — monospace-название студии в шапке, верхний регистр.

Основное семейство — `system-ui` с fallback-стеком без внешних шрифтов; служебные подписи — `ui-monospace` с локальным fallback. Финальная фраза заголовка героя выделена отдельной строкой `.hero__accent` цветом primary.

## Layout

Раскладка строится на шаге 4px. Контейнер ограничен 75rem (1200px) и имеет боковые поля 1.25rem (20px); при ширине окна 1440px вычисленная ширина контейнера — 1240px. Направления выводятся сеткой из трёх колонок (3×384px), демо — из двух (2×588px), шаги процесса — из четырёх (4×288px). В hero дуга-планета проходит по нижнему краю под сценой; текст остаётся слева на тёмном небе, сцена — справа. Шапка `.site-header` закреплена сверху (`position: sticky`, `top: 0`, `z-index: 20`, непрозрачный фон `--color-bg`); `scroll-padding-top` 5.5rem (10rem на узких экранах) учитывает её высоту у якорей. Каждый раздел `.section > .container` оформлен фреймом: фон `surface-sunken`, рамка 1px `outline-variant`, внутренний hairline с отступом 8px, акцентная метка 2px на верхней рамке и смещённая пластина 8px; у карточек `.card` — акцентный штрих 2px сверху. Шкала отступов: `sm` 4px, `md` 8px, `lg` 16px, `xl` 32px; в стилях также используются промежуточные значения 12px, 24px и 48px.

## Elevation & Depth

Глубина задаётся непрозрачными слоями поверхности и рамками 1px `outline` / `outline-variant`. Панель `.panel` добавляет непрозрачную смещённую тень без размытия и альфа-канала: `8px 8px 0 0 #191d23, 8px 8px 0 1px #343b45`. Карточки плоские, с рамкой 1px; строка, требующая внимания, отмечена внутренней полосой 4px цвета primary. Первый экран использует два canvas-слоя: базовый `.hero__backdrop` (z-index 0) под контентом с дизеризованной дугой-планетой у нижнего края, пиксельным флаговым гало (белые, синие и красные пиксели перемешиваются, преобладая сверху вниз белый → синий → красный) и в шесть раз более редкими звёздами (пиксельные спрайты 1×1 px); поверх свечения планеты внутри её диска рисуется белая полупрозрачная двойная сетка широты и долготы (две линии по 2 px с зазором 1.5 px в прежней полосе 5.5 px, `LINE_ALPHA` 0.68, шаг 4.5° по широте и 5° по долготе), ортографически спроецированная на сферу с центром и радиусом дуги, поэтому линии изгибаются по поверхности планеты и гаснут в тихих зонах; линии долготы медленно вращаются вокруг оси, а линии широты ползут от горизонта к зрителю, в центр диска; вместе сетка идёт вглубь, имитируя вращение планеты к зрителю; у красной каймы (до `DENSE_HALO_END` 0.42 с плавным спадом `DENSE_HALO_FADE` 0.16) тёмные пропуски дизеризации заполняются плотной красно-синей мозаикой, а цвет пропусков берётся по псевдо-смещённому hash (`PSEUDO_SHIFT_DX` 17, `PSEUDO_SHIFT_DY` 31); выше, в синей полосе, возвращается разреженная дизеризация (`HALO_DENSITY` 0.62), поэтому яркие синие пиксели чередуются с тёмными промежутками и не сливаются в сплошное поле; звёзды рисуются по всему небу до каймы и лежат на заднем плане: для закрашенных пикселей гало база берётся без звезды (`skyTone(0)`), поэтому звёзды полностью замещаются цветом, а в прозрачных пропусках верхней разреженной зоны видны как фон; линии сетки сохраняются; и прозрачный `.hero__snow` (z-index 2) поверх текста и сцены со снежинками-частицами без масок тихих зон и плашек; оба слоя не перехватывают указатель. Тихие зоны под заголовком, подзаголовком и плашками панели/схемы очищены от звёзд и цветного гало базового слоя; у CTA-кнопок тихая зона сужена до фактической ширины кнопок с фейдом 16 px вместо 48 px, чтобы тёмная полоса не уходила вправо. В замере при 1440×900 у 204 видимых элементов не обнаружено `backdrop-filter`, вычисленные цвета фона, текста и рамок непрозрачны (прозрачность встречается только как `rgba(0, 0, 0, 0)` у элементов без фона), а обе тени панели используют непрозрачные rgb-цвета.

## Shapes

Прямоугольные поверхности скруглены на 8px (`--radius: 0.5rem`): кнопки, карточки, панели, метки и контролы демо. Острые углы (`0px`) остаются у разделителей и областей без скругления; формы «таблетка» (`9999px`) не используются.

## Motion & Micro-interaction

<!-- AGENT NOTE: uncertain — validate during grill-me. Evidence: constants in js/hero-backdrop-field.js and js/hero-backdrop-snow.js (FRAME_INTERVAL 33.3ms, BREATH_PERIOD 4000ms, GLOW_PERIOD 2500ms, LIFT_HEIGHT 190, HALO_DENSITY 0.62, HALO_INTENSITY 0.84, COLOR_ROLL_SALT, SHINE_PERIOD 2000ms, SHINE_SPATIAL 0.018, SHINE_SLOPE 0.011, spark life 6.4–16s, STAR_DENSITY_DIVISOR 6, STAR_DIAMETER 1, SPARK_FADE_IN 0.15; planet grid LAT_STEP 4.5°, LON_STEP 5°, LINE_WIDTH 2, LINE_GAP 1.5, LINE_ALPHA 0.68, SPIN_PERIOD 360000ms (шаг рисунка 5s), LAT_STEP_MS 5000 in js/hero-backdrop-planet.js; DENSE_HALO_END 0.42, DENSE_HALO_FADE 0.16, PSEUDO_SHIFT_DX 17, PSEUDO_SHIFT_DY 31, bandEntry skyTone(0), plantStar above < 0 in js/hero-backdrop-field.js), tests/hero-backdrop-tuning.test.js and browser checks; reduced motion yields one static frame. -->

UI-переходы короткие: 150ms ease-out для цвета и рамки кнопок; при `prefers-reduced-motion` они отключены. Фон героя живёт в canvas-цикле не чаще 30 fps: волна «дыхания» ±12% с периодом 4 с, пульсация свечения 2.5 с, флаговое гало ярче и разреженнее (цвета `#ebebeb` / `#3c78e6` / `#d63840`, `HALO_DENSITY` 0.62, цвет пикселя по hash-roll, подъём 190 px; пиксели чередуются и пропускают тёмное небо; красные пиксели дополнительно переливаются по яркости — hash-разброс и волна 2 с по плоскости красной полосы), снежинки с боковым синусоидальным блужданием и плавным появлением/затуханием (6.4–16 с) на прозрачном верхнем слое. Звёздная плотность снижена в шесть раз относительно исходной, а звёзды рисуются спрайтами 1×1 px; звёзды и 2×2-дизеризация гало статичны по сетке; двойная белая сетка планеты движется в двух направлениях: долготы вращаются вокруг оси (полный оборот 360 с), а широты ползут от горизонта к зрителю и в центр диска; шаг рисунка по обеим осям 5 с, поэтому кадр периодичен через 20 с; при `prefers-reduced-motion` рисуется один статичный кадр без rAF-цикла.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
```

## Components

<!-- AGENT NOTE: uncertain — validate during grill-me. Evidence: auto-detector misclassified 209–212px-wide buttons as `card-*` because the card heuristic triggers above 200px; Puppeteer probe confirmed `.button--primary`/`.button--secondary` are `<a>` controls 44px high, `.card` is `<article>` with 24px padding, and `.panel` has the offset shadow; hover/focus-visible values captured via forced CSS pseudo-states after 250ms transition settle; `:active` matched rest state. -->

- **Buttons:** `button-primary` — фон primary, текст on-primary, высота 44px, горизонтальные отступы 24px, радиус 8px, 16px/600. При hover фон становится on-surface, текст — surface. `button-secondary` — фон surface-container, текст on-surface, рамка 1px outline; при hover текст и рамка становятся primary, фон не меняется. `:focus-visible` для обеих кнопок — внешняя обводка 2px primary с отступом 3px; отдельного `:active`-стиля нет.
- **Demo controls:** токены `filter-toggle-control` и `filter-toggle-control-selected` относятся только к кнопкам фильтров и переключателя: высота 44px, радиус 8px, рамка 1px; невыбранное состояние — фон surface-container-high, текст on-surface; выбранное `aria-pressed="true"` — фон primary, текст on-primary, рамка primary. Кнопки выбора сервиса имеют базовую высоту 44px (строка `service--attention` в замере — 63px, причина не проверялась), те же радиус 8px и рамку 1px; их `aria-pressed="true"` сохраняет фон surface-container-high и текст on-surface, меняя только рамку на primary. Hover в замере не меняет вычисленные стили; `:focus-visible` — та же обводка 2px primary с отступом 3px. `aria-pressed` — сохраняемое состояние контрола, а не hover.
- **Cards:** `.card` — фон surface-container, текст on-surface, рамка 1px outline-variant, радиус 8px, внутренний отступ 24px, без тени.
- **Panels:** `.panel` — фон surface-container, рамка 1px outline, радиус 8px, тень со смещением 8px; шапка `.panel__bar` — фон surface-container-high и отступы 12px 16px; область подробностей `.panel__details` — фон surface-container-low и отступы 12px 16px 16px. В hero `.hero__stage .panel` использует hairline-рамку 1px outline-variant (#343b45), а `.panel__title` и `.panel__tag` набраны monospace 14px (label-md-strong / label-md).
- **Labels and tags:** `.label` — 14px monospace, цвет on-surface-variant; метки поверх первого экрана лежат на плашке hero-background с отступами 4px 8px и радиусом 8px. `.panel__tag` — primary-текст и рамка 1px primary, радиус 8px.
- **Navigation:** ссылки шапки — on-surface 16px/400; при hover цвет становится primary и появляется подчёркивание; фокус-кольцо — 2px primary с отступом 3px. Шапка закреплена сверху (`sticky`, `z-index 20`) с непрозрачным фоном страницы.

## Do's and Don'ts

<!-- AGENT NOTE: uncertain — validate during grill-me. Evidence: rules derived from measured tokens and forced pseudo-states; these are recommendations for future design work, while contrast is additionally covered by tests/contrast.test.js. -->

- Do использовать primary #2fd3bd только для основной кнопки, выбранных контролов и акцентных деталей.
- Do сохранять контраст текста и фона не ниже WCAG AA при изменении токенов.
- Do использовать радиус 8px для кнопок, карточек, панелей и меток.
- Do оставлять monospace для меток, статусов и служебных подписей.
- Do сохранять `:focus-visible` в виде обводки 2px primary с отступом 3px.
- Do держать снежинки на прозрачном слое `.hero__snow` поверх переднего плана (z-index 2, pointer-events none), чтобы элементы не отменяли эффект.
- Don't вводить светлую тему или второй акцентный цвет: измеренная палитра тёмная и содержит один акцент.
- Don't использовать альфа-прозрачность и размытые тени для цветов темы: глубина строится на непрозрачных слоях и смещённой тени панели.
- Don't путать кнопку с карточкой: у CTA-кнопки высота 44px и горизонтальные отступы 24px, у демо-кнопок базовая высота 44px (сервисная строка может расти), у карточки внутренний отступ 24px по всем сторонам.
- Don't использовать декоративные canvas-цвета гало и сетки планеты (#ebebeb, #3c78e6, #d63840, #f4f7fc) в UI-тексте или фоне интерфейса: это только декоративный canvas-слой.
- Don't полагаться только на hover: выбранное состояние контролов демо задаётся `aria-pressed`, а фокус должен оставаться видимым с клавиатуры.
