/* ============================================================================
 * Commands + callback router for approved members
 * ========================================================================== */

import { mutate, addLog } from '../core/store.js';
import { canApprove, canManage, normalizeId } from '../core/rbac.js';
import { toBaleKeyboard } from '../core/bale.js';
import { faNum, jalaliDateString, template, uid, pick, shuffle, truncate, monthName, nextOccurrenceDays } from '../core/util.js';
import { MEDALS, APP } from '../config.js';
import { mainMenuText, mainMenuInline, mainMenuRows, MENU_ITEMS, backKeyboard } from './menu.js';
import { handleRegCallback, approveRequest, rejectRequest } from './auth.js';
import * as games from './games.js';

const state = () => import('../core/store.js').then((m) => m.getState());

export async function route(state, user, sender, chatId, text, msg, reply, meta) {
  const { isCallback, callbackData } = meta;

  // ------------------------------- callbacks ------------------------------
  if (isCallback) {
    const handled = await handleRegCallback(state, sender, chatId, callbackData, reply).catch(() => false);
    // reg:* handled above only when relevant; if it returned silently for
    // non-registration data we continue to normal routing.
    if (callbackData.startsWith('reg:')) return;
    if (await handleCallback(state, user, sender, chatId, callbackData, reply)) return;
    await reply(chatId, 'این گزینه دیگر فعال نیست. /start را بفرستید.');
    return;
  }

  // -------------------------------- commands ------------------------------
  const t = String(text || '').trim();
  const lower = t.toLowerCase();

  if (!t || t === '/start' || lower === 'شروع' || lower === 'start') return showHome(state, user, chatId, reply);
  if (t === '/menu' || t === 'منو' || t === '/help' || t === 'راهنما' || callbackData === 'menu:help') return showHelp(state, user, chatId, reply);
  if (t === '/id' || t === 'آیدی') return reply(chatId, `🆔 آیدی عددی شما:\n<code>${normalizeId(sender.id)}</code>\nنام کاربری: ${sender.username ? '@' + sender.username : 'ندارد'}`);
  if (t === '/me' || t === 'پروفایل من') return showProfile(state, user, chatId, reply);

  if (lower.startsWith('/approve') || lower.startsWith('/approve ')) {
    if (!canApprove(user)) return reply(chatId, '⛔️ شما اجازهٔ این کار را ندارید.');
    const arg = t.split(/\s+/)[1];
    return approveByRef(state, user, chatId, arg, reply);
  }
  if (lower.startsWith('/reject')) {
    if (!canApprove(user)) return reply(chatId, '⛔️ شما اجازهٔ این کار را ندارید.');
    const arg = t.split(/\s+/)[1];
    return rejectByRef(state, user, chatId, arg, reply);
  }
  if (lower === '/pending' || t === 'در انتظار') {
    if (!canApprove(user)) return reply(chatId, '⛔️ شما اجازهٔ این کار را ندارید.');
    return showPending(state, user, chatId, reply);
  }
  if (lower.startsWith('/broadcast') || lower === '/all') {
    if (!canManage(user)) return reply(chatId, '⛔️ ارسال پیام همگانی فقط برای مدیران است.');
    const body = t.replace(/^\/(broadcast|all)\s*/i, '').trim();
    if (!body) return reply(chatId, 'متن پیام را بعد از دستور بنویسید:\n<code>/broadcast سلام خانواده 🌿</code>');
    return broadcastToAll(state, user, chatId, body, reply);
  }
  if (lower.startsWith('/send ')) {
    if (!canManage(user)) return reply(chatId, '⛔️ اجازه ندارید.');
    const [, target, ...rest] = t.split(/\s+/);
    const body = rest.join(' ');
    if (!/^\d{5,}$/.test(target) || !body) return reply(chatId, 'قالب: <code>/send 123456789 متن پیام</code>');
    await reply(target, body);
    await reply(chatId, '✅ ارسال شد.');
    return;
  }
  if (lower === '/stats' || t === 'آمار') {
    return showStats(state, user, chatId, reply);
  }
  if (t === '🎉 مناسبت‌ها' || lower === '/events') return showEvents(state, user, chatId, reply);
  if (t === '👪 اعضای خانواده' || lower === '/family') return showFamily(state, user, chatId, reply);
  if (t === '🎮 بازی‌ها' || lower === '/games' || lower === '/game') return games.showGamesMenu(state, user, chatId, reply);
  if (t === '🖼 گالری' || lower === '/gallery') return showGallery(state, user, chatId, reply);
  if (t === '💬 دفترچه پیام' || lower === '/guestbook') return showGuestbook(state, user, chatId, reply);
  if (t === '💡 پیشنهاد و ایده' || lower === '/suggest') return startSuggestion(state, user, chatId, reply);
  if (t === '🎲 جایزه خانواده' || lower === '/fortune' || lower === '/dice') return showFortune(state, user, chatId, reply);
  if (t === '⚙️ تنظیمات من' || lower === '/settings') return showSettings(state, user, chatId, reply);
  if (t === '🗳 نظرسنجی' || lower === '/polls' || lower === '/poll') return showPolls(state, user, chatId, reply);
  if (t === '🌳 شجره‌نامه' || lower === '/tree' || lower === '/family-tree') return showTree(state, user, chatId, reply);

  // free-text flows (quiz answers, suggestion text, guestbook text)
  if (await games.handleText(state, user, sender, chatId, t, reply)) return;
  if (await handlePendingText(state, user, sender, chatId, t, msg, reply)) return;

  // fallback
  await reply(chatId, `🤔 متوجه نشدم.\nبرای دیدن منو بنویسید <b>منو</b> یا /menu را بفرستید.`, { keyboard: mainMenuInline(user) });
}

