// Запуск: node --test tests/test.js
const test = require('node:test');
const assert = require('node:assert');
const Patch = require('../js/patch.js');
const Checks = require('../js/checks.js');
const AI = require('../js/ai.js');

const errs = (html) => Checks.run(html).filter((i) => i.level === 'error');
const FILE = `<!doctype html>
<html>
<body>
  <div class="box">
    <h1>Привет</h1>
    <button id="b">Жми</button>
  </div>
  <script>
    const a = 1;
  </script>
</body>
</html>`;

const patch = (f, r) => `@@FIND\n${f}\n@@REPLACE\n${r}\n@@END`;

test('поиск блока из нескольких строк', () => {
  const r = Patch.findAll(FILE, '    <h1>Привет</h1>\n    <button id="b">Жми</button>');
  assert.equal(r.mode, 'exact');
  assert.equal(r.matches.length, 1);
});

test('гибкий поиск без учёта отступов и CRLF', () => {
  const r = Patch.findAll(FILE, '<h1>Привет</h1>\r\n\r\n<button   id="b">Жми</button>');
  assert.equal(r.mode, 'loose');
  assert.equal(r.matches.length, 1);
});

test('замена с восстановлением отступов', () => {
  const p = Patch.parseReply(patch('<h1>Привет</h1>\n<button id="b">Жми</button>', '<h1>Мир</h1>\n<button id="b">Ок</button>'));
  const r = Patch.applyBlocks(FILE, p.blocks);
  assert.ok(r.ok);
  assert.match(r.result, /\n    <h1>Мир<\/h1>\n    <button id="b">Ок<\/button>\n  <\/div>/);
});

test('всё или ничего', () => {
  const r = Patch.applyBlocks(FILE, [{ find: 'const a = 1;', replace: 'const a = 2;' }, { find: 'нет такого', replace: 'x' }]);
  assert.equal(r.ok, false);
  assert.equal(r.result, FILE);
});

test('неоднозначный FIND отклоняется', () => {
  const r = Patch.applyBlocks('a\nx\nx', [{ find: 'x', replace: 'y' }]);
  assert.equal(r.errors[0].type, 'ambiguous');
});

test('удаление строки не оставляет пустую', () => {
  const r = Patch.applyBlocks('a\n  b\nc', [{ find: '  b', replace: '' }]);
  assert.equal(r.result, 'a\nc');
});

test('символы $ в замене не искажаются', () => {
  const r = Patch.applyBlocks('x = 1', [{ find: 'x = 1', replace: 'x = "$& $1 $$"' }]);
  assert.equal(r.result, 'x = "$& $1 $$"');
});

test('разбор ответа: болтовня, ``` и ГОТОВО', () => {
  const p = Patch.parseReply('Вот:\n```\n' + patch('a', 'b') + '\n```\nготово!');
  assert.deepEqual(p.blocks, [{ find: 'a', replace: 'b' }]);
  assert.equal(p.done, false);
  assert.ok(Patch.parseReply('**Готово.**').done);
  assert.equal(Patch.parseReply('Почти готово, но есть нюанс').done, false);
  assert.ok(Patch.parseReply('@@FIND\na\n@@REPLACE\nb').errors.length, 'обрезанный ответ');
});

test('проверки кода', () => {
  assert.equal(Checks.run(FILE).filter((i) => i.level === "error").length, 0);
  assert.match(errs(FILE.replace('const a = 1;', 'const a = ;'))[0].message, /^JS:/);
  assert.match(errs(FILE.replace('  </div>\n', ''))[0].message, /не закрыт <div>/);
  assert.match(Checks.run('<style>a{color:red</style>')[0].message, /^CSS:/);
  assert.equal(Checks.run('<script>const s = "<div>";</script><p>a<p>b<br><img alt="">').length, 0);
});

const fake = (replies) => {
  const seen = [];
  const call = async (messages) => { seen.push(messages); return { text: replies.shift(), finish: 'stop' }; };
  return { call, seen };
};

