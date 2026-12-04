/* Несколько файлов в проекте: главный файл + стили, скрипты и картинки. Сборка в одну страницу для предпросмотра. */
(function (root) {
  'use strict';
  const L = typeof module !== 'undefined' && module.exports ? require('./languages.js') : root.Languages;
  const IMAGE = /\.(png|jpe?g|gif|webp|ico|bmp|avif)$/i;

  const mainName = (p) => p.main || 'index.' + L.ext(p.lang || 'html');
  const isAsset = (f) => f.data !== undefined;
  const langOf = (name) => L.fromFile(name) || 'text';

  // Все файлы проекта по порядку: главный первым.
  const list = (p) => [{ id: 'main', name: mainName(p), code: p.code }].concat(p.files || []);

  function find(p, ref) {
    const name = String(ref).trim().replace(/^\.\//, '').split(/[?#]/)[0].toLowerCase();
    return (p.files || []).find((f) => f.name.toLowerCase() === name);
  }

  /* Главный HTML со встроенными стилями, скриптами и картинками проекта. */
  function bundle(p, mainCode) {
    let out = mainCode === undefined ? p.code : mainCode;
    if (!(p.files || []).length) return out;
    out = out.replace(/<link\b[^>]*>/gi, (m) => {
      const href = (m.match(/\bhref\s*=\s*["']([^"']+)["']/i) || [])[1];
      const f = href && /stylesheet/i.test(m) && find(p, href);
      return f && !isAsset(f) ? '<style data-file="' + f.name + '">' + f.code.replace(/<\/style/gi, '<\\/style') + '</style>' : m;
    });
    out = out.replace(/<script\b([^>]*?)\s+src\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (m, a, src, b) => {
      const f = find(p, src);
      return f && !isAsset(f) ? '<script' + a + b + ' data-file="' + f.name + '">' + f.code.replace(/<\/script/gi, '<\\/script') + '</script>' : m;
    });
    out = out.replace(/(\b(?:src|href|poster)\s*=\s*["'])([^"']+)(["'])/gi, (m, a, ref, b) => {
      const f = find(p, ref);
      return f && isAsset(f) ? a + f.data + b : m;
    });
    out = out.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (m, q, ref) => {
      const f = find(p, ref);
      return f && isAsset(f) ? 'url(' + q + f.data + q + ')' : m;
    });
    return out;
  }

  // Подключить новый файл к главному HTML: стиль в <head>, скрипт перед </body>.
  function link(html, name) {
    if (new RegExp('["\'](\\./)?' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '["\']', 'i').test(html)) return html;
    if (/\.css$/i.test(name)) {
      const m = html.match(/\n([ \t]*)<\/head>/i);
      return m ? html.replace(/\n([ \t]*)<\/head>/i, '\n' + m[1] + '  <link rel="stylesheet" href="' + name + '">\n' + m[1] + '</head>') : html;
    }
    if (/\.m?js$/i.test(name)) {
      const m = html.match(/\n([ \t]*)<\/body>/i);
      return m ? html.replace(/\n([ \t]*)<\/body>/i, '\n' + m[1] + '  <script src="' + name + '"></script>\n' + m[1] + '</body>') : html;
    }
    return html;
  }

  const validName = (name) => /^[\w\-. а-яёіїєґ]+\.[a-z0-9]+$/i.test(name) && !/^\.|\.\./.test(name);

  function dataToBytes(data) {
    const b64 = String(data).split(',')[1] || '';
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  const api = { IMAGE, mainName, isAsset, langOf, list, find, bundle, link, validName, dataToBytes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Files = api;
})(typeof self !== 'undefined' ? self : this);
