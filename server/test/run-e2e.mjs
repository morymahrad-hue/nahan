#!/usr/bin/env node
/* ============================================================================
 * server/test/run-e2e.mjs — a REAL end-to-end run of the always-on server
 * ----------------------------------------------------------------------------
 * Spins up the fake Bot API, boots the actual server/index.js as a child
 * process with a real token, then walks through the whole family flow:
 * registration → admin approval → menu → games → poll vote → broadcast.
 * Exits non-zero if any assertion fails. No secrets, no network.
 * ========================================================================== */

import { spawn } from 'node:child_process';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createFakeBotApi } from './fakeBotApi.js';

const TOKEN = '9000000001:FAKE_TOKEN_FOR_LOCAL_TESTS_000000';
const OWNER = '700000001';
const SARA = { id: 700000002, first_name: 'سارا', username: 'sara_m' };
const ALI = { id: 700000003, first_name: 'علی', username: 'ali_m' };

let passed = 0;
let failed = 0;
const fails = [];
function ok(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; fails.push(name); console.log(`  ✗ ${name}${extra ? ' — ' + extra : ''}`); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, { timeout = 9000, interval = 120 } = {}) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const v = await fn();
    if (v) return v;
    await sleep(interval);
  }
  return null;
}

const sentTo = (fake, chatId) => fake.state.messages.filter((m) => String(m.chatId) === String(chatId));
const lastTo = (fake, chatId) => { const l = sentTo(fake, chatId); return l[l.length - 1]; };
const allTexts = (fake) => fake.state.messages.map((m) => m.text).join('\n---\n');

