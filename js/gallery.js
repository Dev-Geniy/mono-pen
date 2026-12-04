/* Галерея проектов с живыми миниатюрами, как в CodePen. */
(function () {
  'use strict';
  const { $, h } = window.UI;
  let host = null; // действия приложения
  let observer = null;
  let sort = 'updated';
  let filter = ''; // '' — все, '★' — избранное, иначе название коллекции

  const tagsOf = (p) => p.tags || [];
  const allTags = () => [...new Set(Store.all().flatMap(tagsOf))].sort((a, b) => a.localeCompare(b, 'ru'));

  // Миниатюра без скриптов; при наведении страница оживает в песочнице без доступа к сайту.
  function thumb(project) {
    const frame = h('iframe', { sandbox: '', tabindex: '-1', loading: 'lazy', title: 'Предпросмотр ' + project.name });
    const box = h('div', { class: 'thumb' }, frame);
    frame.dataset.id = project.id;
    let live = false;
    const show = (scripts) => {
      live = scripts;
      frame.setAttribute('sandbox', scripts ? 'allow-scripts' : '');
      frame.srcdoc = scripts ? host.preview(project) : host.still(project);
    };
    box.show = () => { if (!frame.srcdoc) show(false); };
    box.hover = (on) => { if (on !== live && /<script/i.test(host.still(project))) show(on); };
    return box;
  }

  function fit(box) {
    const frame = box.firstChild;
    const scale = box.clientWidth / 1200;
    if (scale) frame.style.transform = 'scale(' + scale + ')';
  }

  function card(project) {
    const preview = thumb(project);
    const open = () => { close(); host.open(project); };
    const act = (label, title, fn) => h('button', { title, 'aria-label': title, onclick: fn }, label);
    const wrap = h('div', { class: 'thumb-wrap' }, preview, h('button', { class: 'cover', 'aria-label': 'Открыть ' + project.name, onclick: open }));
    // Кнопка лежит поверх миниатюры, поэтому наведение ловит общий контейнер.
    wrap.addEventListener('mouseenter', () => preview.hover(true));
    wrap.addEventListener('mouseleave', () => preview.hover(false));
    return h('article', { class: 'card' + (project.id === host.currentId() ? ' current' : '') },
      wrap,
      h('div', { class: 'meta' },
        h('span', { class: 'lang-tag' }, Languages.name(project.lang || 'html')),
        h('div', { class: 'title', title: project.name }, project.name),
        tagsOf(project).length ? h('div', { class: 'tags' }, tagsOf(project).map((t) => h('button', { class: 'tag', onclick: () => { filter = t; render(); } }, '#' + t))) : null,
        h('small', {}, new Date(project.updated).toLocaleDateString('ru-RU') + ' · ' + (new Blob([project.code]).size / 1024).toFixed(1) + ' КБ'),
      ),
      h('div', { class: 'acts' },
        act('Открыть', 'Открыть', open),
        h('button', { class: 'star' + (project.fav ? ' on' : ''), title: project.fav ? 'Убрать из избранного' : 'В избранное', 'aria-label': 'Избранное', 'aria-pressed': String(!!project.fav),
          onclick: () => { project.fav = !project.fav; Store.save(project); render(); } }, project.fav ? '★' : '☆'),
        act('#', 'Коллекции', () => UI.ask('Коллекции через запятую (например: работа, лендинги)', tagsOf(project).join(', ')).then((text) => {
          if (text === null) return;
          project.tags = [...new Set(text.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 8);
          Store.save(project);
          render();
        })),
        act('✎', 'Переименовать', () => UI.ask('Новое название', project.name).then((name) => { if (name) { host.rename(project, name); render(); } })),
        act('⧉', 'Сделать копию', () => {
          const copy = Store.create(project.code, project.name + ' (копия)');
          if (project.lang) copy.lang = project.lang;
          if (project.main) copy.main = project.main;
          if (project.files) copy.files = JSON.parse(JSON.stringify(project.files));
          Store.save(copy);
          render();
        }),
        act('↓', 'Скачать файл', () => host.download(project)),
        act('✕', 'Удалить', async () => {
          if (!await UI.confirm('Удалить «' + project.name + '»? Вернуть будет нельзя.', 'Удалить')) return;
          host.remove(project);
          render();
        }),
      ),
    );
  }

  function render() {
    const query = $('gallerySearch').value.trim().toLowerCase();
    const list = Store.all()
      .filter((p) => !query || p.name.toLowerCase().includes(query) || p.code.toLowerCase().includes(query) || tagsOf(p).some((t) => t.includes(query)))
      .filter((p) => !filter || (filter === '★' ? p.fav : tagsOf(p).includes(filter)));
    renderFilters();
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    const grid = $('galleryGrid');
    if (observer) observer.disconnect();
    grid.textContent = '';
    grid.append(h('button', { class: 'card new', onclick: () => { close(); host.create(); } }, h('b', {}, '+'), 'Новый проект'));
    if (sort === 'fav') list.sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || b.updated - a.updated);
    for (const p of list) grid.append(card(p));
    $('galleryCount').textContent = list.length + ' из ' + Store.all().length;
    observer = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { fit(e.target); e.target.show(); }
    }, { root: grid, rootMargin: '200px' });
    grid.querySelectorAll('.thumb').forEach((t) => observer.observe(t));
  }

  // Фильтры над сеткой: все, избранное и коллекции.
  function renderFilters() {
    const box = $('galleryFilters');
    box.textContent = '';
    const tags = allTags();
    if (filter && filter !== '★' && !tags.includes(filter)) filter = '';
    const chip = (value, label) => h('button', { class: 'chip', 'aria-pressed': String(filter === value), onclick: () => { filter = value; render(); } }, label);
    box.append(chip('', 'Все'), chip('★', '★ Избранное'), ...tags.map((t) => chip(t, '#' + t)));
  }

  function close() { if ($('gallery').open) $('gallery').close(); }

  window.Gallery = {
    init(actions) {
      host = actions;
      $('gallerySearch').addEventListener('input', render);
      $('gallerySort').addEventListener('change', (e) => { sort = e.target.value; render(); });
      $('galleryImport').addEventListener('click', () => { close(); host.importFile(); });
      window.addEventListener('resize', () => { if ($('gallery').open) $('galleryGrid').querySelectorAll('.thumb').forEach(fit); });
      $('gallery').addEventListener('close', () => { $('galleryGrid').textContent = ''; });
    },
    open() {
      $('gallerySearch').value = '';
      filter = '';
      $('gallery').showModal();
      render();
    },
  };
})();
