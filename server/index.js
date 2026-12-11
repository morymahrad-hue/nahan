#!/usr/bin/env node
/* ============================================================================
 * server/index.js — always-on family bot (Node.js 18+, zero dependencies)
 * ----------------------------------------------------------------------------
 *   BOT_TOKEN=123:AA... OWNER_ID=123456789 node server/index.js
 *
 * Modes (auto):
 *   • webhook  — if PUBLIC_URL is set: registers a webhook and serves HTTP
 *   • polling  — otherwise: long-polls tapi.bale.ai (works behind NAT)
 *
 * Endpoints:
 *   GET  /            → dashboard (status + API docs)
 *   GET  /health      → JSON health for uptime robots (Render, Fly, Koyeb…)
 *   GET  /api/status  → JSON status
 *   POST /webhook     → update receiver (set automatically)
 *   POST /api/*       → panel bridge (requires x-api-key)
 * ========================================================================== */

import { createServer } from 'node:http';
import { createPlatform, json, html, cors, text, sha256Hex } from './lib/platform.js';
import { createClient, normalizeToken, tokenLooksValid, maskToken, chunkText } from './lib/baleApi.js';
import {
  handleUpdate, newBotDoc, runScheduler, pollLoop, log, isAdmin, isManager, normalizeDoc,
} from './bot/engine.js';
import { faNum, jalaliString, todayKey } from './bot/fa.js';

/* --------------------------------- config -------------------------------- */
const env = process.env;
const PORT = Number(env.PORT || 8080);
const DATA_DIR = env.DATA_DIR || './data';
const PUBLIC_URL = String(env.PUBLIC_URL || '').replace(/\/$/, '');
const TOKEN = normalizeToken(env.BOT_TOKEN || '');
const OWNER_ID = String(env.OWNER_ID || '').trim();
const PANEL_KEY = String(env.PANEL_KEY || '').trim();

const ctx = createPlatform({ runtime: 'node', env: { ...env, BOT_TOKEN: TOKEN, OWNER_ID, PANEL_KEY }, dataDir: DATA_DIR });
const startedAt = Date.now();
const stats = { ticks: 0, sent: 0, failed: 0, lastError: '', lastTickAt: 0, mode: PUBLIC_URL ? 'webhook' : 'polling' };

/* --------------------------------- client -------------------------------- */
let client = null;
let activeToken = TOKEN;
function getClient() {
  if (!client) client = createClient({ token: activeToken || TOKEN, apiBase: ctx.apiBase });
  return client;
}
/** Switch to the token the panel supplied (unless env BOT_TOKEN is set). */
function reloadClient(doc) {
  const next = TOKEN || String(doc?.settings?.botToken || '').trim();
  if (!next || next === activeToken) return;
  activeToken = next;
  client = null;
  log(doc, 'info', 'runtime', 'کلاینت ربات با توکن جدید بازسازی شد');
}
function tokenReady() {
  return tokenLooksValid(TOKEN) || tokenLooksValid(String(docCache?.settings?.botToken || ''));
}

/* ------------------------------- persistence ----------------------------- */
let docCache = null;
let writing = false;
async function loadBotDoc() {
  if (docCache) return docCache;
  const stored = await ctx.botData.read('state');
  // Always normalize: state can come from an older version, a hand-imported
  // file, or the `bot-state` branch — missing collections must not crash us.
  docCache = normalizeDoc(stored && typeof stored === 'object' ? stored : newBotDoc());
  if (!docCache.seen || typeof docCache.seen !== 'object' || Array.isArray(docCache.seen)) docCache.seen = {};
  reloadClient(docCache);
  return docCache;
}
async function persist(doc) {
  if (writing) return;
  writing = true;
  try {
    const doc2 = await loadBotDoc();
    if (!doc2.seen || typeof doc2.seen !== 'object' || Array.isArray(doc2.seen)) doc2.seen = {};
    doc2.updatedAt = Date.now();
    doc2.counts.sent = stats.sent;
    doc2.offsets = { ...(doc2.offsets || {}), [ctx.platformId]: offset };
    doc2.offset = offset; // legacy field
    await ctx.botData.write('state', doc2);
  } finally {
    writing = false;
  }
}