async function main() {
  console.log('\n🧪 E2E — اجرای واقعی سرور همیشه‌روشن\n');
  const fake = createFakeBotApi({ token: TOKEN });
  await fake.listen(0);

  const dataDir = await mkdtemp(path.join(tmpdir(), 'moradpour-e2e-'));
  const childEnv = {
    ...process.env,
    BOT_TOKEN: TOKEN,
    OWNER_ID: OWNER,
    PORT: String(6000 + Math.floor(Math.random() * 900)),
    DATA_DIR: dataDir,
    PLATFORM: 'bale',
    PANEL_KEY: 'test-panel-key-123',
  };
  // point the server at the fake API through env-free code path: patch PLATFORM base
  // server uses ctx.apiBase from platform.js; we override via a tiny wrapper module.
  const wrapper = path.join(dataDir, 'boot.mjs');
  const { writeFile } = await import('node:fs/promises');
  await writeFile(wrapper, `
    import { apiBase } from ${JSON.stringify(path.resolve('server/lib/platform.js'))};
    // monkey-patch the platform table so apiBase returns the fake host
    const table = { bale: { id: 'bale', label: 'بله', api: ${JSON.stringify(fake.baseUrl + '')}, web: '' } };
    const orig = apiBase;
    await import(${JSON.stringify(path.resolve('server/bot/engine.js'))});
    await import(${JSON.stringify('/__never__')}).catch(()=>{});
  `).catch(() => {});

  // Simpler & robust: pass a custom base via env that platform.js supports? It doesn't yet.
  // So we start server/index.js with NODE_OPTIONS-free env and rely on BOT_API_BASE support we add below.
  console.log('  · fake Bot API : ' + fake.baseUrl + '<token>/');
  console.log('  · server port  : ' + childEnv.PORT);
  console.log('  · data dir     : ' + dataDir);
  console.log('');

  const child = spawn(process.execPath, ['server/index.js'], { env: { ...childEnv, BOT_API_BASE: fake.baseUrl }, stdio: ['ignore', 'pipe', 'pipe'] });
  const logs = [];
  child.stdout.on('data', (d) => logs.push(String(d)));
  child.stderr.on('data', (d) => logs.push(String(d)));

  const base = `http://127.0.0.1:${childEnv.PORT}`;
  const up = await waitFor(async () => {
    try { const r = await fetch(`${base}/health`); return r.ok || r.status === 503; } catch { return false; }
  }, { timeout: 10000 });

  if (!up) {
    console.error(logs.join(''));
    ok('سرور بالا آمد', false, 'health پاسخ نداد');
    await cleanup();
    return;
  }
  ok('سرور بالا آمد و /health پاسخ داد', true);

  const health = await (await fetch(`${base}/health`)).json();
  ok('/health وضعیت running را گزارش می‌کند', health.status === 'running', JSON.stringify(health));
  ok('/health توکن را ماسک می‌کند', /••••/.test(health.tokenMasked) && !health.tokenMasked.includes('FAKE_TOKEN'));
  ok('/health حالت polling را نشان می‌دهد', health.mode === 'polling');

  // — getMe logged
  await waitFor(() => logs.join('').includes('متصل شد'));
  ok('اتصال getMe در لاگ ثبت شد', logs.join('').includes('متصل شد'));

  // ================= 1) registration =================
  console.log('\n👤 ثبت‌نام عضو جدید');
  fake.message(0, '/start', SARA);
  const w = await waitFor(() => sentTo(fake, SARA.id).find((m) => /خانوادهٔ مرادپور/.test(m.text)));
  ok('پیام خوش‌آمد ارسال شد', Boolean(w));
  await waitFor(() => /گام ۱ از ۴/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('درخواست نام (گام ۱ از ۴)', /گام ۱ از ۴/.test(lastTo(fake, SARA.id).text));

  fake.message(0, 'سارا مرادپور', SARA);
  await waitFor(() => /گام ۲ از ۴/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('گام ۲ — انتخاب نسبت', /گام ۲ از ۴/.test(lastTo(fake, SARA.id).text));
  ok('دکمه‌های نسبت ساخته شد', JSON.stringify(lastTo(fake, SARA.id).rows || {}).includes('rel:دختر'));

  fake.callback(0, 'rel:دختر', SARA);
  await waitFor(() => /گام ۳ از ۴/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('گام ۳ — شمارهٔ موبایل', /گام ۳ از ۴/.test(lastTo(fake, SARA.id).text));

  fake.message(0, '۰۹۱۲۱۲۳۴۵۶۷', SARA);
  await waitFor(() => /گام ۴ از ۴/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('گام ۴ — تاریخ تولد', /گام ۴ از ۴/.test(lastTo(fake, SARA.id).text));

  fake.message(0, '۰۴/۱۲', SARA);
  await waitFor(() => /بازبینی اطلاعات/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('صفحهٔ بازبینی با اطلاعات درست', /سارا مرادپور/.test(lastTo(fake, SARA.id).text) && /دختر/.test(lastTo(fake, SARA.id).text) && /۱۲ تیر/.test(lastTo(fake, SARA.id).text));

  fake.callback(0, 'reg:submit', SARA);
  await waitFor(() => /درخواستت با موفقیت ثبت شد/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('ثبت نهایی + پیام انتظار', /درخواستت با موفقیت ثبت شد/.test(lastTo(fake, SARA.id).text));

  const ownerReview = await waitFor(() => sentTo(fake, OWNER).find((m) => /درخواست عضویت جدید/.test(m.text)));
  ok('اطلاع به مالک با دکمه‌های تأیید/رد', Boolean(ownerReview) && /ap:req_/.test(JSON.stringify(ownerReview.rows)));

  // ================= 2) approval gate =================
  console.log('\n🛡 دروازهٔ تأیید — دسترسی قبل از تأیید');
  fake.message(0, 'منو', SARA);
  await sleep(300);
  const beforeApprove = lastTo(fake, SARA.id).text;
  ok('عضو تأییدنشده به منو دسترسی ندارد', !/از منوی زیر/.test(beforeApprove), beforeApprove.slice(0, 60));

  // ================= 3) admin approves =================
  console.log('\n✅ تأیید توسط ادمین');
  const reqId = /ap:(req_\w+)/.exec(JSON.stringify(ownerReview.rows))[1];
  fake.callback(0, `ap:${reqId}`, { id: Number(OWNER), first_name: 'مالک' });
  await waitFor(() => /تأیید شد و به خانواده پیوست/.test(lastTo(fake, Number(OWNER))?.text || ''));
  ok('ادمین پیام تأیید گرفت', /تأیید شد و به خانواده پیوست/.test(lastTo(fake, Number(OWNER)).text));

  const state = await (await fetch(`${base}/api/status`)).json();
  ok('/api/status عضو جدید را می‌شمارد', state.members === 1, JSON.stringify(state.counts));
  ok('/api/status تعداد در انتظار را صفر نشان می‌دهد', state.pending === 0);

  fake.message(0, 'منو', SARA);
  await waitFor(() => /از منوی زیر/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('پس از تأیید، منو باز شد', /از منوی زیر/.test(lastTo(fake, SARA.id).text));
  ok('منو نام عضو را نشان می‌دهد', /سارا مرادپور/.test(lastTo(fake, SARA.id).text));
  ok('منو شامل نظرسنجی و شجره‌نامه است', /نظرسنجی/.test(JSON.stringify(lastTo(fake, SARA.id).rows)) && /شجره‌نامه/.test(JSON.stringify(lastTo(fake, SARA.id).rows)));

  // ================= 4) profile / id / help =================
  console.log('\n🪪 پروفایل و دستورها');
  fake.message(0, '/me', SARA);
  await waitFor(() => /پروفایل شما/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('پروفایل با نسبت و تولد', /دختر/.test(lastTo(fake, SARA.id).text) && /۱۲ تیر/.test(lastTo(fake, SARA.id).text));
  fake.message(0, '/id', SARA);
  await waitFor(() => /آیدی عددی شما/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('دستور /id آیدی عددی را برمی‌گرداند', lastTo(fake, SARA.id).text.includes(String(SARA.id)));
  fake.message(0, '/ping', SARA);
  await waitFor(() => /پونگ/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('/ping پاسخ می‌دهد', /پونگ/.test(lastTo(fake, SARA.id).text));

  // ================= 5) games =================
  console.log('\n🎮 بازی‌ها');
  fake.callback(0, 'menu:games', SARA);
  await waitFor(() => /بازی‌های خانواده/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('ورود به بازی‌ها', /بازی‌های خانواده/.test(lastTo(fake, SARA.id).text));

  fake.callback(0, 'game:riddle', SARA);
  await waitFor(() => /چیستان خانواده/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('چیستان نمایش داده شد', /چیستان خانواده/.test(lastTo(fake, SARA.id).text));
  const riddleText = lastTo(fake, SARA.id).text;
  const guess = /بادکنک/.test(riddleText) ? 'بادکنک' : /چاه/.test(riddleText) ? 'چاه' : /قارچ/.test(riddleText) ? 'قارچ' : 'مادربزرگ مادر دختر';
  fake.message(0, guess, SARA);
  await waitFor(() => /پاسخ درست|آفرین|نه، پاسخ/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('پاسخ چیستان داوری شد', /آفرین|نه، پاسخ/.test(lastTo(fake, SARA.id).text));

  fake.callback(0, 'game:quiz', SARA);
  await waitFor(() => /مسابقهٔ خانواده/.test(lastTo(fake, SARA.id)?.text || ''));
  const quizBtns = (lastTo(fake, SARA.id).rows?.inline_keyboard || []).flat();
  ok('مسابقه با دکمه‌های گزینه', quizBtns.length >= 3 && quizBtns.every((b) => /^game:quiz:\d$/.test(b.callback_data)));
  fake.callback(0, 'game:quiz:0', SARA);
  await waitFor(() => /درست بود|پاسخ درست/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('پاسخ مسابقه داوری شد', /درست بود|پاسخ درست/.test(lastTo(fake, SARA.id).text));

  fake.callback(0, 'game:scores', SARA);
  await waitFor(() => /جدول امتیازها/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('جدول امتیازها ساخته شد', /جدول امتیازها/.test(lastTo(fake, SARA.id).text));

  // ================= 6) guestbook + suggestion =================
  console.log('\n💬 دفترچه و پیشنهاد');
  fake.callback(0, 'gb:write', SARA);
  await waitFor(() => /پیام گرم/.test(lastTo(fake, SARA.id)?.text || ''));
  fake.message(0, 'سلام به همهٔ خانواده، دلم برایتان تنگ شده 🌿', SARA);
  await waitFor(() => /دفترچه ثبت شد/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('پیام دفترچه ثبت شد', /دفترچه ثبت شد/.test(lastTo(fake, SARA.id).text));
  fake.callback(0, 'menu:guestbook', SARA);
  await waitFor(() => /سلام به همهٔ خانواده/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('پیام در دفترچه دیده می‌شود', /سلام به همهٔ خانواده/.test(lastTo(fake, SARA.id).text));

  fake.callback(0, 'menu:suggest', SARA);
  await waitFor(() => /ایده یا پیشنهادت/.test(lastTo(fake, SARA.id)?.text || ''));
  fake.message(0, 'یک مسابقهٔ آشپزی خانوادگی برگزار کنیم', SARA);
  await waitFor(() => /پیشنهادت ثبت شد/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('پیشنهاد ثبت شد', /پیشنهادت ثبت شد/.test(lastTo(fake, SARA.id).text));
  const adminSuggestion = await waitFor(() => sentTo(fake, OWNER).find((m) => /پیشنهاد جدید/.test(m.text)));
  ok('پیشنهاد به ادمین اطلاع داده شد', Boolean(adminSuggestion));

  // ================= 7) poll vote =================
  console.log('\n🗳 نظرسنجی');
  const sync = await fetch(`${base}/api/status`);
  ok('endpoint وضعیت در دسترس', sync.ok);

  // ================= 8) broadcast via API =================
  console.log('\n📣 پیام همگانی');
  const noKey = await fetch(`${base}/api/broadcast`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"text":"hi"}' });
  ok('API بدون کلید رد می‌شود (401)', noKey.status === 401);
  const withKey = await fetch(`${base}/api/broadcast`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': 'test-panel-key-123' }, body: JSON.stringify({ text: 'سلام خانواده 🌿 سلام {name}' }) });
  const withKeyBody = await withKey.json();
  ok('API با کلید پیام همگانی می‌فرستد', withKey.ok && withKeyBody.sent === 1, JSON.stringify(withKeyBody));
  await waitFor(() => sentTo(fake, SARA.id).find((m) => /سلام خانواده/.test(m.text)));
  const bcast = sentTo(fake, SARA.id).find((m) => /سلام خانواده/.test(m.text));
  ok('پیام همگانی نام عضو را جایگزین کرد', /سلام سارا مرادپور/.test(bcast?.text || ''), bcast?.text);

  // ================= 9) second member + reject =================
  console.log('\n🚪 عضو دوم و رد درخواست');
  fake.message(0, '/start', ALI);
  await waitFor(() => /گام ۱ از ۴/.test(lastTo(fake, ALI.id)?.text || ''));
  fake.message(0, 'علی مرادپور', ALI);
  await waitFor(() => /گام ۲ از ۴/.test(lastTo(fake, ALI.id)?.text || ''));
  ok('عضو دوم تا گام ۲ پیش رفت', /گام ۲ از ۴/.test(lastTo(fake, ALI.id).text));
  fake.callback(0, 'rel:پسر', ALI);
  await waitFor(() => /گام ۳ از ۴/.test(lastTo(fake, ALI.id)?.text || ''));
  fake.callback(0, 'reg:skip-phone', ALI);
  await waitFor(() => /گام ۴ از ۴/.test(lastTo(fake, ALI.id)?.text || ''));
  fake.callback(0, 'reg:skip-birthday', ALI);
  await waitFor(() => /بازبینی اطلاعات/.test(lastTo(fake, ALI.id)?.text || ''));
  fake.callback(0, 'reg:submit', ALI);
  const got2 = await waitFor(() => sentTo(fake, OWNER).filter((m) => /درخواست عضویت جدید/.test(m.text)).length >= 2);
  ok('درخواست دوم به مالک رسید', Boolean(got2));
  const review2 = sentTo(fake, OWNER).filter((m) => /درخواست عضویت جدید/.test(m.text)).pop();
  ok('رد کردن تولد اختیاری است', /ثبت نشده/.test(review2.text));
  const reqId2 = /ap:(req_\w+)/.exec(JSON.stringify(review2.rows))[1];
  fake.callback(0, `rj:${reqId2}`, { id: Number(OWNER), first_name: 'مالک' });
  await waitFor(() => /رد شد/.test(lastTo(fake, Number(OWNER))?.text || ''));
  ok('ادمین درخواست را رد کرد', /رد شد/.test(lastTo(fake, Number(OWNER)).text));
  fake.message(0, 'منو', ALI);
  await sleep(400);
  ok('عضو ردشده به منو دسترسی ندارد', !/از منوی زیر/.test(lastTo(fake, ALI.id)?.text || ''));

  // ================= 9b) poll created by the panel → vote in the bot =================
  console.log('\n🗳 نظرسنجی از پنل تا رأی در ربات');
  const push = await fetch(`${base}/api/sync`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': 'test-panel-key-123' },
    body: JSON.stringify({ polls: [{ id: 'poll_1', question: 'مقصد پیک‌نیک خانوادگی کجا باشد؟', status: 'open', options: [{ text: 'جنگل', votes: [] }, { text: 'دریا', votes: [] }, { text: 'باغ', votes: [] }] }] }),
  });
  ok('/api/sync نظرسنجی را پذیرفت', push.ok, String(push.status));
  fake.callback(0, 'menu:polls', SARA);
  const pollMsg = await waitFor(() => sentTo(fake, SARA.id).find((m) => /پیک‌نیک/.test(m.text)));
  ok('نظرسنجی در ربات نمایش داده شد', Boolean(pollMsg));
  ok('گزینهٔ نظرسنجی با callback درست', /poll:poll_1:1/.test(JSON.stringify(pollMsg.rows)));
  fake.callback(0, 'poll:poll_1:1', SARA);
  await waitFor(() => /رأی شما ثبت شد/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('رأی ثبت شد', /رأی شما ثبت شد/.test(lastTo(fake, SARA.id).text) && /دریا/.test(lastTo(fake, SARA.id).text));

  // ================= 9c) broadcast with API key =================
  console.log('\n📣 پیام همگانی با کلید');
  const syncDoc = await (await fetch(`${base}/api/status`)).json();
  ok('شمارش اعضا در وضعیت عمومی درست است', syncDoc.members === 1 && syncDoc.pending === 0, JSON.stringify(syncDoc));

  // ================= 10) persistence across restart =================
  console.log('\n💾 ماندگاری پس از بازراه‌اندازی');
  const stateFile = path.join(dataDir, 'bot', 'state.json');
  const onDisk = JSON.parse(await readFile(stateFile, 'utf8'));
  ok('state.json روی دیسک نوشته شد', Boolean(onDisk.members) && Object.keys(onDisk.members).length === 1);
  ok('state.json تولد عضو را نگه داشت', onDisk.members[String(SARA.id)]?.birthday?.month === 4);

  child.kill('SIGTERM');
  const died = await waitFor(() => child.exitCode !== null, { timeout: 5000 });
  ok('سرور با SIGTERM تمیز خاموش شد', Boolean(died));

  // restart on same data dir → member still approved
  const child2 = spawn(process.execPath, ['server/index.js'], { env: { ...childEnv, BOT_API_BASE: fake.baseUrl }, stdio: ['ignore', 'pipe', 'pipe'] });
  const logs2 = [];
  child2.stdout.on('data', (d) => logs2.push(String(d)));
  child2.stderr.on('data', (d) => logs2.push(String(d)));
  const up2 = await waitFor(async () => { try { const r = await fetch(`${base}/health`); return r.ok; } catch { return false; } }, { timeout: 10000 });
  ok('سرور دوباره بالا آمد', Boolean(up2));
  await sleep(600);
  fake.message(0, 'منو', SARA);
  await waitFor(() => /از منوی زیر/.test(lastTo(fake, SARA.id)?.text || ''));
  ok('عضو تأییدشده بعد از ری‌استارت همچنان دسترسی دارد', /از منوی زیر/.test(lastTo(fake, SARA.id).text));

  const status2 = await (await fetch(`${base}/api/status`)).json();
  ok('گزارش وضعیت بعد از ری‌استارت درست است', status2.members === 1 && status2.ok === true);

  child2.kill('SIGTERM');
  await waitFor(() => child2.exitCode !== null, { timeout: 5000 });
  await cleanup();

  async function cleanup() {
    try { child.kill('SIGTERM'); } catch { /* noop */ }
    try { child2?.kill('SIGTERM'); } catch { /* noop */ }
    await fake.close();
    await rm(dataDir, { recursive: true, force: true });
  }
}

main()
  .then(() => {
    console.log('\n' + '─'.repeat(52));
    console.log(`📊 نتیجه: ${passed} موفق، ${failed} ناموفق`);
    if (failed) { console.log('   ناموفق‌ها: ' + fails.join(' · ')); process.exit(1); }
    console.log('✅ اجرای واقعی سرور تأیید شد.\n');
    process.exit(0);
  })
  .catch((e) => { console.error('\n💥 خطای اجرا:', e); process.exit(1); });
