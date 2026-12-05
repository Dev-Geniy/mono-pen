/* Интерфейс: редактор, виды, поиск блоками, Ctrl+V с заменой, ИИ, превью, проверка кода, проекты. */
(function () {
  'use strict';
  const { $, h, local, copy } = window.UI;
  const on = (el, ev, fn, opt) => el.addEventListener(ev, fn, opt);

  const page = (title, css, body, script) => `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <style>
${css}
  </style>
</head>
<body>
${body}
${script ? '  <script>\n' + script + '\n  </scr' + 'ipt>\n' : ''}</body>
</html>
`;
  const TEMPLATES = {
    starter: ['Стартовый', page('Новая страница',
      '    body { font-family: system-ui, sans-serif; display: grid; place-items: center; min-height: 100vh; margin: 0; }\n    button { padding: 10px 20px; cursor: pointer; }',
      '  <main>\n    <h1>Привет, MonoPen</h1>\n    <button id="btn">Нажми</button>\n  </main>',
      "    document.getElementById('btn').onclick = () => console.log('клик');")],
    site: ['Сайт из трёх файлов: HTML, CSS, JS', page('Мой сайт', '', '  <main>\n    <h1>Мой сайт</h1>\n    <button id="btn">Нажми</button>\n  </main>', '').replace('  <style>\n\n  </style>\n', '  <link rel="stylesheet" href="style.css">\n').replace('</body>', '  <script src="script.js"></script>\n</body>'),
      [{ name: 'style.css', code: 'body {\n  font-family: system-ui, sans-serif;\n  display: grid;\n  place-items: center;\n  min-height: 100vh;\n  margin: 0;\n}\n\nbutton {\n  padding: 10px 20px;\n  cursor: pointer;\n}\n' },
        { name: 'script.js', code: "document.getElementById('btn').addEventListener('click', () => {\n  console.log('клик из script.js');\n});\n" }]],
    empty: ['Пустой файл', ''],
    landing: ['Лендинг', page('Лендинг',
      '    :root { --accent: #1f6f5c; }\n    body { font-family: system-ui, sans-serif; margin: 0; color: #1c1c1b; line-height: 1.6; }\n    header, section, footer { max-width: 880px; margin: 0 auto; padding: 56px 20px; }\n    h1 { font-size: clamp(32px, 6vw, 56px); line-height: 1.1; margin: 0 0 16px; }\n    .btn { display: inline-block; background: var(--accent); color: #fff; padding: 12px 22px; border-radius: 8px; text-decoration: none; }\n    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }\n    .card { border: 1px solid #e8e8e6; border-radius: 12px; padding: 20px; }',
      '  <header>\n    <h1>Название продукта</h1>\n    <p>Одно предложение о пользе для клиента.</p>\n    <a class="btn" href="#features">Подробнее</a>\n  </header>\n  <section id="features" class="grid">\n    <div class="card"><h3>Быстро</h3><p>Опишите преимущество.</p></div>\n    <div class="card"><h3>Просто</h3><p>Опишите преимущество.</p></div>\n    <div class="card"><h3>Надёжно</h3><p>Опишите преимущество.</p></div>\n  </section>\n  <footer>© 2026</footer>')],
    form: ['Форма заявки', page('Заявка',
      '    body { font-family: system-ui, sans-serif; display: grid; place-items: center; min-height: 100vh; margin: 0; background: #f6f6f5; }\n    form { display: grid; gap: 12px; width: min(360px, 90vw); background: #fff; padding: 24px; border-radius: 14px; }\n    input, textarea, button { font: inherit; padding: 10px 12px; border: 1px solid #ddd; border-radius: 8px; }\n    button { background: #1c1c1b; color: #fff; cursor: pointer; }',
      '  <form id="form">\n    <label for="name">Имя</label>\n    <input id="name" required>\n    <label for="message">Сообщение</label>\n    <textarea id="message" rows="4"></textarea>\n    <button>Отправить</button>\n    <p id="result" role="status"></p>\n  </form>',
      "    document.getElementById('form').addEventListener('submit', (e) => {\n      e.preventDefault();\n      document.getElementById('result').textContent = 'Спасибо, ' + document.getElementById('name').value + '!';\n    });")],
  };

  /* ---------- настройки ---------- */
  const settings = Object.assign({
    url: '', token: '', budget: 0, auto: true, check: 'always', theme: 'system', codeTheme: '', layout: 'right', ratio: 50,
    fontSize: 13.5, fontFamily: '', tabSize: 2, wrap: false, minimap: window.innerWidth > 900, lineNumbers: 'on', autorun: true,
    agentEnabled: true, agentConfirm: true,
  }, local.get('settings', {}));
  if (!settings.theme) settings.theme = 'system';
  const backendUrl = () => settings.url || (window.MONO_CONFIG || {}).backendUrl || '';
  const view = Object.assign({ code: true, preview: false }, local.get('view', {}));

  let project, editor, monaco, diffEditor, lastChange = null, loading = false;

  function setStatus(text) { $('status').textContent = text; $('status').title = text; }

  const currentName = () => $('name').value.trim() || 'Без названия';
  /* ---------- файлы проекта: у каждого своя модель редактора и вкладка ---------- */
  let active = 'main';
  const models = new Map(), viewStates = new Map();
  const files = () => (project && project.files) || [];
  const fileById = (id) => files().find((f) => f.id === id);
  const langOf = (id) => (id === 'main' ? (project && project.lang) || 'html' : Files.langOf((fileById(id) || {}).name || ''));
  const lang = () => (project ? langOf(active) : 'html');
  const activeName = () => (active === 'main' ? Files.mainName(project) : fileById(active).name);
  const histId = () => (active === 'main' ? project.id : project.id + ':' + active);
  const mainCode = () => (models.get('main') ? models.get('main').getValue() : project.code);

  function persist() {
    if (!project || !editor) return;
    const name = currentName();
    let changed = name !== project.name;
    for (const [id, model] of models) {
      const value = model.getValue();
      if (id === 'main') { if (value !== project.code) { project.code = value; changed = true; } }
      else { const f = fileById(id); if (f && f.code !== value) { f.code = value; changed = true; } }
    }
    if (!changed) return;
    Object.assign(project, { name, updated: Date.now() });
    Store.save(project);
  }

  function setLanguage(id) {
    monaco.editor.setModelLanguage(editor.getModel(), Languages.monacoId(id));
    $('langBtn').textContent = Languages.name(id);
    $('file').accept = Languages.accept();
  }

  function makeModel(code, language) {
    const model = monaco.editor.createModel(code || '', Languages.monacoId(language));
    model.setEOL(monaco.editor.EndOfLineSequence.LF);
    model.updateOptions({ tabSize: settings.tabSize, indentSize: settings.tabSize });
    return model;
  }

  function openProject(p) {
    persist();
    project = p;
    $('name').value = p.name;
    for (const m of models.values()) m.dispose();
    models.clear();
    viewStates.clear();
    models.set('main', makeModel(p.code, p.lang || 'html'));
    for (const f of p.files || []) if (!Files.isAsset(f)) models.set(f.id, makeModel(f.code, Files.langOf(f.name)));
    active = 'main';
    loading = true;
    editor.setModel(models.get('main'));
    loading = false;
    setLanguage(lang());
    lastChange = null;
    $('undoChange').hidden = $('showChange').hidden = true;
    local.set('current', p.id);
    renderTabs();
    check();
    search(false);
    if (view.preview) run();
  }

  function switchTab(id) {
    if (id === active || !models.has(id)) return;
    viewStates.set(active, editor.saveViewState());
    active = id;
    loading = true;
    editor.setModel(models.get(id));
    loading = false;
    if (viewStates.has(id)) editor.restoreViewState(viewStates.get(id));
    setLanguage(lang());
    renderTabs();
    check();
    search(false);
    if (!$('ai').hidden) updateScope();
    editor.focus();
  }

  function renderTabs() {
    const bar = $('tabs');
    bar.textContent = '';
    for (const f of Files.list(project)) {
      const asset = Files.isAsset(f);
      const tab = h('div', { class: 'tab' + (f.id === active ? ' on' : '') + (asset ? ' asset' : ''), role: 'tab', 'aria-selected': String(f.id === active) },
        h('button', { class: 'tab-name', title: f.id === 'main' ? 'Главный файл. Двойной щелчок — переименовать' : 'Двойной щелчок — переименовать',
          onclick: () => (asset ? showAsset(f) : switchTab(f.id)), ondblclick: () => renameFile(f.id) }, asset ? '🖼 ' + f.name : f.name),
        f.id === 'main' ? null : h('button', { class: 'tab-x', title: 'Удалить файл', 'aria-label': 'Удалить ' + f.name, onclick: () => deleteFile(f.id) }, '×'));
      bar.append(tab);
    }
    bar.append(h('button', { class: 'tab-add', title: 'Добавить файл: стили, скрипт или картинку', 'aria-label': 'Добавить файл', onclick: addFileMenu }, '+'));
  }

  function addFileMenu(e) {
    e.stopPropagation();
    const menu = $('addMenu');
    const show = menu.hidden;
    closeMenus();
    if (!show) return;
    const r = e.currentTarget.getBoundingClientRect();
    Object.assign(menu.style, { left: Math.min(r.left, innerWidth - 260) + 'px', right: 'auto', top: r.bottom + 4 + 'px', bottom: 'auto' });
    menu.textContent = '';
    const suggest = ['style.css', 'script.js', 'about.html', 'data.json'].find((n) => !Files.list(project).some((f) => f.name === n)) || 'file.txt';
    menu.append(
      h('button', { onclick: async () => { const name = await UI.ask('Имя нового файла с расширением', suggest); if (name) addFile(name, ''); } }, 'Новый файл…'),
      h('button', { onclick: () => $('assetFile').click() }, 'Загрузить файл или картинку…'),
    );
    menu.hidden = false;
  }

  function addFile(name, code, data) {
    name = name.trim();
    if (!Files.validName(name)) return setStatus('Имя файла с расширением: style.css, script.js, logo.png');
    if (Files.list(project).some((f) => f.name.toLowerCase() === name.toLowerCase())) return setStatus('Файл ' + name + ' уже есть');
    persist();
    const f = { id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name };
    if (data !== undefined) f.data = data; else f.code = code;
    project.files = files().concat(f);
    if (data === undefined) models.set(f.id, makeModel(code, Files.langOf(name)));
    // Новый стиль или скрипт сразу подключается к главной странице.
    if ((project.lang || 'html') === 'html' && /\.(css|m?js)$/i.test(name)) {
      const linked = Files.link(mainCode(), name);
      if (linked !== mainCode()) models.get('main').setValue(linked);
    }
    project.updated = Date.now();
    persist();
    Store.save(project);
    renderTabs();
    if (data === undefined) switchTab(f.id);
    setStatus('Добавлен файл ' + name + (data === undefined && /\.(css|m?js)$/i.test(name) ? ' и подключён к ' + Files.mainName(project) : ''));
    if (view.preview) run();
    return f;
  }

  async function renameFile(id) {
    const old = id === 'main' ? Files.mainName(project) : fileById(id).name;
    const name = await UI.ask('Новое имя файла', old);
    if (!name || name === old) return;
    if (!Files.validName(name)) return setStatus('Имя файла с расширением, например about.html');
    if (Files.list(project).some((f) => f.id !== id && f.name.toLowerCase() === name.toLowerCase())) return setStatus('Такой файл уже есть');
    if (id === 'main') {
      project.main = name;
      const language = Languages.fromFile(name);
      if (language && language !== (project.lang || 'html')) { project.lang = language; monaco.editor.setModelLanguage(models.get('main'), Languages.monacoId(language)); }
    } else {
      fileById(id).name = name;
      if (models.has(id)) monaco.editor.setModelLanguage(models.get(id), Languages.monacoId(Files.langOf(name)));
    }
    project.updated = Date.now();
    Store.save(project);
    setLanguage(lang());
    renderTabs();
    check();
    if (view.preview) run();
  }

  async function deleteFile(id) {
    const f = fileById(id);
    if (!f || !await UI.confirm('Удалить файл «' + f.name + '»? Вернуть будет нельзя.', 'Удалить')) return;
    if (active === id) switchTab('main');
    if (models.has(id)) { models.get(id).dispose(); models.delete(id); }
    project.files = files().filter((x) => x.id !== id);
    project.updated = Date.now();
    Store.save(project);
    renderTabs();
    if (view.preview) run();
    setStatus('Файл ' + f.name + ' удалён');
  }

  function showAsset(f) {
    $('listTitle').textContent = f.name;
    $('listBody').textContent = '';
    const usage = /\.svg$/i.test(f.name) || Files.IMAGE.test(f.name) ? '<img src="' + f.name + '" alt="">' : f.name;
    $('listBody').append(
      h('img', { src: f.data, alt: f.name, style: 'max-width:100%;max-height:50vh;align-self:center;background:repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/16px 16px' }),
      h('p', { class: 'muted small' }, 'Как использовать в коде:'),
      h('code', {}, usage),
      h('div', { class: 'row' },
        h('button', { class: 'chip', onclick: () => copy(usage).then(() => setStatus('Скопировано')) }, 'Скопировать'),
        h('button', { class: 'chip', onclick: () => { $('list').close(); deleteFile(f.id); } }, 'Удалить файл')),
    );
    $('list').showModal();
  }

  async function importAsset(file) {
    if (!file) return;
    if (Files.IMAGE.test(file.name)) {
      if (file.size > 1.5e6) return setStatus('Картинка больше 1,5 МБ: уменьшите её');
      const data = await new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsDataURL(file); });
      addFile(file.name.replace(/\s+/g, '-'), undefined, data);
    } else if (Languages.fromFile(file.name)) {
      if (file.size > 2e6) return setStatus('Файл больше 2 МБ');
      addFile(file.name.replace(/\s+/g, '-'), Patch.eol(await file.text()));
    } else setStatus('Этот тип файла не поддерживается: ' + file.name);
  }

  // Все файлы проекта для скачивания и выгрузки: текст как есть, картинки как base64.
  function projectFiles(p) {
    if (p === project) persist();
    return Files.list(p).map((f) => (Files.isAsset(f)
      ? { path: f.name, base64: f.data.split(',')[1] || '', bytes: Files.dataToBytes(f.data) }
      : { path: f.name, code: f.code }));
  }
  const bundled = (p) => ((p.lang || 'html') === 'html' ? Files.bundle(p) : p.code);

  function createProject(code, name, language, extra) {
    const p = Store.create(code, name);
    if (language && language !== 'html') p.lang = language;
    if (extra && extra.length) p.files = extra.map((f, i) => Object.assign({ id: 'f' + Date.now().toString(36) + i }, f));
    Store.save(p);
    openProject(p);
    return p;
  }

  // Смена языка у открытого проекта: подсветка, проверка и предпросмотр перестраиваются.
  function changeLanguage(id) {
    if (active !== 'main') return setStatus('Язык файла «' + activeName() + '» задаётся расширением: переименуйте вкладку двойным щелчком');
    if (id === lang()) return;
    project.lang = id;
    project.updated = Date.now();
    Store.save(project);
    setLanguage(id);
    check();
    if (view.preview) run();
    setStatus('Язык файла: ' + Languages.name(id));
  }

  function langMenu() {
    const menu = $('langMenu');
    menu.textContent = '';
    for (const id of Object.keys(Languages.LIST)) {
      menu.append(h('button', { role: 'menuitemradio', 'aria-checked': String(lang() === id), onclick: () => changeLanguage(id) },
        Languages.name(id), Languages.canPreview(id) ? h('small', { class: 'muted' }, 'предпросмотр') : null));
    }
  }

  // Любая крупная замена идёт одним шагом, поэтому Ctrl+Z возвращает всё сразу.
  function replaceDocument(code, label) {
    const before = editor.getValue();
    if (before === code) return setStatus('Изменений нет');
    Store.snapshot(histId(), label, before);
    const model = editor.getModel();
    const top = editor.getScrollTop();
    editor.pushUndoStop();
    editor.executeEdits('mono', [{ range: model.getFullModelRange(), text: code }]);
    editor.pushUndoStop();
    editor.setScrollTop(top);
    lastChange = { before, after: editor.getValue(), label };
    $('undoChange').hidden = $('showChange').hidden = false;
    setStatus(label + ' — заменено');
    persist();
    check();
    if (view.preview) run();
  }

  /* ---------- окно различий ---------- */
  let diffResolve = null;
  function showDiff(before, after, { title = 'Изменения', reason = '', canApply = true, raw = false } = {}) {
    $('diffTitle').textContent = title;
    $('diffReason').textContent = reason;
    $('diffYes').hidden = !canApply;
    $('diffRaw').hidden = !raw;
    $('diff').showModal();
    if (!diffEditor) {
      diffEditor = monaco.editor.createDiffEditor($('diffEditor'), {
        automaticLayout: true, readOnly: true, renderSideBySide: window.innerWidth > 800, minimap: { enabled: false }, scrollBeyondLastLine: false,
      });
    }
    const old = diffEditor.getModel();
    diffEditor.setModel({ original: monaco.editor.createModel(before, 'html'), modified: monaco.editor.createModel(after, 'html') });
    if (old) { old.original.dispose(); old.modified.dispose(); }
    // Если есть предупреждение, случайный Enter не должен применить изменения.
    (canApply && !reason ? $('diffYes') : $('diffNo')).focus();
    return new Promise((resolve) => { diffResolve = resolve; });
  }
  function closeDiff(answer) {
    const resolve = diffResolve;
    diffResolve = null;
    if ($('diff').open) $('diff').close();
    if (resolve) resolve(answer);
  }

  // Итог конвейера: заменить сразу или сначала показать.
  async function deliver(result, source, label) {
    if (editor.getValue() !== source) {
      result.needsConfirm = true;
      result.reason = 'пока шла обработка, код изменился: применение перезапишет ваши правки';
    }
    if (result.needsConfirm || !settings.auto) {
      const answer = await showDiff(editor.getValue(), result.draft, { title: label, reason: result.reason });
      if (answer !== 'yes') { setStatus('Изменения отклонены'); return false; }
    }
    replaceDocument(result.draft, label + (result.verified ? ' · проверено ИИ' : ''));
    return true;
  }

  /* ---------- связь с Apps Script и ИИ ---------- */
  let requests = 0;
  async function api(payload) {
    const url = backendUrl();
    if (!url) throw new Error('Не задан адрес Apps Script (Настройки → ИИ и ключи)');
    // text/plain не вызывает preflight-запрос, который Apps Script не обрабатывает.
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ token: settings.token }, payload)),
      signal: AbortSignal.timeout(120000),
    });
    let data;
    try { data = await res.json(); }
    catch (e) { throw new Error('Сервер ответил не JSON. Проверьте адрес и доступ «Все» в развёртывании.'); }
    if (!data.ok) { const err = new Error(data.error || 'Ошибка сервера'); err.retryAfter = data.retryAfter; throw err; }
    return data;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function call(messages, maxTokens) {
    for (let attempt = 0; ; attempt++) {
      try {
        const data = await Providers.call(messages, maxTokens, { backend: backendUrl(), shared: api, onNotice: setStatus });
        setStatus('ИИ: ' + data.model + ' · запросов за сессию: ' + (++requests));
        return data;
      } catch (e) {
        if (attempt || !e.retryAfter || e.retryAfter > 65) throw e;
        for (let s = Math.ceil(e.retryAfter); s > 0; s--) { setStatus('Лимит ИИ, повтор через ' + s + ' с'); await sleep(1000); }
      }
    }
  }

  /* ---------- шаги ИИ ---------- */
  let busy = false, started = 0, stepStarted = 0, ticker = null;
  const LABELS = { generate: 'ИИ пишет изменения', verify: 'ИИ проверяет результат', retry: 'Замена не сошлась, ИИ исправляет ответ' };
  const seconds = (from) => ((Date.now() - from) / 1000).toFixed(1) + ' с';

  function step(kind, text, error) {
    const steps = $('steps');
    const last = steps.lastElementChild;
    if (last && last.classList.contains('run')) {
      last.classList.remove('run');
      last.querySelector('small').textContent = seconds(stepStarted);
    }
    const label = LABELS[kind] ? LABELS[kind] + (/\(.+\)/.test(text) ? ' ' + text.match(/\(.+\)/)[0] : '') + '…' : text;
    const done = error || kind === 'done';
    steps.appendChild(h('li', { class: error ? 'err' : done ? '' : 'run' }, h('span', {}, label), h('small', {})));
    stepStarted = Date.now();
    steps.scrollTop = steps.scrollHeight;
    $('aiPillText').textContent = label;
    setStatus(label);
    if (done && busy === false) aiState(error ? 'fail' : 'done');
  }

  // Состояние панели: работает, готово или ошибка. Видно и в свёрнутом виде.
  function aiState(state) {
    $('ai').classList.toggle('working', state === 'working');
    $('aiPill').className = 'ai-pill' + (state ? ' ' + state : '');
    $('aiTitle').textContent = { working: 'ИИ работает', done: 'Готово', fail: 'Не получилось' }[state] || 'Задача для ИИ';
  }
  function tick() {
    $('aiTimer').textContent = Math.round((Date.now() - started) / 1000) + ' с';
    const running = $('steps').querySelector('li.run small');
    if (running) running.textContent = seconds(stepStarted);
  }
  function startWork() {
    busy = true;
    started = Date.now();
    $('aiRun').disabled = true;
    $('aiRun').textContent = 'Работаю…';
    aiState('working');
    clearInterval(ticker);
    ticker = setInterval(tick, 200);
  }
  function stopWork(ok) {
    busy = false;
    clearInterval(ticker);
    tick();
    $('aiRun').disabled = false;
    $('aiRun').textContent = 'Выполнить';
    aiState(ok ? 'done' : 'fail');
    const last = $('steps').querySelector('li.run');
    if (last) { last.classList.remove('run'); last.querySelector('small').textContent = seconds(stepStarted); }
  }
  function minimizeAI() {
    $('ai').hidden = true;
    $('aiPill').hidden = false;
    editor.focus();
  }
  function restoreAI() {
    $('aiPill').hidden = true;
    openAI();
  }

  function selectionInfo() {
    const s = editor.getSelection();
    if (!s || s.isEmpty()) return null;
    const endLine = s.endColumn === 1 && s.endLineNumber > s.startLineNumber ? s.endLineNumber - 1 : s.endLineNumber;
    return { startLine: s.startLineNumber, endLine, text: editor.getModel().getValueInRange(s) };
  }

  function updateScope() {
    const sel = selectionInfo();
    const tokens = AI.estimateTokens(editor.getValue());
    $('scope').textContent = sel ? 'выделено: строки ' + sel.startLine + '–' + sel.endLine
      : tokens > aiLimits().budget ? 'файл большой: уйдут фрагменты' : 'весь файл · ~' + tokens + ' ток.';
  }

  // Скиллы плюс список файлов проекта, чтобы ИИ правил только открытый файл.
  function aiRules() {
    const rules = Skills.rules();
    if (files().length) {
      rules.push('This project has files: ' + Files.list(project).map((f) => f.name).join(', ') + '. You are editing only ' + activeName() + '.');
    }
    return rules;
  }

  // Размер запроса подбирается под первого провайдера в очереди.
  function aiLimits() {
    const first = Providers.chain(backendUrl())[0];
    const limit = first ? first.perRequest : 7700;
    const auto = limit <= 8000 ? 4500 : Math.min(20000, Math.floor(limit * 0.6));
    return { limit, budget: settings.budget ? Math.min(settings.budget, limit - 1500) : auto };
  }

  function aiChanged() {
    const first = Providers.chain(backendUrl())[0];
    $('aiProvider').textContent = first ? first.name : 'Подключить ИИ';
    $('aiSkills').textContent = 'Скиллы' + (Skills.count() ? ' · ' + Skills.count() : '');
    if (first) {
      const used = Providers.usage(first.id).requests;
      const max = first.limits && first.limits.rpd;
      $('limits').textContent = 'ИИ: ' + first.name + ' · ' + used + (max ? '/' + max : '') + ' запр.';
    } else $('limits').textContent = 'ИИ не подключён';
    if (!$('skillBox').hidden) renderSkills();
    if (!$('ai').hidden) updateScope();
  }

  function renderSkills() {
    $('skillBox').textContent = '';
    for (const k of Skills.all()) {
      $('skillBox').append(h('button', { class: 'chip', 'aria-pressed': String(Skills.isActive(k.id)), title: k.rule,
        onclick: () => { Skills.toggle(k.id, !Skills.isActive(k.id)); aiChanged(); } }, k.name));
    }
    $('skillBox').append(h('button', { class: 'chip', onclick: () => Panels.open('skills') }, '+ свой'));
  }

  function openAI() {
    if (!view.code) setView({ code: true });
    showProblems(false);
    closeFind();
    $('aiPill').hidden = true;
    $('ai').hidden = false;
    updateScope();
    $('task').focus();
  }
  // Во время работы панель не закрывается, а сворачивается в плашку.
  function closeAI() {
    if (busy) return minimizeAI();
    $('ai').hidden = true;
    $('aiPill').hidden = true;
    if (!$('ai').classList.contains('working')) aiState('');
    editor.focus();
  }

  async function runAI() {
    const task = $('task').value.trim();
    if (!task || busy) return;
    if (!Providers.chain(backendUrl()).length) {
      $('steps').textContent = '';
      step('error', 'Добавьте свой бесплатный ключ ИИ (кнопка «Подключить ИИ») или нажмите «Копировать промт»', true);
      return;
    }
    $('steps').textContent = '';
    $('aiAnswer').hidden = true;
    startWork();
    const source = editor.getValue();
    const owner = project, ownerFile = active;
    let ok = false;
    try {
      const result = await AI.runTask({
        task, source, selection: selectionInfo(), call, ...aiLimits(), rules: aiRules(),
        check: $('checkMode').value, onStep: step, lang: lang(), langName: Languages.name(lang()),
      });
      if (owner !== project || ownerFile !== active) throw new Error('Открыт другой файл или проект, результат не применён');
      if (result.question) { step('done', 'ИИ спрашивает: ' + result.question); ok = true; return; }
      step('done', result.verified ? 'Готово, проверка пройдена' : result.needsConfirm ? 'Нужно ваше решение: смотрите сравнение' : 'Замена выполнена без проверки ИИ');
      ok = true;
      stopWork(true);
      if (await deliver(result, source, 'ИИ: ' + task.slice(0, 40))) $('task').value = '';
    } catch (e) {
      step('error', e.message, true);
    } finally {
      if (busy) stopWork(ok);
    }
  }

  /* ---------- Ctrl+V с блоками от ИИ ---------- */
  async function pastePatch(text) {
    if (busy) return setStatus('Дождитесь окончания текущей задачи');
    const source = editor.getValue();
    const owner = project, ownerFile = active;
    const parsed = Patch.parseReply(text);
    const made = AI.toDraft(source, parsed, false);
    if (!made.ok) {
      const answer = await showDiff(source, source, { title: 'Замена не применена', reason: made.problems.join('; '), canApply: false, raw: true });
      if (answer === 'raw') insertText(text);
      return;
    }
    let ok = true;
    try {
      let draft = made.draft, verified = null, note = '';
      const mode = $('checkMode').value;
      const risky = Checks.introduced(source, draft, lang()).length > 0 || made.loose > 0 || made.full;
      if (Providers.chain(backendUrl()).length && (mode === 'always' || (mode === 'smart' && risky))) {
        if ($('aiPill').hidden) { $('ai').hidden = false; updateScope(); }
        $('steps').textContent = '';
        startWork();
        step('apply', made.full ? 'Вставлен файл целиком' : 'Блоков найдено: ' + made.blocks.length);
        try {
          ({ draft, verified, note } = await AI.verify({
            task: 'The user pasted a patch. Make sure nothing is broken.', before: source, draft, blocks: made.blocks,
            call, ...aiLimits(), rules: aiRules(), onStep: step, lang: lang(), langName: Languages.name(lang()),
          }));
        } catch (e) { verified = false; note = e.message; }
        ok = !!verified;
        step('done', verified ? 'Готово, проверка пройдена' : note, !verified);
        stopWork(ok);
      }
      if (owner !== project || ownerFile !== active) return setStatus('Открыт другой файл или проект, вставка не применена');
      const result = AI.finish(source, draft, verified, note, made.full, lang());
      await deliver(result, source, 'Вставка: ' + (made.full ? 'файл' : made.blocks.length + ' бл.'));
    } finally { if (busy) stopWork(ok); }
  }

  function insertText(text) {
    editor.pushUndoStop();
    editor.executeEdits('paste', [{ range: editor.getSelection(), text, forceMoveMarkers: true }]);
    editor.pushUndoStop();
    editor.focus();
  }

  /* ---------- поиск и замена блоками ---------- */
  let hits = [], current = -1, decorations;
  const findOpts = { ignoreCase: true, loose: true };

  function grow(area) {
    area.style.height = 'auto';
    area.style.height = (area.scrollHeight + 2) + 'px';
  }

  function openFind(focusReplace) {
    if (!view.code) setView({ code: true });
    $('ai').hidden = true;
    $('find').hidden = false;
    const sel = selectionInfo();
    if (sel && !focusReplace) $('findText').value = sel.text;
    grow($('findText'));
    grow($('replaceText'));
    search(false);
    const field = $(focusReplace ? 'replaceText' : 'findText');
    field.focus();
    field.select();
  }
  function closeFind() {
    $('find').hidden = true;
    hits = [];
    current = -1;
    decorations.clear();
  }

  // Смещения считаются по тексту с \n, поэтому модель редактора всегда в режиме LF.
  const toRange = (m) => {
    const model = editor.getModel();
    return monaco.Range.fromPositions(model.getPositionAt(m.start), model.getPositionAt(m.end));
  };

  function paint(reveal) {
    decorations.set(hits.map((h, i) => ({ range: toRange(h), options: { className: i === current ? 'find-current' : 'find-hit' } })));
    if (reveal && hits[current]) editor.revealRangeInCenterIfOutsideViewport(toRange(hits[current]));
  }

  let findMode = 'exact';
  function search(reveal) {
    if ($('find').hidden) return;
    const needle = $('findText').value;
    const found = Patch.findAll(editor.getValue(), needle, findOpts);
    hits = found.matches;
    findMode = found.mode;
    const cursor = editor.getModel().getOffsetAt(editor.getSelection().getStartPosition());
    current = hits.findIndex((h) => h.start >= cursor);
    if (current < 0) current = hits.length ? 0 : -1;
    let label = needle ? (hits.length ? (current + 1) + ' из ' + hits.length : 'нет совпадений') : '';
    if (hits.length && findMode === 'loose') label += ' · ≈';
    if (needle && !hits.length) {
      const near = Patch.closest(editor.getValue(), needle);
      if (near.score > 0.6) label += ' · похожее в строке ' + near.line;
    }
    $('findCount').textContent = label;
    paint(reveal);
  }

  function move(dir) {
    if (!hits.length) return;
    current = (current + dir + hits.length) % hits.length;
    $('findCount').textContent = (current + 1) + ' из ' + hits.length + (findMode === 'loose' ? ' · ≈' : '');
    paint(true);
  }

  function replacementFor(source, hit) {
    let text = Patch.eol($('replaceText').value);
    if (findMode === 'loose') {
      const indent = (s) => (s.split('\n').find((l) => l.trim()) || '').match(/^[ \t]*/)[0];
      text = Patch.reindent(text, indent(Patch.eol($('findText').value)), indent(source.slice(hit.start, hit.end)));
    }
    return text;
  }

  function replaceHits(all) {
    search(false);
    if (!hits.length) return;
    const source = editor.getValue();
    const targets = all ? hits : [hits[current]];
    Store.snapshot(histId(), all ? 'До «заменить все»' : 'До замены', source);
    editor.pushUndoStop();
    editor.executeEdits('replace', targets.map((h) => ({ range: toRange(h), text: replacementFor(source, h) })));
    editor.pushUndoStop();
    setStatus('Заменено: ' + targets.length);
    const next = targets[0].start + Patch.eol($('replaceText').value).length;
    editor.setPosition(editor.getModel().getPositionAt(next));
    search(true);
  }

  /* ---------- превью и консоль ---------- */
  // Скрипт внутри превью: консоль наружу и временное localStorage (песочница закрывает настоящее).
  const BRIDGE = '<script>(()=>{const s=(t,a)=>parent.postMessage({mono:1,type:t,text:a.map(v=>{try{return v instanceof Error?v.stack||v.message:typeof v==="object"?JSON.stringify(v):String(v)}catch(e){return String(v)}}).join(" ").slice(0,2000)},"*");' +
    '["log","info","warn","error"].forEach(k=>{const o=console[k];console[k]=(...a)=>{s(k,a);o.apply(console,a)}});' +
    'addEventListener("error",e=>s("error",[e.message+(e.lineno?" (строка "+e.lineno+")":"")]));' +
    'addEventListener("unhandledrejection",e=>s("error",["Promise: "+(e.reason&&e.reason.message||e.reason)]));' +
    'addEventListener("DOMContentLoaded",()=>parent.postMessage({mono:1,type:"ready"},"*"));' +
    // Ссылки и формы: у srcdoc адрес редактора, поэтому «#раздел» или «page.html» открыли бы сам редактор.
    'document.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest("a[href]");if(!a||e.defaultPrevented||e.button)return;const h=a.getAttribute("href").trim();' +
    'if(h[0]==="#"){e.preventDefault();const t=h.length>1&&(document.getElementById(decodeURIComponent(h.slice(1)))||document.getElementsByName(decodeURIComponent(h.slice(1)))[0]);t?t.scrollIntoView({behavior:"smooth"}):scrollTo({top:0,behavior:"smooth"});return}' +
    'if(/^(https?:|mailto:|tel:)/i.test(h)){if(!a.target){e.preventDefault();open(h,"_blank","noopener")}return}if(/^javascript:/i.test(h))return;' +
    'e.preventDefault();s("warn",["Ссылка «"+h+"» ведёт на другую страницу; в предпросмотре переход отключён"])});' +
    'document.addEventListener("submit",e=>{if(e.defaultPrevented)return;const f=e.target,u=f.getAttribute("action")||"";if(/^https?:/i.test(u)){f.target=f.target||"_blank";return}' +
    'e.preventDefault();let d="";try{d=JSON.stringify(Object.fromEntries(new FormData(f)))}catch(x){}s("info",["Форма отправлена (в предпросмотре без перехода): "+d])});' +
    'for(const n of["localStorage","sessionStorage"]){try{window[n].length}catch(e){const m=new Map();Object.defineProperty(window,n,{value:{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>{m.set(k,String(v))},removeItem:k=>{m.delete(k)},clear:()=>m.clear(),key:i=>[...m.keys()][i]??null,get length(){return m.size}}})}}})()<\/script>';

  // Вставляется без переводов строк, чтобы номера строк в ошибках совпадали с редактором.
  const withBridge = (code) => {
    const m = code.match(/<head[^>]*>/i) || code.match(/<!doctype[^>]*>/i);
    return m ? code.slice(0, m.index + m[0].length) + BRIDGE + code.slice(m.index + m[0].length) : BRIDGE + code;
  };

  let logs = 0, runtimeErrors = [], ready = false, retried = false, watchdog, lastRun = 0;
  // Каждый запуск получает новую рамку: старая страница со своими таймерами исчезает целиком,
  // а браузер не может показать устаревшую или пустую картинку после скрытия панели.
  function freshFrame() {
    const old = $('frame');
    const frame = h('iframe', { id: 'frame', title: 'Результат', sandbox: old.getAttribute('sandbox') });
    frame.style.width = old.style.width;
    old.replaceWith(frame);
    return frame;
  }

  function run(isRetry) {
    clearTimeout(runTimer);
    clearTimeout(watchdog);
    if (!editor) return;
    $('console').textContent = '';
    logs = 0;
    $('logCount').textContent = '';
    if (runtimeErrors.length) { runtimeErrors = []; paintProblems(); }
    ready = false;
    lastRun = Date.now();
    retried = isRetry === true;
    const id = ++runId;
    pageFor(editor.getValue()).then((html) => {
      if (id !== runId) return;
      freshFrame().srcdoc = withBridge(html);
      updateWindow(html);
      // Если страница не сообщила о загрузке, пробуем ещё раз (например, браузер пропустил отрисовку).
      watchdog = setTimeout(() => { if (!ready && view.preview && !retried) run(true); }, 2500);
    });
  }
  let runId = 0;

  // Страница для предпросмотра на любом языке. TypeScript сначала переводится в JavaScript.
  async function pageFor(code) {
    // Если главный файл HTML, показываем его со всеми стилями, скриптами и картинками проекта.
    if ((project.lang || 'html') === 'html') return Files.bundle(project, mainCode());
    if (lang() !== 'typescript') return Languages.preview(code, lang());
    try {
      const worker = await (await monaco.languages.typescript.getTypeScriptWorker())(editor.getModel().uri);
      const out = await worker.getEmitOutput(editor.getModel().uri.toString());
      return Languages.preview(code, 'typescript', out.outputFiles.length ? out.outputFiles[0].text : '');
    } catch (e) { return Languages.preview(code, 'typescript', 'console.error(' + JSON.stringify('Не удалось перевести TypeScript: ' + e.message) + ')'); }
  }
  /* ---------- отдельное окно предпросмотра ---------- */
  let previewWin = null;
  function openWindow() {
    if (previewWin && !previewWin.closed) { previewWin.focus(); return; }
    previewWin = window.open('', 'monopen-preview', 'width=1100,height=780');
    if (!previewWin) return setStatus('Браузер заблокировал новое окно: разрешите всплывающие окна для этого сайта');
    const d = previewWin.document;
    d.open();
    d.write('<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>MonoPen — предпросмотр</title>' +
      '<style>html,body{margin:0;height:100%;background:#fff}iframe{border:0;width:100%;height:100%;display:block}</style></head>' +
      '<body><iframe id="f" title="Результат" sandbox="allow-scripts allow-modals allow-forms allow-popups"></iframe></body></html>');
    d.close();
    pageFor(editor.getValue()).then(updateWindow);
    setStatus('Предпросмотр открыт в отдельном окне: он обновляется вместе с кодом');
  }
  function updateWindow(html) {
    if (!previewWin || previewWin.closed) return;
    try {
      const old = previewWin.document.getElementById('f');
      const frame = old.cloneNode(false);
      frame.srcdoc = withBridge(html);
      old.replaceWith(frame);
    } catch (e) { previewWin = null; }
  }
  // Обновлять окно, даже когда панель предпросмотра скрыта.
  function refreshOutside() {
    if (previewWin && !previewWin.closed && !view.preview) pageFor(editor.getValue()).then(updateWindow);
  }

  /* ---------- презентация: только результат на весь экран ---------- */
  function present(on) {
    document.body.classList.toggle('present', on);
    if (on) {
      if (!view.preview) setView({ preview: true });
      run();
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
      setStatus('Презентация: Esc — выход');
    } else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  // Запуск после того, как панель получила размеры на экране.
  const runVisible = () => requestAnimationFrame(() => requestAnimationFrame(() => { if (view.preview && Date.now() - lastRun > 150) run(); }));

  on(window, 'message', (e) => {
    if (e.source !== $('frame').contentWindow || !e.data || e.data.mono !== 1) return;
    if (e.data.type === 'ready') { ready = true; clearTimeout(watchdog); return; }
    // Кнопки стартовой страницы MonoPen: обучение и новый проект. Ничего опасного страница сделать не может.
    if (e.data.type === 'action') {
      if (e.data.action === 'tour' && !Tour.active()) Tour.start();
      else if (e.data.action === 'new' && !document.querySelector('dialog[open]')) newDialog();
      return;
    }
    if (logs >= 300) return;
    const text = String(e.data.text);
    const line = h('div', { class: String(e.data.type) }, text);
    $('console').appendChild(line);
    $('logCount').textContent = ++logs;
    $('console').scrollTop = $('console').scrollHeight;
    if (e.data.type === 'error' && runtimeErrors.length < 20) {
      const at = text.match(/\(строка (\d+)\)/);
      runtimeErrors.push({ level: 'error', message: 'При выполнении: ' + text.replace(/\s*\(строка \d+\)/, '').slice(0, 300), line: at ? +at[1] : 0, col: 1 });
      paintProblems();
    }
  });

  /* ---------- виды: код, предпросмотр или оба ---------- */
  function setView(patch) {
    const before = view.preview;
    Object.assign(view, patch);
    if (!view.code && !view.preview) view.code = true;
    local.set('view', view);
    document.body.classList.toggle('show-code', view.code);
    document.body.classList.toggle('show-preview', view.preview);
    $('btnCode').setAttribute('aria-pressed', String(view.code));
    $('btnEye').setAttribute('aria-pressed', String(view.preview));
    $('btnFull').setAttribute('aria-pressed', String(!view.code));
    if (view.preview && !before) runVisible();
    if (!view.code) { $('ai').hidden = true; closeFind(); }
  }
  // Кнопки нажимаются независимо; если отжали последнюю, показываем вторую панель.
  function toggle(pane) {
    const other = pane === 'code' ? 'preview' : 'code';
    if (view[pane] && !view[other]) setView({ [pane]: false, [other]: true });
    else setView({ [pane]: !view[pane] });
  }

  function setRatio(percent) {
    settings.ratio = Math.min(80, Math.max(20, percent));
    document.querySelector('main').style.setProperty('--ratio', settings.ratio + '%');
  }

  function bindDivider() {
    const divider = $('divider');
    const main = document.querySelector('main');
    on(divider, 'pointerdown', (e) => {
      e.preventDefault();
      divider.setPointerCapture(e.pointerId);
      document.body.classList.add('dragging');
      const move = (ev) => {
        const box = main.getBoundingClientRect();
        const direction = getComputedStyle(main).flexDirection;
        let share = direction === 'column' ? (ev.clientY - box.top) / box.height : (ev.clientX - box.left) / box.width;
        if (direction === 'row-reverse') share = 1 - share;
        setRatio(share * 100);
      };
      const stop = () => {
        document.body.classList.remove('dragging');
        divider.removeEventListener('pointermove', move);
        local.set('settings', settings);
      };
      on(divider, 'pointermove', move);
      divider.addEventListener('lostpointercapture', stop, { once: true });
    });
    on(divider, 'keydown', (e) => {
      const step = { ArrowLeft: -3, ArrowUp: -3, ArrowRight: 3, ArrowDown: 3 }[e.key];
      if (step) { e.preventDefault(); setRatio(settings.ratio + step); local.set('settings', settings); }
    });
  }

  /* ---------- проверка кода без ИИ ---------- */
  let issues = [], checkTimer, saveTimer, runTimer;
  function check() {
    clearTimeout(checkTimer);
    const model = editor.getModel();
    issues = Checks.runFor(editor.getValue(), lang());
    // Для TypeScript ошибки находит встроенный проверяльщик редактора.
    if (lang() === 'typescript') {
      issues = issues.concat(monaco.editor.getModelMarkers({ resource: model.uri })
        .filter((m) => m.owner !== 'mono' && m.severity >= monaco.MarkerSeverity.Warning)
        .map((m) => ({ level: m.severity === monaco.MarkerSeverity.Error ? 'error' : 'warn', message: 'TS: ' + m.message, line: m.startLineNumber, col: m.startColumn })));
    }
    monaco.editor.setModelMarkers(model, 'mono', issues.map((i) => {
      const line = Math.min(i.line, model.getLineCount());
      return {
        startLineNumber: line, startColumn: i.col, endLineNumber: line, endColumn: Math.max(i.col + 1, model.getLineMaxColumn(line)),
        message: i.message, severity: i.level === 'error' ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
      };
    }));
    const bytes = new Blob([editor.getValue()]).size;
    $('size').textContent = (bytes / 1024).toFixed(1) + ' КБ · ~' + AI.estimateTokens(editor.getValue()) + ' ток.';
    paintProblems();
  }

  function paintProblems() {
    const all = issues.concat(runtimeErrors);
    const errors = all.filter((i) => i.level === 'error').length;
    const warns = all.length - errors;
    $('issues').textContent = all.length ? '✕ ' + errors + '   ! ' + warns : '✓ код в порядке';
    $('issues').className = errors ? 'bad' : warns ? 'meh' : '';
    $('issues').title = 'Ошибок: ' + errors + ', замечаний: ' + warns;
    $('problemsTitle').textContent = 'Ошибок: ' + errors + ', замечаний: ' + warns;
    $('fixAI').hidden = !all.length;
    const list = $('problemList');
    list.textContent = '';
    if (!all.length) list.append(h('li', { class: 'empty' }, '✓ Синтаксических ошибок не найдено'));
    for (const i of all) {
      list.append(h('li', {}, h('button', { onclick: () => jump(i) },
        h('span', { class: i.level }), h('span', { class: 'pos' }, i.line ? i.line + ':' + i.col : '—'), h('span', {}, i.message)),
        i.level === 'error' ? h('button', { class: 'fix', title: 'ИИ исправит именно эту ошибку', onclick: () => fixProblem(i) }, 'Исправить') : null));
    }
  }

  function jump(issue) {
    if (!issue.line) return;
    setView({ code: true });
    editor.revealLineInCenter(issue.line);
    editor.setPosition({ lineNumber: issue.line, column: issue.col || 1 });
    editor.focus();
  }

  function showProblems(show) {
    $('problems').hidden = !show;
    if (show) { check(); $('ai').hidden = true; }
  }

  function fixWithAI() {
    const all = issues.concat(runtimeErrors).slice(0, 12);
    openAI();
    $('task').value = 'Исправь ошибки:\n' + all.map((i) => (i.line ? 'строка ' + i.line + ': ' : '') + i.message).join('\n');
    $('task').rows = Math.min(8, all.length + 1);
  }

  /* ---------- проекты, файлы, облако ---------- */
  function openList(title, rows) {
    $('listTitle').textContent = title;
    $('listBody').textContent = '';
    if (!rows.length) $('listBody').textContent = 'Пока пусто';
    for (const row of rows) {
      $('listBody').append(h('div', { class: 'item' }, h('button', { onclick: () => { $('list').close(); row.open(); } },
        row.title, h('small', {}, new Date(row.at).toLocaleString('ru-RU')))));
    }
    $('list').showModal();
  }

  const fileName = (name, language) => {
    const ext = Languages.ext(language || 'html');
    return (name.trim() || 'page').replace(/[\\/:*?"<>|]+/g, '-').replace(new RegExp('\\.' + ext + '$', 'i'), '') + '.' + ext;
  };

  function download(p) {
    persist();
    if ((p.files || []).length) {
      const blob = Zip.zip(projectFiles(p).map((f) => ({ name: f.path, data: f.bytes || f.code })));
      const z = h('a', { href: URL.createObjectURL(blob), download: fileName(p.name, 'html').replace(/\.html$/, '.zip') });
      z.click();
      setTimeout(() => URL.revokeObjectURL(z.href), 2000);
      return;
    }
    const a = h('a', { href: URL.createObjectURL(new Blob([p.code], { type: 'text/html' })), download: fileName(p.name, p.lang) });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function importFile(file) {
    if (!file) return;
    if (file.size > 2e6) return setStatus('Файл больше 2 МБ');
    const language = Languages.fromFile(file.name);
    if (!language) return setStatus('Этот тип файла не поддерживается: ' + file.name);
    createProject(Patch.eol(await file.text()), file.name.replace(/\.[^.]+$/, ''), language);
    if ($('gallery').open) $('gallery').close();
  }

  async function saveProject() {
    if (currentName() === 'Без названия') {
      const name = await UI.ask('Название проекта', '');
      if (name === null) return;
      if (name) $('name').value = name;
    }
    persist();
    setStatus('Проект «' + project.name + '» сохранён');
  }

  function newDialog() {
    $('newName').value = '';
    $('newTemplate').textContent = '';
    $('newLang').textContent = '';
    for (const id of Object.keys(Languages.LIST)) $('newLang').append(h('option', { value: id }, Languages.name(id)));
    for (const [id, [title]] of Object.entries(TEMPLATES)) $('newTemplate').append(h('option', { value: id }, title));
    $('newLang').onchange = () => { $('newTemplateRow').hidden = $('newLang').value !== 'html'; };
    $('newTemplateRow').hidden = false;
    $('newDlg').showModal();
    $('newName').focus();
  }

  function createFromDialog() {
    const language = $('newLang').value || 'html';
    const template = TEMPLATES[$('newTemplate').value];
    const code = language === 'html' ? template[1] : Languages.starter(language);
    $('newDlg').close();
    if ($('gallery').open) $('gallery').close();
    createProject(code, $('newName').value.trim() || 'Без названия', language, language === 'html' ? template[2] : null);
  }

  async function share() {
    persist();
    const owner = project;
    const data = await api({ action: 'save', id: owner.remoteId || '', name: owner.name, code: bundled(owner) });
    owner.remoteId = data.id;
    Store.save(owner);
    return UI.siteUrl() + '?p=' + data.id;
  }

  async function loadShared(id) {
    const url = (window.MONO_CONFIG || {}).backendUrl || settings.url;
    if (!url) return setStatus('Чтобы открыть ссылку, впишите адрес Apps Script в js/config.js');
    setStatus('Загружаю проект по ссылке…');
    try {
      const res = await fetch(url + '?action=load&id=' + encodeURIComponent(id));
      const data = await res.json();
      if (!data.ok) throw new Error(data.error);
      createProject(Patch.eol(data.code), data.name);
      history.replaceState(null, '', location.pathname);
      setStatus('Открыта копия проекта по ссылке');
    } catch (e) { setStatus('Не удалось открыть: ' + e.message); }
  }

  async function copyPrompt() {
    const text = AI.externalPrompt($('task').value.trim(), editor.getValue(), selectionInfo(), aiRules(), Languages.name(lang()));
    if (await copy(text)) setStatus('Промт скопирован. Ответ ИИ вставьте в редактор через Ctrl+V');
  }

  function applySettings() {
    local.set('settings', settings);
    document.body.dataset.layout = settings.layout;
    setRatio(settings.ratio);
    $('autorun').checked = settings.autorun;
    Themes.apply(settings, monaco);
    if (!editor) return;
    editor.updateOptions({
      fontSize: settings.fontSize, fontFamily: Themes.fontStack(settings.fontFamily), wordWrap: settings.wrap ? 'on' : 'off',
      minimap: { enabled: settings.minimap }, lineNumbers: settings.lineNumbers,
    });
    for (const m of models.values()) m.updateOptions({ tabSize: settings.tabSize, indentSize: settings.tabSize });
  }

  function themeMenu() {
    const menu = $('themeMenu');
    menu.textContent = '';
    for (const [id, [title, bg, accent]] of Object.entries(Themes.LOOK)) {
      menu.append(h('button', { role: 'menuitemradio', 'aria-checked': String(settings.theme === id),
        onclick: () => { settings.theme = id; settings.codeTheme = ''; applySettings(); } },
        h('span', { class: 'swatch', style: 'background:linear-gradient(135deg,' + bg + ' 50%,' + accent + ' 50%)' }), title));
    }
    menu.append(h('hr'), h('button', { onclick: () => Panels.open('view') }, 'Подсветка кода и вид…'));
  }

  /* ---------- библиотеки ---------- */
  function openLibs() {
    if ((project.lang || 'html') !== 'html') return setStatus('Библиотеки подключаются к проектам, где главный файл HTML');
    $('libsSearch').value = '';
    renderLibs();
    $('libsDlg').showModal();
    $('libsSearch').focus();
  }
  function renderLibs() {
    const q = $('libsSearch').value.trim().toLowerCase();
    const list = $('libsList');
    list.textContent = '';
    const html = mainCode();
    for (const [id, [title, note]] of Object.entries(Libraries.LIST)) {
      if (q && !(title + ' ' + note + ' ' + id).toLowerCase().includes(q)) continue;
      const on = Libraries.has(html, id);
      list.append(h('div', { class: 'lib' + (on ? ' on' : ''), 'data-lib': id },
        h('div', {}, h('b', {}, title), h('small', {}, note)),
        h('button', { class: on ? 'chip' : 'primary', onclick: () => toggleLib(id) }, on ? 'Убрать' : 'Подключить')));
    }
  }
  function toggleLib(id) {
    if (active !== 'main') switchTab('main');
    const html = editor.getValue();
    const on = Libraries.has(html, id);
    const next = on ? Libraries.remove(html, id) : Libraries.add(html, id);
    replaceDocument(next, (on ? 'Убрана ' : 'Подключена ') + Libraries.LIST[id][0]);
    renderLibs();
  }

  /* ---------- объяснение и точечное исправление с ИИ ---------- */
  async function explainCode(question) {
    if (busy) return;
    openAI();
    if (!Providers.chain(backendUrl()).length) {
      $('steps').textContent = '';
      step('error', 'Чтобы ИИ объяснял код, добавьте свой бесплатный ключ: кнопка «Подключить ИИ»', true);
      return;
    }
    $('steps').textContent = '';
    $('aiAnswer').hidden = true;
    startWork();
    let ok = false;
    try {
      step('explain', 'ИИ разбирает код…');
      const sel = selectionInfo();
      const text = await AI.explain({ call, code: editor.getValue(), selection: sel, langName: Languages.name(lang()), question, budget: aiLimits().budget });
      step('done', 'Объяснение готово');
      $('aiAnswer').textContent = '';
      // Ответ показывается как Markdown, но через безопасный рендер без HTML из ответа.
      const box = new DOMParser().parseFromString(Languages.markdown(text), 'text/html').body;
      $('aiAnswer').append(...box.childNodes);
      $('aiAnswer').hidden = false;
      ok = true;
    } catch (e) { step('error', e.message, true); }
    finally { stopWork(ok); }
  }

  function fixProblem(issue) {
    showProblems(false);
    if (issue.line) {
      const model = editor.getModel();
      const from = Math.max(1, issue.line - 6), to = Math.min(model.getLineCount(), issue.line + 6);
      editor.setSelection(new monaco.Selection(from, 1, to, model.getLineMaxColumn(to)));
    }
    openAI();
    $('task').value = 'Исправь ошибку' + (issue.line ? ' на строке ' + issue.line : '') + ': ' + issue.message;
    runAI();
  }

  const actions = {
    new: newDialog,
    projects: () => { persist(); Gallery.open(); },
    save: saveProject,
    import: () => $('file').click(),
    download: () => download(project),
    history: () => openList('История: ' + activeName(), Store.history(histId()).map((v) => ({
      title: v.label, at: v.at,
      open: async () => {
        if (await showDiff(editor.getValue(), v.code, { title: 'Вернуть эту версию?' }) === 'yes') replaceDocument(v.code, 'Восстановление');
      },
    }))),
    check: () => showProblems(true),
    format: () => editor.getAction('editor.action.formatDocument').run(),
    prompt: copyPrompt,
    settings: () => Panels.open(),
    welcome: () => Welcome.open(),
    tour: () => { closeMenus(); Tour.start(); },
    libs: openLibs,
    present: () => present(true),
    landing: () => window.open(new URL('landing/', document.baseURI).href, '_blank', 'noopener'),
  };
  const closeMenus = () => { $('menu').hidden = $('themeMenu').hidden = $('langMenu').hidden = $('addMenu').hidden = true; };

  /* ---------- клавиши и кнопки ---------- */
  function hotkey(e) {
    const mod = e.ctrlKey || e.metaKey;
    if ($('diff').open) {
      if (mod && e.key === 'Enter' && !$('diffYes').hidden) { e.preventDefault(); e.stopPropagation(); closeDiff('yes'); }
      return;
    }
    if (document.querySelector('dialog[open]') || Tour.active()) return;
    const stop = (fn) => { e.preventDefault(); e.stopPropagation(); fn(); };
    // e.code не зависит от раскладки: работает и на русской клавиатуре.
    if (mod && !e.altKey && !e.shiftKey && e.code === 'KeyF') stop(() => openFind(false));
    else if (mod && !e.altKey && e.code === 'KeyH') stop(() => openFind(true));
    else if (mod && !e.shiftKey && e.code === 'KeyK') stop(openAI);
    else if (mod && !e.shiftKey && e.code === 'KeyS') stop(saveProject);
    else if (mod && !e.shiftKey && e.code === 'KeyP') stop(actions.projects);
    else if (mod && e.code === 'Digit1') stop(() => toggle('code'));
    else if (mod && (e.code === 'Digit2' || e.code === 'Backslash')) stop(() => toggle('preview'));
    else if (e.key === 'F3' && !$('find').hidden) stop(() => move(e.shiftKey ? -1 : 1));
    else if (e.key === 'Escape') {
      if (!$('menu').hidden || !$('themeMenu').hidden || !$('langMenu').hidden || !$('addMenu').hidden) stop(closeMenus);
      else if (document.body.classList.contains('present')) stop(() => present(false));
      else if (!$('find').hidden) stop(() => { closeFind(); editor.focus(); });
      else if (!$('ai').hidden) stop(closeAI);
      else if (!$('problems').hidden) stop(() => showProblems(false));
    } else if (mod && e.key === 'Enter') {
      if (!$('find').hidden && $('find').contains(e.target)) stop(() => replaceHits(e.altKey));
      else if (!$('ai').hidden && $('ai').contains(e.target)) stop(runAI);
      else stop(() => (view.preview ? run() : setView({ preview: true })));
    }
  }

  function bind() {
    on(window, 'keydown', hotkey, true);
    on($('btnCode'), 'click', () => toggle('code'));
    on($('btnEye'), 'click', () => toggle('preview'));
    on($('btnFull'), 'click', () => setView({ code: !view.code, preview: true }));
    bindDivider();
    on($('btnAI'), 'click', () => ($('ai').hidden ? openAI() : closeAI()));
    on($('btnFind'), 'click', () => openFind(false));
    on($('btnProjects'), 'click', actions.projects);
    on($('btnExport'), 'click', () => { persist(); Panels.openExport(); });
    for (const [button, menu] of [['btnMenu', 'menu'], ['btnTheme', 'themeMenu'], ['langBtn', 'langMenu']]) {
      on($(button), 'click', (e) => {
        e.stopPropagation();
        const show = $(menu).hidden;
        closeMenus();
        if (menu === 'themeMenu') themeMenu();
        if (menu === 'langMenu') langMenu();
        $(menu).hidden = !show;
        // Меню языка открывается над кнопкой в подвале.
        if (menu === 'langMenu' && show) {
          const r = $(button).getBoundingClientRect();
          Object.assign($(menu).style, { left: r.left + 'px', right: 'auto', top: 'auto', bottom: (innerHeight - r.top + 6) + 'px' });
        }
      });
    }
    on(document, 'click', closeMenus);
    on($('menu'), 'click', (e) => { const act = e.target.dataset.act; if (act) actions[act](); });

    on($('aiRun'), 'click', runAI);
    on($('aiClose'), 'click', closeAI);
    on($('aiMin'), 'click', minimizeAI);
    on($('aiPill'), 'click', restoreAI);
    on($('aiCopy'), 'click', copyPrompt);
    on($('aiProvider'), 'click', () => Panels.open('ai'));
    on($('aiSkills'), 'click', () => {
      $('skillBox').hidden = !$('skillBox').hidden;
      $('aiSkills').setAttribute('aria-pressed', String(!$('skillBox').hidden));
      if (!$('skillBox').hidden) renderSkills();
    });
    on($('limits'), 'click', () => Panels.open('limits'));
    on(window, 'mono-usage', () => { aiChanged(); Panels.refresh(); });
    on($('task'), 'keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.isComposing) { e.preventDefault(); runAI(); } });
    // Ответ ИИ, вставленный в поле задачи, тоже применяется как замена.
    on($('task'), 'paste', (e) => {
      const text = e.clipboardData.getData('text/plain');
      if (Patch.looksLikePatch(text)) { e.preventDefault(); pastePatch(text); }
    });
    $('checkMode').value = settings.check;
    on($('checkMode'), 'change', () => { settings.check = $('checkMode').value; local.set('settings', settings); });

    on($('findText'), 'input', () => { grow($('findText')); search(true); });
    on($('replaceText'), 'input', () => grow($('replaceText')));
    for (const id of ['findText', 'replaceText']) {
      on($(id), 'keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); move(1); }
      });
      // Вставка одного блока @@FIND/@@REPLACE раскладывается по двум полям.
      on($(id), 'paste', (e) => {
        const text = e.clipboardData.getData('text/plain');
        if (!Patch.looksLikePatch(text)) return;
        const parsed = Patch.parseReply(text);
        e.preventDefault();
        if (parsed.blocks.length === 1 && !parsed.errors.length) {
          $('findText').value = parsed.blocks[0].find;
          $('replaceText').value = parsed.blocks[0].replace;
          grow($('findText'));
          grow($('replaceText'));
          search(true);
        } else pastePatch(text);
      });
    }
    for (const [id, key, invert] of [['optCase', 'ignoreCase', true], ['optLoose', 'loose', false]]) {
      on($(id), 'click', () => {
        const pressed = $(id).getAttribute('aria-pressed') !== 'true';
        $(id).setAttribute('aria-pressed', String(pressed));
        findOpts[key] = invert ? !pressed : pressed;
        search(true);
      });
    }
    on($('findNext'), 'click', () => move(1));
    on($('findPrev'), 'click', () => move(-1));
    on($('replaceOne'), 'click', () => replaceHits(false));
    on($('replaceAll'), 'click', () => replaceHits(true));
    on($('findClose'), 'click', () => { closeFind(); editor.focus(); });

    on($('btnRun'), 'click', run);
    on($('btnWindow'), 'click', openWindow);
    on($('btnPresent'), 'click', () => present(true));
    on(document, 'fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('present')) present(false); });
    on($('aiExplain'), 'click', () => explainCode($('task').value.trim()));
    on($('libsSearch'), 'input', renderLibs);
    on($('autorun'), 'change', () => { settings.autorun = $('autorun').checked; local.set('settings', settings); if (settings.autorun) run(); });
    on($('btnConsole'), 'click', () => {
      $('console').hidden = !$('console').hidden;
      $('btnConsole').setAttribute('aria-pressed', String(!$('console').hidden));
    });
    document.querySelectorAll('[data-width]').forEach((b) => on(b, 'click', () => {
      $('frame').style.width = b.dataset.width ? b.dataset.width + 'px' : '100%';
      document.querySelectorAll('[data-width]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    }));

    on($('issues'), 'click', () => showProblems($('problems').hidden));
    on($('problemsClose'), 'click', () => showProblems(false));
    on($('fixAI'), 'click', fixWithAI);
    on($('undoChange'), 'click', () => {
      if (lastChange && editor.getValue() === lastChange.after) {
        replaceDocument(lastChange.before, 'Отмена');
        $('undoChange').hidden = true;
      } else setStatus('После замены были правки: используйте Ctrl+Z или историю');
    });
    on($('showChange'), 'click', () => { if (lastChange) showDiff(lastChange.before, lastChange.after, { title: lastChange.label, canApply: false }); });

    on($('diffYes'), 'click', () => closeDiff('yes'));
    on($('diffNo'), 'click', () => closeDiff('no'));
    on($('diffRaw'), 'click', () => closeDiff('raw'));
    on($('diff'), 'cancel', (e) => { e.preventDefault(); closeDiff('no'); });
    document.querySelectorAll('[data-close]').forEach((b) => on(b, 'click', () => b.closest('dialog').close()));
    on($('newCreate'), 'click', createFromDialog);
    on($('newName'), 'keydown', (e) => { if (e.key === 'Enter') createFromDialog(); });

    on($('name'), 'change', persist);
    on($('file'), 'change', (e) => { importFile(e.target.files[0]); e.target.value = ''; });
    on($('assetFile'), 'change', (e) => { importAsset(e.target.files[0]); e.target.value = ''; });
    on(window, 'dragover', (e) => e.preventDefault(), true);
    on(window, 'drop', (e) => {
      const file = e.dataTransfer.files[0];
      if (!file) return;
      e.preventDefault();
      e.stopPropagation();
      if (/\.html?$/i.test(file.name)) importFile(file); else setStatus('Можно перетащить только .html');
    }, true);
    // Запись в IndexedDB может не успеть при закрытии: дублируем правки синхронно.
    const rescue = () => {
      if (!project || !editor) return;
      persist();
      Store.rescue(project);
    };
    on(window, 'pagehide', rescue);
    on(window, 'beforeunload', rescue);
    on(document, 'visibilitychange', () => {
      if (document.visibilityState === 'hidden') rescue();
      else if (view.preview && !ready) runVisible();
    });
    // Панель могла получить нулевой размер (поворот телефона, перестройка раскладки): перезапускаем при появлении.
    let hiddenStage = true;
    new ResizeObserver(([entry]) => {
      const empty = entry.contentRect.width < 2 || entry.contentRect.height < 2;
      if (hiddenStage && !empty && view.preview && editor && Date.now() - lastRun > 150) run();
      hiddenStage = empty;
    }).observe($('stage'));
    on(matchMedia('(prefers-color-scheme: dark)'), 'change', () => Themes.apply(settings, monaco));
  }

  /* ---------- запуск ---------- */
  async function start() {
    monaco = window.monaco;
    const durable = await Store.open();
    Store.onError(setStatus);
    Themes.define(monaco);
    const ts = monaco.languages.typescript;
    ts.typescriptDefaults.setCompilerOptions({ target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext, allowNonTsExtensions: true });
    // Ошибки TypeScript приходят от редактора с задержкой: обновляем список, когда они меняются.
    let tsSeen = '';
    monaco.editor.onDidChangeMarkers(() => {
      if (lang() !== 'typescript') return;
      const now = JSON.stringify(monaco.editor.getModelMarkers({ resource: editor.getModel().uri }).filter((m) => m.owner !== 'mono').map((m) => [m.startLineNumber, m.message]));
      if (now !== tsSeen) { tsSeen = now; check(); }
    });
    $('editor').textContent = '';
    editor = monaco.editor.create($('editor'), {
      value: '', language: 'html', automaticLayout: true, scrollBeyondLastLine: false, padding: { top: 10 },
      bracketPairColorization: { enabled: true }, linkedEditing: true, autoClosingBrackets: 'always', smoothScrolling: true,
      stickyScroll: { enabled: true }, detectIndentation: false,
    });
    const initial = editor.getModel();
    decorations = editor.createDecorationsCollection();
    applySettings();
    Gallery.init({
      currentId: () => project.id,
      open: openProject,
      create: newDialog,
      importFile: () => $('file').click(),
      rename: (p, name) => {
        if (p === project) { $('name').value = name; persist(); } else { p.name = name; p.updated = Date.now(); Store.save(p); }
      },
      download,
      preview: (p) => withBridge(Languages.preview(bundled(p), p.lang || 'html')),
      still: (p) => Languages.preview(bundled(p), p.lang || 'html'),
      remove: (p) => {
        Store.remove(p.id);
        if (p !== project) return;
        project = null;
        openProject(Store.all()[0] || Store.create(TEMPLATES.starter[1], 'Без названия'));
      },
    });
    Panels.init({
      settings, applySettings, aiChanged, api, backend: backendUrl, share, download,
      project: () => project, code: () => mainCode(), create: createProject, files: () => projectFiles(project), bundled: () => bundled(project),
      saveProject: () => { persist(); Store.save(project); },
    });
    bind();
    $('menuDev').append(UI.developer());

    // Действия ИИ в контекстном меню редактора (правая кнопка мыши).
    editor.addAction({ id: 'mono-explain', label: 'ИИ: объяснить этот код', contextMenuGroupId: '0_ai', contextMenuOrder: 1, run: () => explainCode('') });
    editor.addAction({ id: 'mono-task', label: 'ИИ: изменить выделенное…', contextMenuGroupId: '0_ai', contextMenuOrder: 2,
      keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyK], run: openAI });
    editor.addAction({ id: 'mono-fix', label: 'ИИ: исправить ошибки', contextMenuGroupId: '0_ai', contextMenuOrder: 3, run: fixWithAI });

    Agent.init(agentHost(), settings.agentEnabled !== false);

    // Блоки от ИИ превращаются в замену. Слушаем родителя редактора: сам Monaco
    // перехватывает вставку на своём контейнере раньше любых других обработчиков.
    on($('codePane'), 'paste', (e) => {
      const text = e.clipboardData && e.clipboardData.getData('text/plain');
      if (!$('editor').contains(e.target) || !text || !Patch.looksLikePatch(text)) return;
      e.preventDefault();
      e.stopPropagation();
      pastePatch(text);
    }, true);

    editor.onDidChangeModelContent(() => {
      editor.getModel().setEOL(monaco.editor.EndOfLineSequence.LF);
      if (loading) return;
      clearTimeout(checkTimer); checkTimer = setTimeout(() => { check(); search(false); }, 350);
      clearTimeout(saveTimer); saveTimer = setTimeout(persist, 600);
      clearTimeout(runTimer);
      if (view.preview && settings.autorun) runTimer = setTimeout(run, 600);
      else if (settings.autorun) runTimer = setTimeout(refreshOutside, 600);
    });
    editor.onDidChangeCursorSelection(() => {
      const p = editor.getPosition();
      $('pos').textContent = 'стр ' + p.lineNumber + ', кол ' + p.column;
      if (!$('ai').hidden) updateScope();
    });

    Tour.init({
      prepare: (what) => {
        if (what === 'preview') setView({ code: true, preview: true });
        if (what === 'ai') openAI();
        if (what === 'code') setView({ code: true });
      },
      closeAI: () => { if (!busy) closeAI(); },
    });
    const current = Store.get(local.get('current', ''));
    // Первый запуск: открываем страницу-презентацию MonoPen с предпросмотром.
    const firstRun = !current && !Store.all().length;
    if (firstRun) {
      createProject(await welcomePage(), 'Добро пожаловать в MonoPen');
      view.preview = true;
      view.code = true;
    } else openProject(current || Store.all()[0] || Store.create(TEMPLATES.starter[1], 'Без названия'));
    if (initial && !initial.isDisposed()) initial.dispose();
    const preview = view.preview;
    view.preview = false;
    setView({ preview });
    aiChanged();
    setStatus(durable ? 'Ctrl+K — задача для ИИ · Ctrl+F — поиск блоком · Ctrl+V — вставить ответ ИИ'
      : 'Браузер не даёт сохранять проекты: скачивайте файлы вручную');

    if (new URLSearchParams(location.search).get('ui') === 'preview') present(true);
    const shared = new URLSearchParams(location.search).get('p');
    if (shared) loadShared(shared);
    window.mono = { editor, pastePatch, setView, view, changeLanguage }; // для отладки в консоли
    // После приветствия новичку показываем обучение (если он его ещё не проходил и не пропустил).
    Welcome.start(() => { if (!Tour.done()) Tour.start(); });
  }

  /* ---------- инструменты для ИИ-агентов (WebMCP) ---------- */
  const fileByName = (name) => (name ? Files.list(project).find((f) => f.name.toLowerCase() === String(name).toLowerCase()) : Files.list(project)[0]);
  const problemList = () => issues.concat(runtimeErrors).map(({ level, line, col, message }) => ({ level, line, col, message }));

  async function agentChange(name, make, summary) {
    persist();
    let f = fileByName(name);
    if (!f) {
      f = addFile(String(name || ''), '');
      if (!f) throw new Error('Invalid file name: ' + name);
    }
    if (Files.isAsset(f)) throw new Error('Image files cannot be edited');
    if (f.id !== active) switchTab(f.id);
    const before = editor.getValue();
    const after = Patch.eol(make(before));
    if (after === before) return { ok: true, file: f.name, changed: false };
    if (settings.agentConfirm !== false) {
      const answer = await showDiff(before, after, { title: 'ИИ-агент предлагает изменение' + (summary ? ': ' + summary : ''), reason: 'Файл ' + f.name });
      if (answer !== 'yes') return { ok: false, error: 'The user rejected the change' };
    }
    replaceDocument(after, 'Агент: ' + (summary || 'изменение ' + f.name).slice(0, 60));
    return { ok: true, file: f.name, changed: true, errors: problemList().filter((i) => i.level === 'error') };
  }

  function agentHost() {
    return {
      describe: () => ({
        name: project.name,
        language: Languages.name(project.lang || 'html'),
        files: Files.list(project).map((f) => ({ name: f.name, kind: Files.isAsset(f) ? 'image' : Languages.name(f.id === 'main' ? project.lang || 'html' : Files.langOf(f.name)) })),
        activeFile: activeName(),
        problems: problemList().length,
        previewVisible: view.preview,
      }),
      read: (name) => {
        persist();
        const f = fileByName(name);
        if (!f) throw new Error('No such file: ' + name);
        return Files.isAsset(f) ? { name: f.name, image: true } : { name: f.name, content: models.get(f.id).getValue() };
      },
      write: ({ name, content, summary }) => agentChange(name, () => String(content), summary),
      patch: ({ name, patch, summary }) => agentChange(name, (source) => {
        const made = AI.toDraft(source, Patch.parseReply(String(patch)), false);
        if (!made.ok) throw new Error(made.problems.join('; '));
        return made.draft;
      }, summary),
      problems: () => { check(); return problemList(); },
      console: () => [...$('console').children].slice(-80).map((d) => ({ type: d.className, text: d.textContent })),
      projects: () => Store.all().map((p) => ({ name: p.name, language: Languages.name(p.lang || 'html'), updated: new Date(p.updated).toISOString(), open: p === project })),
      open: (name) => {
        const p = Store.all().find((x) => x.name === name);
        if (!p) throw new Error('No project named ' + name);
        openProject(p);
        return { ok: true };
      },
      create: ({ name, language, content }) => {
        createProject(Patch.eol(String(content)), String(name || 'Без названия'), Languages.LIST[language] ? language : 'html');
        if (!view.preview && Languages.canPreview(project.lang || 'html')) setView({ preview: true });
        return { ok: true, name: project.name };
      },
    };
  }

  async function welcomePage() {
    try {
      const res = await fetch(new URL('landing/index.html', document.baseURI));
      if (res.ok) return Patch.eol(await res.text());
    } catch (e) { /* без сети и без кэша: стартовый шаблон */ }
    return TEMPLATES.starter[1];
  }

  if (window.MONO_FRAMED) return;
  Themes.apply(settings);
  document.body.dataset.layout = settings.layout;
  $('editor').append(h('div', { class: 'loading' }, 'Загружаю редактор…'));
  if (!window.require) {
    $('editor').firstChild.textContent = 'Редактор не загрузился: обновите страницу.';
    return;
  }
  // Редактор лежит рядом с сайтом, поэтому работает и без интернета.
  const base = new URL('vendor/monaco/', document.baseURI).href;
  window.MonacoEnvironment = { getWorkerUrl: () => base + 'vs/base/worker/workerMain.js' };
  window.require.config({ paths: { vs: base + 'vs' } });
  window.require(['vs/editor/editor.main'], start);
})();
