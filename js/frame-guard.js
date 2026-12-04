/* Страховка: если страница из предпросмотра перешла на адрес редактора, вместо второй копии MonoPen
   показываем понятное сообщение. Подключается первым, до остальных скриптов. */
(function () {
  'use strict';
  let framed = true;
  try { framed = window.top !== window.self; } catch (e) { framed = true; }
  if (!framed) return;
  window.MONO_FRAMED = true;
  try { window.stop(); } catch (e) { /* старые браузеры */ }
  const text = 'Страница из предпросмотра перешла по адресу редактора (ссылка, форма или location в скрипте). Нажмите «Обновить» над предпросмотром.';
  document.documentElement.innerHTML = '<head><meta charset="utf-8"><title>Переход заблокирован</title></head>' +
    '<body style="margin:0;min-height:100vh;display:grid;place-items:center;font:15px/1.6 system-ui,sans-serif;color:#5c5b6c;background:#f6f5fb;text-align:center;padding:24px"><p></p></body>';
  document.querySelector('p').textContent = text;
  try { parent.postMessage({ mono: 1, type: 'warn', text: text }, '*'); } catch (e) { /* нет родителя */ }
})();
