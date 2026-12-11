#!/usr/bin/env node
/* ============================================================================
 * server/test/worker-e2e.mjs — runs worker/index.js without wrangler
 * ----------------------------------------------------------------------------
 * Implements just enough of the Workers runtime: fetch(request, env, ctx),
 * in-memory KV (get/put with type 'json'), and the scheduled() cron handler.
 * Proves the edge deployment path (webhook + bridge + reminders) end to end.
 * ========================================================================== */
import worker from '../../worker/index.js';
import { createFakeBotApi } from './fakeBotApi.js';

const TOKEN = '9000000001:FAKE_TOKEN_FOR_LOCAL_TESTS_000000';
const OWNER = '700000001';

let pass = 0; let fail = 0; const fails = [];
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; fails.push(name); console.log(`  ✗ ${name}${extra ? ' — ' + extra : ''}`); }
}

class MemoryKV {
  constructor() { this.map = new Map(); }
  async get(key, opts) {
    const raw = this.map.get(key);
    if (raw == null) return null;
    return opts === 'json' ? JSON.parse(raw) : raw;
  }
  async put(key, value) { this.map.set(key, String(value)); }
  async delete(key) { this.map.delete(key); }
}

async function main() {
  console.log('\n🧪 Cloudflare Worker — استقرار لبه‌ای ۲۴/۷\n');

  const fake = createFakeBotApi({ token: TOKEN });
  await fake.listen(0);

  const env = {
    BOT_TOKEN: TOKEN,
    OWNER_ID: OWNER,
    PANEL_KEY: 'panel-secret-xyz',
    WEBHOOK_SECRET: 'whsec_test',
    BOT_API_BASE: fake.baseUrl,
    BOT_DATA: new MemoryKV(),
    PANEL_DATA: new MemoryKV(),
    PLATFORM: 'bale',
  };
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  const base = 'https://moradpour-bot.workers.dev';
  const call = (path, init = {}) => worker.fetch(new Request(base + path, init), env, ctx);
  const json = async (path, init) => { const r = await call(path, init); return { status: r.status, body: await r.json() }; };

  /* ------------------------------- health ------------------------------- */
  let h = await json('/health');
  ok('/health سبز است', h.status === 200 && h.body.ok === true);
  ok('/health توکن را ماسک می‌کند', /••••/.test(h.body.tokenMasked) && !JSON.stringify(h.body).includes('FAKE_TOKEN'));
  ok('/health حالت webhook را گزارش می‌کند', h.body.mode === 'webhook');

  /* -------------------------------- setup ------------------------------- */
  const setupPage = await call('/setup');
  ok('صفحهٔ راه‌اندازی رندر می‌شود', setupPage.status === 200 && (await setupPage.text()).includes('ثبت وب‌هوک'));
  const setup = await json('/setup', { method: 'POST' });
  ok('ثبت وب‌هوک موفق بود', setup.body.ok === true && setup.body.webhook === `${base}/webhook`);
  ok('وب‌هوک واقعاً روی پلتفرم ثبت شد', String(fake.state.webhook || '').includes('/webhook'));

  /* ------------------------------- webhook ------------------------------ */
  const webhook = async (update, secret = 'whsec_test') => {
    const r = await call(`/webhook?secret=${secret}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(update) });
    return r.status;
  };
  const msg = (id, text, name = 'مینا') => ({ update_id: Date.now(), message: { message_id: Date.now(), from: { id, first_name: name, username: 'mina' }, chat: { id, type: 'private' }, text } });
  const cb = (id, data, name = 'مینا') => ({ update_id: Date.now(), callback_query: { id: `cb${Date.now()}`, from: { id, first_name: name }, message: { message_id: 1, chat: { id } }, data } });

  ok('وب‌هوک با راز نادرست رد می‌شود', (await webhook(msg(1, '/start'), 'wrong')) === 401);
  ok('وب‌هوک با راز درست پذیرفته می‌شود', (await webhook(msg(700000009, '/start'))) === 200);
  await new Promise((r) => setTimeout(r, 400));
  ok('پیام خوش‌آمد ارسال شد', fake.state.messages.some((m) => /خانوادهٔ مرادپور/.test(m.text)));

  /* --------------------------- registration ---------------------------- */
  const member = 700000009;
  for (const [kind, value] of [['m', 'مینا مرادپور'], ['c', 'rel:دختر'], ['c', 'reg:skip-phone'], ['c', 'reg:skip-birthday'], ['c', 'reg:submit']]) {
    await webhook(kind === 'm' ? msg(member, value) : cb(member, value));
    await new Promise((r) => setTimeout(r, 250));
  }
  const review = fake.state.messages.find((m) => /درخواست عضویت جدید/.test(m.text));
  ok('درخواست ثبت و به مالک اطلاع داده شد', Boolean(review));
  const rid = /ap:(req_\w+)/.exec(JSON.stringify(review?.rows || {}))?.[1];
  await webhook(cb(Number(OWNER), `ap:${rid}`, 'مالک'));
  await new Promise((r) => setTimeout(r, 400));
  ok('تأیید ادمین کار کرد', fake.state.messages.some((m) => /به خانواده پیوست/.test(m.text)));

  /* ------------------------------ bridge API --------------------------- */
  const noKey = await json('/api/state');
  ok('API بدون کلید رد می‌شود (401)', noKey.status === 401);
  const status = await json('/api/status');
  ok('/api/status عمومی اعضا را می‌شمارد', status.body.members === 1 && status.body.pending === 0, JSON.stringify(status.body));
  const state = await json('/api/state', { headers: { 'x-api-key': 'panel-secret-xyz' } });
  ok('/api/state با کلید داده می‌دهد', state.body.ok && state.body.members.length === 1);
  ok('/api/state عضو تأییدشده را برمی‌گرداند', state.body.members[0]?.relation === 'دختر');

  const sendRes = await json('/api/send', { method: 'POST', headers: { 'x-api-key': 'panel-secret-xyz', 'content-type': 'application/json' }, body: JSON.stringify({ chatId: member, text: 'سلام از پنل ✨' }) });
  ok('/api/send پیام می‌فرستد', sendRes.body.ok && fake.state.messages.some((m) => /سلام از پنل/.test(m.text)));
  const bcast = await json('/api/broadcast', { method: 'POST', headers: { 'x-api-key': 'panel-secret-xyz', 'content-type': 'application/json' }, body: JSON.stringify({ text: 'درود {name}' }) });
  ok('/api/broadcast به همه می‌فرستد', bcast.body.ok && bcast.body.sent === 1);
  ok('/api/broadcast جایگزینی {name} را انجام می‌دهد', fake.state.messages.some((m) => /درود مینا/.test(m.text)));

  // relay: the panel sends Bot API calls through the Worker (token stays here)
  const relay = await json('/api/bale', { method: 'POST', headers: { 'x-api-key': 'panel-secret-xyz', 'content-type': 'application/json' }, body: JSON.stringify({ method: 'getMe', params: {} }) });
  ok('/api/bale رله getMe را برمی‌گرداند', relay.body.ok && relay.body.result?.is_bot === true, JSON.stringify(relay.body).slice(0, 120));
  const relaySend = await json('/api/bale', { method: 'POST', headers: { 'x-api-key': 'panel-secret-xyz', 'content-type': 'application/json' }, body: JSON.stringify({ method: 'sendMessage', params: { chat_id: member, text: 'از طریق رله' } }) });
  ok('/api/bale پیام می‌فرستد', relaySend.body.ok && fake.state.messages.some((m) => /از طریق رله/.test(m.text)));
  const relayNoKey = await json('/api/bale', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ method: 'getMe' }) });
  ok('/api/bale بدون کلید رد می‌شود', relayNoKey.body.ok !== true);
  const relayUpdates = await json('/api/bale', { method: 'POST', headers: { 'x-api-key': 'panel-secret-xyz', 'content-type': 'application/json' }, body: JSON.stringify({ method: 'getUpdates' }) });
  ok('/api/bale دریافت getUpdates را رد می‌کند', relayUpdates.body.ok !== true);

  const sync = await json('/api/sync', {
    method: 'POST', headers: { 'x-api-key': 'panel-secret-xyz', 'content-type': 'application/json' },
    body: JSON.stringify({ polls: [{ id: 'p1', question: 'غذای پیک‌نیک؟', status: 'open', options: [{ text: 'قورمه', votes: [] }, { text: 'کباب', votes: [] }] }], texts: { welcome: 'درود بر {name} 🌿' } }),
  });
  ok('/api/sync تنظیمات را ذخیره می‌کند', sync.body.ok);
  await webhook(cb(member, 'menu:polls'));
  await new Promise((r) => setTimeout(r, 400));
  ok('نظرسنجیِ سینک‌شده در ربات ظاهر شد', fake.state.messages.some((m) => /غذای پیک‌نیک/.test(m.text)));

  /* ------------------------------- cron -------------------------------- */
  const before = fake.state.messages.length;
  await worker.scheduled({ cron: '*/15 * * * *' }, env, ctx);
  await new Promise((r) => setTimeout(r, 500));
  const after = fake.state.messages.length;
  ok('cron (یادآورها) بدون خطا اجرا شد', after >= before);
  const stored = await env.BOT_DATA.get('state', 'json');
  ok('وضعیت در KV ذخیره شده است', Boolean(stored) && Object.keys(stored.members).length === 1);
  ok('KV شامل لاگ‌ها و شمارنده‌هاست', Array.isArray(stored.logs) && stored.counts.received > 0);

  /* --------------------------- disabled token -------------------------- */
  const badEnv = { ...env, BOT_TOKEN: '' };
  const badHealth = await worker.fetch(new Request(base + '/health'), badEnv, ctx);
  ok('بدون توکن /health کد 503 می‌دهد', badHealth.status === 503);
  // correct secret → passes the auth gate, then fails on the missing token
  const badWebhook = await worker.fetch(new Request(`${base}/webhook?secret=whsec_test`, { method: 'POST', body: '{}' }), badEnv, ctx);
  ok('بدون توکن وب‌هوک کد 503 می‌دهد', badWebhook.status === 503);
  const wrongSecret = await worker.fetch(new Request(`${base}/webhook?secret=nope`, { method: 'POST', body: '{}' }), env, ctx);
  ok('وب‌هوک با راز نادرست همچنان 401 می‌دهد', wrongSecret.status === 401);

  await fake.close();
  console.log('\n' + '─'.repeat(52));
  console.log(`📊 نتیجه: ${pass} موفق، ${fail} ناموفق`);
  if (fail) { console.log('   ناموفق‌ها: ' + fails.join(' · ')); process.exit(1); }
  console.log('✅ مسیر استقرار Worker تأیید شد.\n');
}

main().catch((e) => { console.error('💥', e); process.exit(1); });