/* -------------------------------------------------------------------------- */
/*                                 Views                                      */
/* -------------------------------------------------------------------------- */

export async function showHome(state, user, chatId, reply) {
  await reply(chatId, mainMenuText(state, user), { keyboard: mainMenuInline(user) });
}

async function showHelp(state, user, chatId, reply) {
  const isAdmin = canApprove(user);
  const body =
    `🆘 <b>راهنمای ربات</b>\n` +
    `━━━━━━━━━━━━━━━\n` +
    `• <b>منو</b> — بازگشت به منوی اصلی\n` +
    `• <b>مناسبت‌ها</b> — تولدها و سالگردهای خانواده\n` +
    `• <b>اعضای خانواده</b> — دفترچهٔ تلفن خانواده\n` +
    `• <b>بازی‌ها</b> — مسابقه، چیستان، حافظه، تشخیص خاطره\n` +
    `• <b>گالری</b> — قاب‌های ماندگار خانواده\n` +
    `• <b>دفترچه پیام</b> — پیام گرم برای همه\n` +
    `• <b>پیشنهاد و ایده</b> — ایده‌ات را برای خانواده بفرست\n` +
    `• <b>جایزه خانواده</b> — شانس روزانه\n` +
    `• <b>پروفایل من</b> — اطلاعات و نشان‌های شما\n` +
    `• <b>آیدی</b> — آیدی عددی شما\n` +
    (isAdmin
      ? `\n🛡 <b>دستورهای ادمین</b>\n` +
        `• <code>/pending</code> — درخواست‌های در انتظار\n` +
        `• <code>/approve آی‌دی</code> — تأیید عضو\n` +
        `• <code>/reject آی‌دی</code> — رد عضو\n` +
        `• <code>/broadcast متن</code> — پیام همگانی\n` +
        `• <code>/send آی‌دی متن</code> — پیام به یک نفر\n` +
        `• <code>/stats</code> — آمار\n`
      : '') +
    `\n━━━━━━━━━━━━━━━\n🌿 ${state.settings.botName} • نسخهٔ ${faNum(APP.version)}`;
  await reply(chatId, body, { keyboard: mainMenuInline(user) });
}

