/* Темы интерфейса и темы подсветки кода. */
(function () {
  'use strict';
  const UI_THEMES = {
    system: 'Как в системе', light: 'Светлая', dark: 'Тёмная', midnight: 'Полночь', sepia: 'Сепия', forest: 'Лес', contrast: 'Контраст',
  };
  const DARK = new Set(['dark', 'midnight', 'forest', 'contrast']);

  // [название, база, фон, текст, комментарий, ключевое слово, строка, число, тег, атрибут, выделение]
  const CODE = {
    'vs': ['VS Light', 'vs'],
    'vs-dark': ['VS Dark', 'vs-dark'],
    'hc-black': ['Высокий контраст', 'hc-black'],
    'github': ['GitHub Light', 'vs', 'ffffff', '1f2328', '6e7781', 'cf222e', '0a3069', '0550ae', '116329', '8250df', 'bbdfff'],
    'solar-light': ['Solarized Light', 'vs', 'fdf6e3', '586e75', '93a1a1', '859900', '2aa198', 'd33682', '268bd2', 'b58900', 'eee8d5'],
    'monokai': ['Monokai', 'vs-dark', '272822', 'f8f8f2', '88846f', 'f92672', 'e6db74', 'ae81ff', 'f92672', 'a6e22e', '49483e'],
    'dracula': ['Dracula', 'vs-dark', '282a36', 'f8f8f2', '6272a4', 'ff79c6', 'f1fa8c', 'bd93f9', 'ff79c6', '50fa7b', '44475a'],
    'one-dark': ['One Dark', 'vs-dark', '282c34', 'abb2bf', '7f848e', 'c678dd', '98c379', 'd19a66', 'e06c75', 'd19a66', '3e4451'],
    'nord': ['Nord', 'vs-dark', '2e3440', 'd8dee9', '616e88', '81a1c1', 'a3be8c', 'b48ead', '81a1c1', '8fbcbb', '434c5e'],
    'solar-dark': ['Solarized Dark', 'vs-dark', '002b36', '93a1a1', '586e75', '859900', '2aa198', 'd33682', '268bd2', 'b58900', '073642'],
  };

  const isDark = (name) => (name === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : DARK.has(name));

  function define(monaco) {
    for (const [id, t] of Object.entries(CODE)) {
      if (t.length < 3) continue;
      const [, base, bg, fg, comment, keyword, string, number, tag, attr, selection] = t;
      const rule = (token, color) => ({ token, foreground: color });
      monaco.editor.defineTheme('mono-' + id, {
        base, inherit: true,
        rules: [
          rule('', fg), rule('comment', comment), rule('keyword', keyword), rule('string', string), rule('number', number),
          rule('tag', tag), rule('metatag', comment), rule('metatag.content.html', string), rule('attribute.name', attr),
          rule('attribute.value', string), rule('attribute.value.number.css', number), rule('attribute.value.unit.css', number),
          rule('delimiter.html', comment),
        ],
        colors: {
          'editor.background': '#' + bg, 'editor.foreground': '#' + fg, 'editor.selectionBackground': '#' + selection,
          'editor.lineHighlightBackground': '#' + selection + '55', 'editorLineNumber.foreground': '#' + comment,
        },
      });
    }
  }

  function apply(settings, monaco) {
    const name = UI_THEMES[settings.theme] ? settings.theme : 'system';
    const dark = isDark(name);
    document.documentElement.dataset.theme = name === 'system' ? (dark ? 'dark' : 'light') : name;
    if (!monaco) return;
    let code = settings.codeTheme;
    if (!CODE[code]) code = { midnight: 'one-dark', sepia: 'solar-light', forest: 'nord', contrast: 'hc-black' }[name] || (dark ? 'vs-dark' : 'vs');
    monaco.editor.setTheme(CODE[code].length < 3 ? code : 'mono-' + code);
  }

  const FONTS = {
    '': 'Системный моноширинный', 'Consolas': 'Consolas', 'Cascadia Code': 'Cascadia Code', 'JetBrains Mono': 'JetBrains Mono',
    'Fira Code': 'Fira Code', 'Source Code Pro': 'Source Code Pro', 'Courier New': 'Courier New',
  };

  window.Themes = {
    UI: UI_THEMES, CODE, FONTS, define, apply, isDark,
    fontStack: (f) => (f ? '"' + f + '", ' : '') + 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  };
})();
