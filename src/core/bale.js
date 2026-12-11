/* ============================================================================
 * Bale Bot API client
 * ----------------------------------------------------------------------------
 * Bale exposes a Telegram-compatible Bot API at https://tapi.bale.ai/bot<token>
 * Since GitHub Pages cannot set Access-Control headers, requests are proxied
 * through a CORS-friendly raw proxy. The proxy is chosen in one place so it
 * can be swapped without touching the rest of the app.
 * ========================================================================== */

import { BALE_API, PROXY_BASE, PLATFORMS } from '../config.js';
import { enNum } from './util.js';
import { loadBridgeConfig } from './bridge.js';

/**
 * Transport strategy (in order):
 *   1. `relay`  — the always-on server (recommended): the server owns the token
 *                 and talks to Bale. No public proxy, no CORS, token never in a
 *                 third-party URL.
 *   2. `direct` — only when Bale itself allows the origin (rare in browsers).
 *   3. `proxy`  — last resort public CORS proxy; OFF by default because it
 *                 leaks the token into a third-party query string.
 *
 * Why this matters: GitHub Pages cannot set CORS headers, and Bale's Bot API
 * does not send Access-Control-Allow-Origin. Routing through random public
 * proxies is both unreliable (the "many errors" users see) and unsafe.
 */
export const TRANSPORT = { RELAY: 'relay', DIRECT: 'direct', PROXY: 'proxy' };