test('конвейер: правка -> проверка -> ГОТОВО', async () => {
  const f = fake([patch('    const a = 1;', '    const a = 2;'), 'ГОТОВО']);
  const r = await AI.runTask({ task: 'a=2', source: FILE, call: f.call });
  assert.equal(r.verified, true);
  assert.equal(r.needsConfirm, false);
  assert.match(r.draft, /const a = 2;/);
  assert.equal(f.seen.length, 2);
});

test('конвейер: ошибка замены -> повтор; проверка присылает исправление', async () => {
  const f = fake([patch('const zzz = 9;', 'x'), patch('    const a = 1;', '    const a = ;'),
    patch('    const a = ;', '    const a = 3;'), 'ГОТОВО']);
  const r = await AI.runTask({ task: 'a=3', source: FILE, call: f.call });
  assert.equal(r.needsConfirm, false);
  assert.match(r.draft, /const a = 3;/);
  assert.match(f.seen[2][1].content, /JS: /, 'ошибки кода переданы проверяющему');
});

test('сломанный код не применяется молча даже при ГОТОВО', async () => {
  const f = fake([patch('    const a = 1;', '    const a = ;'), 'ГОТОВО']);
  const r = await AI.runTask({ task: 't', source: FILE, call: f.call });
  assert.equal(r.needsConfirm, true);
});

test('большой файл: уходят только нужные фрагменты', () => {
  const big = Array.from({ length: 900 }, (_, i) => `<p>строка ${i} текста для объёма файла</p>`);
  big[500] = '<button class="buy">Купить</button>';
  const ctx = AI.buildContext(big.join('\n'), 'сделай кнопку зелёной', null, 3000);
  assert.ok(ctx.partial);
  assert.match(ctx.text, /class="buy"/);
  assert.ok(AI.estimateTokens(ctx.text) <= 3000);
  assert.throws(() => AI.buildContext(big.join('\n'), 'улучши', null, 3000), /Выделите/);
});


test('проверки: точная строка и колонка ошибки JS', () => {
  const [e] = errs('<p>\n<script>\n  let a = 1;\n  let a = 2;\n</script>');
  assert.equal(e.line, 4);
  assert.equal(e.col, 7);
  assert.match(e.message, /объявлена дважды/);
});

test('проверки: HTML', () => {
  assert.match(errs('<div class="a>\n<p>x</p>\n</div>')[0].message, /кавычк/);
  assert.match(errs('<div <span></span>')[0].message, /не закрыт символом >/);
  assert.match(errs('<!-- x')[0].message, /комментарий/);
  assert.match(errs('<script>let a=1')[0].message, /не закрыт <script>/);
  assert.match(errs('<button onclick="go(">x</button>')[0].message, /^JS:/);
  assert.match(errs('<script type="application/json">{a:1}</script>')[0].message, /^JSON:/);
  assert.equal(errs('<ul><li>a<li>b</ul><svg><path d="M0 0"/></svg><textarea><div></textarea>').length, 0);
  assert.equal(errs('<script type="module">import a from "./a.js"; await a;</script>').length, 0);
});

test('проверки: CSS и ссылки на id', () => {
  const list = Checks.run('<style>\n  a { colr: red; color: red }\n  :root{--x:1} b{ width: var(--x) }\n  c { &:hover { top: 0 } }\n</style>\n<script>document.getElementById("nope")</script>');
  assert.ok(list.some((i) => /colr/.test(i.message) && i.line === 2));
  assert.ok(list.some((i) => /id 'nope'/.test(i.message)));
  assert.equal(list.filter((i) => i.level === 'error').length, 0, JSON.stringify(list));
  assert.ok(errs('<p style="color red">x</p>').length);
});

test('список файлов для офлайна актуален (иначе: node scripts/release.js)', () => {
  const fs = require('fs');
  const { assetsText } = require('../scripts/release.js');
  assert.equal(fs.readFileSync(require.resolve('../js/assets.js'), 'utf8'), assetsText());
});

test('все файлы из index.html и списка офлайна существуют', () => {
  const fs = require('fs');
  const path = require('path');
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const used = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map((m) => m[1]);
  const { assets } = require('../scripts/release.js');
  for (const file of used) assert.ok(assets().includes(file), 'нет в списке офлайна: ' + file);
});

