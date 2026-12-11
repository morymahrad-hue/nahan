#!/usr/bin/env node
/**
 * Headless smoke tests for the panel + bot logic.
 *   npm test
 * Uses jsdom (devDependency only) to boot the built bundle.
 */
import { JSDOM } from 'jsdom';
import { readFile } from 'node:fs/promises';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
process.on('unhandledRejection', (e) => {
  console.error('UNHANDLED REJECTION:', e?.name, e?.message, (e?.stack || '').split('\n').slice(0, 6).join('\n'));
});
let failures = 0;
let passes = 0;

function ok(cond, label, extra = '') {
  if (cond) { passes++; console.log(`  ✓ ${label}`); }
  else { failures++; console.error(`  ✗ ${label} ${extra}`); }
}

/* ---------------------------------------------------------------- */
/* 1) Pure module tests in Node                                     */
/* ---------------------------------------------------------------- */
console.log('\n▶ Persian date / util');
const util = await import(path.join(root, 'src/core/util.js'));
const j = util.toJalali(2026, 3, 21);
ok(j.jy === 1405 && j.jm === 1 && j.jd === 1, 'نوروز ۲۰۲۶ = ۱ فروردین ۱۴۰۵', JSON.stringify(j));
const j2 = util.toJalali(2026, 12, 11);
ok(j2.jy === 1405 && j2.jm === 9, 'دسامبر ۲۰۲۶ در آذر/دی ۱۴۰۵', JSON.stringify(j2));
ok(util.faNum('123') === '۱۲۳', 'تبدیل ارقام فارسی');
ok(util.enNum('۴۵۶') === '456', 'تبدیل ارقام لاتین');
ok(util.template('سلام {name}!', { name: 'سارا' }) === 'سلام سارا!', 'قالب متغیرها');

console.log('\n▶ Bale client');
const bale = await import(path.join(root, 'src/core/bale.js'));
ok(bale.tokenLooksValid('123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw'), 'ساختار توکن معتبر');
ok(!bale.tokenLooksValid('hello'), 'توکن نامعتبر رد می‌شود');
ok(bale.normalizeToken(' bot123:abc ').startsWith('123'), 'نرمال‌سازی توکن');
const kb = bale.toBaleKeyboard([[{ text: 'آ', cb: 'x' }], [{ text: 'ب', url: 'https://a.b' }]]);
ok(kb.inline_keyboard.length === 2 && kb.inline_keyboard[1][0].url === 'https://a.b', 'ساخت کیبورد بله');
ok(bale.maskToken('123456789:ABCDEFGHIJKLMNOPQRSTUV') === '123456••••••STUV', 'ماسک توکن', bale.maskToken('123456789:ABCDEFGHIJKLMNOPQRSTUV'));

console.log('\n▶ Bot: registration + approval flow');
// minimal localStorage for store.js
const mem = new Map();
global.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
  key: (i) => [...mem.keys()][i] || null,
  get length() { return mem.size; },
};
global.sessionStorage = global.localStorage;


const store = await import(path.join(root, 'src/core/store.js'));
const routerMod = await import(path.join(root, 'src/bot/router.js'));
const auth = await import(path.join(root, 'src/bot/auth.js'));
store.loadState();
store.mutate((s) => {
  s.secrets.ownerId = '999999999';
  s.secrets.botToken = '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw';
  s.members.push({ id: '999999999', name: 'مالک', role: 'owner', status: 'active', joinedAt: Date.now() });
  s.admins.push({ id: '999999999', name: 'مالک', role: 'owner', caps: [], active: true });
}, 'test');

const outbox = [];
const reply = async (chatId, text, extra) => { outbox.push({ chatId: String(chatId), text, extra }); };

const upd = (id, text, extra = {}) => ({
  update_id: id,
  message: { message_id: id, from: { id: 111222333, first_name: 'سارا', username: 'sara' }, chat: { id: 111222333, type: 'private' }, text, ...extra },
});