async function showProfile(state, user, chatId, reply) {
  const m = user.member || {};
  const medals = (m.medals || []).map((x) => MEDALS[x.id]?.emoji || '🏅').join(' ') || '—';
  const score = (state.games.scores || []).find((s) => normalizeId(s.memberId) === normalizeId(m.id));
  const body =
    `🪪 <b>پروفایل شما</b>\n` +
    `━━━━━━━━━━━━━━━\n` +
    `👤 نام: <b>${m.name || '—'}</b>\n` +
    `👪 نسبت: ${m.relation || '—'}\n` +
    `🆔 آیدی: <code>${m.id || '—'}</code>\n` +
    `🏅 نشان‌ها: ${medals}\n` +
    `🎮 امتیاز بازی‌ها: <b>${faNum(score?.points || 0)}</b>\n` +
    `📅 عضو از: ${m.joinedAt ? jalaliDateString(m.joinedAt) : '—'}\n` +
    `🎂 تولد: ${m.birthdayLabel || 'ثبت نشده'}\n` +
    `━━━━━━━━━━━━━━━\n` +
    `برای ویرایش اطلاعات، به ادمین خانواده پیام دهید یا از پنل خودتان استفاده کنید.`;
  await reply(chatId, body, { keyboard: backKeyboard() });
}

async function showEvents(state, user, chatId, reply) {
  const now = new Date();
  const upcoming = state.events
    .map((e) => ({ ...e, days: nextOccurrenceDays(e, now) }))
    .filter((e) => e.days !== null)
    .sort((a, b) => a.days - b.days)
    .slice(0, 8);

  if (!upcoming.length) {
    await reply(chatId, '🎉 هنوز مناسبت و تولدی ثبت نشده است.\nادمین می‌تواند از پنل، تولدها را اضافه کند.', { keyboard: backKeyboard() });
    return;
  }
  const lines = upcoming.map((e) => {
    const when = e.days === 0 ? '🎈 امروز!' : e.days === 1 ? 'فردا' : `${faNum(e.days)} روز دیگر`;
    return `${e.emoji || '🎗️'} <b>${truncate(e.title, 32)}</b>\n   ${faNum(e.day)} ${monthName(e.month)} • ${when}`;
  });
  await reply(chatId, `🎉 <b>مناسبت‌های نزدیک خانواده</b>\n━━━━━━━━━━━━━━━\n${lines.join('\n\n')}\n━━━━━━━━━━━━━━━\n📅 امروز: ${jalaliDateString()}`, { keyboard: backKeyboard([[{ text: '🔔 یادآوری مناسبت‌ها', cb: 'ev:remind' }]]) });
}

export { nextOccurrenceDays };

async function showFamily(state, user, chatId, reply) {
  const active = state.members.filter((m) => m.status === 'active').sort((a, b) => (a.name || '').localeCompare(b.name || '', 'fa'));
  if (!active.length) return reply(chatId, '👪 هنوز عضوی تأیید نشده است.', { keyboard: backKeyboard() });
  const pageSize = 12;
  return showFamilyPage(state, user, chatId, reply, 0, pageSize);
}

