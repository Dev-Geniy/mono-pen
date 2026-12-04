/* Инструменты для ИИ-агентов по стандарту WebMCP: ChatGPT (встроенный браузер), Chrome и другие
   агенты видят открытый проект, читают и правят файлы. Каждое изменение видно и отменяется Ctrl+Z. */
(function () {
  'use strict';
  let host = null;
  // Пробная версия WebMCP в Chrome включается токеном для адреса сайта (js/config.js → webmcpToken).
  const token = (window.MONO_CONFIG || {}).webmcpToken;
  if (token) document.head.append(Object.assign(document.createElement('meta'), { httpEquiv: 'origin-trial', content: token }));
  let registered = [];
  const context = () => document.modelContext || navigator.modelContext || null;
  const supported = () => !!(context() && typeof context().registerTool === 'function');

  const obj = (props, required) => ({ type: 'object', properties: props || {}, required: required || [], additionalProperties: false });
  const str = (description) => ({ type: 'string', description });

  const TOOLS = [
    {
      name: 'monopen_get_project', read: true,
      description: 'Describe the project open in MonoPen: name, main language, file list, active file and code problems count.',
      inputSchema: obj(), run: () => host.describe(),
    },
    {
      name: 'monopen_read_file', read: true,
      description: 'Read the full text of a project file. Without "name" returns the main file.',
      inputSchema: obj({ name: str('File name, e.g. index.html or style.css') }), run: ({ name }) => host.read(name),
    },
    {
      name: 'monopen_write_file',
      description: 'Replace the whole content of a project file (creates the file if it does not exist). The user sees the change and can undo it.',
      inputSchema: obj({ name: str('File name'), content: str('New full content of the file'), summary: str('One short sentence: what changed and why') }, ['name', 'content']),
      run: (args) => host.write(args),
    },
    {
      name: 'monopen_apply_patch',
      description: 'Apply precise edits to a file. Patch format, each marker on its own line: @@FIND / exact old lines / @@REPLACE / new lines / @@END. Several blocks allowed. Prefer this over write_file for small changes.',
      inputSchema: obj({ name: str('File name, main file if omitted'), patch: str('Blocks in @@FIND/@@REPLACE/@@END format'), summary: str('One short sentence: what changed') }, ['patch']),
      run: (args) => host.patch(args),
    },
    {
      name: 'monopen_get_problems', read: true,
      description: 'List syntax and runtime errors found in the active file and the live preview (line, column, message).',
      inputSchema: obj(), run: () => host.problems(),
    },
    {
      name: 'monopen_get_console', read: true,
      description: 'Read the latest console output (log, warn, error) of the live preview.',
      inputSchema: obj(), run: () => host.console(),
    },
    {
      name: 'monopen_list_projects', read: true,
      description: 'List saved projects: name, language, last change.',
      inputSchema: obj(), run: () => host.projects(),
    },
    {
      name: 'monopen_open_project',
      description: 'Open a saved project by its exact name.',
      inputSchema: obj({ name: str('Project name') }, ['name']), run: ({ name }) => host.open(name),
    },
    {
      name: 'monopen_create_project',
      description: 'Create and open a new project with one main file.',
      inputSchema: obj({ name: str('Project name'), language: str('html, css, javascript, typescript, markdown, python, ... (default html)'), content: str('Full content of the main file') }, ['name', 'content']),
      run: (args) => host.create(args),
    },
  ];

  async function register() {
    const mc = context();
    if (!supported() || registered.length) return registered.length;
    for (const t of TOOLS) {
      const controller = new AbortController();
      try {
        await mc.registerTool({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
          annotations: { readOnlyHint: !!t.read },
          execute: async (input) => {
            try { return await t.run(input || {}); }
            catch (e) { return { ok: false, error: e.message || String(e) }; }
          },
        }, { signal: controller.signal });
        registered.push(controller);
      } catch (e) { /* инструмент с таким именем уже есть или API изменился */ }
    }
    return registered.length;
  }

  function unregister() {
    registered.forEach((c) => c.abort());
    registered = [];
  }

  window.Agent = {
    TOOLS,
    supported,
    count: () => registered.length,
    init(actions, enabled) { host = actions; if (enabled) register(); },
    enable(on) { if (on) return register(); unregister(); return 0; },
  };
})();