test('языки: проверка CSS, JS и JSON с номером строки', () => {
  const Checks = require('../js/checks.js');
  const css = Checks.runFor('a {\n  color: red;\n', 'css');
  assert.ok(css.some((i) => i.level === 'error' && /не закрыта \{/.test(i.message)));
  const js = Checks.runFor('const a = 1;\nconst b = ;\n', 'javascript');
  assert.equal(js[0].line, 2);
  const json = Checks.runFor('{\n  "a": 1,\n}', 'json');
  assert.ok(json[0].message.startsWith('JSON:') && json[0].line === 3);
  assert.deepEqual(Checks.runFor('print("ok")', 'python'), []);
  assert.deepEqual(Checks.introduced('x = 1', 'x = 2', 'javascript'), []);
});

test('языки: предпросмотр Markdown безопасен', () => {
  const L = require('../js/languages.js');
  const html = L.markdown('# Заголовок\n\n**жирный** [ссылка](javascript:alert(1)) <script>x</script>\n\n- [x] готово');
  assert.ok(html.includes('<h1>Заголовок</h1>') && html.includes('<strong>жирный</strong>'));
  assert.ok(!html.includes('<script>') && !html.includes('href="javascript'));
  assert.ok(html.includes('checked'));
  assert.equal(L.fromFile('main.PY'), 'python');
  assert.equal(L.fromFile('a.exe'), null);
  assert.ok(L.preview('print(1)', 'python').includes('нет предпросмотра'));
  assert.ok(L.preview('console.log(1)', 'javascript').includes('<script>'));
});

test('ИИ получает название языка в промте', () => {
  const AI = require('../js/ai.js');
  const m = AI.editMessages('x', { partial: false, text: 'print(1)' }, null, [], 'Python');
  assert.ok(m[0].content.includes('ONE Python file'));
  assert.ok(AI.SYSTEM_EDIT.includes('ONE HTML file'));
});

test('несколько файлов: сборка страницы и подключение', () => {
  const F = require('../js/files.js');
  const p = { code: '<html>\n<head>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <img src="a.png">\n  <script src="./app.js"></script>\n</body>\n</html>',
    files: [{ id: 'a', name: 'style.css', code: 'b{background:url("a.png")}' }, { id: 'b', name: 'app.js', code: 'x</script>' }, { id: 'c', name: 'a.png', data: 'data:image/png;base64,QQ==' }] };
  const out = F.bundle(p);
  assert.ok(out.includes('<style data-file="style.css">b{background:url("data:image/png;base64,QQ==")}</style>'));
  assert.ok(out.includes('<img src="data:image/png;base64,QQ==">'));
  assert.ok(out.includes('<script data-file="app.js">x<\\/script></script>'));
  const linked = F.link('<html>\n<head>\n</head>\n<body>\n</body>\n</html>', 'style.css');
  assert.ok(linked.includes('<link rel="stylesheet" href="style.css">') && F.link(linked, 'style.css') === linked);
  assert.equal(F.mainName({ lang: 'python' }), 'index.py');
  assert.ok(!F.validName('../x.js') && F.validName('style.css'));
});

test('библиотеки: подключение и удаление без следов', () => {
  const L = require('../js/libraries.js');
  const html = '<!doctype html>\n<html>\n<head>\n  <title>x</title>\n</head>\n<body></body>\n</html>\n';
  let out = html;
  for (const id of ['tailwind', 'react', 'three', 'bootstrap']) out = L.add(out, id);
  assert.ok(L.has(out, 'react') && out.includes('"three"') && out.includes('bootstrap.min.css'));
  for (const id of ['react', 'tailwind', 'three', 'bootstrap']) out = L.remove(out, id);
  assert.equal(out, html);
});

test('zip: корректный архив', () => {
  const { zip, crc32 } = require('../js/zip.js');
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  assert.ok(zip([{ name: 'a.txt', data: 'привет' }]).size > 22);
});
