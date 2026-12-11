/* ============================================================================
 * server/api.js — the browser <-> always-on server bridge
 * ----------------------------------------------------------------------------
 * The panel is static (GitHub Pages) and cannot keep a bot alive. A deployed
 * server/Worker can. This module talks to it using the documented contract.
 * ========================================================================== */

const STORE_KEY = 'moradpour_server_bridge_v1';

export function loadBridgeConfig() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); }
  catch { return {}; }
}

export function saveBridgeConfig(cfg) {
  localStorage.setItem(STORE_KEY, JSON.stringify(cfg || {}));
}

function clean(url) {
  return String(url || '').trim().replace(/\/+$/, '').replace(/\/api$/, '');
}

async function req(cfg, path, { method = 'GET', body } = {}) {
  const base = clean(cfg.url);
  if (!base) throw new Error('آدرس سرور تنظیم نشده است.');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), Number(cfg.timeout || 12000));
  try {
    const res = await fetch(`${base}${path}`, {
      method,
      signal: ctrl.signal,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(cfg.key ? { 'x-api-key': cfg.key } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { data = { ok: false, error: text.slice(0, 200) }; }
    if (!res.ok) throw new Error(data.error || `خطای سرور (${res.status})`);
    return data;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('سرور در زمان مقرر پاسخ نداد.');
    if (/Failed to fetch|NetworkError|load failed/i.test(e.message)) {
      throw new Error('اتصال برقرار نشد — آدرس، HTTPS و روشن‌بودن سرور را بررسی کنید.');
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export const bridge = {
  /** Public health probe; returns { ok, status, members, pending, ... } */
  health: (cfg) => req(cfg, '/health'),
  status: (cfg) => req(cfg, '/api/status'),
  state: (cfg) => req(cfg, '/api/state'),
  send: (cfg, chatId, text) => req(cfg, '/api/send', { method: 'POST', body: { chatId, text } }),
  broadcast: (cfg, text) => req(cfg, '/api/broadcast', { method: 'POST', body: { text } }),
  approve: (cfg, id) => req(cfg, '/api/approve', { method: 'POST', body: { id } }),
  reject: (cfg, id) => req(cfg, '/api/reject', { method: 'POST', body: { id } }),
  sync: (cfg, payload) => req(cfg, '/api/sync', { method: 'POST', body: payload }),
  /** Server-side Bot API relay: the server holds the token, the browser does not. */
  bale: async (cfg, method, params = {}) => {
    const data = await req(cfg, '/api/bale', { method: 'POST', body: { method, params } });
    return data.result;
  },
};

/** Error message in plain Persian, safe to show in a toast. */
export function friendlyError(e) {
  const msg = String(e?.message || e || '');
  if (/Failed to fetch|NetworkError|load failed|fetch failed|ERR_NETWORK/i.test(msg)) {
    return 'اتصال برقرار نشد — آدرس سرور، HTTPS بودن و روشن‌بودن آن را بررسی کنید.';
  }
  if (/401/.test(msg)) return 'کلید اتصال (PANEL_KEY) درست نیست.';
  if (/404/.test(msg)) return 'مسیر سرور پیدا نشد — نسخهٔ سرور را به‌روزرسانی کنید.';
  if (/503/.test(msg)) return 'سرور روشن است ولی توکن ربات تنظیم نشده.';
  return msg || 'خطای نامشخص در ارتباط با سرور.';
}