await routerMod.handleUpdate(store.getState(), upd(1, '/start'), reply);
ok(outbox.some((o) => o.chatId === '111222333' && /خوش آمد/.test(o.text)), 'کاربر ناشناس پیام خوش‌آمد می‌گیرد');
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), upd(2, 'محمد مرادپور'), reply);
ok(outbox.some((o) => /نام/.test(o.text) || /نسبت/.test(o.text)), 'گام نام پذیرفته شد');
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), upd(3, 'پسرعمو'), reply);
ok(outbox.some((o) => /شماره/.test(o.text)), 'گام نسبت پذیرفته شد');
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), upd(4, '09121234567'), reply);
ok(outbox.some((o) => /تولد/.test(o.text)), 'گام شماره پذیرفته شد');
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), upd(5, '04/12'), reply);
ok(outbox.some((o) => /بازبینی|درست است/.test(o.text)), 'گام تولد → بازبینی');
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), { update_id: 6, callback_query: { id: 'c1', from: { id: 111222333, first_name: 'سارا' }, message: { message_id: 6, chat: { id: 111222333 } }, data: 'reg:submit' } }, reply);
ok(store.getState().requests.some((r) => r.status === 'pending'), 'درخواست در صف تأیید ثبت شد');
ok(outbox.some((o) => o.chatId === '999999999' && /درخواست عضویت جدید/.test(o.text)), 'به مدیر پیام تأیید رفت');

// member tries a command before approval
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), upd(7, '/menu'), reply);
ok(outbox.some((o) => /درخواستت|موفقیت|تأیید/.test(o.text)), 'عضو تأییدنشده به منو دسترسی ندارد');

// admin approves via callback
const reqId = store.getState().requests.find((r) => r.status === 'pending').id;
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), { update_id: 8, callback_query: { id: 'c2', from: { id: 999999999, first_name: 'مالک' }, message: { message_id: 8, chat: { id: 999999999 } }, data: `ap:${reqId}` } }, reply);
ok(store.getState().members.some((m) => m.id === '111222333' && m.status === 'active'), 'تأیید ادمین عضو را فعال کرد');
ok(store.getState().events.some((e) => e.type === 'birthday' && e.memberId === '111222333'), 'مناسبت تولد خودکار ساخته شد');
ok(outbox.some((o) => o.chatId === '111222333' && /تبریک/.test(o.text)), 'به عضو تأییدشده خبر داده شد');

outbox.length = 0;
await routerMod.handleUpdate(store.getState(), upd(9, '/menu'), reply);
ok(outbox.some((o) => /مناسبت|اعضای فعال/.test(o.text)), 'عضو تأییدشده منو را می‌بیند');
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), upd(10, '/id'), reply);
ok(outbox.some((o) => o.text.includes('111222333')), 'دستور /id آیدی عددی می‌دهد');
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), upd(11, '/broadcast سلام خانواده'), reply);
ok(!outbox.some((o) => o.chatId === '111222333' && o.text === 'سلام خانواده'), 'عضو عادی اجازهٔ همگانی ندارد');
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), { update_id: 12, message: { message_id: 12, from: { id: 999999999, first_name: 'مالک' }, chat: { id: 999999999 }, text: '/broadcast سلام خانواده' } }, reply);
ok(outbox.some((o) => o.chatId === '111222333' && o.text === 'سلام خانواده'), 'مدیر پیام همگانی می‌فرستد');

console.log('\n▶ Lock mode');
store.mutate((s) => { s.settings.lock.enabled = true; }, 'test');
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), upd(13, '/menu'), reply);
ok(outbox.some((o) => /غیرفعال|متوقف/.test(o.text)), 'قفل سراسری اعضا را نگه می‌دارد');
store.mutate((s) => { s.settings.lock.enabled = false; }, 'test');

console.log('\n▶ Games');
const games = await import(path.join(root, 'src/bot/games.js'));
store.mutate((s) => { s.games.quiz.push({ id: 'q1', question: 'تست؟', options: ['الف', 'ب'], correctIndex: 0, points: 7, active: true }); }, 'test');
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), { update_id: 14, message: { message_id: 14, from: { id: 111222333, first_name: 'سارا' }, chat: { id: 111222333 }, text: '🎮 بازی‌ها' } }, reply);
ok(outbox.some((o) => /بازی/.test(o.text)), 'منوی بازی نمایش داده شد');
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), { update_id: 15, callback_query: { id: 'c3', from: { id: 111222333, first_name: 'سارا' }, message: { message_id: 15, chat: { id: 111222333 } }, data: 'game:quiz' } }, reply);
ok(outbox.some((o) => /مسابقه/.test(o.text)), 'مسابقه شروع شد');
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), { update_id: 16, callback_query: { id: 'c4', from: { id: 111222333, first_name: 'سارا' }, message: { message_id: 16, chat: { id: 111222333 } }, data: 'game:quiz:0' } }, reply);
ok(store.getState().games.scores.some((s) => String(s.memberId) === '111222333' && s.points > 0), 'پاسخ درست امتیاز داد');

