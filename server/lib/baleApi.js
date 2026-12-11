/* ============================================================================
 * server/lib/baleApi.js — Bot API client for the always-on server
 * Node.js uses native fetch; Cloudflare Workers also have fetch.
 * No proxy needed (server-to-server, CORS is irrelevant).
 * ========================================================================== */

export class ApiError extends Error {
  constructor(message, code = 'api', payload = null) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.payload = payload;
  }
}

export function normalizeToken(token) {
  return String(token || '').trim().replace(/^bot/i, '').replace(/\s+/g, '');
}

export function tokenLooksValid(token) {
  return /^\d{5,}:[A-Za-z0-9_-]{20,}$/.test(normalizeToken(token));
}

export function maskToken(token) {
  const t = normalizeToken(token);
  if (!t) return '—';
  if (t.length < 12) return '••••';
  return `${t.slice(0, 6)}••••••${t.slice(-4)}`;
}

/** Convert rows of {text, cb|url} to an inline keyboard. */
export function keyboard(rows) {
  if (!Array.isArray(rows) || !rows.length) return undefined;
  const kb = rows
    .map((row) => row.filter(Boolean).map((b) => {
      if (!b || !b.text) return null;
      const btn = { text: String(b.text).slice(0, 64) };
      if (b.url) btn.url = b.url;
      else if (b.cb) btn.callback_data = String(b.cb).slice(0, 64);
      else return null;
      return btn;
    }).filter(Boolean))
    .filter((r) => r.length);
  return kb.length ? { inline_keyboard: kb } : undefined;
}

export function createClient({ token, apiBase, timeout = 25000, fetchImpl = globalThis.fetch }) {
  const tkn = normalizeToken(token);
  if (!tkn) throw new ApiError('توکن ربات تنظیم نشده است.', 'no-token');
  if (!apiBase) throw new ApiError('آدرس API مشخص نشده.', 'no-base');

  async function call(method, params = {}, { retries = 2 } = {}) {
    let attempt = 0;
    let lastErr = null;
    while (attempt <= retries) {
      attempt++;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeout);
      try {
        const res = await fetchImpl(`${apiBase}${tkn}/${method}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(params),
          signal: ctrl.signal,
        });
        const raw = await res.text();
        let data;
        try { data = JSON.parse(raw); }
        catch { data = { ok: res.ok, raw }; }
        if (res.status === 401 || res.status === 404 && /not found/i.test(raw)) throw new ApiError('توکن ربات نامعتبر است یا ربات حذف شده.', 'token', data);
        if (res.status === 429) { lastErr = new ApiError('محدودیت نرخ بله (429). تلاش دوباره.', 'rate', data); await sleep(1200 * attempt); continue; }
        if (!res.ok) throw new ApiError(data.description || `خطای سرور (${res.status})`, 'http', data);
        if (!data.ok) throw new ApiError(data.description || 'پاسخ ناموفق', 'api', data);
        return data.result;
      } catch (e) {
        if (e.name === 'AbortError') lastErr = new ApiError('پاسخی از سرور پیام‌رسان دریافت نشد (timeout).', 'timeout');
        else if (e instanceof ApiError) lastErr = e;
        else lastErr = new ApiError(e.message || 'خطای شبکه', 'network');
        const retriable = ['timeout', 'network', 'rate'].includes(lastErr.code);
        if (!retriable || attempt > retries) throw lastErr;
        await sleep(500 * attempt * attempt);
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastErr || new ApiError('خطای نامشخص', 'unknown');
  }

  const client = {
    token: tkn,
    call,
    getMe: () => call('getMe'),
    getUpdates: (offset = 0, limit = 100, timeoutSec = 0) =>
      call('getUpdates', { offset: offset || undefined, limit, timeout: timeoutSec }, { retries: 1 }),
    sendMessage: (chatId, textValue, extra = {}) => {
      const body = { chat_id: String(chatId), text: String(textValue).slice(0, 4000) };
      if (extra.replyTo) body.reply_to_message_id = extra.replyTo;
      const kb = extra.rows ? keyboard(extra.rows) : extra.keyboard;
      if (kb) body.reply_markup = kb;
      return call('sendMessage', body);
    },
    sendPhoto: (chatId, photo, caption = '') => call('sendPhoto', { chat_id: String(chatId), photo, caption: String(caption).slice(0, 1000) }),
    setWebhook: (url, secretToken) => call('setWebhook', { url, ...(secretToken ? { secret_token: secretToken } : {}) }),
    deleteWebhook: () => call('deleteWebhook'),
    getWebhookInfo: () => call('getWebhookInfo'),
    answerCallback: (id, textValue = '') => call('answerCallbackQuery', { callback_query_id: id, ...(textValue ? { text: textValue } : {}) }, { retries: 0 }),
    setMyCommands: (commands) => call('setMyCommands', { commands }),
    getChat: (chatId) => call('getChat', { chat_id: String(chatId) }),
  };
  return client;
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Split long text on word boundaries, preserving a max length. */
export function chunkText(value, size = 4000) {
  const textValue = String(value ?? '');
  if (textValue.length <= size) return [textValue];
  const out = [];
  let rest = textValue;
  while (rest.length > size) {
    let cut = rest.lastIndexOf('\n', size);
    if (cut < size * 0.5) cut = rest.lastIndexOf(' ', size);
    if (cut < size * 0.5) cut = size;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^\n/, '');
  }
  if (rest.trim()) out.push(rest);
  return out;
}
