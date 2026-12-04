/* Строгие промты, подбор контекста под лимиты и конвейер: правка -> замена -> проверка. */
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const Patch = isNode ? require('./patch.js') : root.Patch;
  const Checks = isNode ? require('./checks.js') : root.Checks;

  // Инструкции на английском: так они дешевле по токенам и точнее выполняются.
  const FORMAT = `Block format (each marker alone on its line):
@@FIND
lines copied exactly from the file
@@REPLACE
new lines
@@END
Rules:
1. FIND is copied character for character, including indentation. Whole lines only.
2. FIND must occur exactly once in the file. Add neighbouring lines until unique, keep it short.
3. To insert, FIND an adjacent line and repeat it in REPLACE together with the new lines.
4. To delete, leave REPLACE empty.
5. One change = one block, top to bottom. Blocks must not overlap.
6. Never write "..." or "rest unchanged".`;

  const systemEdit = (lang = 'HTML') => `You are a patch generator for ONE ${lang} file. A program parses your reply, not a human.
Reply ONLY with patch blocks. No explanations, no markdown, no code fences.
${FORMAT}
Change only what the task requires.
If the file is empty, or the task is to build a new page from scratch, reply with the whole file instead:
@@FULL
... complete ${lang} file ...
@@END
If the task cannot be understood, reply:
@@ASK
one short question in the language of the task`;

  const systemVerify = (lang = 'HTML') => `You check an edited ${lang} file. A program parses your reply.
Check only: is the TASK done, and did the change break anything. Do not restyle, refactor or add features.
If everything is correct reply with exactly one word:
ГОТОВО
Otherwise reply ONLY with patch blocks that fix the CURRENT file.
${FORMAT}`;

  function estimateTokens(text) {
    let ascii = 0, other = 0;
    for (let i = 0; i < text.length; i++) text.charCodeAt(i) < 128 ? ascii++ : other++;
    return Math.ceil(ascii / 3.4 + other / 1.8);
  }

  // Русские слова задачи -> что искать в коде (для больших файлов).
  const HINTS = [
    [/кнопк/i, ['<button', 'btn']], [/шапк|хедер/i, ['<header', 'header']], [/подвал|футер/i, ['<footer', 'footer']],
    [/меню|навигац/i, ['<nav', 'menu']], [/форм/i, ['<form', '<input']], [/картин|изображ|фото/i, ['<img']],
    [/таблиц/i, ['<table']], [/заголов/i, ['<h1', '<h2']], [/цвет|стил|шрифт|отступ|дизайн|фон|тема/i, ['<style', ':root', 'color']],
    [/карточ/i, ['card']], [/модал|попап|окн/i, ['modal', 'dialog']], [/клик|нажат|скрипт|логик/i, ['<script', 'addEventListener', 'onclick']],
    [/ссылк/i, ['<a ']], [/спис/i, ['<ul', '<ol', '<li']],
  ];

  function keywords(task) {
    const set = new Set((task.match(/[A-Za-z_][\w-]{2,}/g) || []).map((s) => s.toLowerCase()));
    (task.match(/["'«]([^"'»]{3,60})["'»]/g) || []).forEach((q) => set.add(q.slice(1, -1).toLowerCase()));
    for (const [re, words] of HINTS) if (re.test(task)) words.forEach((w) => set.add(w.toLowerCase()));
    return [...set];
  }

  const render = (lines, ranges) => ranges
    .map(([a, b]) => '----- fragment: lines ' + (a + 1) + '-' + (b + 1) + ' -----\n' + lines.slice(a, b + 1).join('\n'))
    .join('\n');

  function mergeRanges(ranges) {
    const sorted = ranges.slice().sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const r of sorted) {
      const last = out[out.length - 1];
      if (last && r[0] <= last[1] + 1) last[1] = Math.max(last[1], r[1]);
      else out.push(r.slice());
    }
    return out;
  }

  /* Весь файл, если влезает в лимит. Иначе выделенное место или подходящие по словам фрагменты. */
  function buildContext(source, task, selection, budget) {
    if (estimateTokens(source) <= budget) return { partial: false, text: source };
    const lines = source.split('\n');
    const last = lines.length - 1;
    let ranges = [];
    const cost = (r) => estimateTokens(render(lines, mergeRanges(r)));

    if (selection) {
      const a = selection.startLine - 1, b = selection.endLine - 1;
      for (const pad of [30, 15, 5, 0]) {
        ranges = [[Math.max(0, a - pad), Math.min(last, b + pad)]];
        if (cost(ranges) <= budget) break;
      }
      if (cost(ranges) > budget) throw new Error('Выделенный участок слишком большой для лимита. Выделите меньше.');
    } else {
      const words = keywords(task);
      const SIZE = 24;
      const scored = [];
      for (let a = 0; a <= last; a += SIZE) {
        const b = Math.min(last, a + SIZE - 1);
        const chunk = lines.slice(a, b + 1).join('\n').toLowerCase();
        const score = words.reduce((n, w) => n + (chunk.includes(w) ? 1 : 0), 0);
        if (score) scored.push({ a, b, score });
      }
      scored.sort((x, y) => y.score - x.score || x.a - y.a);
      for (const s of scored) {
        const next = ranges.concat([[s.a, s.b]]);
        if (cost(next) <= budget) ranges = next;
      }
      if (!ranges.length) throw new Error('Файл большой для бесплатного лимита. Выделите участок, который нужно изменить.');
    }
    return { partial: true, text: render(lines, mergeRanges(ranges)) };
  }

  // Скиллы пользователя добавляются к задаче как правила проекта.
  const rulesText = (rules) => (rules && rules.length ? 'PROJECT RULES:\n- ' + rules.join('\n- ') + '\n\n' : '');

  function editMessages(task, ctx, selectionText, rules, lang) {
    let user = rulesText(rules) + 'TASK:\n' + task + '\n\n';
    if (selectionText) user += 'THE USER SELECTED THIS PART:\n' + selectionText + '\n\n';
    user += ctx.partial
      ? 'FILE FRAGMENTS (the file is larger; copy FIND only from these; @@FULL is forbidden; do not copy "-----" lines):\n'
      : 'FILE:\n';
    user += ctx.text || '(empty file)';
    return [{ role: 'system', content: systemEdit(lang) }, { role: 'user', content: user }];
  }

  // Участки, изменённые между двумя версиями (общее начало и конец отбрасываются).
  function changedContext(before, after, budget) {
    if (estimateTokens(after) <= budget) return { partial: false, text: after };
    const a = before.split('\n'), b = after.split('\n');
    const known = new Set(a);
    const ranges = [];
    b.forEach((l, i) => { if (!known.has(l)) ranges.push([Math.max(0, i - 8), Math.min(b.length - 1, i + 8)]); });
    let head = 0;
    while (head < a.length && head < b.length && a[head] === b[head]) head++;
    if (!ranges.length) ranges.push([Math.max(0, head - 10), Math.min(b.length - 1, head + 10)]);
    let text = render(b, mergeRanges(ranges));
    while (estimateTokens(text) > budget && ranges.length > 1) { ranges.pop(); text = render(b, mergeRanges(ranges)); }
    return { partial: true, text: text.slice(0, Math.floor(budget * 3.4)) };
  }

  function verifyMessages(task, before, after, blocks, issues, budget, lang) {
    let changes = blocks.map((b) => '- OLD:\n' + b.find + '\n- NEW:\n' + b.replace).join('\n');
    if (estimateTokens(changes) > budget / 3) changes = '(too long, see the file)';
    const ctx = changedContext(before, after, budget - estimateTokens(changes));
    const auto = issues.length ? issues.map((i) => 'line ' + i.line + ': ' + i.message).join('\n') : 'no errors';
    return [
      { role: 'system', content: systemVerify(lang) },
      { role: 'user', content: 'TASK:\n' + task + '\n\nAUTOMATIC CHECK:\n' + auto + '\n\nCHANGES:\n' + (changes || '(file created)') +
        '\n\n' + (ctx.partial ? 'CURRENT FILE (changed fragments only):\n' : 'CURRENT FILE:\n') + ctx.text },
    ];
  }

  const inputTokens = (messages) => messages.reduce((n, m) => n + estimateTokens(m.content) + 6, 0);
  // limit: сколько токенов провайдер принимает за запрос (вход + выход).
  const outputRoom = (messages, limit = 7700) => Math.max(700, Math.min(6000, limit - inputTokens(messages)));

  async function ask(call, messages, maxTokens, limit) {
    const res = await call(messages, maxTokens || outputRoom(messages, limit));
    if (res.finish === 'length') throw new Error('Ответ ИИ обрезан по лимиту. Сузьте задачу или выделите участок.');
    return res.text;
  }

  /* Превращает ответ в черновик. Ничего не меняет в редакторе. */
  function toDraft(source, parsed, partial) {
    if (parsed.full !== null) {
      if (partial) return { ok: false, problems: ['@@FULL запрещён: модель видела только часть файла'] };
      return { ok: true, draft: parsed.full, blocks: [], full: true, loose: 0 };
    }
    if (parsed.errors.length || !parsed.blocks.length) {
      return { ok: false, problems: parsed.errors.length ? parsed.errors : ['Нет блоков для замены'] };
    }
    const res = Patch.applyBlocks(source, parsed.blocks);
    if (!res.ok) return { ok: false, problems: res.errors.map((e) => e.message), details: res.errors };
    return { ok: true, draft: res.result, blocks: parsed.blocks, full: false, loose: res.loose };
  }

  /* Проверка готового черновика: до двух раундов исправлений. */
  async function verify({ task, before, draft, blocks, call, budget, onStep, maxRounds = 2, rules, lang = 'html', langName }) {
    let current = draft;
    for (let round = 1; round <= maxRounds; round++) {
      onStep('verify', 'Проверка ИИ' + (round > 1 ? ' (повтор)' : ''));
      const issues = Checks.introduced(before, current, lang);
      const text = await ask(call, verifyMessages(rulesText(rules) + task, before, current, blocks, issues, budget, langName), 2000);
      const parsed = Patch.parseReply(text);
      if (parsed.done) return { draft: current, verified: true, note: '' };
      const next = toDraft(current, parsed, true);
      if (!next.ok) return { draft: current, verified: false, note: next.problems.join('; ') };
      onStep('fix', 'ИИ прислал исправления: ' + parsed.blocks.length);
      current = next.draft;
      blocks = parsed.blocks;
    }
    return { draft: current, verified: false, note: 'ИИ не подтвердил результат за ' + maxRounds + ' раунда' };
  }

  /* Полный цикл по задаче пользователя. */
  async function runTask({ task, source, selection, call, budget = 4500, limit = 7700, rules = [], check = 'always', onStep = () => {}, lang = 'html', langName = 'HTML' }) {
    const ctx = buildContext(source, task, selection, budget);
    const messages = editMessages(task, ctx, selection && selection.text, rules, langName);
    onStep('generate', ctx.partial ? 'Генерация (по фрагментам файла)' : 'Генерация');
    let text = await ask(call, messages, 0, limit);
    let parsed = Patch.parseReply(text);
    if (parsed.ask) return { question: parsed.ask };
    let made = toDraft(source, parsed, ctx.partial);

    if (!made.ok) {
      onStep('retry', 'Замена не прошла, уточняю у ИИ');
      const hints = (made.details || []).filter((d) => d.near && d.near.score > 0.5)
        .map((d) => 'For block ' + d.index + ' the real text in the file is:\n' + d.near.text);
      text = await ask(call, messages.concat(
        { role: 'assistant', content: text.slice(0, 3000) },
        { role: 'user', content: 'The program could not apply your reply: ' + made.problems.join('; ') + '\n' + hints.join('\n') +
          '\nSend ALL blocks again, corrected. Only blocks.' }), 0, limit);
      parsed = Patch.parseReply(text);
      made = toDraft(source, parsed, ctx.partial);
      if (!made.ok) throw new Error(made.problems.join('; '));
    }
    onStep('apply', made.full ? 'Получен файл целиком' : 'Блоков заменено: ' + made.blocks.length);

    const issuesNow = Checks.introduced(source, made.draft, lang);
    let draft = made.draft, verified = null, note = '';
    const needCheck = check === 'always' || (check === 'smart' && (issuesNow.length > 0 || made.loose > 0 || made.full));
    if (needCheck) {
      try {
        ({ draft, verified, note } = await verify({ task, before: source, draft, blocks: made.blocks, call, budget, onStep, rules, lang, langName }));
      } catch (e) { verified = false; note = e.message; }
    }
    return finish(source, draft, verified, note, made.full, lang);
  }

  // Решает, можно ли заменить сразу или нужно показать различия.
  function finish(source, draft, verified, note, full, lang) {
    const issues = Checks.introduced(source, draft, lang);
    const reasons = [];
    if (verified === false) reasons.push(note || 'проверка не пройдена');
    if (issues.length) reasons.push('новые ошибки в коде: ' + issues.map((i) => i.message).join(', '));
    if (full && source.trim()) reasons.push('ИИ переписал файл целиком');
    return { draft, verified, issues, needsConfirm: reasons.length > 0, reason: reasons.join('; ') };
  }

  // Промт, чтобы пользоваться любым внешним ИИ и вставлять ответ через Ctrl+V.
  function externalPrompt(task, source, selection, rules, langName) {
    return systemEdit(langName) + '\nPut the whole reply into one code block so it can be copied.\n\n' +
      editMessages(task || '(опишите задачу здесь)', { partial: false, text: source }, selection && selection.text, rules, langName)[1].content;
  }

  /* Объяснение кода простыми словами: обычный текст, без блоков замены. */
  function explainMessages({ code, selection, langName = 'HTML', question, budget = 4500 }) {
    const ctx = selection ? { text: selection.text } : buildContext(code, question || '', null, budget);
    return [
      { role: 'system', content: 'You explain ' + langName + ' code to a beginner. Answer in Russian, in Markdown, short: what the code does, how it works step by step, ' +
        'and possible problems or improvements if they exist. Do not rewrite the whole code. Max 250 words.' },
      { role: 'user', content: (question ? 'QUESTION: ' + question + '\n\n' : '') + (selection ? 'SELECTED CODE (lines ' + selection.startLine + '-' + selection.endLine + '):\n' : 'CODE:\n') + ctx.text },
    ];
  }

  async function explain({ call, ...opts }) {
    const res = await call(explainMessages(opts), 900);
    return res.text.trim();
  }

  const api = { SYSTEM_EDIT: systemEdit(), SYSTEM_VERIFY: systemVerify(), systemEdit, explain, explainMessages, estimateTokens, inputTokens, buildContext, editMessages, verifyMessages, runTask, verify, toDraft, finish, externalPrompt };
  if (isNode) module.exports = api;
  else root.AI = api;
})(typeof self !== 'undefined' ? self : this);
