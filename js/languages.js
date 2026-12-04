/* Языки: подсветка, расширения файлов, проверка и предпросмотр для каждого. */
(function (root) {
  'use strict';

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // [название, язык Monaco, расширения, предпросмотр, стартовый код]
  const LIST = {
    html: ['HTML', 'html', ['html', 'htm'], 'html', ''],
    css: ['CSS', 'css', ['css'], 'css', ':root {\n  --accent: #4b3df5;\n}\n\nh1 {\n  color: var(--accent);\n}\n\nbutton {\n  background: var(--accent);\n  color: #fff;\n  border: 0;\n  border-radius: 8px;\n  padding: 10px 18px;\n}\n'],
    javascript: ['JavaScript', 'javascript', ['js', 'mjs'], 'js', "const items = ['код', 'предпросмотр', 'ИИ'];\n\nfor (const item of items) {\n  console.log('MonoPen умеет:', item);\n}\n\nconsole.table(items.map((name, i) => ({ i, name })));\n"],
    typescript: ['TypeScript', 'typescript', ['ts'], 'ts', "type Task = { title: string; done: boolean };\n\nconst tasks: Task[] = [\n  { title: 'Открыть MonoPen', done: true },\n  { title: 'Подключить ИИ', done: false },\n];\n\nfor (const t of tasks) {\n  console.log((t.done ? '✓ ' : '○ ') + t.title);\n}\n"],
    markdown: ['Markdown', 'markdown', ['md', 'markdown'], 'markdown', '# Заголовок\n\nОбычный текст, **жирный** и *курсив*.\n\n- пункт списка\n- ещё пункт\n\n```js\nconsole.log("код");\n```\n\n> Цитата\n\n[Ссылка](https://dev-geniy.github.io/mono-pen/)\n'],
    svg: ['SVG', 'xml', ['svg'], 'svg', '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">\n  <rect x="20" y="20" width="200" height="200" rx="40" fill="#4b3df5"/>\n  <circle cx="120" cy="120" r="56" fill="#fff"/>\n</svg>\n'],
    json: ['JSON', 'json', ['json'], 'json', '{\n  "name": "MonoPen",\n  "free": true,\n  "languages": ["HTML", "CSS", "JavaScript"]\n}\n'],
    python: ['Python', 'python', ['py'], null, 'def hello(name: str) -> str:\n    return f"Привет, {name}!"\n\n\nprint(hello("MonoPen"))\n'],
    php: ['PHP', 'php', ['php'], null, '<?php\n$name = "MonoPen";\necho "Привет, $name!";\n'],
    sql: ['SQL', 'sql', ['sql'], null, 'SELECT name, created_at\nFROM projects\nWHERE updated_at > NOW() - INTERVAL 7 DAY\nORDER BY updated_at DESC;\n'],
    java: ['Java', 'java', ['java'], null, 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Привет, MonoPen!");\n    }\n}\n'],
    csharp: ['C#', 'csharp', ['cs'], null, 'using System;\n\nConsole.WriteLine("Привет, MonoPen!");\n'],
    cpp: ['C / C++', 'cpp', ['cpp', 'cc', 'c', 'h', 'hpp'], null, '#include <iostream>\n\nint main() {\n    std::cout << "Привет, MonoPen!" << std::endl;\n}\n'],
    go: ['Go', 'go', ['go'], null, 'package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("Привет, MonoPen!")\n}\n'],
    rust: ['Rust', 'rust', ['rs'], null, 'fn main() {\n    println!("Привет, MonoPen!");\n}\n'],
    kotlin: ['Kotlin', 'kotlin', ['kt'], null, 'fun main() {\n    println("Привет, MonoPen!")\n}\n'],
    swift: ['Swift', 'swift', ['swift'], null, 'print("Привет, MonoPen!")\n'],
    ruby: ['Ruby', 'ruby', ['rb'], null, 'puts "Привет, MonoPen!"\n'],
    shell: ['Bash', 'shell', ['sh', 'bash'], null, '#!/usr/bin/env bash\necho "Привет, MonoPen!"\n'],
    yaml: ['YAML', 'yaml', ['yml', 'yaml'], null, 'name: MonoPen\nfree: true\nlanguages:\n  - HTML\n  - CSS\n'],
    text: ['Текст', 'plaintext', ['txt'], null, ''],
    xml: ['XML', 'xml', ['xml'], null, '<?xml version="1.0" encoding="UTF-8"?>\n<project name="MonoPen">\n  <free>true</free>\n</project>\n'],
  };

  const get = (id) => LIST[id] || LIST.html;
  const name = (id) => get(id)[0];
  const monacoId = (id) => get(id)[1];
  const ext = (id) => get(id)[2][0];
  const canPreview = (id) => !!get(id)[3];
  const starter = (id) => get(id)[4];

  function fromFile(fileName) {
    const e = String(fileName).toLowerCase().split('.').pop();
    for (const [id, l] of Object.entries(LIST)) if (l[2].includes(e)) return id;
    return null;
  }
  const accept = () => Object.values(LIST).flatMap((l) => l[2].map((e) => '.' + e)).join(',');

  /* ---------- Markdown: небольшой безопасный рендер ---------- */
  function inline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, src) => /^(https?:|data:image\/)[^"'<>]*$/i.test(src) ? '<img alt="' + alt + '" src="' + src + '">' : m)
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, text, href) => /^(https?:|mailto:|#)[^"'<>]*$/i.test(href) ? '<a href="' + href + '" target="_blank" rel="noopener">' + text + '</a>' : m)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
      .replace(/~~([^~]+)~~/g, '<del>$1</del>');
  }

  function markdown(src) {
    const lines = String(src).replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let list = null, para = [];
    const flush = () => {
      if (para.length) { out.push('<p>' + inline(para.join(' ')) + '</p>'); para = []; }
      if (list) { out.push('</' + list + '>'); list = null; }
    };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const fence = line.match(/^```\s*(\w*)/);
      if (fence) {
        flush();
        const code = [];
        while (++i < lines.length && !/^```/.test(lines[i])) code.push(lines[i]);
        out.push('<pre><code>' + esc(code.join('\n')) + '</code></pre>');
        continue;
      }
      let m;
      if (!line.trim()) { flush(); continue; }
      if ((m = line.match(/^(#{1,6})\s+(.*)$/))) { flush(); out.push('<h' + m[1].length + '>' + inline(m[2]) + '</h' + m[1].length + '>'); continue; }
      if (/^(-{3,}|\*{3,})\s*$/.test(line)) { flush(); out.push('<hr>'); continue; }
      if ((m = line.match(/^>\s?(.*)$/))) { flush(); out.push('<blockquote>' + inline(m[1]) + '</blockquote>'); continue; }
      if ((m = line.match(/^\s*([-*+]|\d+[.)])\s+(.*)$/))) {
        const kind = /\d/.test(m[1]) ? 'ol' : 'ul';
        if (para.length) { out.push('<p>' + inline(para.join(' ')) + '</p>'); para = []; }
        if (list !== kind) { if (list) out.push('</' + list + '>'); out.push('<' + kind + '>'); list = kind; }
        const task = m[2].match(/^\[( |x)\]\s+(.*)$/i);
        out.push('<li>' + (task ? '<input type="checkbox" disabled' + (task[1] !== ' ' ? ' checked' : '') + '> ' + inline(task[2]) : inline(m[2])) + '</li>');
        continue;
      }
      if (list) { out.push('</' + list + '>'); list = null; }
      para.push(line.trim());
    }
    flush();
    return out.join('\n');
  }

  const PAGE = (title, style, body) => '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
    esc(title) + '</title><style>' + style + '</style></head><body>' + body + '</body></html>';

  const BASE = 'body{font:16px/1.65 system-ui,sans-serif;color:#1d1b29;margin:0;padding:32px;max-width:760px}' +
    'pre{background:#f3f2f8;padding:14px;border-radius:10px;overflow:auto}code{font:14px ui-monospace,Menlo,Consolas,monospace}' +
    'blockquote{border-left:4px solid #4b3df5;margin:0;padding:4px 16px;color:#555}img{max-width:100%}a{color:#4b3df5}';

  // Консоль внутри страницы: вывод JS виден прямо в предпросмотре.
  const LOGGER = '<div id="out"></div><script>(()=>{const o=document.getElementById("out");' +
    'const f=v=>{try{return typeof v==="object"?JSON.stringify(v,null,2):String(v)}catch(e){return String(v)}};' +
    '["log","info","warn","error","table"].forEach(k=>{const c=console[k];console[k]=(...a)=>{const d=document.createElement("pre");d.className=k;d.textContent=a.map(f).join(" ");o.appendChild(d);c&&c.apply(console,a)}});' +
    'addEventListener("error",e=>console.error(e.message))})()<\/script>';
  const LOG_STYLE = 'body{margin:0;background:#15131f;color:#e8e6f5;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;padding:14px}' +
    '#out:empty::before{content:"Вывод console.log появится здесь";color:#77728f}pre{margin:0;padding:6px 10px;border-bottom:1px solid #2a2740;white-space:pre-wrap}' +
    '.warn{color:#ffd166}.error{color:#ff6b8b}';

  const CSS_DEMO = '<main style="padding:32px;font-family:system-ui,sans-serif"><h1>Заголовок первого уровня</h1><h2>Заголовок второго уровня</h2>' +
    '<p>Абзац текста со <a href="#">ссылкой</a>, <strong>жирным</strong> и <em>курсивом</em>.</p><p><button>Кнопка</button> <button disabled>Неактивная</button></p>' +
    '<form><label>Поле <input placeholder="Введите текст"></label> <label><input type="checkbox" checked> Флажок</label></form>' +
    '<ul><li>Пункт списка</li><li>Ещё пункт</li></ul><div class="card"><h3>.card</h3><p>Блок с классом card</p></div>' +
    '<table><tr><th>Таблица</th><th>Значение</th></tr><tr><td>A</td><td>1</td></tr></table></main>';

  /* Страница для предпросмотра. js — уже готовый JavaScript (для TypeScript его передаёт редактор). */
  function preview(code, id, js) {
    switch (get(id)[3]) {
      case 'html': return code;
      case 'svg': return PAGE('SVG', 'body{margin:0;min-height:100vh;display:grid;place-items:center;background:repeating-conic-gradient(#eee 0 25%,#fff 0 50%) 0 0/20px 20px}svg{max-width:90vw;max-height:90vh}', code);
      case 'markdown': return PAGE('Markdown', BASE, markdown(code));
      case 'css': return PAGE('CSS', 'body{margin:0}', CSS_DEMO.replace('<main', '<style>' + code.replace(/<\/style/gi, '<\\/style') + '</style><main'));
      case 'json': {
        let body;
        try { body = '<pre>' + esc(JSON.stringify(JSON.parse(code), null, 2)) + '</pre>'; }
        catch (e) { body = '<pre class="error">JSON с ошибкой: ' + esc(e.message) + '</pre>'; }
        return PAGE('JSON', LOG_STYLE, body);
      }
      case 'js': case 'ts': {
        const source = js === undefined ? code : js;
        const module = /^\s*(import|export)\s/m.test(source);
        return PAGE(name(id), LOG_STYLE, LOGGER + '<script' + (module ? ' type="module"' : '') + '>\n' + source.replace(/<\/script/gi, '<\\/script') + '\n<\/script>');
      }
      default: return PAGE(name(id), 'body{margin:0;min-height:100vh;display:grid;place-items:center;font:15px/1.6 system-ui,sans-serif;color:#5d5a70;background:#f6f5fb;text-align:center;padding:24px}b{color:#1d1b29}',
        '<div><b>' + esc(name(id)) + '</b><br>Этот язык запускается на сервере или компьютере, поэтому здесь нет предпросмотра.<br>Подсветка, проверка ИИ, поиск блоками и скачивание работают.</div>');
    }
  }

  const api = { LIST, get, name, monacoId, ext, canPreview, starter, fromFile, accept, preview, markdown, esc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Languages = api;
})(typeof self !== 'undefined' ? self : this);