/**
 * Offset safety.
 * Update ids are monotonically increasing per bot, but a persisted offset can
 * belong to a *different* environment (fresh token, imported state, reset
 * server). If such an offset is ahead of the live stream, every new message
 * would be silently ignored. To make that impossible we always resume from 0
 * and de-duplicate on update_id instead of trusting a saved cursor.
 */
const SEEN_LIMIT = 800;
const SEEN_TTL_MS = 15 * 60 * 1000; // de-duplication window, not a permanent record
/**
 * De-duplicate by update_id, but only inside a short window. A permanent list
 * would be wrong in two very real cases: adding a *new* token to an existing
 * state file, and a platform that recycles update ids — both would silently
 * swallow fresh messages. Within the window, replays are filtered.
 */
function markSeen(doc, id) {
  if (typeof id !== 'number') return false;
  const now = Date.now();
  if (!doc.seen || typeof doc.seen !== 'object' || Array.isArray(doc.seen)) doc.seen = {};
  let hits = 0;
  for (const [key, ts] of Object.entries(doc.seen)) {
    if (now - ts > SEEN_TTL_MS) delete doc.seen[key];
    else hits++;
  }
  if (doc.seen[id]) return true;
  doc.seen[id] = now;
  if (hits > SEEN_LIMIT) {
    // drop the oldest half to bound the document
    const sorted = Object.entries(doc.seen).sort((a, b) => a[1] - b[1]);
    for (const [key] of sorted.slice(0, Math.ceil(sorted.length / 2))) delete doc.seen[key];
  }
  return false;
}

/** Update ids belong to a specific bot (token). If the token changes, saved
 * cursors and the de-duplication window are meaningless and would hide new
 * messages — so they are reset. */
async function scopeCursorToToken(doc) {
  const fingerprint = (await sha256Hex(TOKEN)).slice(0, 12);
  const changed = Boolean(doc.botKey && doc.botKey !== fingerprint);
  if (changed) {
    console.warn('⚠️  توکن تغییر کرده — cursor و پنجرهٔ تکراری‌ها بازنشانی شد.');
    log(doc, 'warn', 'runtime', 'توکن ربات تغییر کرد؛ offset/seen بازنشانی شد');
    doc.seen = {};
    doc.offset = 0;
    doc.offsets = {};
  }
  doc.botKey = fingerprint;
  return changed;
}

async function reconcileOffset(doc) {
  await scopeCursorToToken(doc);
  const saved = Number(doc.offsets?.[ctx.platformId] ?? doc.offset ?? 0) || 0;
  if (!doc.seen || typeof doc.seen !== 'object' || Array.isArray(doc.seen)) doc.seen = {};
  // Start from the head of the queue. The Bot API drops updates that were
  // already confirmed by a previous offset, so nothing is replayed in practice;
  // `seen` covers the rest. A saved cursor is therefore never trusted blindly
  // (it may belong to another environment and would swallow new messages).
  offset = 0;
  if (saved > 0) log(doc, 'info', 'runtime', `از سر صف شروع شد (cursor قبلی ${saved}) — تکراری‌ها با update_id فیلتر می‌شوند`);
  return saved;
}

/* --------------------------------- sending ------------------------------- */
const sendQueue = [];
let sending = false;
function enqueue(chatId, textValue, rows) {
  sendQueue.push({ chatId: String(chatId), text: textValue, rows });
}

async function sendOne({ chatId, text: textValue, rows }) {
  const parts = chunkText(textValue, 4000);
  for (let i = 0; i < parts.length; i++) {
    await getClient().sendMessage(chatId, parts[i], { rows: i === parts.length - 1 ? rows : undefined });
    stats.sent++;
    await sleep(90);
  }
}