export async function showFamilyPage(state, user, chatId, reply, page, pageSize = 12) {
  const active = state.members.filter((m) => m.status === 'active').sort((a, b) => (a.name || '').localeCompare(b.name || '', 'fa'));
  const total = Math.ceil(active.length / pageSize);
  const slice = active.slice(page * pageSize, (page + 1) * pageSize);
  const canSeePhone = ['owner', 'admin', 'moderator'].includes(user.role);
  const lines = slice.map((m, i) => {
    const phone = canSeePhone && m.phone ? ` • ${faNum(m.phone)}` : '';
    return `${faNum(page * pageSize + i + 1)}. <b>${m.name}</b> — ${m.relation || 'عضو'}${phone}`;
  });
  const rows = [];
  if (total > 1) {
    const nav = [];
    if (page > 0) nav.push({ text: '◀️ قبلی', cb: `fam:${page - 1}` });
    nav.push({ text: `${faNum(page + 1)}/${faNum(total)}`, cb: 'noop' });
    if (page < total - 1) nav.push({ text: 'بعدی ▶️', cb: `fam:${page + 1}` });
    rows.push(nav);
  }
  rows.push([{ text: '⬅️ بازگشت', cb: 'menu:home' }]);
  await reply(chatId, `👪 <b>اعضای خانواده</b> (${faNum(active.length)} نفر)\n━━━━━━━━━━━━━━━\n${lines.join('\n')}`, { keyboard: toBaleKeyboard(rows) });
}

async function showGallery(state, user, chatId, reply) {
  const items = (state.gallery || []).filter((g) => g.published !== false).slice(-10).reverse();
  if (!items.length) return reply(chatId, '🖼 هنوز عکسی در گالری نیست.\nعکس و خاطره‌ها را با ادمین خانواده به اشتراک بگذارید.', { keyboard: backKeyboard([[{ text: '➕ پیشنهاد عکس', cb: 'gal:suggest' }]]) });
  // Bale supports sendPhoto; inform user and offer links for any external URLs
  const lines = items.map((g, i) => `${faNum(i + 1)}. ${g.title || 'بدون عنوان'}${g.note ? ` — ${truncate(g.note, 40)}` : ''}`);
  await reply(chatId, `🖼 <b>گالری خاطره‌ها</b>\n━━━━━━━━━━━━━━━\n${lines.join('\n')}\n\n<i>برای دیدن عکس‌ها از لینک‌های ارسالی ادمین استفاده کنید.</i>`, { keyboard: backKeyboard() });
}

async function showGuestbook(state, user, chatId, reply) {
  const notes = (state.guestbook || []).slice(-8).reverse();
  const lines = notes.length
    ? notes.map((g) => `💬 <b>${g.name}</b>: ${truncate(g.text, 60)}`).join('\n\n')
    : 'هنوز پیامی ثبت نشده است. اولین نفر باشید! 🌱';
  await reply(chatId, `💬 <b>دفترچه پیام خانواده</b>\n━━━━━━━━━━━━━━━\n${lines}`, { keyboard: toBaleKeyboard([[{ text: '✍️ نوشتن پیام', cb: 'gb:write' }], [{ text: '⬅️ بازگشت', cb: 'menu:home' }]]) });
}

async function showFortune(state, user, chatId, reply) {
  const fortunes = [
    'امروز بهترین روز برای تماس با مادربزرگ است ☎️',
    'یک خاطرهٔ قدیمی را با خانواده به اشتراک بگذار 📸',
    'دعوت یک عضو تازه به ربات، امروز کار خوبی است 🌱',
    'امشب چای و خنده با خانواده = بهترین دستاورد روز ☕️',
    'یک جملهٔ زیبا از حافظ برای همه بفرست 🌿',
    'به یک عضو خانواده که کمتر می‌بینی پیام بده 💌',
  ];
  const pts = await games.awardPoints(state, user, 5, 'fortune', 'جایزه خانواده');
  await reply(chatId, `🎲 <b>شانس امروز شما</b>\n━━━━━━━━━━━━━━━\n${pick(fortunes)}\n\n+${faNum(5)} امتیاز خانواده (${faNum(pts)} کل)`, { keyboard: backKeyboard() });
}

async function showSettings(state, user, chatId, reply) {
  await reply(chatId, `⚙️ <b>تنظیمات من</b>\n━━━━━━━━━━━━━━━\nاطلاعات شخصی خود را از طریق ادمین یا پنل ویرایش کنید.\n\n🔕 برای قطع اطلاع‌رسانی، به ادمین پیام دهید.`, { keyboard: backKeyboard() });
}

