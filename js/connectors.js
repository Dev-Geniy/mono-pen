/* Коннекторы: GitHub (репозиторий и Gist), Telegram, вебхук. Токены лежат только в этом браузере. */
(function () {
  'use strict';
  const { local } = window.UI;
  const config = () => Object.assign({ github: {}, telegram: {}, webhook: {} }, local.get('connectors', {}));
  const set = (name, patch) => { const c = config(); c[name] = Object.assign({}, c[name], patch); local.set('connectors', c); };

  const toBase64 = (text) => {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  const fromBase64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

  async function github(path, options = {}) {
    const { token } = config().github;
    if (!token) throw new Error('Добавьте токен GitHub: Настройки → Коннекторы');
    const res = await fetch('https://api.github.com' + path, Object.assign({}, options, {
      cache: 'no-store',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      signal: AbortSignal.timeout(30000),
    }));
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const text = res.status === 401 ? 'Токен GitHub не принят' : res.status === 403 ? 'У токена нет нужных прав' :
        res.status === 404 ? 'Не найдено: проверьте репозиторий, ветку и права токена' : data.message || 'Ошибка ' + res.status;
      throw Object.assign(new Error(text), { status: res.status });
    }
    return data;
  }

  // "owner/repo" и путь к файлу превращаются в безопасный адрес API.
  function fileUrl(repo, path) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Репозиторий вида имя/проект');
    const parts = path.split('/').filter(Boolean);
    if (!parts.length || parts.some((p) => p === '.' || p === '..')) throw new Error('Неверный путь файла');
    return '/repos/' + repo + '/contents/' + parts.map(encodeURIComponent).join('/');
  }

  async function sha(url, branch) {
    try { return (await github(url + (branch ? '?ref=' + encodeURIComponent(branch) : ''))).sha; }
    catch (e) { if (e.status === 404) return undefined; throw e; }
  }

  async function upload({ repo, path, branch, message, code, base64 }) {
    const url = fileUrl(repo, path);
    const body = { message: message || 'Обновление из MonoPen', content: base64 || toBase64(code) };
    if (branch) body.branch = branch;
    body.sha = await sha(url, branch);
    const data = await github(url, { method: 'PUT', body: JSON.stringify(body) });
    return data.content.html_url;
  }

  /* Публикация сайта: репозиторий (создаётся при необходимости), файлы и GitHub Pages из ветки main. */
  async function publishPages({ name, files, message, onStep = () => {} }) {
    if (!/^[\w.-]{1,100}$/.test(name)) throw new Error('Имя репозитория: латиница, цифры, точка, дефис');
    onStep('Проверяю токен');
    const owner = (await github('/user')).login;
    const repo = owner + '/' + name;
    let branch = 'main';
    try { branch = (await github('/repos/' + repo)).default_branch || 'main'; }
    catch (e) {
      if (e.status !== 404) throw e;
      onStep('Создаю репозиторий ' + repo);
      await github('/user/repos', { method: 'POST', body: JSON.stringify({ name, auto_init: true, description: 'Сайт, сделанный в MonoPen' }) });
    }
    for (const f of files) {
      onStep('Загружаю ' + f.path);
      await upload({ repo, path: f.path, branch, message, code: f.code, base64: f.base64 });
    }
    onStep('Включаю GitHub Pages');
    try {
      await github('/repos/' + repo + '/pages', { method: 'POST', body: JSON.stringify({ source: { branch, path: '/' } }) });
    } catch (e) { if (e.status !== 409 && e.status !== 422) throw e; } // уже включено
    let url = 'https://' + owner.toLowerCase() + '.github.io/' + name + '/';
    try { url = (await github('/repos/' + repo + '/pages')).html_url || url; } catch (e) { /* адрес по умолчанию */ }
    return { url, repo };
  }

  async function exists({ repo, path, branch }) { return Boolean(await sha(fileUrl(repo, path), branch)); }

  async function download({ repo, path, branch }) {
    const data = await github(fileUrl(repo, path) + (branch ? '?ref=' + encodeURIComponent(branch) : ''));
    if (!data.content) throw new Error('Это не файл или он больше 1 МБ');
    return fromBase64(data.content);
  }

  async function gist({ name, code, isPublic }) {
    const data = await github('/gists', { method: 'POST', body: JSON.stringify({ description: name, public: isPublic, files: { 'index.html': { content: code } } }) });
    return data.html_url;
  }

  async function telegram({ name, code }) {
    const { token, chat } = config().telegram;
    if (!token || !chat) throw new Error('Заполните токен бота и chat id: Настройки → Коннекторы');
    if (!/^\d+:[\w-]+$/.test(token)) throw new Error('Токен бота имеет вид 123456:ABC…');
    const form = new FormData();
    form.append('chat_id', chat);
    form.append('document', new Blob([code], { type: 'text/html' }), name + '.html');
    const res = await fetch('https://api.telegram.org/bot' + token + '/sendDocument', { method: 'POST', body: form });
    const data = await res.json();
    if (!data.ok) throw new Error('Telegram: ' + data.description);
  }

  async function webhook({ name, code }) {
    const { url } = config().webhook;
    if (!/^https:\/\//.test(url || '')) throw new Error('Укажите https-адрес вебхука: Настройки → Коннекторы');
    const init = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ name, code, at: new Date().toISOString() }) };
    try {
      const res = await fetch(url, init);
      if (!res.ok) throw Object.assign(new Error('Вебхук ответил ' + res.status), { answered: true });
      return 'Отправлено на вебхук';
    } catch (e) {
      if (e.answered) throw e;
      await fetch(url, Object.assign({ mode: 'no-cors' }, init)); // сервер без CORS: ответ прочитать нельзя
      return 'Отправлено, но подтверждение от вебхука недоступно';
    }
  }

  window.Connectors = { config, set, upload, publishPages, exists, download, gist, telegram, webhook, toBase64, fromBase64 };
})();