console.log('\n▶ Polls');
store.mutate((st) => { st.polls.push({ id: 'poll1', question: 'کجا بریم؟', options: [{ text: 'پارک', votes: [] }, { text: 'خانه', votes: [] }], status: 'open', createdAt: Date.now(), createdBy: 'ادمین' }); }, 'test');
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), upd(17, '/polls'), reply);
ok(outbox.some((o) => /کجا بریم/.test(o.text)), 'نظرسنجی در ربات دیده می‌شود');
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), { update_id: 18, callback_query: { id: 'c5', from: { id: 111222333, first_name: 'سارا' }, message: { message_id: 18, chat: { id: 111222333 } }, data: 'poll:poll1:1' } }, reply);
ok(store.getState().polls.find((p) => p.id === 'poll1').options[1].votes.includes('111222333'), 'رأی عضو ثبت شد');
outbox.length = 0;
await routerMod.handleUpdate(store.getState(), upd(19, '/tree'), reply);
ok(outbox.some((o) => /شجره‌نامه/.test(o.text)), 'شجره‌نامه در ربات نمایش داده می‌شود');

console.log('\n▶ Panel rendering (jsdom)');
const html = await readFile(path.join(root, 'index.html'), 'utf8');
const appjs = await readFile(path.join(root, 'dist/app.js'), 'utf8');
const dom = new JSDOM(html, {
  url: 'https://morymahrad-hue.github.io/nahan/',
  runScripts: 'outside-only',
  pretendToBeVisual: true,
});
const { window } = dom;
window.TextEncoder = TextEncoder;
window.TextDecoder = TextDecoder;
Object.defineProperty(window, 'crypto', { value: globalThis.crypto, configurable: true });
window.matchMedia = window.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
window.fetch = async () => new Response('{"ok":true,"result":{"id":1,"is_bot":true,"first_name":"تست","username":"testbot"}}', { headers: { 'content-type': 'application/json' } });
// pre-seed localStorage with a valid session so the panel boots into the app
const sess = { ok: true, ownerId: '999999999', token: '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw', remember: true, at: Date.now() };
const saved = {
  settings: { botName: 'ربات تست', requireApproval: true, lock: { enabled: false, text: 'x' }, quietHours: { from: 23, to: 7 }, menuLayout: [], branding: {} },
  secrets: { botToken: sess.token, ownerId: '999999999', apiKey: 'mfb_test' },
  members: [{ id: '999999999', name: 'مالک تست', role: 'owner', status: 'active', joinedAt: Date.now(), medals: [] }, { id: '1', name: 'سارا مرادپور', relation: 'دختر', role: 'member', status: 'active', joinedAt: Date.now() }],
  admins: [{ id: '999999999', name: 'مالک', role: 'owner', caps: [], active: true }],
  requests: [{ id: 'req1', userId: '2', displayName: 'علی مرادپور', relation: 'پسر', status: 'pending', createdAt: Date.now() }],
  events: [{ id: 'e1', type: 'birthday', title: 'تولد سارا', month: 4, day: 12, emoji: '🎂', reminderDays: [3, 1, 0] }],
  gallery: [], guestbook: [], suggestions: [], polls: [], media: [], posts: [], moods: [],
  games: { quiz: [{ id: 'q1', question: 'تست؟', options: ['الف', 'ب'], correctIndex: 0, points: 5 }], scores: [{ memberId: '1', points: 20, plays: 2 }], sessions: [], awards: [] },
  broadcast: { queue: [], history: [], cursor: 0, running: false },
  logs: { lines: [] }, chat: { messages: [], favorites: [] },
  ui: { botChat: [], auth: {} },
  runtime: { online: false, sent: 0, received: 0, updates: 0, errors: 0, cursor: 0 },
  daily: { seen: {} },
  meta: { installedAt: Date.now(), createdAt: Date.now(), updatedAt: Date.now(), version: '1.0.0' },
};
window.localStorage.setItem('moradpour_family_bot_v1', JSON.stringify(saved));
window.localStorage.setItem('moradpour_family_bot_session', JSON.stringify(sess));
window.sessionStorage.setItem('moradpour_family_bot_session', JSON.stringify(sess));
window.console = { ...console, log: () => {}, warn: () => {}, error: () => {} };
dom.window.eval(appjs);
await new Promise((r) => setTimeout(r, 900));
const doc = window.document;
ok(Boolean(doc.querySelector('.app')), 'پنل اصلی رندر شد');
ok(Boolean(doc.querySelector('.sidebar .nav-item')), 'نوار کناری ساخته شد');
ok(doc.body.textContent.includes('داشبورد') || doc.body.textContent.includes('اعضای فعال'), 'داشبورد محتوا دارد');
ok(doc.querySelectorAll('.nav-item').length >= 15, 'همهٔ مسیرها در منو هستند', String(doc.querySelectorAll('.nav-item').length));

