/* Проекты и история в IndexedDB (больше места, чем в localStorage). */
(function () {
  'use strict';
  const { local } = window.UI;
  let db = null;

  const request = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
  const store = (name, mode) => db.transaction(name, mode).objectStore(name);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const memory = { projects: new Map(), history: new Map() };
  let onError = () => {};

  async function open() {
    try {
      const r = indexedDB.open('mono', 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore('projects', { keyPath: 'id' });
        r.result.createObjectStore('history', { keyPath: 'id' });
      };
      db = await request(r);
      for (const p of await request(store('projects', 'readonly').getAll())) memory.projects.set(p.id, p);
      for (const h of await request(store('history', 'readonly').getAll())) memory.history.set(h.id, h.list);
    } catch (e) {
      db = null; // приватный режим: работаем в памяти
    }
    // Перенос проектов из первой версии.
    const old = local.get('projects', null);
    if (old && db) {
      for (const p of old) if (!memory.projects.has(p.id)) await save(p);
      const history = local.get('history', {});
      for (const [id, list] of Object.entries(history)) { memory.history.set(id, list); await write('history', { id, list }); }
      local.remove('projects');
      local.remove('history');
    }
    // Правки, не успевшие записаться перед закрытием вкладки.
    const rescue = local.get('unsaved', null);
    if (rescue) {
      const p = memory.projects.get(rescue.id);
      if (p && rescue.updated > p.updated) await save(Object.assign(p, rescue));
      local.remove('unsaved');
    }
    return Boolean(db);
  }

  function write(name, value) {
    if (!db) return Promise.resolve();
    return request(store(name, 'readwrite').put(value)).catch((e) => onError('Не удалось сохранить: ' + (e && e.name)));
  }

  function save(project) {
    memory.projects.set(project.id, project);
    return write('projects', project);
  }

  function create(code, name) {
    const p = { id: uid(), name: name || 'Без названия', code, created: Date.now(), updated: Date.now() };
    save(p);
    return p;
  }

  function remove(id) {
    memory.projects.delete(id);
    memory.history.delete(id);
    if (!db) return;
    store('projects', 'readwrite').delete(id);
    store('history', 'readwrite').delete(id);
  }

  window.Store = {
    open, save, create, remove,
    get: (id) => memory.projects.get(id),
    all: () => [...memory.projects.values()].sort((a, b) => b.updated - a.updated),
    history: (id) => memory.history.get(id) || [],
    snapshot(id, label, code) {
      const list = [{ at: Date.now(), label, code }].concat(memory.history.get(id) || []).slice(0, 20);
      memory.history.set(id, list);
      write('history', { id, list });
    },
    rescue: (p) => local.set('unsaved', { id: p.id, name: p.name, code: p.code, updated: p.updated }),
    onError: (fn) => { onError = fn; },
  };
})();