async function showStats(state, user, chatId, reply) {
  const active = state.members.filter((m) => m.status === 'active').length;
  const pending = state.requests.filter((r) => r.status === 'pending').length;
  const posts = state.posts.length;
  const quizzes = state.games.quiz.length;
  const body =
    `📊 <b>آمار خانواده</b>\n━━━━━━━━━━━━━━━\n` +
    `👪 اعضای فعال: ${faNum(active)}\n` +
    `⏳ در انتظار تأیید: ${faNum(pending)}\n` +
    `📝 پست‌ها: ${faNum(posts)}\n` +
    `🧠 پرسش‌های مسابقه: ${faNum(quizzes)}\n` +
    `🎉 مناسبت‌ها: ${faNum(state.events.length)}\n` +
    `🖼 گالری: ${faNum((state.gallery || []).length)}\n` +
    `━━━━━━━━━━━━━━━\n${APP.name}`;
  await reply(chatId, body, { keyboard: backKeyboard() });
}

/* -------------------------------------------------------------------------- */
/*                            Admin over bot chat                             */
/* -------------------------------------------------------------------------- */

function reviewKeyboard(reqId) {
  return toBaleKeyboard([[
    { text: '✅ تأیید', cb: `ap:${reqId}` },
    { text: '❌ رد', cb: `rj:${reqId}` },
    { text: '👤 پروفایل', cb: `pr:${reqId}` },
  ]]);
}

async function showPending(state, user, chatId, reply) {
  const list = state.requests.filter((r) => r.status === 'pending');
  if (!list.length) return reply(chatId, '✅ هیچ درخواست در انتظاری وجود ندارد.');
  for (const r of list.slice(0, 10)) {
    await reply(
      chatId,
      `⏳ <b>${r.displayName}</b>\n👪 ${r.relation || '—'}\n🆔 <code>${r.userId}</code>`,
      { keyboard: reviewKeyboard(r.id) }
    );
  }
}

async function approveByRef(state, user, chatId, ref, reply) {
  if (!ref) {
    const list = state.requests.filter((r) => r.status === 'pending').slice(0, 10);
    for (const r of list) {
      await reply(chatId, `⏳ <b>${r.displayName}</b> — ${r.relation || '—'}\n🆔 <code>${r.userId}</code>`, { keyboard: reviewKeyboard(r.id) });
    }
    return reply(chatId, 'برای تأیید، دکمهٔ ✅ را بزنید یا <code>/approve آیدی_عددی</code> را بفرستید.');
  }
  const data = await approveFlow(state, user, ref);
  if (!data) return reply(chatId, '❗️درخواستی با این مشخصات یافت نشد.');
  await reply(data.userId, template(state.settings.approvedText, { name: data.displayName }), { keyboard: mainMenuInline({ role: 'member' }) }).catch(() => {});
  await reply(chatId, `✅ <b>${data.displayName}</b> تأیید و به خانواده اضافه شد.`);
}

async function rejectByRef(state, user, chatId, ref, reply) {
  if (!ref) return reply(chatId, 'قالب: <code>/reject آیدی_عددی</code>');
  const data = await rejectFlow(state, user, ref);
  if (!data) return reply(chatId, '❗️درخواستی با این مشخصات یافت نشد.');
  await reply(data.userId, template(state.settings.rejectedText, { name: data.displayName })).catch(() => {});
  await reply(chatId, `❌ درخواست <b>${data.displayName}</b> رد شد.`);
}

export async function approveFlow(state, user, ref) {
  const norm = normalizeId(ref);
  const req = state.requests.find((r) => r.status === 'pending' && (normalizeId(r.userId) === norm || r.id === ref));
  if (!req) return null;
  const res = approveRequest(state, req.id, user.member?.name || 'ادمین');
  addLog('info', 'approval', `تأیید ${req.displayName} توسط ${user.member?.name || 'ادمین'}`);
  return req;
}

