/* Скиллы: готовые правила для ИИ, которые добавляются к задаче. */
(function () {
  'use strict';
  const { local } = window.UI;
  // Инструкции на английском экономят токены бесплатного лимита.
  const BUILT_IN = [
    { id: 'mobile', name: 'Адаптация под телефон', rule: 'The page must work at 360px width without horizontal scroll.' },
    { id: 'minimal', name: 'Минимализм', rule: 'Minimal design: neutral colors, generous spacing, no gradients or heavy shadows.' },
    { id: 'a11y', name: 'Доступность', rule: 'Use semantic HTML, labels, alt texts, visible focus, sufficient contrast.' },
    { id: 'seo', name: 'SEO', rule: 'Keep one h1, meaningful title and meta description, semantic structure.' },
    { id: 'vanilla', name: 'Без библиотек', rule: 'Plain HTML, CSS and JavaScript only. No external libraries or CDNs.' },
    { id: 'dark', name: 'Тёмная тема на странице', rule: 'Support dark mode with prefers-color-scheme using CSS variables.' },
    { id: 'comments', name: 'Комментарии на русском', rule: 'Add short code comments in Russian for non-obvious logic.' },
    { id: 'safe', name: 'Безопасный JS', rule: 'Never insert user input with innerHTML; use textContent. Handle errors.' },
  ];
  const state = () => Object.assign({ active: [], custom: [] }, local.get('skills', {}));
  const save = (s) => local.set('skills', s);
  const all = () => BUILT_IN.concat(state().custom);

  window.Skills = {
    all,
    isActive: (id) => state().active.includes(id),
    toggle(id, on) {
      const s = state();
      s.active = s.active.filter((x) => x !== id);
      if (on) s.active.push(id);
      save(s);
    },
    add(name, rule) {
      const s = state();
      const id = 'my-' + Date.now().toString(36);
      s.custom.push({ id, name, rule, custom: true });
      s.active.push(id);
      save(s);
    },
    remove(id) {
      const s = state();
      s.custom = s.custom.filter((x) => x.id !== id);
      s.active = s.active.filter((x) => x !== id);
      save(s);
    },
    rules: () => all().filter((k) => state().active.includes(k.id)).map((k) => k.rule),
    count: () => all().filter((k) => state().active.includes(k.id)).length,
  };
})();