export class BaleError extends Error {
  constructor(message, code = 'api', payload = null) {
    super(message);
    this.name = 'BaleError';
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

/** Convert keyboard markup: array of rows of {text, url|web_app} objects. */
export function toBaleKeyboard(rows) {
  if (!Array.isArray(rows)) return undefined;
  const kb = rows
    .map((row) => row.filter(Boolean).map((b) => {
      if (!b || !b.text) return null;
      const btn = { text: String(b.text).slice(0, 64) };
      if (b.url) btn.url = b.url;
      else if (b.cb) btn.callback_data = String(b.cb).slice(0, 64);
      return btn;
    }).filter(Boolean))
    .filter((row) => row.length);
  if (!kb.length) return undefined;
  return { inline_keyboard: kb };
}

export function platformBase(platform) {
  return (PLATFORMS[platform] || PLATFORMS.bale).api;
}

export function createBaleClient({ token, proxy = false, transport, timeout = 22000, base, relayKey } = {}) {
  const tkn = normalizeToken(token);
  const apiBase = base || BALE_API;

  const bridgeCfg = loadBridgeConfig();
  const relayUrl = String(bridgeCfg.url || '').trim().replace(/\/+$/, '');
  const relaySecret = String(relayKey || bridgeCfg.key || '').trim();
  const mode = transport || (relayUrl ? TRANSPORT.RELAY : proxy ? TRANSPORT.PROXY : TRANSPORT.DIRECT);

  function endpoint(method) {
    const url = `${apiBase}${tkn}/${method}`;
    return mode === TRANSPORT.PROXY ? PROXY_BASE + encodeURIComponent(url) : url;
  }

  /** Talk to Bale through the deployed server (token stays on the server). */
  async function callRelay(method, params, opts) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeout || timeout);
    try {
      const res = await fetch(`${relayUrl}/api/bale`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(relaySecret ? { 'x-api-key': relaySecret } : {}) },
        body: JSON.stringify({ method, params }),
        signal: ctrl.signal,
      });
      const data = await res.json().catch(() => ({ ok: false, error: `پاسخ نامعتبر از سرور (${res.status})` }));
      if (!data.ok) {
        const code = res.status === 503 ? 'notoken' : res.status === 401 ? 'auth' : 'api';
        throw new BaleError(data.error || 'پاسخ ناموفق از سرور', code, data);
      }
      return data.result;
    } catch (e) {
      if (e.name === 'AbortError') throw new BaleError('سرور در زمان مقرر پاسخ نداد.', 'timeout');
      if (e instanceof BaleError) throw e;
      if (/Failed to fetch|NetworkError|load failed/i.test(e.message || '')) {
        throw new BaleError('اتصال به سرور برقرار نشد. آدرس سرور و روشن‌بودن آن را بررسی کنید.', 'relay', e);
      }
      throw new BaleError(e.message || 'خطای نامشخص در تماس با سرور', 'network', e);
    } finally {
      clearTimeout(timer);
    }
  }

  async function call(method, params = {}, opts = {}) {
    if (mode === TRANSPORT.RELAY) {
      if (method === 'getUpdates') {
        throw new BaleError('دریافت پیام‌ها روی سرور انجام می‌شود، نه در مرورگر.', 'server-owned');
      }
      return callRelay(method, params, opts);
    }
    if (!tkn) throw new BaleError('توکن ربات تنظیم نشده است.', 'no-token');
    // Send parameters both as JSON body and query string: plain-curl proxies
    // then forward GET-only and still deliver valid requests.
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null || typeof v === 'object') continue;
      qs.set(k, String(v));
    }
    const qstr = qs.toString();
    const url = endpoint(method) + (qstr ? '?' + qstr : '');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeout || timeout);
    try {
      const res = await fetch(url, {
        method: 'POST',
        body: JSON.stringify(params),
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
      });
      const scope = Number(res.headers.get('X-Final-Scope-Code') || 0);
      const text = await res.text();
      let data;
      try { data = JSON.parse(text); } catch {
        // Bale may return scalar values for some methods
        const trimmed = text.trim().replace(/^"|"$/g, '');
        if (trimmed === 'true') data = { ok: true, result: true };
        else if (trimmed === 'false') data = { ok: false };
        else data = { ok: res.ok, raw: text };
      }
      if (!res.ok) {
        if (scope === 15) throw new BaleError('دسترسی از مبدأ (CORS) رد شد. پراکسی را تغییر دهید.', 'cors', data);
        if (scope === 10 || scope === 11) throw new BaleError('توکن ربات معتبر نیست یا ربات حذف شده است.', 'token', data);
        throw new BaleError(data?.description || `خطای شبکه (${res.status})`, 'http', data);
      }
      if (!data.ok) throw new BaleError(data.description || 'پاسخ ناموفق از بله', 'api', data);
      return data.result;
    } catch (e) {
      if (e.name === 'AbortError') throw new BaleError('پاسخی از بله دریافت نشد (timeout).', 'timeout');
      if (e instanceof BaleError) throw e;
      throw new BaleError(e.message || 'خطای نامشخص در تماس با بله', 'network', e);
    } finally {
      clearTimeout(timer);
    }
  }

  const client = {
    token: tkn,
    transport: mode,
    call,
    getMe: () => call('getMe'),
    getUpdates: (offset = 0, limit = 100, timeoutSec = 0) =>
      call('getUpdates', { offset: offset || undefined, limit, timeout: timeoutSec }, { query: null }),
    sendMessage: (chat_id, text, extra = {}) => {
      const body = { chat_id: String(chat_id), text };
      if (extra.reply_to_message_id) body.reply_to_message_id = extra.reply_to_message_id;
      const kb = toBaleKeyboard(extra.keyboard);
      if (kb) body.reply_markup = kb;
      return call('sendMessage', body);
    },
    sendPhoto: (chat_id, photo, caption = '', extra = {}) => {
      const body = { chat_id: String(chat_id), photo };
      if (caption) body.caption = caption;
      const kb = toBaleKeyboard(extra.keyboard);
      if (kb) body.reply_markup = kb;
      return call('sendPhoto', body);
    },
    getChat: (chat_id) => call('getChat', { chat_id: String(chat_id) }),
    setWebhook: (url) => call('setWebhook', { url }),
    deleteWebhook: () => call('deleteWebhook'),
    getWebhookInfo: () => call('getWebhookInfo'),
    sendChatAction: (chat_id, action = 'typing') => call('sendChatAction', { chat_id: String(chat_id), action }),
    setMyCommands: (commands) => call('setMyCommands', { commands }),
  };

  return client;
}

/** Parse an ID input using either Persian or Latin digits. */
export function parseId(raw) {
  return enNum(String(raw || '').trim().replace(/^@/, ''));
}

export async function gatherDiagnostics(token) {
  const report = { startedAt: Date.now(), steps: [] };
  const client = createBaleClient({ token });
  const push = (name, ok, detail) => report.steps.push({ name, ok, detail, at: Date.now() });
  push('بررسی ساختار توکن', tokenLooksValid(token), tokenLooksValid(token) ? 'ساختار استاندارد' : 'ظاهر توکن معمول نیست');
  if (!tokenLooksValid(token)) {
    push('ارتباط با بله', false, 'توکن نامعتبر — ادامهٔ تست متوقف شد');
    return report;
  }
  push('ارتباط با بله (getMe)', true, 'در حال تلاش…');
  report.steps[report.steps.length - 1].ok = false;
  try {
    const me = await client.getMe();
    const last = report.steps[report.steps.length - 1];
    last.ok = true;
    last.detail = `ربات: ${me.first_name || me.username || me.id}`;
    report.me = me;
  } catch (e) {
    const last = report.steps[report.steps.length - 1];
    last.ok = false;
    last.detail = e.message;
    report.error = e.code;
  }
  return report;
}
