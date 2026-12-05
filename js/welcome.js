/* Приветствие с донатом при каждом запуске, установка на ПК и обновления. */
(function () {
  'use strict';
  const { $, h, copy, repo, local } = window.UI;
  const desktop = window.monoDesktop || null; // есть только в программе для ПК
  let installPrompt = null;
  let registration = null;
  let update = null; // { version, notes, apply() }
  let progress = '';

  const newer = (a, b) => {
    const x = a.split('.').map(Number), y = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
  };

  function qr(text) {
    const code = window.qrcode(0, 'M');
    code.addData(text);
    code.make();
    return h('img', { class: 'qr', alt: 'QR-код кошелька', src: code.createDataURL(4, 8) });
  }

  function donate() {
    const wallets = ((window.MONO_CONFIG || {}).wallets || []).filter((w) => w && w.address);
    if (!wallets.length) return h('p', { class: 'muted' }, 'Криптокошелёк для донатов скоро появится.');
    return h('div', { class: 'wallets' }, wallets.map((w) => h('div', { class: 'wallet' },
      qr(w.address),
      h('div', {},
        h('b', {}, [w.label, w.network].filter(Boolean).join(' · ')),
        h('code', {}, w.address),
        h('button', { class: 'chip', onclick: (e) => copy(w.address).then((ok) => { if (ok) e.target.textContent = 'Скопировано'; }) }, 'Копировать адрес'),
      ),
    )));
  }

  function installBlock() {
    if (desktop) return null;
    const parts = [];
    const standalone = matchMedia('(display-mode: standalone)').matches;
    if (installPrompt) {
      parts.push(h('button', { class: 'chip', onclick: async () => { installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; render(); } }, 'Установить как приложение'));
    }
    if (repo()) {
      // Ведёт на страницу релизов, а не на сам файл: человек сам выбирает, что скачать.
      parts.push(h('a', { class: 'small muted', href: 'https://github.com/' + repo() + '/releases/latest', target: '_blank', rel: 'noopener' }, 'Программа для ПК — страница релизов ↗'));
    }
    if (!parts.length && !standalone) parts.push(h('span', { class: 'muted' }, 'Установка: меню браузера → «Установить приложение».'));
    return parts.length ? h('div', { class: 'row' }, parts) : null;
  }

  function updateBlock() {
    if (!update) return null;
    return h('div', { class: 'update' },
      h('b', {}, 'Доступна версия ' + update.version),
      update.notes && update.notes.length ? h('ul', {}, update.notes.slice(0, 6).map((n) => h('li', {}, n))) : null,
      progress ? h('p', { class: 'muted' }, progress)
        : h('button', { class: 'primary', onclick: () => update.apply() }, update.label || 'Обновить до версии ' + update.version),
    );
  }

  function render() {
    const body = $('welcomeBody');
    body.textContent = '';
    body.append(...[
      h('div', { class: 'hero' },
        document.querySelector('header .logo').cloneNode(true),
        h('h2', {}, 'Пишите код, а рутину отдайте ИИ'),
        h('p', {}, 'Редактор с живым предпросмотром, проверкой ошибок и ИИ, который вносит точные правки. Бесплатно, без регистрации, работает даже без интернета.'),
      ),
      updateBlock(),
      h('ul', { class: 'perks' },
        h('li', {}, h('b', {}, 'Код и результат рядом'), 'Видно каждое изменение сразу'),
        h('li', {}, h('b', {}, 'ИИ на ваших ключах'), 'Groq, Gemini, OpenRouter и другие бесплатно'),
        h('li', {}, h('b', {}, '20 языков'), 'От HTML и CSS до Python и Rust'),
        h('li', {}, h('b', {}, 'Программа для ПК'), 'Windows, Linux и веб-приложение'),
      ),
      h('p', { class: 'small muted' }, 'MonoPen бесплатный. Если он вам помогает, поддержите развитие донатом:'),
      donate(),
      installBlock(),
      h('div', { class: 'row small muted' }, 'Версия ' + self.MONO_VERSION, h('span', { class: 'grow' }), UI.developer()),
    ].filter(Boolean));
  }

  function open() {
    render();
    if (!$('welcome').open) $('welcome').showModal();
  }

  function found(info) {
    update = info;
    $('btnUpdate').hidden = false;
    $('btnUpdate').textContent = 'Обновить до ' + info.version;
    open();
  }

  /* ---- обновления сайта и PWA ---- */
  async function latest() {
    const res = await fetch('js/version.js?fresh=' + Date.now(), { cache: 'no-store' });
    const text = await res.text();
    const version = (text.match(/MONO_VERSION\s*=\s*'([\d.]+)'/) || [])[1];
    const list = (text.match(/MONO_NOTES\s*=\s*\[([\s\S]*?)\]/) || [])[1] || '';
    return { version, notes: (list.match(/'((?:\\.|[^'\\])*)'/g) || []).map((s) => s.slice(1, -1).replace(/\\(.)/g, '$1')) };
  }

  async function offerWebUpdate() {
    let info;
    try { info = await latest(); } catch (e) { return; }
    if (!info.version || !newer(info.version, self.MONO_VERSION)) return;
    found(Object.assign(info, { apply: applyWeb }));
  }

  // Скачивает новую версию, дожидается установки и включает её.
  async function applyWeb() {
    progress = 'Обновляю…';
    render();
    if (!registration) { location.reload(); return; }
    try { await registration.update(); } catch (e) { progress = 'Нет связи, попробуйте позже'; render(); return; }
    const worker = registration.installing || registration.waiting;
    if (!worker) { location.reload(); return; }
    const step = () => {
      if (worker.state === 'installed') worker.postMessage('skip-waiting');
      else if (worker.state === 'redundant') { progress = 'Не удалось скачать обновление, попробуйте позже'; render(); }
    };
    worker.addEventListener('statechange', step);
    step();
  }

  async function web() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if ($('welcome').open) render(); });
    const controlled = Boolean(navigator.serviceWorker.controller);
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!controlled || reloaded) return;
      reloaded = true;
      location.reload();
    });
    try { registration = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }); }
    catch (e) { return; }
    if (!registration) return;
    const check = () => { registration.update().catch(() => {}); offerWebUpdate(); };
    check();
    window.addEventListener('online', check);
    setInterval(check, 30 * 60 * 1000);
  }

  /* ---- обновления программы для ПК ---- */
  function native() {
    desktop.onUpdate((e) => {
      if (e.type === 'available') {
        found({
          version: e.version, notes: e.notes,
          label: e.manual ? 'Скачать версию ' + e.version : undefined,
          apply: () => { progress = e.manual ? '' : 'Скачиваю обновление…'; desktop.install(); render(); },
        });
      } else if (e.type === 'progress') { progress = 'Скачано ' + e.percent + '%'; render(); }
      else if (e.type === 'ready') { progress = 'Перезапускаю…'; render(); }
      else if (e.type === 'error' && progress) { progress = 'Не удалось обновить: ' + e.message; render(); }
    });
    desktop.check();
    window.addEventListener('online', () => desktop.check());
  }

  window.Welcome = {
    open,
    start(afterClose) {
      $('btnUpdate').addEventListener('click', open);
      $('welcomeClose').addEventListener('click', () => $('welcome').close());
      if (afterClose) $('welcome').addEventListener('close', afterClose, { once: true });
      open();
      if (desktop) native(); else web();
      local.set('lastVersion', self.MONO_VERSION);
    },
    check: () => (desktop ? desktop.check() : (registration && registration.update().catch(() => {}), offerWebUpdate())),
    newer,
  };
})();
