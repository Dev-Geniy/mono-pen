/* Проверка кода самим сайтом, без ИИ.
   HTML: свой разбор тегов. JS: парсер acorn. CSS: парсер css-tree. */
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  let acorn = root && root.acorn;
  let csstree = root && root.csstree;
  if (isNode) {
    const fs = require('fs'), path = require('path');
    acorn = require('../vendor/acorn.js');
    csstree = new Function(fs.readFileSync(path.join(__dirname, '../vendor/csstree.js'), 'utf8') + ';return csstree')();
  }

  const PAIRED = new Set(('html head body div span a button section article header footer main nav aside ul ol ' +
    'table form select textarea label h1 h2 h3 h4 h5 h6 svg canvas video audio iframe template dialog details summary ' +
    'script style title strong em code pre figure fieldset blockquote').split(' '));
  const RAW = new Set(['script', 'style', 'textarea', 'title']);

  const JS_RU = [
    [/^Unexpected token/, 'неожиданный символ'], [/^Unterminated string constant/, 'не закрыта строка (кавычка)'],
    [/^Unterminated template/, 'не закрыта шаблонная строка (`)'], [/^Unterminated comment/, 'не закрыт комментарий /*'],
    [/^Unterminated regular expression/, 'не закрыто регулярное выражение'],
    [/^Identifier '(.+)' has already been declared/, "переменная '$1' объявлена дважды"],
    [/^Missing initializer in const declaration/, 'у const нет значения'], [/^'return' outside of function/, 'return вне функции'],
    [/^Unexpected character '(.+)'/, "недопустимый символ '$1'"], [/^Assigning to rvalue/, 'присваивание туда, куда нельзя'],
    [/^Unexpected keyword '(.+)'/, "неожиданное слово '$1'"], [/^Unexpected reserved word|^The keyword '(.+)' is reserved/, 'зарезервированное слово'],
    [/^Cannot use 'await' outside|^Cannot use keyword 'await'/, 'await вне async-функции'],
    [/^'import' and 'export' may appear only with/, 'import/export только в <script type="module">'],
  ];
  const jsMessage = (text) => {
    const clean = String(text).replace(/\s*\(\d+:\d+\)$/, '');
    for (const [re, ru] of JS_RU) { const m = clean.match(re); if (m) return ru.replace('$1', m[1] || ''); }
    return clean;
  };

  function locator(src) {
    const starts = [0];
    for (let i = 0; i < src.length; i++) if (src[i] === '\n') starts.push(i + 1);
    return (offset) => {
      let lo = 0, hi = starts.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= offset) lo = mid; else hi = mid - 1; }
      return { line: lo + 1, col: offset - starts[lo] + 1 };
    };
  }

  /* Разбор HTML на теги. */
  function tokenize(src, add) {
    const tokens = [];
    let i = 0;
    const n = src.length;
    while ((i = src.indexOf('<', i)) !== -1) {
      if (src.startsWith('<!--', i)) {
        const end = src.indexOf('-->', i + 4);
        if (end < 0) { add('error', 'HTML: не закрыт комментарий <!--', i); break; }
        i = end + 3; continue;
      }
      if (src[i + 1] === '!' || src[i + 1] === '?') { const e = src.indexOf('>', i); i = e < 0 ? n : e + 1; continue; }
      const closing = src[i + 1] === '/';
      const m = /^[a-zA-Z][\w:-]*/.exec(src.substr(i + (closing ? 2 : 1), 80));
      if (!m) { i++; continue; }
      const name = m[0].toLowerCase();
      const start = i;
      let p = i + (closing ? 2 : 1) + m[0].length;
      const attrs = [];
      let selfClose = false, ended = false, broken = false;
      while (p < n) {
        while (/\s/.test(src[p] || '')) p++;
        const c = src[p];
        if (c === '>') { p++; ended = true; break; }
        if (c === '/') { if (src[p + 1] === '>') { selfClose = true; p += 2; ended = true; break; } p++; continue; }
        if (c === '<' || c === undefined) break;
        let q = p;
        while (q < n && !/[\s=<>\/]/.test(src[q])) q++;
        if (q === p) q++;
        const attr = { name: src.slice(p, q).toLowerCase(), value: '', start: p, valueStart: p };
        p = q;
        while (/\s/.test(src[p] || '')) p++;
        if (src[p] === '=') {
          p++;
          while (/\s/.test(src[p] || '')) p++;
          const quote = src[p];
          if (quote === '"' || quote === "'") {
            const end = src.indexOf(quote, p + 1);
            if (end < 0) { add('error', 'HTML: не закрыта кавычка в атрибуте ' + attr.name, p); p = n; ended = broken = true; break; }
            attr.value = src.slice(p + 1, end);
            attr.valueStart = p + 1;
            if (/\n[\s\S]*<\/?[a-z]/i.test(attr.value) && !/^(srcdoc|data-|on)/.test(attr.name)) {
              add('error', 'HTML: похоже, не закрыта кавычка в атрибуте ' + attr.name, p);
            }
            p = end + 1;
          } else {
            let e = p;
            while (e < n && !/[\s>]/.test(src[e])) e++;
            attr.value = src.slice(p, e);
            attr.valueStart = p;
            p = e;
          }
        }
        attrs.push(attr);
      }
      if (!ended) broken = true;
      if (!ended) add('error', 'HTML: тег <' + (closing ? '/' : '') + name + '> не закрыт символом >', start);
      if (closing) { tokens.push({ type: 'close', name, start }); i = p; continue; }
      const token = { type: 'open', name, attrs, start, selfClose, broken };
      tokens.push(token);
      i = p;
      if (RAW.has(name) && !selfClose) {
        const re = new RegExp('</' + name + '(?=[\\s>/])', 'ig');
        re.lastIndex = p;
        const end = re.exec(src);
        token.bodyStart = p;
        token.body = src.slice(p, end ? end.index : n);
        i = end ? end.index : n;
      }
    }
    return tokens;
  }

  const entities = (s) => s.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

  function checkJs(code, offset, opts, at, add) {
    try {
      acorn.parse(code, Object.assign({ ecmaVersion: 'latest', sourceType: 'script', locations: true, allowHashBang: true }, opts));
    } catch (e) {
      if (!e.loc) { add('error', 'JS: ' + e.message, offset); return; }
      const base = at(offset);
      add('error', 'JS: ' + jsMessage(e.message), null,
        base.line + e.loc.line - 1, e.loc.line === 1 ? base.col + e.loc.column : e.loc.column + 1);
    }
  }

  function cssBalance(css) {
    const blank = (s) => s.replace(/[^\n]/g, ' ');
    const clean = css.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, blank);
    if (/\/\*/.test(clean)) return { text: 'не закрыт комментарий /*', at: clean.indexOf('/*') };
    const open = [];
    for (let i = 0; i < clean.length; i++) {
      if (clean[i] === '{') open.push(i);
      else if (clean[i] === '}') { if (!open.length) return { text: 'лишняя }', at: i }; open.pop(); }
    }
    return open.length ? { text: 'не закрыта {', at: open[open.length - 1] } : null;
  }

  function checkCss(code, offset, context, at, add) {
    const base = at(offset);
    const place = (line, col) => [base.line + line - 1, line === 1 ? base.col + col - 1 : col];
    if (context === 'stylesheet') {
      const bad = cssBalance(code);
      if (bad) add('error', 'CSS: ' + bad.text, offset + bad.at);
    }
    if (!csstree) return;
    let ast;
    try {
      ast = csstree.parse(code, { context, positions: true,
        onParseError: (e) => add('error', 'CSS: ' + e.message.replace(/ is expected$/, ' — ожидается здесь'), null, ...place(e.line || 1, e.column || 1)) });
    } catch (e) { add('error', 'CSS: ' + e.message, offset); return; }
    csstree.walk(ast, { visit: 'Declaration', enter(node) {
      const prop = node.property;
      if (prop.startsWith('-') || prop.startsWith('*') || this.atrule) return;
      if (csstree.lexer.checkPropertyName(prop)) {
        add('warn', "CSS: неизвестное свойство '" + prop + "'", null, ...place(node.loc.start.line, node.loc.start.column));
      }
    } });
  }

  function run(html) {
    const src = String(html).replace(/\r\n?/g, '\n');
    const at = locator(src);
    const issues = [];
    const add = (level, message, offset, line, col) => {
      if (issues.length >= 200) return;
      const pos = line ? { line, col: col || 1 } : at(offset || 0);
      issues.push({ level, message, line: pos.line, col: pos.col });
    };

    const tokens = tokenize(src, add);
    const stack = [], ids = new Map(), refs = [];
    let hasHtml = false, hasTitle = false;

    for (const t of tokens) {
      if (t.type === 'close') {
        if (!PAIRED.has(t.name)) continue;
        let i = stack.length - 1;
        while (i >= 0 && stack[i].name !== t.name) i--;
        if (i < 0) add('error', 'HTML: лишний </' + t.name + '>', t.start);
        else {
          for (const left of stack.slice(i + 1)) add('error', 'HTML: не закрыт <' + left.name + '>', left.start);
          stack.length = i;
        }
        continue;
      }
      if (t.name === 'html') hasHtml = true;
      if (t.name === 'title') hasTitle = true;

      const seen = new Set();
      for (const a of t.attrs) {
        if (seen.has(a.name)) add('warn', 'HTML: атрибут ' + a.name + ' указан дважды в <' + t.name + '>', a.start);
        seen.add(a.name);
        if (a.name === 'id' && a.value) {
          if (ids.has(a.value)) add('warn', 'HTML: повторяется id="' + a.value + '"', a.start);
          ids.set(a.value, true);
        }
        if (/^on[a-z]+$/.test(a.name) && a.value.trim()) {
          checkJs(entities(a.value), a.valueStart, { allowReturnOutsideFunction: true }, at, add);
        }
        if (a.name === 'style' && a.value.trim() && !/\{\{|\$\{/.test(a.value)) {
          checkCss(entities(a.value), a.valueStart, 'declarationList', at, add);
        }
      }
      if (t.name === 'img' && !seen.has('alt')) add('warn', 'HTML: у <img> нет alt', t.start);

      if (t.name === 'script' && t.body !== undefined) {
        const type = ((t.attrs.find((a) => a.name === 'type') || {}).value || '').toLowerCase();
        const external = t.attrs.some((a) => a.name === 'src');
        if (!external && t.body.trim()) {
          if (/json|importmap|speculationrules/.test(type)) {
            try { JSON.parse(t.body); }
            catch (e) {
              const m = e.message.match(/position (\d+)/);
              add('error', 'JSON: ' + e.message.replace(/ in JSON at position.*$/, ''), t.bodyStart + (m ? +m[1] : 0));
            }
          } else if (!type || type === 'module' || /^(text|application)\/(java|ecma)script$/.test(type)) {
            checkJs(t.body, t.bodyStart, { sourceType: type === 'module' ? 'module' : 'script' }, at, add);
            const re = /getElementById\(\s*(['"])([^'"$]+)\1\s*\)/g;
            let m;
            while ((m = re.exec(t.body))) refs.push({ id: m[2], offset: t.bodyStart + m.index });
          }
        }
      }
      if (t.name === 'style' && t.body !== undefined) checkCss(t.body, t.bodyStart, 'stylesheet', at, add);

      if (t.body !== undefined) {
        if (!new RegExp('^</' + t.name, 'i').test(src.substr(t.bodyStart + t.body.length, t.name.length + 2))) {
          add('error', 'HTML: не закрыт <' + t.name + '>', t.start);
          continue;
        }
      }
      if (PAIRED.has(t.name) && !t.selfClose && !t.broken && !(t.body !== undefined && !RAW.has(t.name))) stack.push({ name: t.name, start: t.start });
    }
    for (const left of stack) {
      if (!['html', 'body', 'head'].includes(left.name)) add('error', 'HTML: не закрыт <' + left.name + '>', left.start);
    }
    for (const r of refs) {
      const created = new RegExp('(id\\s*=\\s*\\\\?["\'`]?|\\.id\\s*=\\s*["\'`]|["\']id["\']\\s*,\\s*["\'])' + r.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
      if (!ids.has(r.id) && !created.test(src)) add('warn', "JS: на странице нет элемента с id '" + r.id + "'", r.offset);
    }
    if (hasHtml) {
      if (!/^\s*(<!--[\s\S]*?-->\s*)*<!doctype/i.test(src)) add('warn', 'HTML: нет <!doctype html> в начале', 0);
      if (!hasTitle) add('warn', 'HTML: нет <title>', 0);
    }
    return issues.sort((a, b) => a.line - b.line || a.col - b.col);
  }

  /* Проверка файла на любом языке: HTML, SVG, CSS, JavaScript, JSON. Для остальных пусто. */
  function runFor(code, lang) {
    if (!lang || lang === 'html') return run(code);
    const src = String(code).replace(/\r\n?/g, '\n');
    const at = locator(src);
    const issues = [];
    const add = (level, message, offset, line, col) => {
      if (offset !== null && offset !== undefined) ({ line, col } = at(offset));
      issues.push({ level, message, line: line || 1, col: col || 1 });
    };
    if (lang === 'css') checkCss(src, 0, 'stylesheet', at, add);
    else if (lang === 'javascript') {
      const module = /^\s*(import|export)\s/m.test(src);
      checkJs(src, 0, { sourceType: module ? 'module' : 'script' }, at, add);
    } else if (lang === 'json') {
      try { JSON.parse(src); } catch (e) {
        const pos = e.message.match(/position (\d+)/);
        const lc = e.message.match(/line (\d+) column (\d+)/);
        if (lc) add('error', 'JSON: ' + e.message.replace(/ in JSON at .*$/, ''), null, +lc[1], +lc[2]);
        else add('error', 'JSON: ' + e.message.replace(/ in JSON at .*$/, ''), pos ? +pos[1] : 0);
      }
    } else if ((lang === 'svg' || lang === 'xml') && typeof DOMParser !== 'undefined') {
      const doc = new DOMParser().parseFromString(src, 'application/xml');
      const err = doc.querySelector('parsererror');
      if (err) {
        const text = err.textContent;
        const lc = text.match(/line (\d+) at column (\d+)/) || text.match(/(\d+):(\d+)/);
        add('error', 'XML: ' + (text.split('\n').find((l) => /error/i.test(l)) || 'документ не разобран').trim().slice(0, 200), null, lc ? +lc[1] : 1, lc ? +lc[2] : 1);
      }
    }
    return issues.sort((a, b) => a.line - b.line || a.col - b.col);
  }

  // Ошибки, которых не было до изменения.
  function introduced(before, after, lang) {
    const count = new Map();
    for (const i of runFor(before, lang)) if (i.level === 'error') count.set(i.message, (count.get(i.message) || 0) + 1);
    return runFor(after, lang).filter((i) => {
      if (i.level !== 'error') return false;
      const n = count.get(i.message) || 0;
      if (n) { count.set(i.message, n - 1); return false; }
      return true;
    });
  }

  const api = { run, runFor, introduced };
  if (isNode) module.exports = api;
  else root.Checks = api;
})(typeof self !== 'undefined' ? self : this);
