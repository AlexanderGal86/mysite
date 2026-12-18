export default async (page) => {
  const output = '__ARTIFACTS__';
  const url = page.url();
  if (!/^http:\/\/127\.0\.0\.1:[0-9]+\/$/.test(url)) throw new Error('Expected the local test URL');
  const bad = [];
  const seen = new Set();
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const luminance = (value) => {
    const rgba = value.match(/[\d.]+/g).map(Number);
    check(rgba.length === 3 || rgba[3] === 1, `unsupported color ${value}`);
    return rgba.slice(0, 3).map(n => n / 255).map(n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4).reduce((sum, n, i) => sum + n * [0.2126, 0.7152, 0.0722][i], 0);
  };
  const contrast = (a, b) => {
    const levels = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (levels[0] + 0.05) / (levels[1] + 0.05);
  };
  const samples = [];
  // Контраст текста героя по реальным пикселям холста под ним: берётся самый яркий пиксель прямоугольника.
  const backdropContrast = async (locator, state) => {
    const sample = await locator.evaluate((element) => {
      const canvas = document.querySelector('.hero__backdrop');
      const box = element.getBoundingClientRect();
      const origin = canvas.getBoundingClientRect();
      const x = Math.max(0, Math.floor((box.left - origin.left) * canvas.width / origin.width));
      const y = Math.max(0, Math.floor((box.top - origin.top) * canvas.height / origin.height));
      const data = canvas.getContext('2d').getImageData(x, y, Math.max(1, Math.min(canvas.width - x, Math.ceil(box.width * canvas.width / origin.width))), Math.max(1, Math.min(canvas.height - y, Math.ceil(box.height * canvas.height / origin.height)))).data;
      let max = [0, 0, 0];
      for (let at = 0; at < data.length; at += 4) {
        if (data[at] + data[at + 1] + data[at + 2] > max[0] + max[1] + max[2]) max = [data[at], data[at + 1], data[at + 2]];
      }
      return { title: element.textContent.trim().slice(0, 40), ink: getComputedStyle(element).color, bg: `rgb(${max.join(', ')})`, large: parseFloat(getComputedStyle(element).fontSize) >= 24 };
    });
    const ratio = contrast(sample.ink, sample.bg);
    check(ratio >= (sample.large ? 3 : 4.5), `${sample.title}: ${state} backdrop contrast ${ratio} on ${sample.bg}`);
    samples.push({text: sample.title, state, ink: sample.ink, bg: sample.bg, ratio: +ratio.toFixed(2)});
  };
  page.on('console', message => { if (message.type() === 'error') bad.push(message.text()); });
  page.on('pageerror', error => bad.push(error.message));
  page.on('requestfailed', request => bad.push(`${request.url()} ${request.failure()?.errorText}`));
  page.on('response', response => { if (response.status() >= 400) bad.push(`${response.status()} ${response.url()}`); });
  await page.route('**/*', route => {
    const request = route.request().url();
    if (request.startsWith(url)) {
      seen.add(request.slice(url.length - 1));
      return route.continue();
    }
    bad.push(`external request: ${request}`);
    return route.abort();
  });
  await page.reload();
  const browser = await page.evaluate(() => navigator.userAgent.includes('Firefox') ? 'firefox' : 'chrome');
  const demo = page.locator('#infra-demo');
  const filters = demo.locator('#infra-filters button');
  const services = demo.locator('#infra-services button');
  const details = demo.locator('#infra-details');
  const counter = demo.locator('#infra-counter');
  await filters.first().waitFor({state: 'visible', timeout: 2500}).catch(() => {
    throw new Error('Linux demo did not show an interactive filter');
  });
  const ui = page.locator('#ui-demo');
  const before = ui.getByRole('button', {name: 'До', exact: true});
  const after = ui.getByRole('button', {name: 'После', exact: true});
  await before.waitFor({state: 'visible', timeout: 2500}).catch(() => {
    throw new Error('UI demo did not show an interactive view switch');
  });
  const widths = [320, 360, 390, 768, 1024, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const layout = await page.evaluate(() => {
      const area = (element) => element.getBoundingClientRect();
      const links = [...document.querySelectorAll('a[href]')].map(area);
      const text = area(document.querySelector('.hero__text'));
      const stage = area(document.querySelector('.hero__stage'));
      const directions = [...document.querySelectorAll('#directions article')].map(area);
      return {
        directionColumns: new Set(directions.map(card => card.left)).size,
        scroll: document.documentElement.scrollWidth,
        overlap: links.some((a, i) => links.slice(i + 1).some(b => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)),
        aligned: Math.abs(text.left - area(document.querySelector('.brand')).left) < 1,
        outside: [...document.querySelectorAll('header a, .hero__title, .hero__subtitle, .button, .panel, .service, .facts, .card, #process .label, .steps li, #contact .label, #contact .lead, #infra-demo button, #infra-details li')].filter(element => {
          const box = area(element);
          return box.left < -0.5 || box.right > innerWidth + 0.5 || element.scrollWidth > element.clientWidth + 1;
        }).map(element => `${element.tagName}.${element.className} (${element.clientWidth}/${element.scrollWidth}px)`),
        heroOverlap: text.left < stage.right && stage.left < text.right && text.top < stage.bottom && stage.top < text.bottom,
      };
    });
    check(layout.scroll === width && layout.aligned && layout.outside.length === 0 && !layout.overlap && !layout.heroOverlap, `${browser} ${width}px layout: ${JSON.stringify(layout)}`);
    check(layout.directionColumns === (width < 768 ? 1 : 3), `${browser} ${width}px directions: ${layout.directionColumns} columns`);
    await page.waitForTimeout(250);
    const backdrop = await page.locator('.hero__backdrop').evaluate((canvas) => {
      const css = getComputedStyle(canvas);
      const box = canvas.getBoundingClientRect();
      const parent = canvas.parentElement;
      const heroBox = parent.getBoundingClientRect();
      const snow = parent.querySelector('.hero__snow');
      const snowCss = getComputedStyle(snow);
      const snowBox = snow.getBoundingClientRect();
      const covers = (rect, hero) => [rect.left - hero.left, rect.top - hero.top, rect.width - hero.width, rect.height - hero.height].every((delta) => Math.abs(delta) < 1);
      return {
        first: canvas === parent.firstElementChild,
        snowLast: snow === parent.lastElementChild,
        width: canvas.width, height: canvas.height, cssWidth: box.width, cssHeight: box.height,
        covers: covers(box, heroBox),
        ariaHidden: canvas.getAttribute('aria-hidden'), pointer: css.pointerEvents, position: css.position, zIndex: css.zIndex, rendering: css.imageRendering,
        snowWidth: snow.width, snowHeight: snow.height, snowCssWidth: snowBox.width, snowCssHeight: snowBox.height,
        snowCovers: covers(snowBox, heroBox),
        snowAriaHidden: snow.getAttribute('aria-hidden'), snowPointer: snowCss.pointerEvents, snowPosition: snowCss.position, snowZIndex: snowCss.zIndex, snowRendering: snowCss.imageRendering, snowBackground: snowCss.backgroundColor,
        heroPosition: getComputedStyle(parent).position, heroBackground: getComputedStyle(parent).backgroundColor,
        contentZ: [...parent.querySelectorAll('.hero__text, .hero__stage')].map((element) => getComputedStyle(element).zIndex),
      };
    });
    check(backdrop.first && backdrop.covers && backdrop.ariaHidden === 'true' && backdrop.pointer === 'none' && backdrop.position === 'absolute' && backdrop.zIndex === '0' && backdrop.rendering === 'pixelated' && backdrop.heroPosition === 'relative' && backdrop.heroBackground !== 'rgba(0, 0, 0, 0)' && backdrop.contentZ.every((z) => z === '1'), `${browser} ${width}px backdrop: ${JSON.stringify(backdrop)}`);
    check(backdrop.snowLast && backdrop.snowCovers && backdrop.snowAriaHidden === 'true' && backdrop.snowPointer === 'none' && backdrop.snowPosition === 'absolute' && backdrop.snowZIndex === '2' && backdrop.snowRendering === 'pixelated' && backdrop.snowBackground === 'rgba(0, 0, 0, 0)' && backdrop.contentZ.every((z) => Number(backdrop.snowZIndex) > Number(z)), `${browser} ${width}px snow layer: ${JSON.stringify(backdrop)}`);
    const sizes = [[backdrop.width, backdrop.height, backdrop.cssWidth, backdrop.cssHeight], [backdrop.snowWidth, backdrop.snowHeight, backdrop.snowCssWidth, backdrop.snowCssHeight]];
    check(sizes.every(([canvasWidth, canvasHeight, cssWidth, cssHeight]) => canvasWidth > 0 && canvasHeight > 0 && canvasWidth >= cssWidth / 2 - 1 && canvasWidth <= cssWidth * 2 + 1 && canvasHeight >= cssHeight / 2 - 1 && canvasHeight <= cssHeight * 2 + 1 && canvasWidth * canvasHeight <= 4400000 * 1.01), `${browser} ${width}px canvas sizes: ${JSON.stringify(sizes)}`);
    check(backdrop.snowWidth === backdrop.width && backdrop.snowHeight === backdrop.height, `${browser} ${width}px canvas size mismatch: ${backdrop.width}×${backdrop.height} vs ${backdrop.snowWidth}×${backdrop.snowHeight}`);
    // Текст прямо на холсте — заголовок, его акцентная строка и подзаголовок (их пиксели проверяются выше); всё остальное в герое — на непрозрачных плашках.
    for (const element of await page.locator('.hero__title, .hero__accent, .hero__subtitle').all()) {
      if (await element.isVisible()) await backdropContrast(element, `default ${width}px`);
    }
    // Всё, что стоит в герое прямо на холсте, кроме заголовка и подзаголовка, обязано лежать на непрозрачной плашке.
    const naked = await page.evaluate(() => [...document.querySelectorAll('.hero h1, .hero h2, .hero p, .hero li, .hero dt, .hero dd, .hero span, .hero a')]
      .filter((element) => element.children.length === 0 && element.textContent.trim())
      .filter((element) => !element.matches('.hero__title, .hero__subtitle'))
      .filter((element) => {
        for (let node = element; node; node = node.parentElement) {
          if (getComputedStyle(node).backgroundColor !== 'rgba(0, 0, 0, 0)') return false;
        }
        return true;
      })
      .map((element) => `${element.tagName.toLowerCase()}.${element.className}`));
    check(naked.length === 0, `${browser} ${width}px text directly on the backdrop without an opaque plate: ${JSON.stringify(naked)}`);
    if ([360, 768, 1440].includes(width)) {
      await page.locator('#directions').screenshot({path: `${output}/${browser}-directions-${width}.png`});
      await demo.screenshot({path: `${output}/${browser}-infra-${width}.png`});
    }
    if ([360, 1440].includes(width)) {
      for (const id of ['process', 'contact']) {
        await page.locator(`#${id}`).screenshot({path: `${output}/${browser}-${id}-${width}.png`});
      }
    }
    if (width === 390) {
      await page.evaluate(() => window.scrollTo({top: 0, behavior: 'instant'}));
      await page.screenshot({path: `${output}/${browser}-390x844.png`});
    }
    if ([360, 1024, 1440].includes(width)) {
      const height = await page.locator('.hero').evaluate(el => Math.ceil(el.getBoundingClientRect().bottom + scrollY));
      await page.evaluate(() => window.scrollTo({top: 0, behavior: 'instant'}));
      await page.screenshot({path: `${output}/${browser}-${width}.png`, fullPage: true, clip: {x: 0, y: 0, width, height}});
      if (width === 1440) await page.screenshot({path: `${output}/${browser}-full.png`, fullPage: true});
    }
  }
  const measure = locator => locator.evaluate(element => {
    const css = getComputedStyle(element);
    const firstOpaqueBg = (start) => {
      for (let node = start; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.backgroundColor !== 'rgba(0, 0, 0, 0)') return style.backgroundColor;
      }
      throw new Error('No opaque background');
    };
    const title = element.textContent.trim();
    const size = parseFloat(css.fontSize);
    return { title, ink: css.color, bg: firstOpaqueBg(element), border: css.borderTopColor, surrounding: firstOpaqueBg(element.parentElement), large: size >= 24 || size >= 18.6667 && Number(css.fontWeight) >= 700,
      focus: element.matches(':focus-visible'), outline: css.outlineColor, outlineWidth: parseFloat(css.outlineWidth), outlineOffset: parseFloat(css.outlineOffset), outlineStyle: css.outlineStyle };
  });
  const textContrast = (styles, state) => {
    const ratio = contrast(styles.ink, styles.bg);
    check(ratio >= (styles.large ? 3 : 4.5), `${styles.title}: ${state} contrast ${ratio}`);
    samples.push({text: styles.title, state, ink: styles.ink, bg: styles.bg, ratio: +ratio.toFixed(2)});
  };
  const indicatorContrast = (styles, state, ink) => {
    const ratio = contrast(ink, styles.surrounding);
    check(ratio >= 3, `${styles.title}: ${state} contrast ${ratio}`);
    samples.push({text: styles.title, state, ink, bg: styles.surrounding, ratio: +ratio.toFixed(2)});
  };
  const sampleDemoButton = async (control) => {
    const normal = await measure(control);
    const selected = await control.getAttribute('aria-pressed') === 'true';
    textContrast(normal, selected ? 'selected' : 'default');
    indicatorContrast(normal, selected ? 'selected boundary' : 'boundary', normal.border);
    await control.hover();
    const hover = await measure(control);
    textContrast(hover, selected ? 'selected hover' : 'hover');
    indicatorContrast(hover, 'hover boundary', hover.border);
    await page.mouse.move(0, 0);
  };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const motion = await page.evaluate(() => ({
    media: matchMedia('(prefers-reduced-motion: reduce)').matches,
    scroll: getComputedStyle(document.documentElement).scrollBehavior,
    durations: [...document.querySelectorAll('.button')].map(button => getComputedStyle(button).transitionDuration),
  }));
  check(motion.media && motion.scroll === 'auto' && motion.durations.length === 2 && motion.durations.every(list => list.split(',').every(duration => parseFloat(duration) === 0)), `reduced motion failed: ${JSON.stringify(motion)}`);
  // Движение и заморозка проверяются по реально нарисованным пикселям canvas, а не по счётчику rAF.
  const canvasMotion = (selector, duration) => page.evaluate(async ({ selector, ms }) => {
    const canvas = document.querySelector(selector);
    const ctx = canvas.getContext('2d');
    const grab = () => Uint8Array.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
    const a = grab();
    await new Promise(resolve => setTimeout(resolve, ms));
    const b = grab();
    let appeared = 0;
    let vanished = 0;
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) {
      const la = (a[i] + a[i + 1] + a[i + 2]) * a[i + 3] / 255;
      const lb = (b[i] + b[i + 1] + b[i + 2]) * b[i + 3] / 255;
      if (lb - la > 60) appeared += 1;
      if (la - lb > 60) vanished += 1;
      if (Math.abs(la - lb) > 12) changed += 1;
    }
    return {appeared, vanished, changed};
  }, { selector, ms: duration });
  const frozenBackdrop = await canvasMotion('.hero__backdrop', 400);
  const frozenSnow = await canvasMotion('.hero__snow', 400);
  check(frozenBackdrop.changed === 0 && frozenSnow.changed === 0, `layers must be frozen under reduced motion: ${JSON.stringify({frozenBackdrop, frozenSnow})}`);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.waitForTimeout(600);
  // Заметное движение: гало меняет пиксели базы, снежинки появляются и исчезают на прозрачном верхнем слое.
  const backdropDiff = await canvasMotion('.hero__backdrop', 400);
  const snowDiff = await canvasMotion('.hero__snow', 400);
  check(backdropDiff.changed >= 50, `backdrop shows no visible glow motion: ${JSON.stringify(backdropDiff)}`);
  check(snowDiff.appeared >= 5 && snowDiff.vanished >= 5, `snow layer shows no visible motion: ${JSON.stringify(snowDiff)}`);
  const snowPixels = await page.evaluate(() => {
    const canvas = document.querySelector('.hero__snow');
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let transparent = 0;
    let visible = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] === 0) transparent += 1;
      else visible += 1;
    }
    return {transparent, visible, total: data.length / 4};
  });
  check(snowPixels.transparent > snowPixels.total * 0.95 && snowPixels.visible > 10, `snow layer must be mostly transparent with visible flakes: ${JSON.stringify(snowPixels)}`);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(300);
  const frozenAfter = await canvasMotion('.hero__backdrop', 400);
  const frozenSnowAfter = await canvasMotion('.hero__snow', 400);
  check(frozenAfter.changed === 0 && frozenSnowAfter.changed === 0, `layers must be frozen under reduced motion: ${JSON.stringify({frozenAfter, frozenSnowAfter})}`);
  await page.mouse.move(0, 0);
  for (const element of await page.locator('.brand, h1, h2, h3, .hero__subtitle, .scheme__step, .label, .panel__title, .panel__tag, .service span, .facts dt, .facts dd, .infra__events li, .card__text, .card__list li, .steps li, .lead').all()) {
    if (await element.isVisible()) textContrast(await measure(element), 'default');
  }
  const controls = await page.locator('a[href]').all();
  check(controls.length === 6, `expected six controls: ${controls.length}`);
  for (const element of controls) {
    const normal = await measure(element);
    textContrast(normal, 'default');
    await element.hover();
    textContrast(await measure(element), 'hover');
    await page.mouse.move(0, 0);
    if (await element.evaluate(el => el.classList.contains('button--secondary'))) {
      const ratio = contrast(normal.border, normal.surrounding);
      check(ratio >= 3, `secondary control boundary ${ratio.toFixed(2)}`);
      samples.push({text: normal.title, state: 'boundary', ink: normal.border, bg: normal.surrounding, ratio: +ratio.toFixed(2)});
    }
  }
  await page.reload();
  await before.waitFor({state: 'visible', timeout: 2500});
  const tabOrder = [...controls, ...await filters.all(), ...await services.all(), before, after];
  check(tabOrder.length === 15, `expected 15 keyboard stops: ${tabOrder.length}`);
  for (const [index, element] of tabOrder.entries()) {
    await page.keyboard.press('Tab');
    const style = await measure(element);
    check(await element.evaluate(el => el === document.activeElement) && style.focus && style.outlineWidth >= 2 && style.outlineOffset >= 0 && style.outlineStyle === 'solid', `tab order or focus indicator: ${style.title}`);
    indicatorContrast(style, 'focus ring', style.outline);
    textContrast(style, 'focus');
    if (index === controls.length - 1) await page.screenshot({path: `${output}/${browser}-focus.png`});
  }
  for (const element of controls) {
    const hash = await element.getAttribute('href');
    await page.goto(url);
    await element.click();
    await page.waitForURL(url + hash);
    check(await page.evaluate(() => {
      const target = document.querySelector(':target');
      const box = target?.getBoundingClientRect();
      return box && box.bottom > 0 && box.top < innerHeight;
    }), `invalid anchor ${hash}`);
  }
  await page.goto(url);
  for (let i = 0; i < 5; i++) await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.waitForURL(url + '#contact');
  const arrows = await page.locator('.scheme__step').first().evaluate(element => ({ink: getComputedStyle(element, '::after').color, bg: getComputedStyle(document.querySelector('.hero')).backgroundColor}));
  const arrowRatio = contrast(arrows.ink, arrows.bg);
  check(arrowRatio >= 3, `arrow contrast ${arrowRatio}`);
  samples.push({text: 'Схема: стрелки', state: 'default', ink: arrows.ink, bg: arrows.bg, ratio: +arrowRatio.toFixed(2)});
  const serviceDetails = {
    'reverse-proxy': ['обратный прокси', 'работает', '34 дня', '180 МБ', 'сертификат продлён'],
    app: ['приложение', 'работает', '6 дней', '180 мс', 'выпущена версия 1.42'],
    backup: ['резервное копирование', 'требует внимания', '29 дней', '9 дней назад', 'две ночные копии пропущены'],
  };
  const demoState = async (label, names, selected) => {
    const buttons = await services.all();
    const visible = await Promise.all(buttons.map(button => button.isVisible()));
    const displayed = await Promise.all(buttons.filter((_, i) => visible[i]).map(button => button.innerText()));
    check(displayed.length === names.length && names.every((name, i) => displayed[i].includes(name)), `visible services for ${label}: ${JSON.stringify(displayed)}`);
    check((await counter.innerText()).includes(`${names.length} из 4`), `counter for ${label}`);
    check(await counter.getAttribute('role') === 'status', 'count updates need a status region');
    check(await demo.locator('#infra-filters button[aria-pressed="true"]').count() === 1 && await demo.getByRole('button', {name: label, exact: true}).getAttribute('aria-pressed') === 'true', `pressed filter ${label}`);
    const active = demo.locator('#infra-services button[aria-pressed="true"]');
    check(await active.count() === 1 && (await active.innerText()).includes(selected), `selected service ${selected}`);
    const fields = (await details.innerText()).split(/\n+/).map(line => line.trim());
    check([selected, ...serviceDetails[selected]].every(value => fields.includes(value)), `incorrect details for ${selected}: ${fields.join(' | ')}`);
  };
  await page.goto(url);
  const all = demo.getByRole('button', {name: 'Все', exact: true});
  const running = demo.getByRole('button', {name: 'Работают', exact: true});
  const attention = demo.getByRole('button', {name: 'Требуют внимания', exact: true});
  const focused = locator => locator.evaluate(el => el === document.activeElement);
  await demoState('Все', ['reverse-proxy', 'app', 'db', 'backup'], 'reverse-proxy');
  await all.focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  check(await focused(attention), 'keyboard order must reach the attention filter');
  await page.keyboard.press('Space');
  check(await focused(attention), 'activating a filter moved focus');
  await demoState('Требуют внимания', ['backup'], 'backup');
  await page.keyboard.press('Shift+Tab');
  check(await focused(running), 'reverse Tab must reach the running filter');
  await page.keyboard.press('Enter');
  await demoState('Работают', ['reverse-proxy', 'app', 'db'], 'reverse-proxy');
  const app = demo.getByRole('button', {name: /\bapp\b/});
  await app.press('Space');
  check(await focused(app), 'activating a service moved focus');
  await demoState('Работают', ['reverse-proxy', 'app', 'db'], 'app');
  await all.click();
  await demoState('Все', ['reverse-proxy', 'app', 'db', 'backup'], 'app');
  for (const control of [...await filters.all(), ...await services.all()]) await sampleDemoButton(control);
  await page.goto(url);
  await all.focus();
  await page.keyboard.press('Tab');
  const demoFocus = await measure(running);
  check(demoFocus.focus && demoFocus.outlineWidth >= 2 && demoFocus.outlineStyle === 'solid', 'Linux demo keyboard focus indicator');
  indicatorContrast(demoFocus, 'focus ring', demoFocus.outline);
  textContrast(demoFocus, 'focus');
  await demo.screenshot({path: `${output}/${browser}-infra-focus.png`});
  await page.route(url + 'js/data/infra-data.js', async route => {
    const response = await route.fetch();
    const body = await response.text();
    await route.fulfill({response, body: body.replace(/export const services = \[[\s\S]*?\n\];/, 'export const services = [];')});
  }, {times: 1});
  await page.reload();
  await all.waitFor({state: 'visible', timeout: 2500});
  check(await services.count() === 0 && (await counter.innerText()).includes('0 из 0'), 'empty fixture should have no services');
  check(await demo.locator('#infra-empty').isVisible() && !(await details.isVisible()), 'empty fixture did not explain absence or clear details');
  const uiState = async (view, headings) => {
    check(await before.getAttribute('aria-pressed') === String(view === 'before') &&
      await after.getAttribute('aria-pressed') === String(view === 'after'), `incorrect pressed UI view ${view}`);
    check(JSON.stringify(await ui.locator('h4').allTextContents()) === JSON.stringify(headings), `incorrect UI groups in ${view}`);
    check(await ui.getByRole('list').count() === (headings.length || 1), `incorrect number of UI lists in ${view}`);
    const records = await ui.locator('[data-task-id]').evaluateAll(nodes => nodes.map(node => [node.dataset.taskId, node.innerText.replace(/\s+/g, ' ').trim()]));
    check(records.length === 4 && new Set(records.map(([id]) => id)).size === 4, `missing or duplicated UI tasks in ${view}`);
    for (const [label, expected] of [['Собрать отчёт по резервным копиям', ['В работе', 'высокий', 'Анна К.']], ['Пересобрать образ приложения', ['В работе', 'срочный', 'Пётр В.']]]) {
      check(records.some(([, text]) => text.includes(label) && expected.every(field => text.includes(field))), `missing task information in ${view}: ${label}`);
    }
    return records;
  };
  const grouped = ['В работе', 'Готово', 'К выполнению'];
  await page.reload();
  await before.waitFor({state: 'visible', timeout: 2500});
  const flat = await uiState('before', []);
  await before.focus();
  await page.keyboard.press('Tab');
  const uiFocus = await measure(after);
  check(await focused(after) && uiFocus.focus && uiFocus.outlineWidth >= 2 && uiFocus.outlineStyle === 'solid', 'UI switch keyboard focus indicator');
  indicatorContrast(uiFocus, 'focus ring', uiFocus.outline);
  textContrast(uiFocus, 'focus');
  await page.keyboard.press('Space');
  const rearranged = await uiState('after', grouped);
  check(await focused(after), 'UI view change moved focus');
  await ui.screenshot({path: `${output}/${browser}-ui-focus.png`});
  check(JSON.stringify(flat) !== JSON.stringify(rearranged) && JSON.stringify([...flat].sort()) === JSON.stringify([...rearranged].sort()), 'UI grouping changed task data or did not rearrange the tasks');
  const counts = await ui.getByRole('list').evaluateAll(lists => lists.map(list => list.querySelectorAll('[data-task-id]').length));
  check(JSON.stringify(counts) === '[2,1,1]', `incorrect task count in UI groups: ${counts}`);
  for (const [view, control] of [['before', before], ['after', after]]) {
    await control.press('Enter');
    await uiState(view, view === 'before' ? [] : grouped);
    for (const width of widths) {
      await page.setViewportSize({width, height: 900});
      const clips = await ui.evaluate(element => document.documentElement.scrollWidth > innerWidth ||
        [...element.querySelectorAll('button, h4, li, li span')].some(node => node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1));
      check(!clips, `${browser} ${width}px UI demo overflow in ${view}`);
      if ([360, 1440].includes(width)) await ui.screenshot({path: `${output}/${browser}-ui-${view}-${width}.png`});
    }
    for (const button of [before, after]) await sampleDemoButton(button);
    for (const element of await ui.locator('p, h4, [data-task-id], [data-task-id] span').all()) {
      if (await element.isVisible()) textContrast(await measure(element), 'default');
    }
  }
  await page.reload();
  await before.waitFor({state: 'visible', timeout: 2500});
  check(JSON.stringify(await uiState('before', [])) === JSON.stringify(flat), 'UI did not reset to before on reload');
  const assets = ['/', '/css/theme.css', '/css/hero.css', '/css/sections.css', '/css/infra-demo.css', '/css/ui-demo.css', '/js/infra-demo.js', '/js/infra-logic.js', '/js/data/infra-data.js', '/js/ui-demo.js', '/js/ui-demo-logic.js', '/js/data/tasks-data.js', '/js/hero-backdrop.js', '/js/hero-backdrop-geometry.js', '/js/hero-backdrop-field.js', '/js/hero-backdrop-planet.js', '/js/hero-backdrop-snow.js'];
  check(bad.length === 0, `console or resource problems: ${JSON.stringify(bad)}`);
  check(seen.size === assets.length && assets.every(path => seen.has(path)), `unexpected requests: ${JSON.stringify([...seen])}`);
  return {browser, widths, tabStops: tabOrder.length, requests: [...seen], checks: 'anchors, keyboard, hover, motion, layout, backdrop, Linux filtering/selection, UI view/grouping/reset, console/network', minText: Math.min(...samples.filter(x => ['default', 'hover', 'focus', 'selected', 'selected hover'].includes(x.state) && x.text !== 'Схема: стрелки').map(x => x.ratio)), samples};
}