export async function rejectFlow(state, user, ref) {
  const norm = normalizeId(ref);
  const req = state.requests.find((r) => r.status === 'pending' && (normalizeId(r.userId) === norm || r.id === ref));
  if (!req) return null;
  rejectRequest(state, req.id, user.member?.name || 'ادمین');
  addLog('info', 'approval', `رد ${req.displayName} توسط ${user.member?.name || 'ادمین'}`);
  return req;
}

async function broadcastToAll(state, user, chatId, body, reply) {
  const targets = state.members.filter((m) => m.status === 'active' && /^\d{5,}$/.test(normalizeId(m.id)));
  await reply(chatId, `📣 در حال ارسال به ${faNum(targets.length)} عضو…`);
  let ok = 0;
  for (const m of targets) {
    try { await reply(m.id, body); ok++; } catch { /* ignore */ }
  }
  await reply(chatId, `✅ ارسال به ${faNum(ok)} از ${faNum(targets.length)} عضو انجام شد.`);
  addLog('info', 'broadcast', `پیام همگانی از سوی ${user.member?.name || 'ادمین'} به ${ok} نفر`);
}

/* -------------------------------------------------------------------------- */
/*                              Callback router                               */
/* -------------------------------------------------------------------------- */

export async function handleCallback(state, user, sender, chatId, data, reply) {
  if (!data || data === 'noop') return true;

  if (data.startsWith('fam:')) {
    await showFamilyPage(state, user, chatId, reply, Number(data.slice(4)) || 0);
    return true;
  }
  if (data.startsWith('ev:')) {
    if (data === 'ev:remind') {
      await reply(chatId, '🔔 یادآوری مناسبت‌ها برای همهٔ اعضا فعال است. سه روز، یک روز و روز رویداد به شما خبر می‌دهیم.');
      return true;
    }
    return true;
  }
  if (data.startsWith('gal:')) {
    await reply(chatId, '📸 عکس‌تان را برای یکی از ادمین‌ها بفرستید تا در گالری منتشر شود.', { keyboard: backKeyboard() });
    return true;
  }
  if (data === 'gb:write') {
    mutate((s) => { s.ui = s.ui || {}; });
    setUserFlow(sender.id, { type: 'guestbook' });
    await reply(chatId, '✍️ پیام گرم خود را برای خانواده بنویسید. برای انصراف «لغو» بنویسید.');
    return true;
  }
  if (data === 'menu:suggest') {
    await startSuggestion(state, user, chatId, reply);
    return true;
  }
  if (data === 'menu:admin') {
    await reply(chatId, `🛡 برای مدیریت کامل، پنل وب را باز کنید:\n${APP.pagesUrl}\n\nهمان توکن ربات و آیدی خودتان را در پنل وارد کنید.`);
    return true;
  }
  if (data === 'menu:home') { await showHome(state, user, chatId, reply); return true; }
  if (data === 'menu:events') { await showEvents(state, user, chatId, reply); return true; }
  if (data === 'menu:family') { await showFamily(state, user, chatId, reply); return true; }
  if (data === 'menu:games') { await games.showGamesMenu(state, user, chatId, reply); return true; }
  if (data === 'menu:gallery') { await showGallery(state, user, chatId, reply); return true; }
  if (data === 'menu:guestbook') { await showGuestbook(state, user, chatId, reply); return true; }
  if (data === 'menu:help') { await showHelp(state, user, chatId, reply); return true; }
  if (data === 'menu:settings') { await showSettings(state, user, chatId, reply); return true; }
  if (data === 'menu:fortune') { await showFortune(state, user, chatId, reply); return true; }

  // polls
  if (data.startsWith('poll:')) {
    const [, pollId, idx] = data.split(':');
    const poll = state.polls.find((x) => x.id === pollId);
    if (!poll || poll.status !== 'open') { await reply(chatId, 'این نظرسنجی بسته شده است.'); return true; }
    const res = (await import('../panel/views/polls.js')).recordVote(pollId, idx, user.member?.id || user.id, poll.multi);
    await reply(chatId, `✅ رأی شما ثبت شد:
<b>${poll.options[Number(idx)]?.text || '—'}</b>`, { keyboard: toBaleKeyboard([[{ text: '🗳 نظرسنجی‌های دیگر', cb: 'menu:polls' }]]) });
    return true;
  }
  if (data === 'menu:polls') { await showPolls(state, user, chatId, reply); return true; }

  // family tree
  if (data === 'menu:tree') { await showTree(state, user, chatId, reply); return true; }

  // games
  if (data.startsWith('game:')) return games.handleCallback(state, user, sender, chatId, data, reply);

  // admin approval callbacks
  if (data.startsWith('ap:') || data.startsWith('rj:') || data.startsWith('pr:')) {
    if (!canApprove(user)) {
      await reply(chatId, '⛔️ شما اجازهٔ تأیید یا رد اعضا را ندارید.');
      return true;
    }
    const [kind, reqId] = data.split(':');
    const req = state.requests.find((r) => r.id === reqId);
    if (!req) { await reply(chatId, 'این درخواست دیگر وجود ندارد.'); return true; }
    if (kind === 'pr') {
      await reply(chatId, `🪪 <b>${req.displayName}</b>\n👪 ${req.relation || '—'}\n📞 ${req.phone || '—'}\n🆔 <code>${req.userId}</code>\nوضعیت: ${req.status}`);
      return true;
    }
    if (req.status !== 'pending') { await reply(chatId, 'این درخواست قبلاً بررسی شده است.'); return true; }
    if (kind === 'ap') {
      await approveFlow(state, user, req.id);
      await reply(req.userId, template(state.settings.approvedText, { name: req.displayName }), { keyboard: mainMenuInline({ role: 'member' }) }).catch(() => {});
      await reply(chatId, `✅ <b>${req.displayName}</b> تأیید شد.`);
      return true;
    }
    if (kind === 'rj') {
      await rejectFlow(state, user, req.id);
      await reply(req.userId, template(state.settings.rejectedText, { name: req.displayName })).catch(() => {});
      await reply(chatId, `❌ <b>${req.displayName}</b> رد شد.`);
      return true;
    }
  }
  return false;
}

