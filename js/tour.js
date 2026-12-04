/* Обучение карточками: подсвечивает элемент и объясняет, как им пользоваться. */
(function () {
  'use strict';
  const { $, h, local } = window.UI;
  let host = {};
  let index = 0, shade = null, card = null;

  const STEPS = [
    { title: 'Добро пожаловать в MonoPen', text: 'За минуту покажем всё главное: редактор, живой предпросмотр, ИИ-помощника, проверку кода и проекты. Листайте стрелками или кнопкой «Далее».' },
    { el: '#editor', title: 'Весь файл в одном поле', text: 'HTML, стили и скрипты пишутся вместе, как в обычном файле. Подсказки, автозакрытие тегов, Ctrl+Z отменяет даже большую замену ИИ за один шаг.' },
    { el: '#tabs', title: 'Несколько файлов', text: 'Вкладки над кодом — файлы проекта. «+» добавляет стили, скрипты или картинки: новый style.css или script.js сразу подключается к странице.' },
    { el: '.switch', title: 'Код и предпросмотр', text: 'Кнопки «код» и «глаз» нажимаются независимо: только код, пополам или результат на весь экран. Ctrl+1 и Ctrl+2 делают то же с клавиатуры.' },
    { el: '#previewPane .bar', prepare: 'preview', title: 'Живой результат', text: 'Страница обновляется прямо во время набора. Сверху ширина экрана (компьютер, планшет, телефон), консоль и ⤢ на весь экран. Границу между панелями можно тянуть.' },
    { el: '#btnAI', title: 'ИИ-помощник', text: 'Нажмите или Ctrl+K и опишите задачу обычными словами. ИИ присылает только нужные правки, а MonoPen сам их применяет и проверяет.' },
    { el: '#ai', prepare: 'ai', title: 'Видно каждый шаг', text: 'Пока ИИ работает, здесь идут этапы и таймер. Панель можно свернуть: работа продолжится, а прогресс останется в маленькой плашке. «Копировать промт» отдаст задачу любому чату.' },
    { el: '#editor', prepare: 'code', title: 'Ответ из ChatGPT или Gemini', text: 'Скопируйте ответ с блоками @@FIND / @@REPLACE и нажмите Ctrl+V в редакторе. Вместо вставки текста произойдёт замена, а при сомнениях откроется сравнение.' },
    { el: '#btnFind', title: 'Поиск целым блоком', text: 'Ctrl+F ищет не одну строку, а любой кусок кода из нескольких строк. Отступы можно не учитывать. Ctrl+H — сразу замена.' },
    { el: '#issues', title: 'Проверка без ИИ', text: 'Ошибки HTML, CSS, JavaScript и JSON находятся мгновенно, с номером строки. Нажмите, чтобы увидеть список и перейти к месту ошибки.' },
    { el: '#langBtn', title: 'Двадцать языков', text: 'HTML, CSS, JavaScript, TypeScript, Markdown, SVG, JSON, Python, PHP, SQL, Go, Rust и другие. Для веб-языков есть предпросмотр.' },
    { el: '#btnProjects', title: 'Мои проекты', text: 'Галерея с живыми миниатюрами, поиск и история изменений. Всё хранится на вашем устройстве. Ctrl+S сохраняет, Ctrl+P открывает галерею.' },
    { el: '#btnTheme', title: 'Темы на любой вкус', text: 'Светлая, тёмная, киберпанк, синтвейв, матрица и другие. Подсветку кода можно выбрать отдельно, в том числе с неоновым свечением.' },
    { el: '#btnExport', title: 'Опубликовать и поделиться', text: 'Сайт на GitHub Pages одной кнопкой, код для встраивания на любой сайт, GitHub, Gist, Telegram, ссылка или архив.' },
    { el: '#limits', title: 'Ваш собственный ИИ', text: 'В настройках подключается бесплатный ключ Groq, Gemini, OpenRouter и других, с пошаговой инструкцией. Здесь видно, сколько запросов осталось на сегодня.' },
    { el: '#btnMenu', title: 'Всё остальное в меню', text: 'Библиотеки и Tailwind в один клик, презентация, история, форматирование, настройки (там же ИИ-агенты ChatGPT). И «Как это работает?», если захотите пройти обучение ещё раз.' },
    { title: 'Готово!', text: 'MonoPen бесплатный, работает без интернета и ставится на компьютер. Приятной работы!' },
  ];

  function position() {
    if (!card) return;
    const step = STEPS[index];
    const target = step.el && document.querySelector(step.el);
    const rect = target && target.getBoundingClientRect();
    const visible = rect && rect.width > 0 && rect.height > 0;
    const vw = innerWidth, vh = innerHeight, pad = 6;
    if (visible) {
      Object.assign(shade.style, { display: 'block', left: rect.left - pad + 'px', top: rect.top - pad + 'px', width: rect.width + pad * 2 + 'px', height: rect.height + pad * 2 + 'px' });
    } else Object.assign(shade.style, { display: 'block', left: vw / 2 + 'px', top: vh / 2 + 'px', width: '0px', height: '0px' });
    const cw = card.offsetWidth, ch = card.offsetHeight;
    let left, top;
    if (!visible) { left = (vw - cw) / 2; top = (vh - ch) / 2; }
    else if (rect.bottom + ch + 18 < vh) { top = rect.bottom + 14; left = rect.left + rect.width / 2 - cw / 2; }
    else if (rect.top - ch - 18 > 0) { top = rect.top - ch - 14; left = rect.left + rect.width / 2 - cw / 2; }
    else if (rect.right + cw + 18 < vw) { left = rect.right + 14; top = rect.top + rect.height / 2 - ch / 2; }
    else if (rect.left - cw - 18 > 0) { left = rect.left - cw - 14; top = rect.top + rect.height / 2 - ch / 2; }
    else { left = (vw - cw) / 2; top = vh - ch - 16; }
    card.style.left = Math.max(12, Math.min(vw - cw - 12, left)) + 'px';
    card.style.top = Math.max(12, Math.min(vh - ch - 12, top)) + 'px';
  }

  function show(i) {
    const prev = STEPS[index];
    if (prev && prev.prepare === 'ai' && host.closeAI) host.closeAI();
    index = Math.max(0, Math.min(STEPS.length - 1, i));
    const step = STEPS[index];
    if (step.prepare && host.prepare) host.prepare(step.prepare);
    const last = index === STEPS.length - 1;
    card.textContent = '';
    card.append(
      h('div', { class: 'tour-dots', 'aria-hidden': 'true' }, STEPS.map((_, n) => h('i', { class: n === index ? 'on' : '' }))),
      h('h3', {}, step.title),
      h('p', {}, step.text),
      h('div', { class: 'row' },
        last ? null : h('button', { class: 'linkish', onclick: () => end() }, 'Закончить обучение'),
        h('span', { class: 'grow' }),
        index ? h('button', { class: 'chip', onclick: () => show(index - 1) }, 'Назад') : null,
        h('button', { class: 'primary', id: 'tourNext', onclick: () => (last ? end() : show(index + 1)) }, last ? 'Начать работу' : index ? 'Далее' : 'Поехали'),
      ),
      h('span', { class: 'muted small' }, (index + 1) + ' из ' + STEPS.length),
    );
    // Ждём, пока панели откроются, и только потом ставим карточку.
    requestAnimationFrame(() => requestAnimationFrame(position));
    card.querySelector('#tourNext').focus();
  }

  function keys(e) {
    if (!card) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); if (index < STEPS.length - 1) show(index + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); show(index - 1); }
  }

  function start() {
    if (card) return;
    shade = h('div', { id: 'tourShade' });
    card = h('div', { id: 'tourCard', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Обучение' });
    document.body.append(shade, card);
    addEventListener('resize', position);
    addEventListener('keydown', keys, true);
    show(0);
  }

  function end() {
    if (!card) return;
    if (STEPS[index].prepare === 'ai' && host.closeAI) host.closeAI();
    shade.remove(); card.remove();
    shade = card = null;
    removeEventListener('resize', position);
    removeEventListener('keydown', keys, true);
    local.set('tourDone', true);
    if (host.done) host.done();
  }

  window.Tour = {
    STEPS,
    init(hooks) { host = hooks || {}; },
    start,
    end,
    active: () => !!card,
    done: () => !!local.get('tourDone', false),
  };
})();
