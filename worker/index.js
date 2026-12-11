/* ============================================================================
 * worker/index.js — Cloudflare Worker / Bale-reachable edge runtime
 * ----------------------------------------------------------------------------
 * 24/7 without any computer being on. Webhook-based (no long polling).
 *
 * Setup (5 minutes, free):
 *   1) wrangler kv namespace create BOT_DATA   → copy the id
 *   2) wrangler kv namespace create PANEL_DATA → copy the id
 *   3) wrangler secret put BOT_TOKEN
 *      wrangler secret put OWNER_ID
 *      wrangler secret put PANEL_KEY
 *      wrangler secret put WEBHOOK_SECRET
 *   4) wrangler deploy            → https://<name>.<account>.workers.dev
 *   5) open https://<url>/setup  → registers the webhook, one click
 *
 * The Worker implements the same bridge contract as server/index.js, so the
 * panel can talk to it via «اتصالات → اتصال سرور».
 * ========================================================================== */

import { createPlatform, json, html, cors } from '../server/lib/platform.js';
import { createClient, tokenLooksValid, maskToken, chunkText } from '../server/lib/baleApi.js';
import { handleUpdate, newBotDoc, runScheduler, normalizeDoc, log } from '../server/bot/engine.js';
import { faNum, jalaliString } from '../server/bot/fa.js';
import { handleBridge } from '../server/bot/bridge.js';

export default {
  async fetch(request, env, ctxInfo) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return cors();

    const plat = createPlatform({ runtime: 'worker', env });
    const TOKEN = String(env.BOT_TOKEN || '').trim();
    const PANEL_KEY = String(env.PANEL_KEY || '').trim();
    const SECRET = String(env.WEBHOOK_SECRET || '').trim();

    /* ---------------------------- health ---------------------------- */
    if (url.pathname === '/health') {
      const ok = Boolean(TOKEN) && tokenLooksValid(TOKEN);
      return json({ ok, status: ok ? 'running' : 'misconfigured', mode: 'webhook', runtime: 'worker', tokenMasked: maskToken(TOKEN), time: new Date().toISOString() }, ok ? 200 : 503);
    }

    /* ---------------------------- setup ----------------------------- */
    if (url.pathname === '/setup' && request.method === 'GET') {
      return html(setupHtml(url.origin, BOOT(TOKEN, SECRET, env)));
    }
    if (url.pathname === '/setup' && request.method === 'POST') {
      if (!tokenLooksValid(TOKEN)) return json({ ok: false, error: 'secret BOT_TOKEN تنظیم نشده است.' }, 400);
      try {
        const client = createClient({ token: TOKEN, apiBase: plat.apiBase });
        const me = await client.getMe();
        await client.deleteWebhook().catch(() => {});
        await client.setWebhook(`${url.origin}/webhook`, SECRET || undefined);
        return json({ ok: true, bot: { id: me.id, username: me.username, name: me.first_name }, webhook: `${url.origin}/webhook` });
      } catch (e) {
        return json({ ok: false, error: e.message }, 400);
      }
    }

    /* ---------------------------- webhook --------------------------- */
    if (url.pathname === '/webhook' && request.method === 'POST') {
      if (SECRET) {
        const got = request.headers.get('x-telegram-bot-api-secret-token') || url.searchParams.get('secret');
        if (got !== SECRET) return new Response('unauthorized', { status: 401 });
      }
      // A misconfigured deployment must be obvious (503), not silently "ok".
      if (!tokenLooksValid(TOKEN)) return json({ ok: false, error: 'BOT_TOKEN نامعتبر یا تنظیم‌نشده است' }, 503);

      const state = await loadState(plat);
      const doc = state.doc;
      const client = createClient({ token: TOKEN, apiBase: plat.apiBase });
      const outbox = [];
      const send = async (m) => {
        const parts = chunkText(m.text, 4000);
        for (let i = 0; i < parts.length; i++) {
          try { await client.sendMessage(m.chatId, parts[i], { rows: i === parts.length - 1 ? m.rows : undefined }); doc.counts.sent = (doc.counts.sent || 0) + 1; }
          catch (e) { doc.counts.errors = (doc.counts.errors || 0) + 1; log(doc, 'error', 'send', e.message); }
        }
        outbox.push(m);
      };

      let update = {};
      try { update = await request.json(); } catch { return json({ ok: false, error: 'bad json' }, 400); }

      try {
        const res = handleUpdate(plat, doc, update);
        for (const m of res.outbox) await send(m);
        if (doc._broadcastQueue?.length) {
          const q = doc._broadcastQueue.splice(0, doc._broadcastQueue.length);
          for (const item of q) await send(item);
        }
      } catch (e) {
        doc.counts.errors = (doc.counts.errors || 0) + 1;
        log(doc, 'error', 'handler', e.message);
      }
      await saveState(plat, doc, state);
      return new Response('{"ok":true}', { headers: { 'content-type': 'application/json' } });
    }

    /* ------------------------------ API ----------------------------- */
    if (url.pathname.startsWith('/api/')) {
      const state = await loadState(plat);
      const doc = state.doc;
      const client = tokenLooksValid(TOKEN) ? createClient({ token: TOKEN, apiBase: plat.apiBase }) : null;
      const res = await handleBridge(request, {
        doc, ctx: plat, panelKey: PANEL_KEY,
        persist: () => saveState(plat, doc, state),
        send: async (m) => {
          if (!client) throw new Error('BOT_TOKEN تنظیم نشده');
          const parts = chunkText(m.text, 4000);
          for (let i = 0; i < parts.length; i++) await client.sendMessage(m.chatId, parts[i], { rows: i === parts.length - 1 ? m.rows : undefined });
          doc.counts.sent = (doc.counts.sent || 0) + 1;
        },
        stats: { mode: 'webhook' },
      });
      return res;
    }

    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'content-type': 'text/plain' } });
    return html(dashboardHtml(url.origin, TOKEN, env));
  },

  /* Reminders: a cron trigger in wrangler.toml runs this every 15 minutes */
  async scheduled(event, env, ctx) {
    const plat = createPlatform({ runtime: 'worker', env });
    const TOKEN = String(env.BOT_TOKEN || '').trim();
    if (!tokenLooksValid(TOKEN)) return;
    const state = await loadState(plat);
    const doc = state.doc;
    try {
      const extras = runScheduler(plat, doc, new Date());
      const client = createClient({ token: TOKEN, apiBase: plat.apiBase });
      for (const m of extras) {
        const parts = chunkText(m.text, 4000);
        for (let i = 0; i < parts.length; i++) {
          try { await client.sendMessage(m.chatId, parts[i], { rows: i === parts.length - 1 ? m.rows : undefined }); } catch { /* keep going */ }
        }
      }
      await saveState(plat, doc, state);
    } catch (e) {
      doc.counts.errors = (doc.counts.errors || 0) + 1;
      await saveState(plat, doc, state);
    }
  },
};