/* ------------------------------ user flows ------------------------------- */
function notifyAdminsLocal(state, text) {
  const ids = new Set();
  if (state.secrets.ownerId) ids.add(normalizeId(state.secrets.ownerId));
  state.admins.forEach((a) => ids.add(normalizeId(a.id)));
  return [...ids].filter((id) => /^\d{3,}$/.test(id)).map((id) => ({ chatId: id, text }));
}

const FLOWS = new Map();
export function setUserFlow(userId, flow) { FLOWS.set(String(userId), { ...flow, at: Date.now() }); }
export function getUserFlow(userId) {
  const f = FLOWS.get(String(userId));
  if (!f) return null;
  if (Date.now() - f.at > 10 * 60e3) { FLOWS.delete(String(userId)); return null; }
  return f;
}
export function clearUserFlow(userId) { FLOWS.delete(String(userId)); }

async function startSuggestion(state, user, chatId, reply) {
  setUserFlow(user.member?.id || user.id, { type: 'suggestion' });
  await reply(chatId, '💡 ایده یا پیشنهادت را برای خانواده بنویس. (برای انصراف «لغو» بنویس)', { keyboard: backKeyboard() });
}

async function handlePendingText(state, user, sender, chatId, text, msg, reply) {
  const flow = getUserFlow(user.member?.id || user.id);
  if (!flow) return false;
  if (text === 'لغو' || text === 'انصراف') {
    clearUserFlow(user.member?.id || user.id);
    await reply(chatId, 'لغو شد.', { keyboard: mainMenuInline(user) });
    return true;
  }
  if (flow.type === 'guestbook') {
    mutate((s) => {
      s.guestbook.push({ id: uid('gb'), name: user.member?.name || 'عضو', text: text.slice(0, 500), at: Date.now(), memberId: user.member?.id || '' });
      if (s.guestbook.length > 300) s.guestbook.splice(0, s.guestbook.length - 300);
    }, 'guestbook');
    clearUserFlow(user.member?.id || user.id);
    await reply(chatId, '💬 پیام شما در دفترچه ثبت شد. ممنون! 🌿', { keyboard: mainMenuInline(user) });
    return true;
  }
  if (flow.type === 'suggestion') {
    mutate((s) => {
      s.suggestions.push({ id: uid('sg'), by: user.member?.name || 'عضو', memberId: user.member?.id || '', text: text.slice(0, 800), status: 'new', at: Date.now() });
    }, 'suggestion');
    clearUserFlow(user.member?.id || user.id);
    await reply(chatId, '💡 پیشنهادت ثبت شد و به ادمین‌ها اطلاع داده می‌شود. سپاس! 🌱', { keyboard: mainMenuInline(user) });
    const adminsPayload = notifyAdminsLocal(state, `💡 <b>پیشنهاد جدید</b>\nاز: ${user.member?.name || 'عضو'}\n\n${text.slice(0, 500)}`);
    for (const t of adminsPayload) { try { await reply(t.chatId, t.text); } catch { /* ignore */ } }
    return true;
  }
  return false;
}