// navigate through every route and make sure the content renders
const routes = ['bot', 'members', 'approvals', 'events', 'polls', 'tree', 'gallery', 'guestbook', 'suggestions', 'messages', 'broadcast', 'notifications', 'games', 'reports', 'admins', 'permissions', 'settings', 'texts', 'menu', 'commands', 'server', 'install', 'backup', 'logs', 'help'];
for (const r of routes) {
  const nav = [...doc.querySelectorAll('.nav-item')].find((n) => n.dataset.route === r);
  if (!nav) { ok(false, `مسیر ${r} در منو نیست`); continue; }
  nav.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await new Promise((res) => setTimeout(res, 60));
  const content = doc.querySelector('.content');
  const text = content ? content.textContent : '';
  ok(content && content.children.length > 0 && text.trim().length > 12, `مسیر ${r} رندر شد`, text.slice(0, 40));
}

console.log('\n▶ Panel interactions');
const settingsNav = [...doc.querySelectorAll('.nav-item')].find((n) => n.dataset.route === 'settings');
settingsNav.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
await new Promise((r) => setTimeout(r, 80));
ok(doc.body.textContent.includes('تنظیمات ربات'), 'صفحهٔ تنظیمات باز شد');
const sw = doc.querySelector('.switch');
ok(Boolean(sw), 'سوییچ‌ها رندر شدند');
if (sw) { sw.dispatchEvent(new window.MouseEvent('click', { bubbles: true })); ok(true, 'کلیک سوییچ بدون خطا'); }

// approvals page + approve button
[...doc.querySelectorAll('.nav-item')].find((n) => n.dataset.route === 'approvals').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
await new Promise((r) => setTimeout(r, 80));
ok(doc.body.textContent.includes('علی مرادپور'), 'درخواست در صفحهٔ تأیید دیده می‌شود');


