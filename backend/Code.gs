/**
 * MonoPen: бэкенд на Google Apps Script.
 * Хранит ключи ИИ, проксирует запросы с запасными моделями, сохраняет проекты в Google Drive.
 *
 * Свойства скрипта (Настройки проекта -> Свойства скрипта):
 *   GROQ_API_KEY    обязательно
 *   GEMINI_API_KEY  по желанию, запасной вариант
 *   DAILY_LIMIT     по желанию, запросов к ИИ в сутки (по умолчанию 300)
 *   APP_TOKEN и FOLDER_ID создаёт функция setup()
 */

// Порядок = приоритет. Модели у провайдеров меняются: правьте здесь.
const PROVIDERS = [
  { key: 'GROQ_API_KEY', url: 'https://api.groq.com/openai/v1/chat/completions', model: 'openai/gpt-oss-120b',
    tpm: 8000, extra: { reasoning_effort: 'low', include_reasoning: false } },
  { key: 'GROQ_API_KEY', url: 'https://api.groq.com/openai/v1/chat/completions', model: 'qwen/qwen3.8-27b',
    tpm: 8000, extra: { reasoning_effort: 'none' } },
  { key: 'GROQ_API_KEY', url: 'https://api.groq.com/openai/v1/chat/completions', model: 'openai/gpt-oss-20b',
    tpm: 8000, extra: { reasoning_effort: 'low', include_reasoning: false } },
  { key: 'GEMINI_API_KEY', url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', model: 'gemini-3.8-flash',
    tpm: 100000, extra: { reasoning_effort: 'low' } },
];

const MAX_INPUT_CHARS = 120000;
const MAX_FILE_CHARS = 500000;

/** Запустите один раз из редактора: выдаст права и создаст токен и папку. */
function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('APP_TOKEN')) props.setProperty('APP_TOKEN', Utilities.getUuid().replace(/-/g, ''));
  folder_();
  UrlFetchApp.fetch('https://api.groq.com/', { muteHttpExceptions: true });
  console.log('APP_TOKEN (вставьте в настройки сайта): ' + props.getProperty('APP_TOKEN'));
}

function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    if (p.action === 'load') return json_(load_(p.id));
    return json_({ ok: true, service: 'mono' });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const token = PropertiesService.getScriptProperties().getProperty('APP_TOKEN');
    if (!token || body.token !== token) return json_({ ok: false, error: 'Неверный токен доступа' });
    if (body.action === 'ping') return json_({ ok: true, models: available_().map(function (p) { return p.model; }) });
    if (body.action === 'chat') return json_(chat_(body));
    if (body.action === 'save') return json_(save_(body));
    return json_({ ok: false, error: 'Неизвестное действие' });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function available_() {
  const props = PropertiesService.getScriptProperties();
  return PROVIDERS.filter(function (p) { return props.getProperty(p.key); });
}

function countRequest_() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const props = PropertiesService.getScriptProperties();
    const day = Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd');
    const saved = (props.getProperty('USAGE') || '').split(':');
    const used = saved[0] === day ? Number(saved[1]) : 0;
    const limit = Number(props.getProperty('DAILY_LIMIT') || 300);
    if (used >= limit) throw new Error('Суточный лимит общего ключа исчерпан. Добавьте свой ключ в настройках сайта');
    props.setProperty('USAGE', day + ':' + (used + 1));
    return { used: used + 1, limit: limit };
  } finally {
    lock.releaseLock();
  }
}

function chat_(body) {
  const messages = body.messages;
  const valid = Array.isArray(messages) && messages.length > 0 && messages.length <= 10 && messages.every(function (m) {
    return m && ['system', 'user', 'assistant'].indexOf(m.role) >= 0 && typeof m.content === 'string';
  });
  if (!valid) throw new Error('Неверный формат сообщений');
  const text = messages.map(function (m) { return m.content; }).join('');
  if (text.length > MAX_INPUT_CHARS) throw new Error('Слишком большой запрос');

  const list = available_();
  if (!list.length) throw new Error('В свойствах скрипта нет ключей ИИ');
  const limits = countRequest_();

  const nonAscii = (text.match(/[^\x00-\x7F]/g) || []).length;
  const input = Math.ceil((text.length - nonAscii) / 3.4 + nonAscii / 1.8) + 50;
  const wanted = Math.min(Math.max(Number(body.maxTokens) || 2000, 300), 8000);
  const failures = [];
  let retryAfter = 0;

  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    // Groq считает в лимит и вход, и запрошенный выход.
    const room = Math.min(wanted, p.tpm - input - 100);
    if (room < 500) { failures.push(p.model + ': не влезает в лимит'); continue; }

    const payload = Object.assign({ model: p.model, messages: messages, temperature: 0.1 }, p.extra);
    payload[p.key === 'GROQ_API_KEY' ? 'max_completion_tokens' : 'max_tokens'] = room;

    let res;
    try {
      res = UrlFetchApp.fetch(p.url, {
        method: 'post',
        contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + PropertiesService.getScriptProperties().getProperty(p.key) },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true,
      });
    } catch (err) {
      failures.push(p.model + ': сеть');
      continue;
    }

    const code = res.getResponseCode();
    if (code === 200) {
      const data = JSON.parse(res.getContentText());
      const choice = data.choices && data.choices[0];
      const content = choice && choice.message && choice.message.content;
      if (content) return { ok: true, text: content, finish: choice.finish_reason, model: p.model, usage: data.usage, limits: limits };
      failures.push(p.model + ': пустой ответ');
      continue;
    }
    if (code === 429) {
      const headers = res.getHeaders();
      const wait = Number(headers['retry-after'] || headers['Retry-After']) || 60;
      retryAfter = retryAfter ? Math.min(retryAfter, wait) : wait;
    }
    console.warn(p.model + ' ' + code + ' ' + res.getContentText().slice(0, 300));
    failures.push(p.model + ': ' + code);
  }
  return { ok: false, error: 'ИИ недоступен (' + failures.join(', ') + ')', retryAfter: retryAfter || undefined };
}

function folder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('FOLDER_ID');
  if (id) return DriveApp.getFolderById(id);
  const created = DriveApp.createFolder('mono-projects');
  props.setProperty('FOLDER_ID', created.getId());
  return created;
}

function find_(id) {
  if (!/^[a-f0-9]{32}$/.test(String(id || ''))) return null;
  const files = folder_().getFilesByName(id + '.html');
  return files.hasNext() ? files.next() : null;
}

function save_(body) {
  const code = String(body.code || '');
  if (code.length > MAX_FILE_CHARS) throw new Error('Файл больше 500 000 символов');
  let file = find_(body.id);
  const id = file ? body.id : Utilities.getUuid().replace(/-/g, '');
  if (!file) file = folder_().createFile(id + '.html', code, 'text/html');
  else file.setContent(code);
  file.setDescription(String(body.name || '').slice(0, 100));
  return { ok: true, id: id };
}

// Читать может любой, у кого есть ссылка: id случайный, 32 символа.
function load_(id) {
  const file = find_(id);
  if (!file) return { ok: false, error: 'Проект не найден' };
  return { ok: true, name: file.getDescription(), code: file.getBlob().getDataAsString('UTF-8') };
}