async function pumpQueue() {
  if (sending) return;
  sending = true;
  try {
    while (sendQueue.length) {
      const job = sendQueue.shift();
      for (let attempt = 0; attempt < 3; attempt++) {
        try { await sendOne(job); break; }
        catch (e) {
          stats.failed++;
          stats.lastError = e.message;
          if (attempt === 2) console.error(`✗ send ${job.chatId}: ${e.message}`);
          else await sleep(400 * (attempt + 1));
        }
      }
    }
  } finally { sending = false; }
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

/** Process one raw update (shared by polling & webhook). */
export async function processUpdate(update) {
  const doc = await loadBotDoc();
  const res = handleUpdate(ctx, doc, update);
  for (const m of res.outbox) enqueue(m.chatId, m.text, m.rows);
  if (doc._broadcastQueue?.length) {
    const q = doc._broadcastQueue.splice(0, doc._broadcastQueue.length);
    for (const item of q) enqueue(item.chatId, item.text);
  }
  await pumpQueue();
  await persist(doc);
  return res;
}

/* --------------------------------- polling ------------------------------- */
let offset = 0;
let polling = true;

async function pollOnce() {
  const tickStart = Date.now();
  const doc = await loadBotDoc();
  const updates = await getClient().getUpdates(offset, 60, 25);
  if (Array.isArray(updates) && updates.length) {
    for (const u of updates) {
      if (typeof u.update_id !== 'number') { stats.lastError = 'update بدون update_id نادیده گرفته شد'; continue; }
      if (markSeen(doc, u.update_id)) { stats.duplicates = (stats.duplicates || 0) + 1; continue; }
      try { await processUpdate(u); }
      catch (e) { doc.counts.errors = (doc.counts.errors || 0) + 1; log(doc, 'error', 'handler', e.message); stats.lastError = e.message; }
      if (u.update_id >= offset) offset = u.update_id + 1;
      doc.offset = offset;
    }
    await persist(doc);
  }
  // Never tight-loop: the Bot API long-poll already waits, but a fast local or
  // edge endpoint must not turn this into a CPU spin.
  await sleep(Math.max(60, 250 - (Date.now() - tickStart)));
  stats.lastTickAt = Date.now();
  stats.ticks++;
}

async function pollingLoop() {
  let backoff = 0;
  while (polling) {
    try {
      await pollOnce();
      backoff = 0;
      stats.lastError = '';
    } catch (e) {
      stats.lastError = e.message;
      if (e.code === 'token' || e.code === 'no-token') {
        console.error(`✗ ${e.message}`);
        console.error('  → BOT_TOKEN را بررسی کنید (متغیر محیطی).');
        await sleep(8000);
      } else {
        backoff = Math.min(15000, backoff ? backoff * 1.7 : 800);
        await sleep(backoff);
      }
    }
    // periodic jobs every ~4 minutes
    if (stats.ticks && stats.ticks % 10 === 0) {
      try {
        const doc = await loadBotDoc();
        const extras = runScheduler(ctx, doc);
        for (const m of extras) enqueue(m.chatId, m.text, m.rows);
        await pumpQueue();
        await persist(doc);
      } catch (e) { stats.lastError = e.message; }
    }
  }
}

/* -------------------------------- webhook -------------------------------- */
async function setupWebhook() {
  if (!PUBLIC_URL) return;
  const url = `${PUBLIC_URL}/webhook`;
  const secret = String(env.WEBHOOK_SECRET || '').trim();
  try {
    await getClient().deleteWebhook().catch(() => {});
    await getClient().setWebhook(url, secret || undefined);
    log(await loadBotDoc(), 'info', 'webhook', `webhook ثبت شد: ${url}`);
    console.log(`🔗 webhook registered → ${url}`);
  } catch (e) {
    console.error(`✗ setWebhook failed: ${e.message}`);
  }
}

/* --------------------------------- panel API ----------------------------- */
function authorized(req) {
  if (!PANEL_KEY) return false;
  const key = req.headers['x-api-key'] || req.headers.authorization?.replace(/^Bearer\s+/i, '');
  return key === PANEL_KEY;
}

async function handleApi(req, res, url) {
  if (req.method === 'OPTIONS') return res.writeHead(204, cors().headers), res.end();
  if (!authorized(req)) return res.writeHead(401, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }).end(JSON.stringify({ ok: false, error: 'کلید API نامعتبر است (هدر x-api-key).' }));
  const doc = await loadBotDoc();
  const path = url.pathname.replace(/^\/api/, '');
  const headers = { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' };

  const done = (obj) => res.writeHead(200, headers).end(JSON.stringify(obj));

  if (req.method === 'GET' && path === '/status') {
    return done({
      ok: true, mode: stats.mode, uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      ticks: stats.ticks, sent: stats.sent, failed: stats.failed, lastError: stats.lastError,
      counts: doc.counts, members: Object.keys(doc.members).length,
      pending: Object.values(doc.requests).filter((r) => r.status === 'pending').length,
    });
  }
  if (req.method === 'GET' && path === '/state') {
    return done({
      ok: true,
      members: Object.values(doc.members),
      requests: Object.values(doc.requests),
      events: doc.events, polls: doc.polls, quiz: doc.quiz,
      guestbook: doc.guestbook, suggestions: doc.suggestions, stories: doc.stories,
      scores: doc.scores, medals: doc.medals, texts: doc.texts, settings: doc.settings,
      counts: doc.counts, logs: doc.logs.slice(-80),
    });
  }
  if (req.method === 'GET' && path === '/members') return done({ ok: true, members: Object.values(doc.members) });
  if (req.method === 'GET' && path === '/requests') return done({ ok: true, requests: Object.values(doc.requests) });
  if (req.method === 'GET' && path === '/logs') return done({ ok: true, logs: doc.logs.slice(-200) });

  if (req.method === 'POST') {
    const body = await readJson(req);
    /**
     * /api/bale — Bot API relay.
     * The panel calls this; *this server* calls Bale. This is what removes the
     * need for public CORS proxies (and keeps the token off third-party hosts).
     */
    if (path === '/bale') {
      const method = String(body.method || '').trim();
      if (!/^[A-Za-z][A-Za-z0-9_]{1,40}$/.test(method)) return done({ ok: false, error: 'متد نامعتبر است' });
      const token = TOKEN || String(doc.settings?.botToken || '').trim();
      if (!token) return done({ ok: false, error: 'توکن ربات روی سرور تنظیم نشده است (BOT_TOKEN).' });
      if (method === 'getUpdates') return done({ ok: false, error: 'getUpdates فقط در خود ربات اجرا می‌شود.' });
      try {
        const upstream = await fetch(`${ctx.apiBase}${token}/${method}`, {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body.params || {}),
        });
        const raw = await upstream.text();
        let data;
        try { data = JSON.parse(raw); } catch { data = { ok: upstream.ok, raw: raw.slice(0, 400) }; }
        if (!data.ok) return done({ ok: false, error: data.description || 'پاسخ ناموفق از بله', code: 'bale' });
        return done({ ok: true, result: data.result });
      } catch (e) {
        return done({ ok: false, error: 'ارتباط سرور با بله برقرار نشد: ' + e.message, code: 'network' });
      }
    }
    if (path === '/send') {
      if (!body.chatId || !body.text) return done({ ok: false, error: 'chatId و text لازم است' });
      enqueue(body.chatId, String(body.text), body.rows);
      await pumpQueue();
      return done({ ok: true });
    }
    if (path === '/broadcast') {
      if (!body.text) return done({ ok: false, error: 'text لازم است' });
      let n = 0;
      for (const [id, m] of Object.entries(doc.members)) {
        if (m.status === 'active' && /^\d{3,}$/.test(id)) { enqueue(id, String(body.text).replace('{name}', m.name || 'عزیز')); n++; }
      }
      await pumpQueue();
      return done({ ok: true, sent: n });
    }
    if (path === '/approve' || path === '/reject') {
      const ref = String(body.id || body.userId || '');
      const req2 = Object.values(doc.requests).find((r) => r.status === 'pending' && (r.id === ref || String(r.userId) === ref));
      if (!req2) return done({ ok: false, error: 'درخواست pending یافت نشد' });
      const { approve } = await import('./bot/engine.js');
      if (path === '/approve') {
        approve(doc, ctx, req2.id, body.by || 'panel', null);
        enqueue(req2.userId, `تبریک ${req2.displayName} جان! 🎉 عضویتت تأیید شد.`);
      } else {
        req2.status = 'rejected';
        enqueue(req2.userId, `سلام ${req2.displayName} عزیز، متأسفانه درخواست شما تأیید نشد.`);
      }
      await pumpQueue();
      await persist(doc);
      return done({ ok: true });
    }
    if (path === '/sync') {
      // panel pushes its settings/texts/events/polls/quiz (+ optional token)
      if (body.settings) doc.settings = { ...doc.settings, ...body.settings };
      if (body.botToken && /^\d{5,}:[A-Za-z0-9_-]{20,}$/.test(String(body.botToken).trim())) {
        doc.settings.botToken = String(body.botToken).trim();
        log(doc, 'info', 'panel', 'توکن ربات از پنل روی سرور ثبت شد');
        // hot-restart the client so a new token takes effect without a redeploy
        reloadClient(doc);
      }
      if (body.texts) doc.texts = { ...doc.texts, ...body.texts };
      if (Array.isArray(body.events)) doc.events = body.events;
      if (Array.isArray(body.polls)) doc.polls = body.polls;
      if (Array.isArray(body.quiz)) doc.quiz = body.quiz;
      await persist(doc);
      return done({ ok: true });
    }
    if (path === '/impersonate') {
      // simulate an incoming message (useful for panel testing)
      const update = body.data
        ? { update_id: Date.now(), callback_query: { id: `cb_${Date.now()}`, from: { id: Number(body.from?.id || OWNER_ID || 1), first_name: body.from?.first_name || 'مالک' }, message: { message_id: Date.now(), chat: { id: Number(body.from?.id || OWNER_ID || 1) } }, data: body.data } }
        : { update_id: Date.now(), message: { message_id: Date.now(), from: { id: Number(body.from?.id || OWNER_ID || 1), first_name: body.from?.first_name || 'مالک' }, chat: { id: Number(body.from?.id || OWNER_ID || 1) }, text: String(body.text || '') } };
      const res2 = await processUpdate(update);
      return done({ ok: true, outbox: res2.outbox });
    }
  }
  return res.writeHead(404, headers).end(JSON.stringify({ ok: false, error: 'not found' }));
}