console.log('\n▶ Real sign-in (mock Bale API)');
{
  const html2 = await readFile(path.join(root, 'index.html'), 'utf8');
  const appjs2 = await readFile(path.join(root, 'dist/app.js'), 'utf8');
  const dom2 = new JSDOM(html2, { url: 'https://morymahrad-hue.github.io/nahan/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom2.window;
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  Object.defineProperty(w, 'crypto', { value: globalThis.crypto, configurable: true });
  w.scrollTo = () => {};
  let calls = 0; let lastUrl = '';
  w.fetch = async (url) => {
    calls++;
    lastUrl = String(url);
    const decoded = decodeURIComponent(String(url));
    if (decoded.includes('getMe')) {
      return new Response(JSON.stringify({ ok: true, result: { id: 999, is_bot: true, first_name: 'ربات آزمایشی', username: 'fam_test_bot' } }), { headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { headers: { 'content-type': 'application/json' } });
  };
  w.console = { ...console, log: () => {}, warn: () => {}, error: () => {} };
  w.eval(appjs2);
  await new Promise((r) => setTimeout(r, 500));
  const doc2 = w.document;
  ok(Boolean(doc2.querySelector('.gate')), 'صفحهٔ ورود نمایش داده شد');
  const modeToken = [...doc2.querySelectorAll('.gate button')].find((b) => b.textContent.includes('ورود با توکن'));
  ok(Boolean(modeToken), 'انتخاب حالت «ورود با توکن» موجود است');
  modeToken.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 300));
  const inputs = doc2.querySelectorAll('.gate input');
  const tokenIn = inputs[0]; const ownerIn = inputs[1];
  tokenIn.value = '7000000001:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw';
  ownerIn.value = '7000000001';
  const loginBtn = [...doc2.querySelectorAll('.gate button')].find((b) => b.textContent.includes('اتصال و ورود'));
  ok(Boolean(loginBtn), 'دکمهٔ ورود موجود است');
  loginBtn.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  // sign-in does a live getMe + writes members/session; give it room
  for (let i = 0; i < 30 && !w.document.querySelector('.app'); i++) await new Promise((r) => setTimeout(r, 100));
  ok(calls > 0, 'درخواست getMe به بله ارسال شد (بدون پراکسی ثالث) درخواست=' + calls);
  ok(!/allorigins|corsproxy|proxy\?/.test(String(lastUrl || '')), 'توکن به پراکسی عمومی ارسال نشد', String(lastUrl).slice(0, 80));
  ok(Boolean(doc2.querySelector('.app')), 'پس از ورود موفق، پنل باز شد');
  const st = JSON.parse(w.localStorage.getItem('moradpour_family_bot_v1') || '{}');
  ok(st?.secrets?.botToken?.startsWith('7000000001'), 'توکن در ذخیره‌سازی ثبت شد');
  ok(st?.members?.some((m) => m.id === '7000000001' && m.role === 'owner'), 'حساب مالک ساخته شد');
  ok(Boolean(w.sessionStorage.getItem('moradpour_family_bot_session')), 'نشست ذخیره شد');
}

console.log('\n▶ Demo mode');
{
  const html3 = await readFile(path.join(root, 'index.html'), 'utf8');
  const appjs3 = await readFile(path.join(root, 'dist/app.js'), 'utf8');
  const dom3 = new JSDOM(html3, { url: 'https://morymahrad-hue.github.io/nahan/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom3.window;
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
  Object.defineProperty(w, 'crypto', { value: globalThis.crypto, configurable: true });
  w.scrollTo = () => {};
  w.fetch = async () => new Response('{"ok":false}', { headers: { 'content-type': 'application/json' } });
  w.console = { ...console, log: () => {}, warn: () => {}, error: () => {} };
  w.eval(appjs3);
  await new Promise((r) => setTimeout(r, 400));
  const doc3 = w.document;
  const demo = [...doc3.querySelectorAll('.link-btn')].find((b) => b.textContent.includes('نمونه'));
  ok(Boolean(demo), 'دکمهٔ حالت نمایشی هست');
  demo.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 900));
  ok(Boolean(doc3.querySelector('.app')), 'حالت نمایشی پنل را باز کرد');
  ok(doc3.querySelectorAll('.nav-item').length >= 20, 'همهٔ منوها در حالت نمایشی موجودند');
  ok(doc3.body.textContent.includes('مالک نمونه') || doc3.body.textContent.includes('مالک'), 'نام مالک در پنل دیده می‌شود');
  const routes2 = ['dashboard', 'approvals', 'members', 'events', 'games', 'reports', 'commands'];
  for (const r of routes2) {
    const nav = [...doc3.querySelectorAll('.nav-item')].find((n) => n.dataset.route === r);
    if (!nav) { ok(false, `مسیر ${r} نیست`); continue; }
    nav.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
    await new Promise((res) => setTimeout(res, 70));
    const t = doc3.querySelector('.content')?.textContent || '';
    ok(t.trim().length > 30, `حالت نمایشی: ${r}`, t.slice(0, 30));
  }
}



console.log('\n▶ Encryption round-trip (AES-256)');
{
  const storage = await import(path.join(root, 'src/core/storage.js'));
  const enc = await storage.encryptBackup('رمز-قوی-۱۲۳', { includeSecrets: true });
  ok(enc.includes('moradpour-encrypted-v1') && enc.includes('AES-GCM'), 'فایل رمزنگاری‌شده ساخته شد');
  ok(!enc.includes('moradpour_family_bot') && !enc.includes('999999999'), 'محتوای فایل رمزنگاری‌شده قابل خواندن نیست');
  const dec = await storage.decryptBackup('رمز-قوی-۱۲۳', enc);
  ok(dec && dec.settings && Array.isArray(dec.members), 'رمزگشایی با گذرواژهٔ درست موفق بود');
  let failed = false;
  try { await storage.decryptBackup('رمز-اشتباه', enc); } catch { failed = true; }
  ok(failed, 'گذرواژهٔ اشتباه رد می‌شود');
}

console.log('\n▶ Code generation (bot blueprint)');
{
  const gen = await import(path.join(root, 'src/core/configExport.js'));
  const nodeBot = gen.generateNodeBot(store.getState());
  ok(nodeBot.includes('getUpdates') && nodeBot.includes('approve') && nodeBot.includes('CONFIG'), 'کد Node.js ربات تولید شد');
  ok(nodeBot.includes('tapi.bale.ai'), 'کد به API بله متصل است');
  const worker = gen.generateWorker(store.getState());
  ok(worker.includes('export default') && worker.includes('BOT_TOKEN'), 'کد Cloudflare Worker تولید شد');
  const snippets = gen.generateApiSnippets(store.getState());
  ok(snippets.send.includes('tapi.bale.ai') && snippets.webhook.includes('setWebhook'), 'قطعه‌کدهای cURL تولید شدند');
  // the generated Node bot must be syntactically valid JavaScript
  const { execSync } = await import('node:child_process');
  const tmp = path.join(root, 'tmp-gen.mjs');
  const fs = await import('node:fs/promises');
  await fs.writeFile(tmp, nodeBot);
  let syntaxOk = true;
  try { execSync(`node --check ${JSON.stringify(tmp)}`, { stdio: 'pipe' }); } catch (e) { syntaxOk = false; console.error(String(e.stderr || e.message).slice(0, 300)); }
  await fs.unlink(tmp).catch(() => {});
  ok(syntaxOk, 'کد تولیدی Node.js از نظر نحوی معتبر است');
  await fs.writeFile(tmp, worker);
  syntaxOk = true;
  try { execSync(`node --check ${JSON.stringify(tmp)}`, { stdio: 'pipe' }); } catch { syntaxOk = false; }
  await fs.unlink(tmp).catch(() => {});
  ok(syntaxOk, 'کد تولیدی Worker از نظر نحوی معتبر است');
}

console.log('\n▶ Scheduler & persistence');
{
  const scheduler = await import(path.join(root, 'src/core/scheduler.js'));
  let dispatched = 0;
  const io = { send: async () => { dispatched++; }, notify: () => [] };
  store.mutate((st) => { st.members.push({ id: '555000111', name: 'عضو تست', role: 'member', status: 'active' }); }, 'test');
  await scheduler.runScheduler(store.getState(), io);
  ok(true, 'زمان‌بند بدون خطا اجرا شد');
  // export/import round trip
  const exportMod = await import(path.join(root, 'src/core/storage.js'));
  const plain = JSON.parse(exportMod.exportPlain({ includeSecrets: false }));
  ok(!plain.secrets.botToken || !plain.secrets.botToken.startsWith('1234'), 'پشتیبان ساده توکن را ماسک می‌کند');
  ok(plain.members.length > 0 && plain.settings, 'پشتیبان شامل داده‌های اصلی است');
  store.applyBackup(plain);
  ok(store.getState().members.length === plain.members.length, 'بازیابی پشتیبان داده را برمی‌گرداند');
}

console.log('\n▶ Module exports (every export resolves)');
{
  let missing = 0;
  const fs = await import('node:fs/promises');
  async function walk(dir) {
    const out = [];
    for (const e of await fs.readdir(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) out.push(...(await walk(p)));
      else if (e.name.endsWith('.js')) out.push(p);
    }
    return out;
  }
  const files = await walk(path.join(root, 'src'));
  const srcs = new Map();
  for (const f of files) srcs.set(f, await fs.readFile(f, 'utf8'));
  for (const [file, src] of srcs) {
    const re = /import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]/g;
    let m;
    while ((m = re.exec(src))) {
      const names = m[1].split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean);
      const target = path.resolve(path.dirname(file), m[2]);
      const targetSrc = srcs.get(target);
      if (!targetSrc) continue; // external
      for (const n of names) {
        const exported = new RegExp(`export\\s+(const|let|function|async function|class|\{)[^;]*\\b${n}\\b`, 's').test(targetSrc)
          || new RegExp(`export\\s*\\{[^}]*\\b${n}\\b`, 's').test(targetSrc);
        if (!exported) { missing++; console.error(`  ✗ ${path.relative(root, file)} → ${n} از ${m[2]}`); }
      }
    }
  }
  ok(missing === 0, 'همهٔ importها در ماژول‌ها معتبرند', String(missing));
}

