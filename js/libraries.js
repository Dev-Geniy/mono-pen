/* Популярные библиотеки с CDN: добавление и удаление одной кнопкой. Код меняется прямо в <head>. */
(function (root) {
  'use strict';
  const J = 'https://cdn.jsdelivr.net/npm/';
  // [название, описание, пакет (для поиска в коде), ссылки]. Ссылка на .css — стиль, иначе скрипт; объект — карта импортов.
  const LIST = {
    tailwind: ['Tailwind CSS', 'классы вроде p-4 text-xl прямо в разметке', '@tailwindcss/browser@', [J + '@tailwindcss/browser@4.3.5']],
    bootstrap: ['Bootstrap', 'готовые кнопки, сетка, модальные окна', 'bootstrap@', [J + 'bootstrap@5.3.9/dist/css/bootstrap.min.css', J + 'bootstrap@5.3.9/dist/js/bootstrap.bundle.min.js']],
    normalize: ['Normalize.css', 'одинаковые стили во всех браузерах', 'normalize.css@', [J + 'normalize.css@8.0.1/normalize.min.css']],
    animate: ['Animate.css', 'анимации классом animate__bounce', 'animate.css@', [J + 'animate.css@4.1.1/animate.min.css']],
    fontawesome: ['Font Awesome', 'иконки: <i class="fa-solid fa-star">', '@fortawesome/fontawesome-free@', [J + '@fortawesome/fontawesome-free@7.3.1/css/all.min.css']],
    alpine: ['Alpine.js', 'интерактивность атрибутами x-data, x-on', 'alpinejs@', [J + 'alpinejs@3.17.6/dist/cdn.min.js']],
    htmx: ['htmx', 'запросы к серверу атрибутами hx-get', 'htmx.org@', [J + 'htmx.org@2.0.11/dist/htmx.min.js']],
    jquery: ['jQuery', 'классический $(...)', 'jquery@', [J + 'jquery@4.1.0/dist/jquery.min.js']],
    vue: ['Vue 3', 'Vue.createApp({...}).mount("#app")', 'vue@', [J + 'vue@3.5.47/dist/vue.global.prod.js']],
    react: ['React 19', 'import React from "react" в <script type="module">', 'esm.sh/react@', [{ react: 'https://esm.sh/react@19.3.1', 'react-dom/client': 'https://esm.sh/react-dom@19.3.1/client' }]],
    babel: ['Babel', 'JSX в браузере: <script type="text/babel">', '@babel/standalone@', [J + '@babel/standalone@8.1.5/babel.min.js']],
    gsap: ['GSAP', 'плавные анимации gsap.to(...)', 'gsap@', [J + 'gsap@3.15.1/dist/gsap.min.js']],
    anime: ['Anime.js', 'лёгкие анимации anime.animate(...)', 'animejs@', [J + 'animejs@5.0.0/dist/bundles/anime.umd.min.js']],
    aos: ['AOS', 'анимация при прокрутке: data-aos="fade-up"', 'aos@', [J + 'aos@2.3.4/dist/aos.css', J + 'aos@2.3.4/dist/aos.js']],
    swiper: ['Swiper', 'слайдеры и карусели', 'swiper@', [J + 'swiper@14.5.0/swiper-bundle.min.css', J + 'swiper@14.5.0/swiper-bundle.min.js']],
    chart: ['Chart.js', 'графики и диаграммы', 'chart.js@', [J + 'chart.js@4.6.2/dist/chart.umd.min.js']],
    three: ['Three.js', '3D: import * as THREE from "three"', 'three@', [{ three: J + 'three@0.187.0/build/three.module.min.js' }]],
    lodash: ['Lodash', 'утилиты _.debounce, _.groupBy', 'lodash@', [J + 'lodash@4.18.1/lodash.min.js']],
    dayjs: ['Day.js', 'даты: dayjs().format("DD.MM.YYYY")', 'dayjs@', [J + 'dayjs@1.11.23/dayjs.min.js']],
  };

  const tag = (url) => (/\.css(\?|$)/.test(url)
    ? '<link rel="stylesheet" href="' + url + '">'
    : '<script src="' + url + '"></script>');

  const MAP_RE = /<script type="importmap">([\s\S]*?)<\/script>/i;

  const has = (html, id) => String(html).includes(LIST[id][2]);

  // Вставка перед </head> (или в начало файла) с отступом соседних строк.
  function insertInHead(html, lines) {
    const m = html.match(/<\/head>/i);
    if (!m) return lines.join('\n') + '\n' + html;
    const before = html.slice(0, m.index);
    const indent = (before.match(/\n([ \t]*)[^\n]*$/) || [])[1] || '';
    const pad = /<\/head>/i.test(html) && /\n[ \t]*$/.test(before) ? indent + '  ' : '  ';
    const head = before.replace(/[ \t]*$/, '');
    return head + lines.map((l) => pad + l + '\n').join('') + indent + html.slice(m.index);
  }

  function add(html, id) {
    if (!LIST[id] || has(html, id)) return html;
    const urls = LIST[id][3];
    let out = html;
    const lines = [];
    for (const u of urls) {
      if (typeof u === 'string') { lines.push(tag(u)); continue; }
      const m = out.match(MAP_RE);
      if (m) {
        let map;
        try { map = JSON.parse(m[1]); } catch (e) { map = { imports: {} }; }
        map.imports = Object.assign(map.imports || {}, u);
        out = out.replace(MAP_RE, '<script type="importmap">' + JSON.stringify(map) + '</script>');
      } else lines.push('<script type="importmap">' + JSON.stringify({ imports: u }) + '</script>');
    }
    return lines.length ? insertInHead(out, lines) : out;
  }

  function remove(html, id) {
    if (!LIST[id]) return html;
    const key = LIST[id][2];
    let out = String(html).split('\n').filter((l) => !(l.includes(key) && /<(script|link)\b/i.test(l) && !/importmap/i.test(l))).join('\n');
    const m = out.match(MAP_RE);
    if (m && (m[1].includes(key) || LIST[id][3].some((u) => typeof u === 'object'))) {
      let map;
      try { map = JSON.parse(m[1]); } catch (e) { return out; }
      const own = LIST[id][3].filter((u) => typeof u === 'object').flatMap((u) => Object.keys(u));
      for (const name of own) delete map.imports[name];
      out = Object.keys(map.imports || {}).length
        ? out.replace(MAP_RE, '<script type="importmap">' + JSON.stringify(map) + '</script>')
        : out.split('\n').filter((l) => !/<script type="importmap">/i.test(l)).join('\n');
    }
    return out;
  }

  const api = { LIST, has, add, remove };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Libraries = api;
})(typeof self !== 'undefined' ? self : this);
