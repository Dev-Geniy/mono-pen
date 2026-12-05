/* Окна настроек (вид, ИИ, лимиты, скиллы, коннекторы) и выгрузки. */
(function () {
  'use strict';
  const { $, h, local, copy } = window.UI;
  let host = null; // действия и настройки приложения
  let tab = 'view';
  const TABS = { view: 'Вид', ai: 'ИИ и ключи', limits: 'Лимиты', skills: 'Скиллы', connectors: 'Коннекторы', agents: 'Агенты', about: 'О программе' };

  const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
  const field = (label, props) => h('label', {}, label, h('input', Object.assign({ autocomplete: 'off', spellcheck: 'false' }, props)));
  const check = (label, value, onchange) => h('label', { class: 'inline' }, h('input', { type: 'checkbox', checked: value, onchange: (e) => onchange(e.target.checked) }), label);
  function select(label, options, value, onchange) {
    const el = h('select', { onchange: (e) => onchange(e.target.value) }, Object.entries(options).map(([v, t]) => h('option', { value: v }, t)));
    el.value = String(value);
    return h('label', {}, label, el);
  }

  /* ---------- вид ---------- */
  function view() {
    const s = host.settings;
    const set = (key) => (value) => { s[key] = value; host.applySettings(); };
    const num = (key) => (value) => { s[key] = Number(value); host.applySettings(); };
    const pick = (key, id) => () => { s[key] = id; if (key === 'theme') s.codeTheme = ''; host.applySettings(); render(); };
    const uiCards = Object.entries(Themes.LOOK).map(([id, [title, bg, accent]]) => h('button', {
      class: 'theme-card', 'aria-pressed': String(s.theme === id), 'data-theme-id': id, onclick: pick('theme', id),
    }, h('i', {}, h('b', { style: 'background:' + bg }), h('b', { style: 'background:' + accent })), title));
    const active = Themes.resolve(s).code;
    const codeCards = Object.entries(Themes.CODE).map(([id, t]) => {
      const colors = t.length > 2 ? [t[2], t[5], t[6], t[8], t[7]] : t[1] === 'vs' ? ['ffffff', '0000ff', 'a31515', '800000', '098658'] : ['1e1e1e', '569cd6', 'ce9178', '4ec9b0', 'b5cea8'];
      return h('button', { class: 'theme-card', 'aria-pressed': String(active === id), 'data-code-id': id, onclick: pick('codeTheme', id) },
        h('i', {}, colors.map((c, n) => h('b', { style: 'background:#' + c + (n ? ';flex:.4' : '') }))), t[0] + (t[11] ? ' ✦' : ''));
    });
    return [
      h('h3', {}, 'Тема интерфейса'),
      h('div', { class: 'theme-grid' }, uiCards),
      h('div', { class: 'row' }, h('h3', {}, 'Подсветка кода'), h('span', { class: 'grow' }),
        s.codeTheme ? h('button', { class: 'chip', onclick: pick('codeTheme', '') }, 'Подбирать под тему') : h('span', { class: 'muted small' }, 'подобрана под тему')),
      h('div', { class: 'theme-grid' }, codeCards),
      check('Неоновое свечение для тем со значком ✦', s.glow !== false, (on) => { s.glow = on; host.applySettings(); }),
      h('div', { class: 'grid2' },
        select('Предпросмотр рядом с кодом', { right: 'Справа', left: 'Слева', bottom: 'Снизу' }, s.layout, set('layout')),
        select('Шрифт кода', Themes.FONTS, s.fontFamily, set('fontFamily')),
        select('Размер шрифта', { 12: '12', 13: '13', 13.5: '13.5', 15: '15', 17: '17', 20: '20' }, s.fontSize, num('fontSize')),
        select('Отступ (Tab)', { 2: '2 пробела', 4: '4 пробела' }, s.tabSize, num('tabSize')),
        select('Номера строк', { on: 'Обычные', relative: 'Относительные', off: 'Скрыть' }, s.lineNumbers, set('lineNumbers')),
      ),
      check('Переносить длинные строки', s.wrap, set('wrap')),
      check('Миникарта кода', s.minimap, set('minimap')),
      h('p', { class: 'muted small' }, 'Шрифт применится, если он установлен на вашем устройстве.'),
    ];
  }

  /* ---------- ИИ и ключи ---------- */
  function providerBox(id, position, total) {
    const p = Providers.resolve(id);
    const state = h('span', { class: 'state' + (Providers.ready(p) ? ' ok' : '') }, Providers.ready(p) ? 'подключён' : 'нет ключа');
    const refresh = () => {
      const now = Providers.resolve(id);
      state.textContent = Providers.ready(now) ? 'подключён' : 'нет ключа';
      state.className = 'state' + (Providers.ready(now) ? ' ok' : '');
      host.aiChanged();
    };
    const save = (key) => (e) => { Providers.update(id, { [key]: e.target.value.trim() }); refresh(); };
    const listId = 'models-' + id;
    const models = h('datalist', { id: listId }, p.models.map((m) => h('option', { value: m })));
    const message = h('p', { class: 'muted small', role: 'status' });
    const key = field('API-ключ', { type: 'password', value: p.key, onchange: save('key'), placeholder: 'вставьте ключ' });
    const box = h('details', { class: 'box', 'data-id': id },
      h('summary', {}, h('b', {}, p.name), h('span', { class: 'muted small' }, p.note), state),
      h('ol', { class: 'steps' }, p.steps.map((step) => h('li', {}, step))),
      p.keyPage ? h('div', { class: 'row' }, h('a', { class: 'chip', href: p.keyPage, target: '_blank', rel: 'noopener' }, 'Получить ключ ↗')) : null,
      id === 'custom' ? field('Базовый адрес', { type: 'url', value: p.url, onchange: save('url'), placeholder: 'http://localhost:11434/v1' }) : null,
      key,
      h('label', {}, 'Модель', h('input', { value: p.model, list: listId, onchange: save('model') }), models),
      h('div', { class: 'row' },
        h('button', { class: 'chip', onclick: async () => {
          Providers.update(id, { key: key.querySelector('input').value.trim() });
          refresh();
          message.textContent = 'Проверяю…';
          try {
            const list = await Providers.models(id);
            models.textContent = '';
            list.forEach((m) => models.append(h('option', { value: m })));
            message.textContent = 'Связь есть. Доступно моделей: ' + list.length + '. Выберите в поле «Модель».';
          } catch (e) { message.textContent = e.message || 'Нет связи'; }
        } }, 'Проверить ключ'),
        check('Использовать', p.enabled, (on) => { Providers.update(id, { enabled: on }); refresh(); }),
        h('span', { class: 'grow' }),
        position > 0 ? h('button', { class: 'chip', title: 'Выше в очереди', onclick: () => { Providers.move(id, -1); render(); host.aiChanged(); } }, '↑') : null,
        position < total - 1 ? h('button', { class: 'chip', title: 'Ниже в очереди', onclick: () => { Providers.move(id, 1); render(); host.aiChanged(); } }, '↓') : null,
      ),
      message,
    );
    return box;
  }

  function ai() {
    const s = host.settings;
    const cfg = Providers.config();
    const ping = h('p', { class: 'muted small', role: 'status' });
    const url = field('Адрес Apps Script (…/exec)', { type: 'url', value: s.url, placeholder: (window.MONO_CONFIG || {}).backendUrl || 'https://script.google.com/macros/s/…/exec',
      onchange: (e) => {
        const v = e.target.value.trim();
        if (v && !/^https:\/\/script\.google\.com\//.test(v)) { ping.textContent = 'Адрес должен начинаться с https://script.google.com/'; return; }
        s.url = v; host.applySettings(); host.aiChanged();
      } });
    return [
      h('p', {}, 'Общий ключ делят все пользователи, поэтому лимита может не хватить. Добавьте свой: сайт спросит провайдеров по очереди сверху вниз.'),
      cfg.order.map((id, i) => providerBox(id, i, cfg.order.length)),
      h('details', { class: 'box' },
        h('summary', {}, h('b', {}, 'Общий ключ и облако'), h('span', { class: 'muted small' }, 'Apps Script владельца площадки или ваш собственный')),
        check('Использовать общий ключ, если свои не ответили', cfg.shared, (on) => { Providers.setShared(on); host.aiChanged(); }),
        url,
        field('Токен доступа (APP_TOKEN)', { type: 'password', value: s.token, onchange: (e) => { s.token = e.target.value.trim(); host.applySettings(); } }),
        h('div', { class: 'row' }, h('button', { class: 'chip', onclick: async () => {
          ping.textContent = 'Проверяю…';
          try {
            const data = await host.api({ action: 'ping' });
            ping.textContent = 'Связь есть. Модели: ' + (data.models.join(', ') || 'ключи не добавлены');
          } catch (e) { ping.textContent = e.message; }
        } }, 'Проверить связь')),
        ping,
      ),
      select('Входящих токенов на запрос', { 0: 'Авто (под провайдера)', 3000: '3000', 4500: '4500', 8000: '8000', 16000: '16000' }, s.budget, (v) => { s.budget = Number(v); host.applySettings(); }),
      check('Заменять код сразу после успешной проверки', s.auto, (on) => { s.auto = on; host.applySettings(); }),
      h('p', { class: 'muted small' }, 'Ключи хранятся только в этом браузере и отправляются напрямую провайдеру. На чужом компьютере их не вводите.'),
    ];
  }

  /* ---------- лимиты ---------- */
  function meter(label, used, max) {
    if (!max) return h('div', { class: 'small' }, label + ': ' + used.toLocaleString('ru-RU') + ' (лимит смотрите у провайдера)');
    const share = Math.min(1, used / max);
    return h('div', {},
      h('div', { class: 'small' }, label + ': ' + used.toLocaleString('ru-RU') + ' из ' + max.toLocaleString('ru-RU')),
      h('div', { class: 'meter' }, h('i', { class: share >= 1 ? 'full' : share > 0.75 ? 'high' : '', style: 'width:' + share * 100 + '%' })),
    );
  }

  function limits() {
    const chain = Providers.chain(host.backend());
    if (!chain.length) return [h('p', {}, 'Пока ни один ИИ не подключён. Откройте вкладку «ИИ и ключи».')];
    return [
      h('p', { class: 'muted small' }, 'Считаются только запросы из этого браузера за текущие сутки (UTC). Точные цифры — в кабинете провайдера.'),
      chain.map((p) => {
        const u = Providers.usage(p.id);
        const minute = u.recent.reduce((n, r) => n + r.tokens, 0);
        const max = p.limits || {};
        const server = u.server || {};
        const edit = (key, label) => field(label, { type: 'number', min: '0', value: max[key] || '', placeholder: 'неизвестно', onchange: (e) => {
          Providers.update(p.id, { limits: Object.assign({}, (Providers.config().items[p.id] || {}).limits, { [key]: Number(e.target.value) || 0 }) });
          render(); host.aiChanged();
        } });
        return h('div', { class: 'box' },
          h('div', { class: 'row' }, h('b', {}, p.name), h('span', { class: 'grow' }), p.limitsPage ? link(p.limitsPage, 'Точные лимиты ↗') : null),
          meter('Запросы за сутки', u.requests, p.id === 'shared' ? server.limit || 0 : max.rpd),
          meter('Токены за сутки', u.tokens, max.tpd),
          meter('Запросы за минуту', u.recent.length, max.rpm),
          meter('Токены за минуту', minute, max.tpm),
          server.requests !== undefined ? h('div', { class: 'small' }, 'Провайдер сообщает: осталось запросов ' + server.requests + (server.tokens !== undefined ? ', токенов в минуту ' + server.tokens : '')) : null,
          server.limit ? h('div', { class: 'small' }, 'Общий счётчик площадки: ' + server.used + ' из ' + server.limit) : null,
          p.id === 'shared' ? null : h('details', {}, h('summary', {}, h('span', { class: 'muted small' }, 'Изменить лимиты')),
            h('div', { class: 'grid2' }, edit('rpm', 'Запросов в минуту'), edit('rpd', 'Запросов в сутки'), edit('tpm', 'Токенов в минуту'), edit('tpd', 'Токенов в сутки'))),
          p.id === 'groq' ? h('p', { class: 'muted small' }, 'По стороннему источнику, с 14.12.2026 Groq снижает бесплатный лимит до 10 запросов в минуту и 100 в сутки на модель. Сверьтесь с кабинетом.') : null,
        );
      }),
    ];
  }

  /* ---------- скиллы ---------- */
  function skills() {
    const name = h('input', { placeholder: 'Название, например «Фирменный стиль»' });
    const rule = h('textarea', { rows: '3', placeholder: 'Правило для ИИ, например: Основной цвет #0a7, кнопки без теней' });
    return [
      h('p', {}, 'Отмеченные скиллы добавляются к каждой задаче ИИ.'),
      Skills.all().map((k) => h('div', { class: 'row' },
        check(k.name, Skills.isActive(k.id), (on) => { Skills.toggle(k.id, on); host.aiChanged(); }),
        h('span', { class: 'grow muted small' }, k.rule),
        k.custom ? h('button', { class: 'chip', onclick: () => { Skills.remove(k.id); render(); host.aiChanged(); } }, 'Удалить') : null,
      )),
      h('div', { class: 'box' }, h('b', {}, 'Свой скилл'), name, rule,
        h('div', { class: 'row' }, h('button', { class: 'chip', onclick: () => {
          if (!name.value.trim() || !rule.value.trim()) return;
          Skills.add(name.value.trim().slice(0, 60), rule.value.trim().slice(0, 600));
          render(); host.aiChanged();
        } }, 'Добавить'))),
    ];
  }

  /* ---------- коннекторы ---------- */
  function connectors() {
    const c = Connectors.config();
    const save = (name, key) => (e) => Connectors.set(name, { [key]: e.target.value.trim() });
    const box = (title, note, ok, steps, fields) => h('details', { class: 'box' },
      h('summary', {}, h('b', {}, title), h('span', { class: 'muted small' }, note), h('span', { class: 'state' + (ok ? ' ok' : '') }, ok ? 'настроен' : 'не настроен')),
      h('ol', { class: 'steps' }, steps.map((t) => h('li', {}, t))), fields);
    return [
      box('GitHub', 'выгрузка файла в репозиторий и Gist', c.github.token, [
        'Откройте github.com/settings/personal-access-tokens/new',
        'Выберите только нужный репозиторий',
        'Права: Contents — Read and write (для Gist добавьте Gists — Read and write)',
        'Скопируйте токен и вставьте сюда',
      ], [
        h('div', { class: 'row' }, h('a', { class: 'chip', href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener' }, 'Создать токен ↗')),
        field('Токен', { type: 'password', value: c.github.token || '', onchange: save('github', 'token') }),
        field('Репозиторий по умолчанию', { value: c.github.repo || '', placeholder: 'имя/проект', onchange: save('github', 'repo') }),
        field('Ветка', { value: c.github.branch || '', placeholder: 'пусто — основная', onchange: save('github', 'branch') }),
      ]),
      box('Telegram', 'отправка файла в чат или канал', c.telegram.token && c.telegram.chat, [
        'Напишите @BotFather, команда /newbot, скопируйте токен',
        'Добавьте бота в чат или канал (в канале — администратором) или напишите ему сами',
        'Chat id: для канала @имя_канала, для лички узнайте у @userinfobot',
      ], [
        field('Токен бота', { type: 'password', value: c.telegram.token || '', onchange: save('telegram', 'token') }),
        field('Chat id', { value: c.telegram.chat || '', placeholder: '@мой_канал или 123456789', onchange: save('telegram', 'chat') }),
      ]),
      box('Вебхук', 'Make, Zapier, n8n и другие автоматизации', c.webhook.url, [
        'Создайте в сервисе сценарий с триггером «Webhook»',
        'Скопируйте https-адрес сюда',
        'Придёт JSON: name, code, at',
      ], [field('Адрес вебхука', { type: 'url', value: c.webhook.url || '', onchange: save('webhook', 'url') })]),
      h('div', { class: 'box' }, h('b', {}, 'Google Drive'), h('p', { class: 'muted small' }, 'Работает через Apps Script: Настройки → ИИ и ключи → «Общий ключ и облако». Проекты сохраняются в папку mono-projects.')),
      h('p', { class: 'muted small' }, 'Токены хранятся только в этом браузере. Давайте им минимальные права.'),
    ];
  }

  function about() {
    return [
      h('h3', {}, 'MonoPen ' + self.MONO_VERSION),
      h('div', { class: 'box dev-card' },
        h('img', { src: new URL('icons/chernov.png', document.baseURI).href, alt: '', width: 48, height: 48 }),
        h('div', {}, h('span', { class: 'muted small' }, 'Разработчик'),
          h('a', { href: UI.DEVELOPER.url, target: '_blank', rel: 'noopener' }, h('b', {}, 'Chernov Agency')),
          h('span', { class: 'muted small' }, 'Сайты, реклама и ИИ-решения · chernov.men'))),
      h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => { $('settings').close(); Tour.start(); } }, 'Как это работает?'),
        h('a', { class: 'chip', href: new URL('landing/', document.baseURI).href, target: '_blank', rel: 'noopener' }, 'Страница MonoPen ↗')),
      h('p', { class: 'muted small' }, 'Что нового:'),
      h('ul', {}, self.MONO_NOTES.map((n) => h('li', {}, n))),
      h('div', { class: 'row' },
        h('button', { class: 'chip', onclick: () => { $('settings').close(); Welcome.open(); } }, 'Поддержать проект'),
        h('button', { class: 'chip', onclick: (e) => { e.target.textContent = 'Проверяю…'; Promise.resolve(Welcome.check()).finally(() => { e.target.textContent = 'Проверить обновления'; }); } }, 'Проверить обновления'),
        UI.repo() ? h('a', { class: 'chip', href: 'https://github.com/' + UI.repo(), target: '_blank', rel: 'noopener' }, 'GitHub ↗') : null,
      ),
    ];
  }

  /* ---------- агенты (WebMCP) ---------- */
  function agents() {
    const s = host.settings;
    const ok = Agent.supported();
    return [
      h('p', {}, 'ИИ-агент может сам работать в MonoPen: читать файлы, вносить правки, смотреть ошибки и консоль. Вы видите каждое изменение, Ctrl+Z его отменяет.'),
      h('div', { class: 'box' },
        h('b', {}, ok ? '✓ Этот браузер поддерживает инструменты для агентов' : 'Этот браузер пока не даёт сайтам инструменты для агентов'),
        h('p', { class: 'muted small' }, ok ? 'Агентам доступно инструментов: ' + Agent.count() : 'Откройте MonoPen во встроенном браузере ChatGPT для компьютера или в браузере с поддержкой WebMCP.'),
      ),
      check('Разрешить агентам работать с проектом', s.agentEnabled !== false, (on) => { s.agentEnabled = on; host.applySettings(); Promise.resolve(Agent.enable(on)).then(render); }),
      check('Показывать каждое изменение и спрашивать подтверждение', s.agentConfirm !== false, (on) => { s.agentConfirm = on; host.applySettings(); }),
      h('details', { class: 'box', open: true },
        h('summary', {}, h('b', {}, 'ChatGPT')),
        h('ol', { class: 'steps' },
          h('li', {}, 'Установите приложение ChatGPT для компьютера и откройте в нём встроенный браузер'),
          h('li', {}, 'Перейдите на ', link(UI.siteUrl(), UI.siteUrl())),
          h('li', {}, 'В адресной строке нажмите «Site tools»: там появятся инструменты MonoPen'),
          h('li', {}, 'Напишите в чат задачу, например: «Сделай в MonoPen лендинг кофейни с тёмной темой»'),
        ),
        h('p', { class: 'muted small' }, 'Нужны модель и тариф, в которых ChatGPT поддерживает инструменты сайтов (Site tools).'),
      ),
      h('details', { class: 'box' },
        h('summary', {}, h('b', {}, 'Chrome и другие агенты')),
        h('p', { class: 'muted small' }, 'В Chrome поддержка WebMCP пока экспериментальная. Агенты в расширениях и Claude с управлением браузером могут вызывать инструменты MonoPen, когда браузер их предоставляет.'),
      ),
      h('details', { class: 'box' },
        h('summary', {}, h('b', {}, 'Что умеют инструменты')),
        h('ul', { class: 'steps' }, Agent.TOOLS.map((t) => h('li', {}, h('code', {}, t.name), ' — ', t.description))),
      ),
    ];
  }

  const PAGES = { view, ai, limits, skills, connectors, agents, about };

  function render() {
    const body = $('setBody');
    const open = new Set([...body.querySelectorAll('details[data-id][open]')].map((d) => d.dataset.id));
    const top = body.scrollTop;
    $('setTabs').textContent = '';
    for (const [id, title] of Object.entries(TABS)) {
      $('setTabs').append(h('button', { role: 'tab', 'aria-selected': String(id === tab), onclick: () => { tab = id; body.scrollTop = 0; render(); } }, title));
    }
    body.textContent = '';
    body.append(...PAGES[tab]().flat(2).filter(Boolean));
    body.querySelectorAll('details[data-id]').forEach((d) => { d.open = open.has(d.dataset.id); });
    body.scrollTop = top;
  }

  /* ---------- выгрузка ---------- */
  function openExport() {
    host.saveProject();
    const project = host.project();
    const code = host.bundled();
    const all = host.files();
    const status = $('exportStatus');
    status.textContent = '';
    const run = async (button, work) => {
      button.disabled = true;
      status.textContent = 'Отправляю…';
      try { await work(); }
      catch (e) { status.textContent = e.message || 'Не получилось'; }
      finally { button.disabled = false; }
    };
    const done = (text, url) => {
      status.textContent = text + ' ';
      if (url) status.append(link(url, 'открыть ↗'));
    };
    const c = Connectors.config();
    const safe = (project.name.toLowerCase().replace(/[^a-zа-яіїєґ0-9]+/gi, '-').replace(/^-|-$/g, '') || 'page');
    const repo = h('input', { value: c.github.repo || '', placeholder: 'имя/проект' });
    const path = h('input', { value: (local.get('ghPaths', {})[project.id]) || (all.length > 1 ? safe + '/' + all[0].path : safe + '.' + Languages.ext(project.lang || 'html')) });
    const message = h('input', { value: 'Обновление ' + project.name });
    const target = () => ({ repo: repo.value.trim(), path: path.value.trim(), branch: c.github.branch });

    const body = $('exportBody');
    body.textContent = '';
    body.append(
      h('div', { class: 'row' },
        h('button', { class: 'chip', onclick: () => { host.download(project); done(all.length > 1 ? 'Архив скачан' : 'Файл скачан'); } }, all.length > 1 ? 'Скачать архив .zip' : 'Скачать файл'),
        h('button', { class: 'chip', onclick: () => copy(code).then((ok) => ok && done('Код скопирован')) }, 'Копировать код'),
        h('button', { class: 'chip', onclick: (e) => run(e.target, async () => {
          const url = await host.share();
          const copied = await navigator.clipboard.writeText(url).then(() => true, () => false);
          done(copied ? 'Ссылка скопирована' : url, url);
        }) }, 'Ссылка через Google Drive'),
        h('button', { class: 'chip', onclick: (e) => run(e.target, async () => { await Connectors.telegram({ name: safe, code }); done('Отправлено в Telegram'); }) }, 'В Telegram'),
        h('button', { class: 'chip', onclick: (e) => run(e.target, async () => done(await Connectors.webhook({ name: project.name, code }))) }, 'На вебхук'),
      ),
      h('div', { class: 'box' },
        h('b', {}, 'GitHub'),
        h('label', {}, 'Репозиторий', repo), h('label', {}, 'Путь к файлу', path), h('label', {}, 'Комментарий к коммиту', message),
        h('div', { class: 'row' },
          h('button', { class: 'primary', onclick: (e) => run(e.target, async () => {
            const t = target();
            if (await Connectors.exists(t) && !await UI.confirm('Файл ' + t.path + ' уже есть в ' + t.repo + '. Заменить его?', 'Заменить')) { status.textContent = 'Отменено'; return; }
            // Остальные файлы проекта кладутся в ту же папку, что и главный.
            const dir = t.path.includes('/') ? t.path.slice(0, t.path.lastIndexOf('/') + 1) : '';
            for (const f of all.slice(1)) {
              status.textContent = 'Загружаю ' + f.path + '…';
              await Connectors.upload({ repo: t.repo, branch: t.branch, path: dir + f.path, message: message.value, code: f.code, base64: f.base64 });
            }
            const url = await Connectors.upload(Object.assign({ message: message.value, code: all[0].code }, t));
            Connectors.set('github', { repo: t.repo });
            local.set('ghPaths', Object.assign(local.get('ghPaths', {}), { [project.id]: t.path }));
            done('Загружено', url);
          }) }, 'Загрузить в репозиторий'),
          h('button', { class: 'chip', onclick: (e) => run(e.target, async () => {
            const t = target();
            const text = await Connectors.download(t);
            $('exportDlg').close();
            host.create(Patch.eol(text), t.path.split('/').pop().replace(/\.html?$/i, ''));
          }) }, 'Открыть из репозитория'),
          h('button', { class: 'chip', onclick: (e) => run(e.target, async () => done('Секретный Gist создан', await Connectors.gist({ name: project.name, code, isPublic: false }))) }, 'Секретный Gist'),
          h('button', { class: 'chip', onclick: () => { $('exportDlg').close(); Panels.open('connectors'); } }, 'Настроить'),
        ),
      ),
      publishBox(project, all, run, done, status),
      embedBox(project, code),
      h('p', { class: 'muted small' }, 'Секретный Gist, опубликованный сайт и ссылку на проект может открыть любой, у кого есть адрес.'),
    );
    $('exportDlg').showModal();
  }

  /* Публикация сайта на GitHub Pages одной кнопкой. */
  function publishBox(project, all, run, done, status) {
    const html = (project.lang || 'html') === 'html';
    const slug = (project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my-site').slice(0, 60);
    const name = h('input', { value: project.pagesRepo || slug, placeholder: 'my-site' });
    return h('div', { class: 'box' },
      h('b', {}, 'Опубликовать сайт (GitHub Pages)'),
      h('p', { class: 'muted small' }, html ? 'Получите адрес вида имя.github.io/сайт. Репозиторий создастся сам, главный файл станет index.html.'
        : 'Публикация доступна для проектов, где главный файл HTML.'),
      html ? h('label', {}, 'Имя сайта (репозитория)', name) : null,
      html ? h('div', { class: 'row' },
        h('button', { class: 'primary', onclick: (e) => run(e.target, async () => {
          const files = all.map((f, i) => (i === 0 ? Object.assign({}, f, { path: 'index.html' }) : f));
          const res = await Connectors.publishPages({ name: name.value.trim(), files, message: 'Публикация из MonoPen', onStep: (t) => { status.textContent = t + '…'; } });
          project.pagesRepo = name.value.trim();
          project.pagesUrl = res.url;
          host.saveProject();
          status.textContent = 'Опубликовано. Сайт откроется через 1–2 минуты: ';
          status.append(link(res.url, res.url));
        }) }, project.pagesUrl ? 'Обновить сайт' : 'Опубликовать'),
        project.pagesUrl ? link(project.pagesUrl, project.pagesUrl) : null,
        h('button', { class: 'chip', onclick: () => { $('exportDlg').close(); Panels.open('connectors'); } }, 'Токен GitHub'),
      ) : null,
      html ? h('p', { class: 'muted small' }, 'Токену нужны права Administration, Contents и Pages (Read and write) для всех репозиториев или выбранного.') : null,
    );
  }

  /* Код для вставки работы на любой сайт: самодостаточная рамка или адрес опубликованного сайта. */
  function embedBox(project, code) {
    const height = h('select', {}, ['320', '480', '640', '800'].map((v) => h('option', { value: v }, v + ' px')));
    height.value = '480';
    const mode = h('select', {}, h('option', { value: 'inline' }, 'Код внутри рамки (работает везде)'),
      project.pagesUrl ? h('option', { value: 'url' }, 'Ссылка на опубликованный сайт') : null);
    const out = h('textarea', { rows: '4', readonly: true, spellcheck: 'false', style: 'font:12px var(--mono);width:100%' });
    const attr = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const page = Languages.preview(code, project.lang || 'html');
    const make = () => {
      const style = 'width:100%;height:' + height.value + 'px;border:0;border-radius:12px';
      out.value = mode.value === 'url'
        ? '<iframe src="' + attr(project.pagesUrl) + '" title="' + attr(project.name) + '" loading="lazy" style="' + style + '"></iframe>'
        : '<iframe title="' + attr(project.name) + '" loading="lazy" sandbox="allow-scripts allow-forms allow-popups allow-modals" style="' + style + '" srcdoc="' + attr(page) + '"></iframe>';
    };
    height.onchange = make; mode.onchange = make;
    make();
    return h('div', { class: 'box' },
      h('b', {}, 'Встроить на сайт'),
      h('div', { class: 'grid2' }, h('label', {}, 'Вариант', mode), h('label', {}, 'Высота', height)),
      out,
      h('div', { class: 'row' }, h('button', { class: 'chip', onclick: (e) => copy(out.value).then((ok) => { if (ok) e.target.textContent = 'Скопировано'; }) }, 'Скопировать код для вставки'),
        h('span', { class: 'muted small' }, (new Blob([out.value]).size / 1024).toFixed(1) + ' КБ')),
    );
  }

  window.Panels = {
    init(actions) { host = actions; $('settings').addEventListener('close', () => { $('setBody').textContent = ''; }); },
    open(page) {
      tab = page || tab;
      render();
      if (!$('settings').open) $('settings').showModal();
    },
    refresh() { if ($('settings').open && tab === 'limits') render(); },
    openExport,
  };
})();
