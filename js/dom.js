/* Маленькие помощники интерфейса. Текст всегда вставляется как текст, не как HTML. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);

  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === undefined || value === null || value === false) continue;
      if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
      else if (key === 'class') el.className = value;
      else if (key === 'value' || key === 'checked') el[key] = value;
      else el.setAttribute(key, value === true ? '' : value);
    }
    for (const child of children.flat()) {
      if (child === undefined || child === null || child === false) continue;
      el.append(child.nodeType ? child : document.createTextNode(String(child)));
    }
    return el;
  }

  const local = {
    get(key, fallback) {
      try { const v = localStorage.getItem('mono.' + key); return v === null ? fallback : JSON.parse(v); }
      catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem('mono.' + key, JSON.stringify(value)); return true; }
      catch (e) { return false; }
    },
    remove(key) { try { localStorage.removeItem('mono.' + key); } catch (e) { /* хранилище недоступно */ } },
  };

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (e) { await ask('Скопируйте вручную', text); return false; }
  }

  // Репозиторий и адрес сайта (для обновлений, скачивания и ссылок).
  function repo() {
    const cfg = window.MONO_CONFIG || {};
    if (cfg.repo) return cfg.repo;
    const m = location.hostname.match(/^([\w-]+)\.github\.io$/i);
    if (!m) return '';
    return m[1] + '/' + (location.pathname.split('/')[1] || location.hostname);
  }
  function siteUrl() {
    if (location.protocol === 'https:' || location.protocol === 'http:') return location.origin + location.pathname;
    const [owner, name] = repo().split('/');
    return name ? 'https://' + owner.toLowerCase() + '.github.io/' + name + '/' : '';
  }

  // Свои окна вместо prompt/confirm: prompt не работает в программе для ПК.
  function dialog(message, value, okLabel) {
    const dlg = $('askDlg');
    const input = $('askInput');
    $('askTitle').textContent = message;
    $('askOk').textContent = okLabel;
    input.hidden = value === null;
    input.value = value || '';
    dlg.returnValue = '';
    dlg.showModal();
    if (value !== null) input.select();
    return new Promise((resolve) => dlg.addEventListener('close', () => {
      resolve(dlg.returnValue === 'ok' ? (value === null ? true : input.value.trim()) : null);
    }, { once: true }));
  }
  const ask = (message, value = '') => dialog(message, value, 'Готово');
  const confirmBox = (message, okLabel = 'Да') => dialog(message, null, okLabel);

  // Подпись разработчика с логотипом: в приветствии, меню и «О программе».
  const DEVELOPER = { name: 'Chernov Agency', url: 'https://chernov.men/' };
  const developer = (prefix = 'Разработчик') => h('a', { class: 'dev', href: DEVELOPER.url, target: '_blank', rel: 'noopener', title: 'Сайт разработчика: chernov.men' },
    h('span', { class: 'dev-label' }, prefix),
    h('img', { src: new URL('icons/chernov.png', document.baseURI).href, alt: '', width: 20, height: 20 }),
    h('b', {}, DEVELOPER.name));

  window.UI = { $, h, local, copy, repo, siteUrl, ask, confirm: confirmBox, developer, DEVELOPER };
})();
