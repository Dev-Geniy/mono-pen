/* ИИ-провайдеры: свои ключи пользователя, общий ключ площадки, запасные варианты и учёт лимитов. */
(function (root) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const local = isNode ? null : root.UI.local;

  const LIST = {
    groq: {
      name: 'Groq', note: 'Очень быстрый, бесплатно без карты', url: 'https://api.groq.com/openai/v1',
      keyPage: 'https://console.groq.com/keys', limitsPage: 'https://console.groq.com/settings/limits',
      models: ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b'],
      limits: { rpm: 30, rpd: 1000, tpm: 8000, tpd: 200000 }, perRequest: 7700, maxParam: 'max_completion_tokens',
      steps: ['Откройте console.groq.com/keys', 'Войдите через Google или GitHub', 'Нажмите «Create API Key»', 'Скопируйте ключ (начинается с gsk_) и вставьте сюда'],
    },
    gemini: {
      name: 'Google Gemini', note: 'Бесплатно без карты, большой контекст. Запросы бесплатного тарифа Google может использовать для обучения',
      url: 'https://generativelanguage.googleapis.com/v1beta/openai',
      keyPage: 'https://aistudio.google.com/apikey', limitsPage: 'https://aistudio.google.com/rate-limit',
      models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
      limits: {}, perRequest: 32000, maxParam: 'max_tokens',
      steps: ['Откройте aistudio.google.com/apikey', 'Войдите в аккаунт Google', 'Нажмите «Create API key»', 'Скопируйте ключ и вставьте сюда'],
    },
    openrouter: {
      name: 'OpenRouter', note: 'Один ключ к десяткам моделей, есть бесплатные', url: 'https://openrouter.ai/api/v1',
      keyPage: 'https://openrouter.ai/keys', limitsPage: 'https://openrouter.ai/activity',
      models: ['openrouter/free'],
      limits: { rpm: 20, rpd: 50 }, perRequest: 24000, maxParam: 'max_tokens',
      steps: ['Откройте openrouter.ai и зарегистрируйтесь', 'Перейдите на openrouter.ai/keys', 'Нажмите «Create Key»', 'Скопируйте ключ (sk-or-…) и вставьте сюда'],
    },
    mistral: {
      name: 'Mistral', note: 'Европейский провайдер. Условия бесплатного доступа менялись: проверьте в консоли',
      url: 'https://api.mistral.ai/v1',
      keyPage: 'https://console.mistral.ai/api-keys', limitsPage: 'https://admin.mistral.ai/plateforme/limits',
      models: ['mistral-small-latest', 'codestral-latest'],
      limits: {}, perRequest: 24000, maxParam: 'max_tokens',
      steps: ['Откройте console.mistral.ai и зарегистрируйтесь', 'В меню выберите «API Keys»', 'Нажмите «Create new key»', 'Скопируйте ключ сразу (показывается один раз) и вставьте сюда'],
    },
    cerebras: {
      name: 'Cerebras', note: 'Не постоянно бесплатный: пробный кредит, для него нужна карта', url: 'https://api.cerebras.ai/v1',
      keyPage: 'https://cloud.cerebras.ai', limitsPage: 'https://cloud.cerebras.ai',
      models: ['gpt-oss-120b'],
      limits: { rpm: 5, rpd: 0, tpm: 30000, tpd: 1000000 }, perRequest: 24000, maxParam: 'max_completion_tokens',
      steps: ['Откройте cloud.cerebras.ai и зарегистрируйтесь', 'Добавьте способ оплаты, чтобы получить пробный кредит', 'Откройте «API Keys» и создайте ключ', 'Вставьте ключ сюда'],
    },
    custom: {
      name: 'Свой сервер', note: 'Любой OpenAI-совместимый адрес, например Ollama на вашем ПК', url: '',
      keyPage: '', limitsPage: '', models: [], limits: {}, perRequest: 16000, maxParam: 'max_tokens',
      steps: ['Впишите базовый адрес, например http://localhost:11434/v1', 'Впишите имя модели', 'Если сервер требует ключ, вставьте его', 'Для Ollama разрешите сайт переменной OLLAMA_ORIGINS'],
    },
  };

  const estimate = (messages) => root.AI.inputTokens(messages);

  /* ---- настройки пользователя ---- */
  function config() {
    const saved = local.get('providers', {});
    return {
      order: (saved.order || Object.keys(LIST)).filter((id) => LIST[id])
        .concat(Object.keys(LIST).filter((id) => !(saved.order || Object.keys(LIST)).includes(id))),
      items: saved.items || {},
      shared: saved.shared !== false,
    };
  }
  function update(id, patch) {
    const cfg = config();
    cfg.items[id] = Object.assign({}, cfg.items[id], patch);
    local.set('providers', cfg);
  }
  function setShared(on) { const cfg = config(); cfg.shared = on; local.set('providers', cfg); }
  function move(id, dir) {
    const cfg = config();
    const i = cfg.order.indexOf(id), j = i + dir;
    if (j < 0 || j >= cfg.order.length) return;
    [cfg.order[i], cfg.order[j]] = [cfg.order[j], cfg.order[i]];
    local.set('providers', cfg);
  }

  function resolve(id) {
    const base = LIST[id];
    const own = config().items[id] || {};
    return Object.assign({}, base, {
      id, key: (own.key || '').trim(), model: (own.model || base.models[0] || '').trim(),
      url: (own.url || base.url).replace(/\/+$/, ''),
      limits: Object.assign({}, base.limits, own.limits),
      enabled: own.enabled !== false,
    });
  }
  const ready = (p) => p.enabled && p.model && p.url && (p.key || p.id === 'custom');

  // Кого и в каком порядке спрашивать.
  function chain(backend) {
    const list = config().order.map(resolve).filter(ready);
    if (backend && config().shared) list.push({ id: 'shared', name: 'Общий ключ', perRequest: 7700, limits: {} });
    return list;
  }

  /* ---- учёт расхода (только запросы из этого браузера) ---- */
  const today = () => new Date().toISOString().slice(0, 10);
  function usage(id) {
    const all = local.get('usage', {});
    const u = all[id] || {};
    const fresh = u.day === today() ? u : { day: today(), requests: 0, tokens: 0 };
    fresh.recent = (u.recent || []).filter((r) => Date.now() - r.at < 60000);
    fresh.server = u.server;
    return fresh;
  }
  function record(id, tokens, server) {
    const all = local.get('usage', {});
    const u = usage(id);
    u.requests++;
    u.tokens += tokens;
    u.recent.push({ at: Date.now(), tokens });
    if (server) u.server = server;
    all[id] = u;
    local.set('usage', all);
    if (root.dispatchEvent) root.dispatchEvent(new CustomEvent('mono-usage', { detail: id }));
  }

  /* ---- запрос ---- */
  function extras(model) {
    if (/gpt-oss/.test(model)) return { reasoning_effort: 'low' };
    if (/qwen3\.8/.test(model)) return { reasoning_effort: 'none' };
    if (/gemini/.test(model)) return { reasoning_effort: 'low' };
    return {};
  }

  async function direct(p, messages, maxTokens) {
    const input = estimate(messages);
    const room = Math.min(maxTokens, p.perRequest - input);
    if (room < 500) throw Object.assign(new Error('запрос не влезает в лимит'), { next: true });
    const body = Object.assign({ model: p.model, messages, temperature: 0.1 }, p.id === 'custom' ? {} : extras(p.model));
    if (p.id === 'groq' && /gpt-oss/.test(p.model)) body.include_reasoning = false;
    body[p.maxParam] = room;
    const headers = { 'Content-Type': 'application/json' };
    if (p.key) headers.Authorization = 'Bearer ' + p.key;

    let res;
    try {
      res = await fetch(p.url + '/chat/completions', { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
    } catch (e) {
      throw Object.assign(new Error('нет связи (сеть или запрет CORS)'), { next: true });
    }
    const server = {};
    for (const [field, header] of [['requests', 'x-ratelimit-remaining-requests'], ['tokens', 'x-ratelimit-remaining-tokens']]) {
      const v = res.headers.get(header);
      if (v !== null) server[field] = v;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail = (data.error && (data.error.message || data.error)) || (data[0] && data[0].error && data[0].error.message) || res.statusText;
      const reason = res.status === 401 || res.status === 403 ? 'ключ не принят' : res.status === 429 ? 'лимит исчерпан' : String(detail).slice(0, 160);
      throw Object.assign(new Error(reason), { next: true, status: res.status, retryAfter: Number(res.headers.get('retry-after')) || (res.status === 429 ? 60 : 0) });
    }
    const choice = data.choices && data.choices[0];
    const content = choice && choice.message && choice.message.content;
    record(p.id, (data.usage && data.usage.total_tokens) || input + Math.ceil(String(content || '').length / 3.4),
      Object.keys(server).length ? server : undefined);
    if (!content) throw Object.assign(new Error('пустой ответ'), { next: true });
    const text = typeof content === 'string' ? content : content.map((c) => c.text || '').join('');
    return { text, finish: choice.finish_reason, model: p.name + ' · ' + p.model };
  }

  /* Пробует провайдеров по очереди. shared: функция запроса к Apps Script. */
  async function call(messages, maxTokens, { backend, shared, onNotice = () => {} }) {
    const list = chain(backend);
    if (!list.length) throw new Error('Нет ключа ИИ. Откройте Настройки → ИИ и добавьте свой бесплатный ключ');
    const failures = [];
    let retryAfter = 0;
    for (const p of list) {
      try {
        if (p.id === 'shared') {
          const data = await shared({ action: 'chat', messages, maxTokens });
          record('shared', (data.usage && data.usage.total_tokens) || estimate(messages), data.limits);
          return { text: data.text, finish: data.finish, model: 'Общий ключ · ' + data.model };
        }
        return await direct(p, messages, maxTokens);
      } catch (e) {
        failures.push(p.name + ': ' + e.message);
        if (e.retryAfter) retryAfter = retryAfter ? Math.min(retryAfter, e.retryAfter) : e.retryAfter;
        onNotice(p.name + ': ' + e.message);
      }
    }
    throw Object.assign(new Error(failures.join('; ')), { retryAfter: retryAfter || undefined });
  }

  async function models(id) {
    const p = resolve(id);
    const res = await fetch(p.url + '/models', { headers: p.key ? { Authorization: 'Bearer ' + p.key } : {}, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(res.status === 401 || res.status === 403 || res.status === 400 ? 'Ключ не принят' : 'Ошибка ' + res.status);
    const data = await res.json();
    return (data.data || data.models || []).map((m) => String(m.id || m.name).replace(/^models\//, '')).sort();
  }

  const api = { LIST, config, update, setShared, move, resolve, ready, chain, usage, call, models };
  if (isNode) module.exports = api;
  else root.Providers = api;
})(typeof self !== 'undefined' ? self : this);