async function readJson(req) {
  let raw = '';
  for await (const c of req) { raw += c; if (raw.length > 2_000_000) break; }
  try { return JSON.parse(raw || '{}'); } catch { return {}; }
}

/* --------------------------------- dashboard ----------------------------- */
function dashboardHtml() {
  const uptime = Math.round((Date.now() - startedAt) / 1000);
  const h = Math.floor(uptime / 3600), mnt = Math.floor((uptime % 3600) / 60);
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>ربات خانوادهٔ مرادپور — سرور</title>
<style>
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;font-family:Tahoma,system-ui,sans-serif;background:radial-gradient(900px 500px at 85% -10%,#0d3d2c,transparent 60%),#071410;color:#e8f5ee;min-height:100vh;padding:28px 18px}
.wrap{max-width:760px;margin:0 auto}
.card{background:#0e211b;border:1px solid #1d3a2e;border-radius:18px;padding:20px;margin-bottom:14px;box-shadow:0 18px 40px -24px #000}
h1{font-size:20px;margin:0 0 4px;display:flex;gap:10px;align-items:center}
.mark{width:40px;height:40px;border-radius:13px;display:grid;place-items:center;background:linear-gradient(135deg,#34d399,#047857);font-size:21px}
.sub{color:#8fbfa9;font-size:12px;margin:0 0 18px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}
.stat{background:#0b1d17;border:1px solid #1d3a2e;border-radius:14px;padding:13px}
.stat b{display:block;font-size:22px;color:#6ee7b7}
.stat span{font-size:11px;color:#8fbfa9}
.dot{display:inline-block;width:9px;height:9px;border-radius:99px;background:#34d399;box-shadow:0 0 0 4px #064e3b;margin-inline-end:7px;animation:p 2s infinite}
@keyframes p{50%{opacity:.4}}
code{background:#07120e;border:1px solid #1d3a2e;border-radius:7px;padding:2px 7px;font-size:11.5px;direction:ltr;display:inline-block}
pre{background:#07120e;border:1px solid #1d3a2e;border-radius:12px;padding:13px;overflow:auto;font-size:11.5px;direction:ltr;text-align:left;color:#a7f3d0;line-height:1.9}
.row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px dashed #1d3a2e;font-size:12.5px}
.row:last-child{border:0}
.ok{color:#6ee7b7}.warn{color:#fbbf24}.bad{color:#f87171}
h2{font-size:14px;margin:0 0 10px;color:#a7f3d0}
</style></head><body><div class="wrap">
<div class="card">
  <h1><span class="mark">🌿</span> سرور ربات خانوادهٔ مرادپور</h1>
  <p class="sub"><span class="dot"></span> ${TOKEN ? 'در حال اجرا' : 'توکن تنظیم نشده'} — حالت: ${stats.mode} — نسخهٔ ۱.۰</p>
  <div class="grid">
    <div class="stat"><b>${h}:${String(mnt).padStart(2, '0')}</b><span>مدت روشن‌بودن</span></div>
    <div class="stat"><b>${faNum(stats.ticks)}</b><span>دورهٔ دریافت پیام</span></div>
    <div class="stat"><b>${faNum(stats.sent)}</b><span>پیام ارسال‌شده</span></div>
    <div class="stat"><b>${faNum(stats.failed)}</b><span>خطای ارسال</span></div>
    <div class="stat"><b>${jalaliString()}</b><span>امروز</span></div>
  </div>
</div>
<div class="card">
  <h2>🔌 API (برای اتصال پنل)</h2>
  <div class="row"><span><code>GET /health</code></span><span class="ok">بدون کلید</span></div>
  <div class="row"><span><code>GET /api/status</code></span><span>با هدر <code>x-api-key</code></span></div>
  <div class="row"><span><code>GET /api/state</code></span><span>همهٔ داده‌های ربات</span></div>
  <div class="row"><span><code>POST /api/send</code></span><span><code>{chatId,text}</code></span></div>
  <div class="row"><span><code>POST /api/broadcast</code></span><span><code>{text}</code></span></div>
  <div class="row"><span><code>POST /api/approve|reject</code></span><span><code>{id}</code></span></div>
  <div class="row"><span><code>POST /api/sync</code></span><span>فشار تنظیمات از پنل</span></div>
  <div class="row"><span><code>POST /api/bale</code></span><span>رلهٔ امن Bot API برای پنل</span></div>
  <pre>curl -s -H "x-api-key: $PANEL_KEY" ${PUBLIC_URL || 'http://localhost:' + PORT}/api/status</pre>
</div>
<div class="card">
  <h2>🩺 سلامتی</h2>
  <div class="row"><span>توکن</span><span class="${TOKEN ? 'ok' : 'bad'}">${TOKEN ? maskToken(TOKEN) : 'ثبت نشده'}</span></div>
  <div class="row"><span>مالک</span><span>${OWNER_ID || 'ثبت نشده'}</span></div>
  <div class="row"><span>آخرین خطا</span><span class="${stats.lastError ? 'warn' : 'ok'}">${stats.lastError || '—'}</span></div>
  <div class="row"><span>حالت</span><span>${stats.mode === 'webhook' ? 'وب‌هوک (پایدارتر)' : 'polling'}</span></div>
</div>
</div></body></html>`;
}

function healthPayload() {
  const effective = TOKEN || String(docCache?.settings?.botToken || '').trim();
  const ok = Boolean(effective) && tokenLooksValid(effective);
  return {
    ok,
    status: ok ? 'running' : 'misconfigured',
    mode: stats.mode,
    uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    ticks: stats.ticks,
    sent: stats.sent,
    failed: stats.failed,
    received: docCache?.counts?.received || 0,
    offset,
    duplicates: stats.duplicates || 0,
    lastError: stats.lastError || null,
    tokenMasked: maskToken(TOKEN || String(docCache?.settings?.botToken || '')),
    // The owner id is not a secret; the panel needs it to build the owner
    // account when signing in through the server (no token in the browser).
    ownerId: OWNER_ID || String(docCache?.secrets?.ownerId || ''),
    time: new Date().toISOString(),
  };
}

/* ---------------------------------- server ------------------------------- */
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'OPTIONS') return res.writeHead(204, cors().headers), res.end('/');

    if (url.pathname === '/' && req.method === 'GET') return html(dashboardHtml());
    if (url.pathname === '/health' || url.pathname === '/api/health') {
      const payload = healthPayload();
      res.writeHead(payload.ok ? 200 : 503, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(JSON.stringify(payload, null, 2));
    }
    if (url.pathname === '/api/status' && req.method === 'GET' && !authorized(req)) {
      // public status: aggregated counts only, no secrets
      const p = healthPayload();
      const doc = await loadBotDoc();
      const counts = {
        ...p,
        members: Object.values(doc.members).filter((m) => m.status === 'active').length,
        pending: Object.values(doc.requests).filter((r) => r.status === 'pending').length,
        events: doc.events.length, polls: doc.polls.length,
      };
      return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(counts, null, 2));
    }
    if (url.pathname.startsWith('/api/')) return handleApi(req, res, url);

    if (url.pathname === '/webhook' && req.method === 'POST') {
      const secret = String(env.WEBHOOK_SECRET || '').trim();
      if (secret) {
        const got = req.headers['x-telegram-bot-api-secret-token'] || url.searchParams.get('secret');
        if (got !== secret) return res.writeHead(401).end('unauthorized');
      }
      const update = await readJson(req);
      await processUpdate(update);
      return res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
    }

    if (url.pathname === '/robots.txt') return text('User-agent: *\nDisallow: /\n');
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('404');
  } catch (e) {
    console.error('server error', e);
    try { res.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: false, error: e.message })); } catch { /* noop */ }
  }
});

/* ----------------------------------- start -------------------------------- */
function banner() {
  console.log('');
  console.log('🌿 ═══════════════════════════════════════════════════════');
  console.log('   ربات خانوادهٔ مرادپور — سرور همیشه‌روشن');
  console.log('   ═══════════════════════════════════════════════════════');
  console.log(`   پیام‌رسان      : ${ctx.platformId === 'telegram' ? 'تلگرام' : 'بله'}`);
  console.log(`   توکن          : ${TOKEN ? maskToken(TOKEN) : '❌ ثبت نشده (BOT_TOKEN)'}`);
  console.log(`   مالک          : ${OWNER_ID || '❌ ثبت نشده (OWNER_ID)'}`);
  console.log(`   کلید پنل      : ${PANEL_KEY ? '✅ تنظیم شده' : '— (اختیاری، برای API پنل)'}`);
  console.log(`   حالت          : ${stats.mode}${PUBLIC_URL ? ' — ' + PUBLIC_URL : ''}`);
  console.log(`   پورت          : ${PORT}`);
  console.log(`   داده‌ها        : ${DATA_DIR}`);
  console.log('   ═══════════════════════════════════════════════════════');
  console.log('');
}

server.listen(PORT, '0.0.0.0', async () => {
  banner();
  if (!tokenLooksValid(TOKEN)) {
    console.error('⚠️  BOT_TOKEN معتبر نیست. ربات روشن شد ولی تا ثبت توکن، پیام نمی‌گیرد.');
    console.error('   مثال:  BOT_TOKEN=123456789:AAH... OWNER_ID=123456789 npm run server');
    return;
  }
  try {
    const me = await getClient().getMe();
    console.log(`✅ متصل شد: ${me.first_name || me.username} (@${me.username || '—'}) — ${me.id}`);
    const doc = await loadBotDoc();
    await reconcileOffset(doc);
    log(doc, 'success', 'runtime', `سرور روشن شد — ${me.first_name || me.username}`);
    await persist(doc);
  } catch (e) {
    console.error(`✗ getMe ناموفق: ${e.message}`);
  }
  if (PUBLIC_URL) await setupWebhook();
  else pollingLoop();
});

/* graceful shutdown */
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    console.log('\n⏹  در حال خاموش‌شدن…');
    polling = false;
    try {
      const doc = await loadBotDoc();
      log(doc, 'warn', 'runtime', 'سرور خاموش شد');
      await persist(doc);
    } catch { /* noop */ }
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000);
  });
}
process.on('unhandledRejection', (e) => { stats.lastError = e?.message || String(e); console.error('unhandledRejection', e); });
process.on('uncaughtException', (e) => { stats.lastError = e?.message || String(e); console.error('uncaughtException', e); });

export { server, stats };
