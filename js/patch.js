/* Движок поиска и замены блоков. Без зависимостей, работает в браузере и в Node. */
(function (root) {
  'use strict';

  const MARKER = /^[ \t]*@@[ \t]*(FIND|REPLACE|END|FULL|ASK)[ \t]*:?[ \t]*$/i;
  const eol = (s) => String(s == null ? '' : s).replace(/\r\n?/g, '\n');

  // Убирает ``` если модель обернула в них содержимое блока.
  function unfence(lines) {
    if (lines.length >= 2 && /^\s*```[\w-]*\s*$/.test(lines[0]) && /^\s*```\s*$/.test(lines[lines.length - 1])) {
      return lines.slice(1, -1);
    }
    return lines;
  }

  function looksLikePatch(text) {
    const t = eol(text);
    return (/^[ \t]*@@[ \t]*FIND[ \t]*:?[ \t]*$/im.test(t) && /^[ \t]*@@[ \t]*REPLACE[ \t]*:?[ \t]*$/im.test(t)) ||
      /^\s*(```[\w-]*\s*\n)?\s*@@[ \t]*FULL[ \t]*\n/i.test(t);
  }

  function parseReply(text) {
    const out = { done: false, blocks: [], full: null, ask: null, errors: [] };
    const lines = eol(text).split('\n');
    let state = null, find = [], buf = [];

    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(MARKER);
      const mark = m && m[1].toUpperCase();
      if (state === null) {
        if (mark === 'FIND' || mark === 'FULL') { state = mark; buf = []; }
        else if (mark === 'ASK') { out.ask = lines.slice(i + 1).join('\n').trim(); break; }
        continue;
      }
      if (!mark) { buf.push(lines[i]); continue; }
      if (state === 'FIND' && mark === 'REPLACE') { find = unfence(buf); buf = []; state = 'REPLACE'; }
      else if (state === 'REPLACE' && mark === 'END') {
        const f = find.join('\n');
        if (!f.trim()) out.errors.push('Пустой блок @@FIND');
        else out.blocks.push({ find: f, replace: unfence(buf).join('\n') });
        state = null;
      } else if (state === 'FULL' && mark === 'END') { out.full = unfence(buf).join('\n'); state = null; }
      else { out.errors.push('Нарушен порядок маркеров около строки ' + (i + 1)); state = null; break; }
    }
    if (state !== null) out.errors.push('Блок не закрыт маркером @@END (ответ мог обрезаться)');

    if (!out.blocks.length && out.full === null && !out.ask && !out.errors.length) {
      const word = eol(text).replace(/[`*_"'«».!\s]/g, '').toUpperCase();
      if (word === 'ГОТОВО' || word === 'DONE') out.done = true;
      else out.errors.push('Ответ не в формате: нет ни блоков, ни слова ГОТОВО');
    }
    return out;
  }

  // Приведение к нижнему регистру без изменения длины строки.
  const lower = (s) => {
    const l = s.toLowerCase();
    if (l.length === s.length) return l;
    return Array.from(s, (c) => (c.toLowerCase().length === c.length ? c.toLowerCase() : c)).join('');
  };

  const squash = (s) => s.trim().replace(/\s+/g, ' ');

  function splitLines(source) {
    const res = [];
    let pos = 0;
    for (const text of source.split('\n')) {
      res.push({ text, start: pos, end: pos + text.length });
      pos += text.length + 1;
    }
    return res;
  }

  /* Поиск блока любой длины.
     exact: посимвольно. loose: построчно, без учёта отступов, пустых строк и двойных пробелов. */
  function findAll(source, needle, opts) {
    const o = Object.assign({ ignoreCase: false, loose: true }, opts);
    const src = eol(source), ndl = eol(needle);
    const res = { mode: 'exact', matches: [] };
    if (!ndl) return res;

    const hay = o.ignoreCase ? lower(src) : src;
    const key = o.ignoreCase ? lower(ndl) : ndl;
    for (let i = hay.indexOf(key); i !== -1; i = hay.indexOf(key, i + key.length)) {
      res.matches.push({ start: i, end: i + key.length });
    }
    if (res.matches.length || !o.loose) return res;

    const norm = (s) => (o.ignoreCase ? lower(squash(s)) : squash(s));
    const want = ndl.split('\n').map(norm).filter(Boolean);
    if (!want.length) return res;
    const have = splitLines(src).map((l) => ({ ...l, key: norm(l.text) })).filter((l) => l.key);
    for (let i = 0; i + want.length <= have.length; i++) {
      let ok = true;
      for (let j = 0; j < want.length; j++) if (have[i + j].key !== want[j]) { ok = false; break; }
      if (ok) {
        res.matches.push({ start: have[i].start, end: have[i + want.length - 1].end });
        i += want.length - 1;
      }
    }
    if (res.matches.length) res.mode = 'loose';
    return res;
  }

  const indentOf = (block) => {
    const line = block.split('\n').find((l) => l.trim());
    return line ? line.match(/^[ \t]*/)[0] : '';
  };

  // Подгоняет отступы замены под отступы файла (для неточных совпадений).
  function reindent(replace, from, to) {
    if (from === to) return replace;
    return replace.split('\n').map((l) => {
      if (!l.trim()) return l;
      if (l.startsWith(from)) return to + l.slice(from.length);
      return to + l.replace(/^[ \t]*/, '');
    }).join('\n');
  }

  function bigrams(s) {
    const m = new Map();
    for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); }
    return m;
  }
  function dice(a, b) {
    if (a === b) return 1;
    if (a.length < 2 || b.length < 2) return 0;
    const A = bigrams(a), B = bigrams(b);
    let hit = 0;
    for (const [g, n] of A) hit += Math.min(n, B.get(g) || 0);
    return (2 * hit) / (a.length - 1 + b.length - 1);
  }

  // Самое похожее место файла: подсказка пользователю и модели.
  function closest(source, needle) {
    const lines = eol(source).split('\n');
    const size = Math.max(1, eol(needle).split('\n').filter((l) => l.trim()).length);
    const key = squash(eol(needle)).slice(0, 600);
    let best = { score: 0, line: 0, text: '' };
    if (lines.length > 4000) return best;
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].trim()) continue;
      const text = lines.slice(i, i + size).join('\n');
      const score = dice(squash(text).slice(0, 600), key);
      if (score > best.score) best = { score, line: i + 1, text };
    }
    return best;
  }

  /* Применяет блоки по порядку. Всё или ничего: при любой ошибке файл не меняется. */
  function applyBlocks(source, blocks) {
    const original = eol(source);
    let cur = original;
    const errors = [], notes = [];
    let loose = 0, applied = 0;

    blocks.forEach((b, index) => {
      const n = index + 1;
      const find = eol(b.find);
      let replace = eol(b.replace);
      const found = findAll(cur, find);

      if (found.matches.length === 0) {
        if (replace.trim().length > 25 && findAll(cur, replace).matches.length === 1) {
          notes.push('Блок ' + n + ' уже применён, пропущен');
          return;
        }
        const near = closest(cur, find);
        errors.push({ index: n, type: 'notfound', near, message: 'Блок ' + n + ': текст из FIND не найден' +
          (near.score > 0.5 ? ' (похожее место — строка ' + near.line + ')' : '') });
        return;
      }
      if (found.matches.length > 1) {
        errors.push({ index: n, type: 'ambiguous', count: found.matches.length,
          message: 'Блок ' + n + ': FIND встречается ' + found.matches.length + ' раза, нужен более длинный фрагмент' });
        return;
      }

      let { start, end } = found.matches[0];
      if (found.mode === 'loose') {
        loose++;
        replace = reindent(replace, indentOf(find), indentOf(cur.slice(start, end)));
      }
      // Удаление целых строк не должно оставлять пустую строку.
      if (replace === '') {
        const lineStart = cur.lastIndexOf('\n', start - 1) + 1;
        if (!cur.slice(lineStart, start).trim() && (end === cur.length || cur[end] === '\n')) {
          start = lineStart;
          if (cur[end] === '\n') end++;
        }
      }
      cur = cur.slice(0, start) + replace + cur.slice(end);
      applied++;
    });

    const ok = errors.length === 0;
    return { ok, result: ok ? cur : original, errors, notes, loose, applied: ok ? applied : 0 };
  }

  const api = { eol, looksLikePatch, parseReply, findAll, applyBlocks, closest, reindent };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Patch = api;
})(typeof self !== 'undefined' ? self : this);
