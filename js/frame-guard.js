/* Страховка: если страница из предпросмотра перешла на адрес редактора, вместо второй копии MonoPen
   показываем понятное сообщение. Подключается первым, до остальных скриптов. */
(function () {
  'use strict';
  let framed = true;
  try { framed = window.top !== window.self; } catch (e) { framed = true; }
  if (!framed) return;
  /* Разрешённые сайты, которые могут встроить редактор в свою страницу (например, каталог сервисов).
     Предпросмотр mono сам живёт в рамке другого адреса, поэтому под исключение не попадает. */
  const ALLOWED = ['https://chernov.men'];
  try {
    const anc = window.location.ancestorOrigins;          // Chrome, Edge, Safari
    const parentOrigin = anc && anc.length ? anc[0] : (document.referrer ? new URL(document.referrer).origin : '');
    const nested = anc ? anc.length > 1 : false;           // не вложено ли ещё глубже
    if (!nested && ALLOWED.indexOf(parentOrigin) > -1) return;
  } catch (e) { /* считаем, что не разрешено */ }
  window.MONO_FRAMED = true;
  try { window.stop(); } catch (e) { /* старые браузеры */ }
  const text = 'Страница из предпросмотра перешла по адресу редактора (ссылка, форма или location в скрипте). Нажмите «Обновить» над предпросмотром.';
  document.documentElement.innerHTML = '<head><meta charset="utf-8"><title>Переход заблокирован</title></head>' +
    '<body style="margin:0;min-height:100vh;display:grid;place-items:center;font:15px/1.6 system-ui,sans-serif;color:#5c5b6c;background:#f6f5fb;text-align:center;padding:24px"><p></p></body>';
  document.querySelector('p').textContent = text;
  try { parent.postMessage({ mono: 1, type: 'warn', text: text }, '*'); } catch (e) { /* нет родителя */ }
})();