/* ------------------------------ state ---------------------------------- */
function BOOT(TOKEN, SECRET, env) {
  return { tokenSet: Boolean(TOKEN), tokenMasked: maskToken(TOKEN), secretSet: Boolean(SECRET), ownerSet: Boolean(env.OWNER_ID) };
}

async function loadState(plat) {
  const stored = await plat.botData.read('state');
  const doc = normalizeDoc(stored || newBotDoc());
  return { doc, stamp: doc.updatedAt || 0 };
}

async function saveState(plat, doc, state) {
  doc.updatedAt = Date.now();
  await plat.botData.write('state', doc);
  state.stamp = doc.updatedAt;
}

/* ------------------------------ html ---------------------------------- */
function setupHtml(origin, boot) {
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>راه‌اندازی ربات — خانوادهٔ مرادپور</title><style>
:root{color-scheme:dark}body{margin:0;font-family:Tahoma,system-ui,sans-serif;background:#071410;color:#e8f5ee;padding:30px 18px}
.wrap{max-width:640px;margin:0 auto}.card{background:#0e211b;border:1px solid #1d3a2e;border-radius:18px;padding:22px;margin-bottom:14px}
h1{font-size:19px;margin:0 0 6px}.sub{color:#8fbfa9;font-size:12px;margin:0 0 16px}
.row{display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px dashed #1d3a2e;font-size:13px}.row:last-child{border:0}
.ok{color:#6ee7b7}.bad{color:#f87171}button{width:100%;padding:14px;margin-top:14px;border:0;border-radius:12px;background:linear-gradient(135deg,#34d399,#047857);color:#04140f;font-weight:700;font-size:14px;cursor:pointer;font-family:inherit}
#out{margin-top:12px;font-size:12.5px;line-height:1.9;white-space:pre-wrap}
code{background:#07120e;border:1px solid #1d3a2e;border-radius:6px;padding:1px 6px;direction:ltr;display:inline-block;font-size:11px}
</style></head><body><div class="wrap">
<div class="card"><h1>🌿 راه‌اندازی ربات همیشه‌روشن</h1>
<p class="sub">این Worker روی لبه اجرا می‌شود و تا وقتی حساب کلادفلر فعال است، خاموش نمی‌شود.</p>
<div class="row"><span>توکن ربات</span><span class="${boot.tokenSet ? 'ok' : 'bad'}">${boot.tokenSet ? boot.tokenMasked : 'ثبت نشده — wrangler secret put BOT_TOKEN'}</span></div>
<div class="row"><span>آیدی مالک</span><span class="${boot.ownerSet ? 'ok' : 'bad'}">${boot.ownerSet ? 'ثبت شده' : 'ثبت نشده — wrangler secret put OWNER_ID'}</span></div>
<div class="row"><span>کلید پنل</span><span class="${boot.secretSet ? 'ok' : 'bad'}">${boot.secretSet ? 'ثبت شده' : 'اختیاری'}</span></div>
<button id="go">🔗 ثبت وب‌هوک و روشن کردن ربات</button>
<div id="out"></div></div>
<div class="card"><p class="sub" style="margin:0">آدرس وب‌هوک: <code>${origin}/webhook</code><br>سلامت: <code>${origin}/health</code><br>پنل: <code>x-api-key</code> را با PANEL_KEY برابر بگذارید.</p></div>
</div><script>
document.getElementById('go').onclick = async () => {
  const out = document.getElementById('out'); out.textContent = '⏳ در حال اتصال…';
  try { const r = await fetch('/setup', { method: 'POST' }); const j = await r.json();
    out.textContent = j.ok ? '✅ ربات ' + (j.bot?.name || '') + ' متصل شد.\\nوب‌هوک: ' + j.webhook + '\\n\\nحالا ربات را در بله باز کنید و /start بفرستید.' : '❌ ' + j.error;
  } catch (e) { out.textContent = '❌ ' + e.message; }
};
</script></body></html>`;
}

function dashboardHtml(origin, token, env) {
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ربات خانوادهٔ مرادپور</title><style>
:root{color-scheme:dark}body{margin:0;font-family:Tahoma,system-ui,sans-serif;background:radial-gradient(900px 500px at 85% -10%,#0d3d2c,transparent 60%),#071410;color:#e8f5ee;min-height:100vh;padding:28px 18px}
.wrap{max-width:680px;margin:0 auto}.card{background:#0e211b;border:1px solid #1d3a2e;border-radius:18px;padding:20px;margin-bottom:14px}
h1{font-size:19px;margin:0 0 6px}.sub{color:#8fbfa9;font-size:12px;margin:0 0 14px}
.row{display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px dashed #1d3a2e;font-size:13px}.row:last-child{border:0}
.ok{color:#6ee7b7}.bad{color:#f87171}a{color:#6ee7b7}
code{background:#07120e;border:1px solid #1d3a2e;border-radius:6px;padding:1px 6px;direction:ltr;display:inline-block;font-size:11px}
</style></head><body><div class="wrap">
<div class="card"><h1>🌿 ربات خانوادهٔ مرادپور</h1>
<p class="sub">در حال اجرا روی Cloudflare Workers — بدون سرور، همیشه روشن</p>
<div class="row"><span>توکن</span><span class="${token ? 'ok' : 'bad'}">${token ? maskToken(token) : 'ثبت نشده'}</span></div>
<div class="row"><span>مالک</span><span class="${env.OWNER_ID ? 'ok' : 'bad'}">${env.OWNER_ID ? 'ثبت شده' : 'ثبت نشده'}</span></div>
<div class="row"><span>وب‌هوک</span><span><code>${origin}/webhook</code></span></div>
</div>
<div class="card"><p class="sub" style="margin:0 0 10px">برای اتصال و روشن شدن:</p>
<a href="${origin}/setup">→ صفحهٔ راه‌اندازی</a>
<p class="sub" style="margin:12px 0 0">سلامت: <code>${origin}/health</code></p></div>
</div></body></html>`;
}