/* --------------------------- server bridge ------------------------ */
console.log('\n▶ پل سرور: قرارداد و اعتبارسنجی');
{
  const bridge = await import(path.join(root, 'src/core/bridge.js')).catch(() => null);
  ok(Boolean(bridge), 'ماژول پل سرور بارگذاری می‌شود');
  ok(['loadBridgeConfig', 'saveBridgeConfig', 'bridge', 'friendlyError'].every((k) => k in bridge), 'توابع پل تعریف شده‌اند');
  ok(['status', 'state', 'send', 'broadcast', 'approve', 'reject', 'sync'].every((k) => typeof bridge.bridge[k] === 'function'), 'پل سرور عملیات API دارد');
  ok(/کلید/.test(bridge.friendlyError(new Error('خطای سرور (401)'))), 'خطای 401 پیام فارسی می‌دهد');
  ok(/اتصال برقرار نشد/.test(bridge.friendlyError(new Error('Failed to fetch'))), 'خطای شبکه پیام راهنما می‌دهد');
}

console.log('\n▶ سرور: قرارداد پل و منطق مشترک');
{
  const { BRIDGE_CONTRACT, handleBridge } = await import(path.join(root, 'server/bot/bridge.js'));
  ok(BRIDGE_CONTRACT.version === 1, 'قرارداد پل نسخه دارد');
  ok(BRIDGE_CONTRACT.endpoints.length >= 7, 'همهٔ مسیرهای پل مستند شده‌اند');
  ok(BRIDGE_CONTRACT.endpoints.find((e) => e.path === '/api/status')?.auth === false, 'مسیر /api/status عمومی است');

  const doc = { members: {}, requests: {}, events: [], polls: [], quiz: [], counts: { sent: 5, received: 9 }, logs: [] };
  const ctx = { ownerId: '1', adminIds: [] };
  const req = (p, method = 'GET', body, key) => new Request(`https://x.dev${p}`, {
    method,
    headers: { ...(key ? { 'x-api-key': key } : {}), 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const deps = { doc, ctx, persist: async () => {}, send: async () => {}, panelKey: 'k' };

  const status = await handleBridge(req('/api/status'), deps);
  const statusJson = await status.json();
  ok(status.status === 200 && statusJson.ok === true, 'پل: /api/status بدون کلید پاسخ می‌دهد');
  ok(statusJson.sent === 5 && statusJson.received === 9, 'پل: شمارنده‌ها را برمی‌گرداند');

  const blocked = await handleBridge(req('/api/state'), deps);
  ok(blocked.status === 401, 'پل: /api/state بدون کلید 401 می‌دهد');
  const allowed = await handleBridge(req('/api/state', 'GET', null, 'k'), deps);
  ok(allowed.status === 200 && (await allowed.json()).ok, 'پل: /api/state با کلید داده می‌دهد');

  const badSync = await handleBridge(req('/api/sync', 'POST', {}, 'k'), deps);
  ok(badSync.status === 200, 'پل: همگام‌سازی خالی پذیرفته می‌شود');
  const sync = await handleBridge(req('/api/sync', 'POST', { polls: [{ id: 'p', options: [] }] }, 'k'), deps);
  ok(sync.status === 200 && doc.polls.length === 1, 'پل: همگام‌سازی نظرسنجی را مینویسد');

  const badJson = await handleBridge(new Request('https://x.dev/api/sync', { method: 'POST', headers: { 'x-api-key': 'k' }, body: '{oops' }), deps);
  ok(badJson.status === 400, 'پل: JSON نامعتبر 400 می‌دهد');
}

console.log('\n▶ سرور: مقاوم‌سازی وضعیت (normalizeDoc)');
{
  const { normalizeDoc, newBotDoc } = await import(path.join(root, 'server/bot/engine.js'));
  const empty = normalizeDoc({});
  ok(Array.isArray(empty.logs) && typeof empty.members === 'object', 'وضعیت خالی کامل می‌شود');
  const broken = normalizeDoc({ members: null, logs: 'nope', counts: null, sessions: 5 });
  ok(typeof broken.members === 'object' && Array.isArray(broken.logs) && broken.counts.received === 0, 'وضعیت خراب بدون خطا ترمیم می‌شود');
  const fresh = newBotDoc();
  ok(['members', 'requests', 'events', 'polls', 'quiz', 'scores', 'logs'].every((k) => k in fresh), 'وضعیت تازه ساختار ثابت دارد');
  const shared = { events: [{ id: 'x' }] };
  const n = normalizeDoc(shared);
  n.events.push({ id: 'y' });
  ok(shared.events.length === 2, 'normalizeDoc همان شیء را تغییر می‌دهد');
}

console.log('\n▶ سرور: پراکسی و ماسک توکن');
{
  const api = await import(path.join(root, 'server/lib/baleApi.js'));
  ok(api.tokenLooksValid('123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw'), 'توکن معتبر شناخته می‌شود');
  ok(!api.tokenLooksValid('123:abc'), 'توکن کوتاه رد می‌شود');
  ok(api.normalizeToken('bot123456789:AAH') === '123456789:AAH', 'توکن با پیشوند bot تمیز می‌شود');
  const masked = api.maskToken('123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw');
  ok(!masked.includes('AAHdqTcv') && masked.includes('••••'), 'ماسک توکن نشت نمی‌دهد');
  ok(api.keyboard([[{ text: 'a', cb: 'x' }]])?.inline_keyboard[0][0].callback_data === 'x', 'کیبورد از ردیف‌ها ساخته می‌شود');
  ok(api.keyboard([]) === undefined, 'کیبورد خالی undefined است');
  const chunks = api.chunkText('a'.repeat(9000), 4000);
  ok(chunks.length === 3 && chunks.every((c) => c.length <= 4000), 'متن بلند به چند تکه شکسته می‌شود');
  ok(api.chunkText('سلام').length === 1, 'متن کوتاه یک تکه می‌ماند');
}

console.log('\n▶ سرور: فایل‌های استقرار آماده‌اند');
{
  const must = ['Dockerfile', 'render.yaml', 'fly.toml', 'wrangler.toml', '.github/workflows/bot.yml', 'server/index.js', 'worker/index.js', 'tools/bot-actions.mjs'];
  for (const f of must) ok(`فایل ${f} موجود است`, await access(path.join(root, f)).then(() => true).catch(() => false));
  const wf = await readFile(path.join(root, '.github/workflows/bot.yml'), 'utf8');
  ok(wf.includes('secrets.BOT_TOKEN') && wf.includes('secrets.OWNER_ID'), 'workflow از اسرار استفاده می‌کند');
  ok(!/echo\s+\$\{\{\s*secrets\.BOT_TOKEN/.test(wf), 'workflow توکن را چاپ نمی‌کند');
  ok(wf.includes("cron: '*/5 * * * *'"), 'workflow زمان‌بندی ۵ دقیقه دارد');
  ok(wf.includes('timeout-minutes: 360'), 'workflow سقف ۶ ساعت را رعایت می‌کند');
  const docker = await readFile(path.join(root, 'Dockerfile'), 'utf8');
  ok(docker.includes('HEALTHCHECK'), 'Dockerfile سلامت‌سنجی دارد');
  ok(/USER node/.test(docker), 'Dockerfile با کاربر غیر روت اجرا می‌شود');
}


console.log('\n▶ رلهٔ سرور: توکن در مرورگر نمی‌ماند و پراکسی ثالث پیش‌فرض نیست');
{
  const baleSrc = await readFile(path.join(root, 'src/core/bale.js'), 'utf8');
  ok(/proxy\s*=\s*false/.test(baleSrc), 'پراکسی ثالث به‌صورت پیش‌فرض خاموش است');
  ok(baleSrc.includes('TRANSPORT') && baleSrc.includes('RELAY'), 'حالت رله تعریف شده است');
  ok(baleSrc.includes('/api/bale'), 'کلاینت مرورگر به رلهٔ سرور وصل می‌شود');
  ok(!/allorigins[^\n]*\+\s*tkn/.test(baleSrc), 'توکن مستقیم در آدرس پراکسی عمومی قرار نمی‌گیرد');
  const srv = await readFile(path.join(root, 'server/index.js'), 'utf8');
  ok(srv.includes("path === '/bale'"), 'سرور مسیر /api/bale را دارد');
  ok(srv.includes("method === 'getUpdates'"), 'سرور getUpdates را رد می‌کند');
  const gateSrc = await readFile(path.join(root, 'src/panel/views/gate.js'), 'utf8');
  ok(gateSrc.includes('verifyServerPairing'), 'دروازهٔ ورود اتصال به سرور را پشتیبانی می‌کند');
  const rtSrc = await readFile(path.join(root, 'src/core/runtime.js'), 'utf8');
  ok(/isServerMode\(\)/.test(rtSrc), 'موتور حالت سرور را می‌شناسد');
  ok(rtSrc.includes('if (isServerMode()) return;'), 'در حالت سرور مرورگر getUpdates نمی‌زند');
  ok(/!token && !s\.settings\?\.serverMode/.test(rtSrc), 'کلاینت بدون توکن در حالت سرور ساخته می‌شود');
  ok(srv.includes('ownerId:'), 'سرور آیدی مالک را برای پنل برمی‌گرداند');
  ok(!/form\s*=\s*\{[^}]*mode:\s*'token'/.test(gateSrc), 'حالت پیش‌فرض ورود «اتصال به سرور» است');
}

/* ---------------------------------------------------------------- */
console.log(`\n${passes + failures >= 0 ? '' : ''}`);

console.log(`\n${failures === 0 ? '✅' : '❌'} ${passes} passed, ${failures} failed\n`);
process.exit(failures ? 1 : 0);
