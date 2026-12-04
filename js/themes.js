/* Темы интерфейса и темы подсветки кода. */
(function () {
  'use strict';
  // [название, фон, акцент, тёмная]
  const LOOK = {
    system: ['Как в системе', '#ffffff', '#4b3df5', null],
    light: ['Светлая', '#ffffff', '#4b3df5', false],
    dark: ['Тёмная', '#18181d', '#8c82ff', true],
    midnight: ['Полночь', '#10131f', '#6ea8ff', true],
    sepia: ['Сепия', '#fbf5e8', '#b5541c', false],
    forest: ['Лес', '#141f19', '#7fdc9a', true],
    contrast: ['Контраст', '#000000', '#ffe600', true],
    cyberpunk: ['Киберпанк', '#12041f', '#ff2bd6', true],
    synthwave: ['Синтвейв', '#221836', '#ff8a3d', true],
    matrix: ['Матрица', '#020a04', '#22ff6a', true],
    amber: ['Терминал', '#170f04', '#ffb000', true],
    ocean: ['Океан', '#061e29', '#2fd3ff', true],
    candy: ['Конфетка', '#fff7fb', '#ff3d9a', false],
  };
  const UI_THEMES = Object.fromEntries(Object.entries(LOOK).map(([id, t]) => [id, t[0]]));

  // [название, база, фон, текст, комментарий, ключевое слово, строка, число, тег, атрибут, выделение, свечение]
  const CODE = {
    'vs': ['VS Light', 'vs'],
    'vs-dark': ['VS Dark', 'vs-dark'],
    'hc-black': ['Высокий контраст', 'hc-black'],
    'ink': ['Чернила (MonoPen)', 'vs', 'ffffff', '1d1b29', '8a879c', '4b3df5', '0a7d5a', 'c2185b', '3b2fd0', 'a14a00', 'dedbff'],
    'github': ['GitHub Light', 'vs', 'ffffff', '1f2328', '6e7781', 'cf222e', '0a3069', '0550ae', '116329', '8250df', 'bbdfff'],
    'solar-light': ['Solarized Light', 'vs', 'fdf6e3', '586e75', '93a1a1', '859900', '2aa198', 'd33682', '268bd2', 'b58900', 'eee8d5'],
    'candy': ['Конфетка', 'vs', 'fff7fb', '3a1734', 'b48aa8', 'ff3d9a', '00a37a', '8b4dff', 'd1007a', '2f7fe0', 'ffd6ec'],
    'monokai': ['Monokai', 'vs-dark', '272822', 'f8f8f2', '88846f', 'f92672', 'e6db74', 'ae81ff', 'f92672', 'a6e22e', '49483e'],
    'dracula': ['Dracula', 'vs-dark', '282a36', 'f8f8f2', '6272a4', 'ff79c6', 'f1fa8c', 'bd93f9', 'ff79c6', '50fa7b', '44475a'],
    'one-dark': ['One Dark', 'vs-dark', '282c34', 'abb2bf', '7f848e', 'c678dd', '98c379', 'd19a66', 'e06c75', 'd19a66', '3e4451'],
    'tokyo': ['Tokyo Night', 'vs-dark', '1a1b26', 'c0caf5', '565f89', 'bb9af7', '9ece6a', 'ff9e64', 'f7768e', '7dcfff', '33467c'],
    'nord': ['Nord', 'vs-dark', '2e3440', 'd8dee9', '616e88', '81a1c1', 'a3be8c', 'b48ead', '81a1c1', '8fbcbb', '434c5e'],
    'gruvbox': ['Gruvbox', 'vs-dark', '282828', 'ebdbb2', '928374', 'fb4934', 'b8bb26', 'd3869b', '83a598', 'fabd2f', '504945'],
    'solar-dark': ['Solarized Dark', 'vs-dark', '002b36', '93a1a1', '586e75', '859900', '2aa198', 'd33682', '268bd2', 'b58900', '073642'],
    'cyberpunk': ['Киберпанк неон', 'vs-dark', '12041f', 'f8ecff', '7d5aa6', 'ff2bd6', '00f0ff', 'fff35c', 'ff2bd6', '00ffa3', '3a1060', true],
    'synthwave': ['Синтвейв 84', 'vs-dark', '262335', 'ffffff', '848bbd', 'fede5d', 'ff8b39', 'f97e72', '72f1b8', 'fe4450', '463465', true],
    'matrix': ['Матрица', 'vs-dark', '020a04', '9dffb4', '2f7a44', '22ff6a', 'd6ff4d', '7dffa8', '22ff6a', 'b9ffca', '0f3a19', true],
    'amber': ['Ламповый терминал', 'vs-dark', '170f04', 'ffcf6e', '8a6a2e', 'ffb000', 'ffe39b', 'ff8f3c', 'ffb000', 'ffd36b', '3a2a0c', true],
    'ocean': ['Глубина', 'vs-dark', '061e29', 'def6ff', '4f7f93', '2fd3ff', '6fe3b4', 'ffd479', '5ab9ff', 'c792ea', '103a4c'],
  };

  const isDark = (name) => (name === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : !!(LOOK[name] || LOOK.light)[3]);
  const DEFAULT_CODE = {
    light: 'ink', dark: 'vs-dark', midnight: 'one-dark', sepia: 'solar-light', forest: 'nord', contrast: 'hc-black', cyberpunk: 'cyberpunk',
    synthwave: 'synthwave', matrix: 'matrix', amber: 'amber', ocean: 'ocean', candy: 'candy',
  };

  function define(monaco) {
    for (const [id, t] of Object.entries(CODE)) {
      if (t.length < 3) continue;
      const [, base, bg, fg, comment, keyword, string, number, tag, attr, selection] = t;
      const rule = (token, color, fontStyle) => ({ token, foreground: color, fontStyle });
      monaco.editor.defineTheme('mono-' + id, {
        base, inherit: true,
        rules: [
          rule('', fg), rule('comment', comment, 'italic'), rule('keyword', keyword), rule('string', string), rule('number', number),
          rule('tag', tag), rule('metatag', comment), rule('metatag.content.html', string), rule('attribute.name', attr),
          rule('attribute.value', string), rule('attribute.value.number.css', number), rule('attribute.value.unit.css', number),
          rule('delimiter.html', comment), rule('type', tag), rule('type.identifier', tag), rule('predefined', attr), rule('variable', attr),
          rule('regexp', number), rule('annotation', comment), rule('string.key.json', tag), rule('string.value.json', string),
          rule('keyword.json', keyword), rule('emphasis', fg, 'italic'), rule('strong', keyword, 'bold'), rule('variable.source', attr),
        ],
        colors: {
          'editor.background': '#' + bg, 'editor.foreground': '#' + fg, 'editor.selectionBackground': '#' + selection,
          'editor.lineHighlightBackground': '#' + selection + '55', 'editorLineNumber.foreground': '#' + comment,
          'editorLineNumber.activeForeground': '#' + keyword, 'editorCursor.foreground': '#' + keyword,
          'editorGutter.background': '#' + bg, 'minimap.background': '#' + bg,
        },
      });
    }
  }

  function resolve(settings) {
    const name = UI_THEMES[settings.theme] ? settings.theme : 'system';
    const dark = isDark(name);
    const ui = name === 'system' ? (dark ? 'dark' : 'light') : name;
    const code = CODE[settings.codeTheme] ? settings.codeTheme : DEFAULT_CODE[ui] || (dark ? 'vs-dark' : 'ink');
    return { ui, code };
  }

  function apply(settings, monaco) {
    const { ui, code } = resolve(settings);
    const root = document.documentElement;
    root.dataset.theme = ui;
    if (CODE[code][11] && settings.glow !== false) root.dataset.codeGlow = ''; else delete root.dataset.codeGlow;
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.content = (LOOK[ui] || LOOK.light)[1];
    if (monaco) monaco.editor.setTheme(CODE[code].length < 3 ? code : 'mono-' + code);
  }

  const FONTS = {
    '': 'Системный моноширинный', 'Cascadia Code': 'Cascadia Code', 'JetBrains Mono': 'JetBrains Mono', 'Fira Code': 'Fira Code',
    'Consolas': 'Consolas', 'Source Code Pro': 'Source Code Pro', 'Courier New': 'Courier New',
  };

  window.Themes = {
    UI: UI_THEMES, LOOK, CODE, FONTS, define, apply, resolve, isDark,
    fontStack: (f) => (f ? '"' + f + '", ' : '') + 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  };
})();