export { mainMenuInline, reviewKeyboard, showHelp, showProfile, showPolls, showTree };

async function showPolls(state, user, chatId, reply) {
  const open = (state.polls || []).filter((p) => p.status === 'open');
  if (!open.length) return reply(chatId, '🗳 هنوز نظرسنجی باز و فعالی نیست. مدیران می‌توان از پنل نظرسنجی بسازند.', { keyboard: backKeyboard() });
  for (const p of open.slice(0, 5)) {
    const total = p.options.reduce((a, o) => a + (o.votes || []).length, 0);
    const kb = toBaleKeyboard(p.options.map((o, i) => [{ text: truncate(o.text, 40), cb: `poll:${p.id}:${i}` }]));
    await reply(chatId, `🗳 <b>${p.question}</b>
${faNum(total)} رأی تاکنون
لطفاً یکی را انتخاب کنید:`, { keyboard: kb });
  }
}

async function showTree(state, user, chatId, reply) {
  const active = state.members.filter((m) => m.status === 'active');
  const label = user.member?.relation || '';
  const root = active.find((m) => /پدربزرگ|مادربزرگ|بزرگ/.test(m.relation || '')) || active[0];
  if (!root) return reply(chatId, '🌳 هنوز اعضایی برای ساختن شجره‌نامه نیست.', { keyboard: backKeyboard() });
  const groups = new Map();
  for (const m of active) {
    if (m.id === root.id) continue;
    const g = m.relation || 'سایر';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(m.name);
  }
  let text = `🌳 <b>شجره‌نامهٔ خانوادهٔ مرادپور</b>
━━━━━━━━━━━━━━━
👑 ${root.name} (${root.relation || 'بزرگ خانواده'})

`;
  for (const [rel, names] of groups) {
    text += `├ <b>${rel}:</b> ${names.slice(0, 6).join('، ')}${names.length > 6 ? ` و ${faNum(names.length - 6)} نفر دیگر` : ''}
`;
  }
  text += `━━━━━━━━━━━━━━━
👪 ${faNum(active.length)} عضو فعال${label ? ` • نسبت شما: ${label}` : ''}`;
  await reply(chatId, text, { keyboard: backKeyboard() });
}
