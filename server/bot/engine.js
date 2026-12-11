/* ============================================================================
 * server/bot/engine.js — the family bot, always-on
 * ----------------------------------------------------------------------------
 * Pure-ish engine: `handleUpdate(ctx, update)` returns the outbox (messages to
 * send). Each tick: poll → handle → send → persist. Works identically for
 * long-polling (Node) and webhooks (Workers).
 * ========================================================================== */

import {
  faNum, template, jalaliString, monthName, daysUntil, todayKey,
  normalizeName, parseBirthday, isPositiveId, PHONE_RE, truncate, enNum,
} from './fa.js';
import { sleep, chunkText } from '../lib/baleApi.js';

/* --------------------------------- texts --------------------------------- */
export const DEFAULT_TEXTS = {
  welcome:
    'سلام {name} عزیز! 🌿\n' +
    'به خانوادهٔ مرادپور خوش آمدی.\n' +
    'اینجا جای خاطره‌ها، بازی‌ها و خبرهای خانواده است.\n\n' +
    'برای شروع، هویتت را ثبت کن تا ادمین‌ها تأییدت کنند. 🕊️',
  pending:
    'درخواستت با موفقیت ثبت شد ✅\n' +
    'به‌زودی یکی از ادمین‌ها هویتت را تأیید می‌کند و خبرت می‌کنیم.\n' +
    'تا آن موقع می‌توانی چای بخوری و منتظر بمانی 🌱',
  approved: 'تبریک {name} جان! 🎉\nعضویتت تأیید شد و از همین حالا همهٔ امکانات خانواده در اختیار توست.',
  rejected: 'سلام {name} عزیز،\nمتأسفانه درخواست عضویت شما تأیید نشد.\nاگر فکر می‌کنی اشتباهی رخ داده، با یکی از ادمین‌ها تماس بگیر. 🙏',
  blocked: 'دسترسی شما به ربات توسط مدیران محدود شده است.',
  locked: '⛔️ استفاده از ربات موقتاً توسط مدیران متوقف شده است.',
  footer: 'ورود به ربات فقط با تأیید ادمین خانواده امکان‌پذیر است.',
};

const RELATIONS = ['پدر', 'مادر', 'پسر', 'دختر', 'برادر', 'خواهر', 'عمو', 'دایی', 'عمه', 'خاله', 'پسرعمو', 'دخترعمو', 'پسرخاله', 'دخترخاله', 'پسرعمه', 'دخترعمه', 'پسردایی', 'دختردایی', 'همسر', 'داماد', 'عروس', 'نوه', 'سایر'];

const RIDDLES = [
  { q: 'آن چیست که هرچه از آن بگیری، بیشتر می‌شود؟', a: ['چاه', 'چاه آب', 'گودال'], hint: 'در حیاط خانهٔ قدیمی هم بود' },
  { q: 'آن چیست که سر ندارد اما کلاه دارد؟', a: ['قارچ', 'میخ'], hint: 'در آشپزخانه پیدایش می‌کنی' },
  { q: 'دو مادر و دو دختر با هم به مهمانی رفتند، سه نفر بودند. چطور؟', a: ['مادربزرگ مادر دختر', 'مادربزرگ، مادر، دختر', 'سه نسل'], hint: 'سه نسل خانواده' },
  { q: 'آن چیست که وقتی پر می‌شود، سبک‌تر می‌شود؟', a: ['بادکنک', 'بالون'], hint: 'در تولدها دیده می‌شود' },
];

const FORTUNES = [
  'امروز بهترین روز برای تماس با مادربزرگ است ☎️',
  'یک خاطرهٔ قدیمی را با خانواده به اشتراک بگذار 📸',
  'دعوت یک عضو تازه به ربات، امروز کار خوبی است 🌱',
  'امشب چای و خنده با خانواده = بهترین دستاورد روز ☕️',
  'یک جملهٔ زیبا از حافظ برای همه بفرست 🌿',
  'به یک عضو خانواده که کمتر می‌بینی پیام بده 💌',
];

const QUIZ_SEED = [
  { question: 'پدربزرگ اهل کدام تفریح بود؟', options: ['کوهنوردی', 'ماهیگیری', 'شعرخوانی', 'باغبانی'], correctIndex: 2, points: 15, explanation: 'شعرخوانی شب‌های خانوادگی.' },
  { question: 'غذای محبوب مهمانی‌های خانواده چیست؟', options: ['قورمه‌سبزی', 'پیتزا', 'سوشی', 'پاستا'], correctIndex: 0, points: 10 },
  { question: 'شاعر محبوب شب‌های خانوادگی کیست؟', options: ['حافظ', 'سعدی', 'مولانا', 'فردوس‌ی'], correctIndex: 0, points: 15 },
  { question: 'چه کسی عکاس خانواده است؟', options: ['محمد', 'علی', 'سارا', 'زهرا'], correctIndex: 0, points: 10 },
];

/* -------------------------------- helpers -------------------------------- */
export function newBotDoc() {
  return {
    members: {}, requests: {}, texts: {}, settings: {},
    events: [], polls: [], quiz: [], scores: {}, medals: {},
    guestbook: [], suggestions: [], stories: [],
    sessions: {}, votes: {}, sentReminders: {}, lastDigest: '',
    counts: { received: 0, sent: 0, errors: 0, updates: 0 },
    logs: [],
  };
}

/** Fill missing keys in place (mutating) so callers keep one source of truth. */
export function normalizeDoc(doc) {
  const d = doc && typeof doc === 'object' ? doc : {};
  const base = newBotDoc();
  for (const k of Object.keys(base)) {
    if (Array.isArray(base[k])) { if (!Array.isArray(d[k])) d[k] = []; }
    else if (base[k] && typeof base[k] === 'object') d[k] = { ...base[k], ...(d[k] && typeof d[k] === 'object' ? d[k] : {}) };
    else if (!(k in d)) d[k] = base[k];
  }
  for (const k of ['events', 'polls', 'quiz', 'guestbook', 'suggestions', 'stories', 'logs']) if (!Array.isArray(d[k])) d[k] = [];
  if (typeof d.counts.received !== 'number') d.counts.received = 0;
  return d;
}

export function getText(doc, key, userId) {
  const all = { ...DEFAULT_TEXTS, ...(doc.texts || {}) };
  let t = all[key] || '';
  // legacy aliases used by the panel export
  if (key === 'welcome' && doc.texts?.welcomeText) t = doc.texts.welcomeText;
  if (key === 'pending' && doc.texts?.pendingText) t = doc.texts.pendingText;
  if (key === 'approved' && doc.texts?.approvedText) t = doc.texts.approvedText;
  if (key === 'rejected' && doc.texts?.rejectedText) t = doc.texts.rejectedText;
  if (key === 'blocked' && doc.texts?.blockedText) t = doc.texts.blockedText;
  if (key === 'locked' && doc.texts?.lock?.text) t = doc.texts.lock.text;
  return t;
}

export function log(doc, level, source, message) {
  doc.logs.push({ at: Date.now(), level, source, message: String(message).slice(0, 400) });
  if (doc.logs.length > 400) doc.logs.splice(0, doc.logs.length - 400);
}

function isLocked(doc) { return Boolean(doc.settings?.lock?.enabled); }

export function isAdmin(doc, ctx, id) {
  const sid = String(id);
  if (sid === String(ctx.ownerId)) return true;
  if (ctx.adminIds.includes(sid)) return true;
  const m = doc.members[sid];
  return Boolean(m && ['owner', 'admin', 'moderator'].includes(m.role) && m.status === 'active');
}

export function isManager(doc, ctx, id) {
  const sid = String(id);
  if (sid === String(ctx.ownerId)) return true;
  if (ctx.adminIds.includes(sid)) return true;
  const m = doc.members[sid];
  return Boolean(m && ['owner', 'admin'].includes(m.role) && m.status === 'active');
}

export function memberOf(doc, ctx, id) {
  const sid = String(id);
  const m = doc.members[sid];
  if (m) return m;
  if (sid === String(ctx.ownerId)) {
    return { id: sid, name: 'مالک', relation: 'مالک', role: 'owner', status: 'active' };
  }
  return null;
}

/* ------------------------------- keyboards ------------------------------- */
function kbMenu() {
  return [
    [{ text: '🎉 مناسبت‌ها', cb: 'menu:events' }, { text: '👪 اعضای خانواده', cb: 'menu:family' }],
    [{ text: '🎮 بازی‌ها', cb: 'menu:games' }, { text: '🖼 گالری', cb: 'menu:gallery' }],
    [{ text: '💬 دفترچه پیام', cb: 'menu:guestbook' }],
    [{ text: '💡 پیشنهاد و ایده', cb: 'menu:suggest' }, { text: '🎲 جایزه خانواده', cb: 'menu:fortune' }],
    [{ text: '🗳 نظرسنجی', cb: 'menu:polls' }, { text: '🌳 شجره‌نامه', cb: 'menu:tree' }],
    [{ text: '🆘 راهنما', cb: 'menu:help' }, { text: '⚙️ پروفایل من', cb: 'menu:me' }],
  ];
}

function kbPending() {
  return [[{ text: '🔄 بررسی وضعیت', cb: 'reg:status' }], [{ text: '✏️ ثبت‌نام از اول', cb: 'reg:restart' }]];
}

function kbReview(reqId) {
  return [[
    { text: '✅ تأیید', cb: `ap:${reqId}` },
    { text: '❌ رد', cb: `rj:${reqId}` },
    { text: '👤 پروفایل', cb: `pr:${reqId}` },
  ]];
}

function kbRelations() {
  const rows = [];
  for (let i = 0; i < RELATIONS.length - 1; i += 3) {
    rows.push(RELATIONS.slice(i, i + 3).map((r) => ({ text: r, cb: `rel:${r}` })));
  }
  rows.push([{ text: 'سایر', cb: 'rel:سایر' }]);
  return rows;
}

/* --------------------------------- outbox -------------------------------- */
function out(chatId, text, rows) {
  return { chatId: String(chatId), text, rows };
}

/* ========================================================================== */
/*                              update handler                                */
/* ========================================================================== */

export function extract(update) {
  if (!update) return null;
  if (update.message) return { kind: 'message', ...update.message };
  if (update.edited_message) return { kind: 'message', ...update.edited_message };
  if (update.callback_query) return { kind: 'callback', ...update.callback_query };
  return null;
}

/**
 * Main entry. Mutates `doc` and returns { outbox, ok }.
 * @param {object} ctx  platform ctx (ownerId, adminIds, ...)
 * @param {object} doc  bot document (mutated in place)
 * @param {object} update raw update from Bale/Telegram
 */
export function handleUpdate(ctx, doc, update) {
  doc = normalizeDoc(doc);
  const msg = extract(update);
  const outbox = [];
  if (!msg) return { outbox, doc, skip: true };

  const sender = msg.from || msg.message?.from || {};
  const senderId = String(sender.id ?? msg.chat?.id ?? '');
  const chatId = String(msg.chat?.id ?? msg.message?.chat?.id ?? senderId);
  const text = String(msg.text || msg.caption || '').trim();
  const isCallback = msg.kind === 'callback' || Boolean(msg.data);
  const data = String(msg.data || '');
  const reply = (t, rows) => { if (t != null && String(t).length) outbox.push(out(chatId, String(t), rows)); };

  if (!senderId) return { outbox, doc };
  doc.counts.received = (doc.counts.received || 0) + 1;

  const session = doc.sessions[senderId];
  const member = doc.members[senderId];
  const admin = isAdmin(doc, ctx, senderId);
  const manager = isManager(doc, ctx, senderId);
  const isOwnerUser = String(senderId) === String(ctx.ownerId);
  const name = member?.name || [sender.first_name, sender.last_name].filter(Boolean).join(' ') || sender.username || 'عزیز';

  if (isCallback && msg.id) {
    // users can tap buttons even if the chat id differs (groups); always reply in chat
  }

  /* ----------------------------- lock mode ------------------------------ */
  if (isLocked(doc) && !admin) {
    reply(getText(doc, 'locked', senderId));
    return { outbox, doc };
  }
  if (member?.status === 'blocked') {
    reply(template(getText(doc, 'blocked', senderId), { name }));
    return { outbox, doc };
  }

  /* --------------------------- not a member ---------------------------- */
  if (!member && !isOwnerUser) {
    return { outbox: [...outbox, ...registrationFlow(ctx, doc, { senderId, chatId, text, isCallback, data, sender })], doc };
  }

  /* ------------------------------ approved ----------------------------- */
  if (isCallback) {
    const res = handleCallback(ctx, doc, { senderId, chatId, text, data, sender, member, admin, manager, isOwnerUser });
    return { outbox: [...outbox, ...res], doc };
  }

  // text commands
  const lower = text.toLowerCase();
  const cmd = lower.split(/\s+/)[0];

  if (cmd === '/start' || cmd === 'شروع' || cmd === '/menu' || text === 'منو') {
    return { outbox: [out(chatId, menuText(doc, member, admin), kbMenu())], doc };
  }
  if (cmd === '/id' || text === 'آیدی') {
    return { outbox: [out(chatId, `🆔 آیدی عددی شما:\n<code>${senderId}</code>\nنام کاربری: ${sender.username ? '@' + sender.username : 'ندارد'}`)], doc };
  }
  if (cmd === '/me' || text === 'پروفایل من') return { outbox: [out(chatId, profileText(doc, member, senderId))], doc };
  if (cmd === '/help' || text === 'راهنما') return { outbox: [out(chatId, helpText(admin), kbMenu())], doc };
  if (cmd === '/stats' && (admin || manager)) return { outbox: [out(chatId, statsText(doc))], doc };
  if (cmd === '/ping') return { outbox: [out(chatId, `🏓 پونگ!\n🕒 ${jalaliString(new Date(), true)}\n✅ ربات همیشه روشن است`)], doc };
  if (cmd === '/pending' && admin) return { outbox: pendingOutbox(doc, chatId), doc };
  if (cmd === '/approve' && admin) return { outbox: approveOutbox(ctx, doc, chatId, text.split(/\s+/)[1] || ''), doc };
  if (cmd === '/reject' && admin) return { outbox: rejectOutbox(ctx, doc, chatId, text.split(/\s+/)[1] || ''), doc };
  if ((cmd === '/broadcast' || cmd === '/all') && manager) {
    const body = text.replace(/^\/(broadcast|all)\s*/i, '').trim();
    if (!body) return { outbox: [out(chatId, 'متن را بعد از دستور بنویسید:\n<code>/broadcast سلام خانواده 🌿</code>')], doc };
    const sent = broadcast(ctx, doc, body);
    return { outbox: [out(chatId, `📣 پیام همگانی برای ${faNum(sent)} عضو ارسال شد.`)], doc };
  }
  if (cmd === '/events') return { outbox: [out(chatId, eventsText(doc), kbBack())], doc };
  if (cmd === '/family') return { outbox: familyOutbox(doc, member, chatId), doc };
  if (cmd === '/games' || text === '🎮 بازی‌ها') return { outbox: [out(chatId, gamesText(doc, senderId), kbGames())], doc };
  if (cmd === '/gallery' || text === '🖼 گالری') return { outbox: [out(chatId, galleryText(doc), kbBack())], doc };
  if (cmd === '/guestbook' || text === '💬 دفترچه پیام') return { outbox: [out(chatId, guestbookText(doc), [[{ text: '✍️ نوشتن پیام', cb: 'gb:write' }], [{ text: '⬅️ بازگشت', cb: 'menu:home' }]])], doc };
  if (cmd === '/polls' || text === '🗳 نظرسنجی') return { outbox: pollsOutbox(doc, chatId), doc };
  if (cmd === '/tree' || text === '🌳 شجره‌نامه') return { outbox: [out(chatId, treeText(doc), kbBack())], doc };
  if (cmd === '/fortune' || text === '🎲 جایزه خانواده') return { outbox: [out(chatId, fortuneText(doc, senderId), kbBack())], doc };
  if (cmd === '/suggest' || text === '💡 پیشنهاد و ایده') {
    doc.sessions[senderId] = { step: 'suggest', at: Date.now() };
    return { outbox: [out(chatId, '💡 ایده یا پیشنهادت را بنویس. (برای انصراف «لغو» بنویس)', kbBack())], doc };
  }
  if (cmd === '/locksettings' && isOwnerUser) {
    doc.settings.lock = { ...(doc.settings.lock || {}), enabled: !isLocked(doc) };
    return { outbox: [out(chatId, `🔐 قفل ربات ${isLocked(doc) ? 'فعال' : 'خاموش'} شد.`)], doc };
  }

  /* ----------------------- free-text flows / games --------------------- */
  const flow = gameFlow(doc, ctx, { senderId, chatId, text, admin, manager });
  if (flow) return { outbox: [...outbox, ...flow], doc };

  const f2 = sessionFlow(doc, ctx, { senderId, chatId, text });
  if (f2) return { outbox: [...outbox, ...f2], doc };

  // unknown
  return { outbox: [out(chatId, '🤔 متوجه نشدم.\nبرای دیدن منو بنویسید <b>منو</b> یا /menu را بفرستید.', kbMenu())], doc };
}

/* ------------------------ registration (unapproved) ---------------------- */
function registrationFlow(ctx, doc, { senderId, chatId, text, isCallback, data, sender }) {
  const outbox = [];
  const say = (t, rows) => outbox.push(out(chatId, t, rows));
  const pendingReq = Object.values(doc.requests).find((r) => String(r.userId) === String(senderId) && r.status === 'pending');
  const session = doc.sessions[senderId];

  if (isCallback) {
    if (data === 'reg:status') {
      if (!pendingReq) say('درخواستی از شما ثبت نشده است. /start را بفرستید.');
      else say(`⏳ درخواست شما در صف بررسی است.\n👪 نسبت: ${pendingReq.relation || '—'}\n👤 نام: ${pendingReq.displayName}\n\nبه‌محض تصمیم ادمین خبرتان می‌کنیم.`);
      return outbox;
    }
    if (data === 'reg:restart') {
      doc.sessions[senderId] = { step: 'name', data: {}, at: Date.now() };
      say('🔄 از اول شروع کردیم.\n\n📝 گام ۱ از ۴ — نام و نام خانوادگی خود را بنویسید.');
      return outbox;
    }
    if (pendingReq) {
      say(template(getText(doc, 'pending', senderId), { name: sender.first_name || 'عزیز' }), kbPending());
      return outbox;
    }
    if (data.startsWith('rel:') && session?.step === 'relation') {
      session.data.relation = data.slice(4);
      session.step = 'phone';
      say(`انتخاب شد: <b>${session.data.relation}</b>\n\n📞 گام ۳ از ۴ — شمارهٔ موبایل خود را بنویسید (مثل ۰۹۱۲۱۲۳۴۵۶۷).`, [[{ text: '📵 شماره ندارم', cb: 'reg:skip-phone' }]]);
      return outbox;
    }
    if (data === 'reg:skip-phone' && session?.step === 'phone') {
      session.data.phone = '';
      session.step = 'birthday';
      say('🎂 گام ۴ از ۴ — روز و ماه تولدتان را به شکل <code>ماه/روز</code> بفرستید (مثال: ۰۴/۱۲).', [[{ text: '⏭ رد کردن', cb: 'reg:skip-birthday' }]]);
      return outbox;
    }
    if (data === 'reg:skip-birthday' && session?.step === 'birthday') {
      session.data.birthday = null;
      session.step = 'confirm';
      say(confirmText(session), [[{ text: '✅ ثبت درخواست', cb: 'reg:submit' }], [{ text: '✏️ ویرایش نام', cb: 'reg:restart' }]]);
      return outbox;
    }
    if (data === 'reg:submit' && session?.step === 'confirm') {
      return submitRequest(ctx, doc, { senderId, chatId, sender, session });
    }
    if (pendingReq) say(template(getText(doc, 'pending', senderId), { name: sender.first_name || 'عزیز' }), kbPending());
    else say('برای شروع ثبت‌نام /start را بفرستید.');
    return outbox;
  }

  // plain text
  if (!session) {
    doc.sessions[senderId] = { step: 'name', data: {}, at: Date.now(), started: Date.now() };
    doc.counts.updates = (doc.counts.updates || 0) + 1;
    say(template(getText(doc, 'welcome', senderId), { name: sender.first_name || 'عزیز' }) + '\n\n' + getText(doc, 'footer', senderId));
    if (pendingReq) say(template(getText(doc, 'pending', senderId), { name: sender.first_name || 'عزیز' }), kbPending());
    else say('📝 گام ۱ از ۴ — نام و نام خانوادگی خود را بنویسید.\n\n<i>برای انصراف بنویسید: لغو</i>');
    return outbox;
  }

  // A command while mid-way through registration should never be eaten as a name.
  if (text.startsWith('/') || ['منو', 'menu', 'راهنما'].includes(text)) {
    if (text === '/id' || text === 'آیدی') {
      say(`🆔 آیدی عددی شما: <code>${senderId}</code>`);
      return outbox;
    }
    if (text.startsWith('/start')) {
      say('👋 خوش آمدی! بیایید ثبت‌نام را کامل کنیم.');
    }
    const stepPrompt = {
      name: '📝 گام ۱ از ۴ — نام و نام خانوادگی خود را بنویسید.',
      relation: '👪 گام ۲ از ۴ — نسبت خود را با خانواده انتخاب یا بنویسید:',
      phone: '📞 گام ۳ از ۴ — شمارهٔ موبایل خود را بنویسید یا «شماره ندارم» را بزنید.',
      birthday: '🎂 گام ۴ از ۴ — روز و ماه تولد را به شکل ماه/روز بفرستید (مثال: ۰۴/۱۲).',
      confirm: 'برای تکمیل، دکمهٔ «✅ ثبت درخواست» را بزنید.',
    }[session.step];
    if (stepPrompt) say(stepPrompt, session.step === 'relation' ? kbRelations() : kbPending());
    return outbox;
  }

  if (['لغو', 'انصراف', '/cancel'].includes(text)) {
    delete doc.sessions[senderId];
    say('ثبت‌نام لغو شد. هر زمان خواستید دوباره /start بفرستید. 🙏');
    return outbox;
  }

  const step = session.step;
  if (step === 'name') {
    const nameVal = text.replace(/\s+/g, ' ').trim();
    if (nameVal.length >= 3 && nameVal.length <= 60) {
      session.data.name = nameVal;
      session.step = 'relation';
      say(`خوش آمدی <b>${nameVal}</b> 🌿\n\n👪 گام ۲ از ۴ — نسبت خود با خانواده را انتخاب یا بنویسید:`, kbRelations());
    } else {
      say('❗️نام باید بین ۳ تا ۶۰ نویسه باشد. لطفاً دوباره بنویسید.');
    }
    return outbox;
  }
  if (step === 'relation') {
    const rel = text.trim();
    if (rel.length >= 2 && rel.length <= 30) {
      session.data.relation = rel;
      session.step = 'phone';
      say('📞 گام ۳ از ۴ — شمارهٔ موبایل خود را بنویسید (مثل ۰۹۱۲۱۲۳۴۵۶۷) یا «شماره ندارم» را بزنید.', [[{ text: '📵 شماره ندارم', cb: 'reg:skip-phone' }]]);
    } else {
      say('❗️لطفاً نسبت خود را از فهرست انتخاب کنید یا تایپ کنید (مثلاً «پسرعمو»).', kbRelations());
    }
    return outbox;
  }
  if (step === 'phone') {
    const phone = enNum(text).replace(/[^\d]/g, '');
    if (PHONE_RE.test(phone) || /ندارم|ندارم/.test(text)) {
      session.data.phone = PHONE_RE.test(phone) ? phone : '';
      session.step = 'birthday';
      say('🎂 گام ۴ از ۴ — روز و ماه تولدتان را به شکل <code>ماه/روز</code> بفرستید (مثال: ۰۴/۱۲) یا «رد کردن» را بزنید.', [[{ text: '⏭ رد کردن', cb: 'reg:skip-birthday' }]]);
    } else {
      say('❗️شماره معتبر نیست. مثل ۰۹۱۲۱۲۳۴۵۶۷ بنویسید یا «شماره ندارم» را بزنید.', [[{ text: '📵 شماره ندارم', cb: 'reg:skip-phone' }]]);
    }
    return outbox;
  }
  if (step === 'birthday') {
    if (/رد کردن|رد|skip/i.test(text)) {
      session.data.birthday = null;
      session.step = 'confirm';
      say(confirmText(session), [[{ text: '✅ ثبت درخواست', cb: 'reg:submit' }]]);
      return outbox;
    }
    const bd = parseBirthday(text);
    if (!bd) {
      say('❗️قالب درست نیست. مثل ۰۴/۱۲ بنویسید (ماه/روز) یا «رد کردن» را بزنید.', [[{ text: '⏭ رد کردن', cb: 'reg:skip-birthday' }]]);
      return outbox;
    }
    session.data.birthday = { month: bd.month, day: bd.day, label: bd.label };
    session.step = 'confirm';
    say(confirmText(session), [[{ text: '✅ ثبت درخواست', cb: 'reg:submit' }], [{ text: '✏️ از اول', cb: 'reg:restart' }]]);
    return outbox;
  }
  if (step === 'confirm') {
    say('برای تکمیل، دکمهٔ «✅ ثبت درخواست» را بزنید.', [[{ text: '✅ ثبت درخواست', cb: 'reg:submit' }]]);
    return outbox;
  }
  delete doc.sessions[senderId];
  say('بیایید از اول شروع کنیم. /start را بفرستید.');
  return outbox;
}

function confirmText(session) {
  const d = session.data || {};
  return (
    '🪪 <b>بازبینی اطلاعات</b>\n━━━━━━━━━━━━━━━\n' +
    `👤 نام: ${d.name || '—'}\n` +
    `👪 نسبت: ${d.relation || '—'}\n` +
    `📞 تماس: ${d.phone || 'ثبت نشده'}\n` +
    `🎂 تولد: ${d.birthday?.label || 'ثبت نشده'}\n` +
    '━━━━━━━━━━━━━━━\nاگر درست است «✅ ثبت درخواست» را بزنید.'
  );
}

function submitRequest(ctx, doc, { senderId, chatId, sender, session }) {
  const d = session.data || {};
  const outbox = [];
  if (!d.name || d.name.length < 3) {
    doc.sessions[senderId] = { step: 'name', data: {}, at: Date.now() };
    return [out(chatId, '❗️نام معتبر ثبت نشده بود. دوباره بنویسید:\n📝 گام ۱ از ۴ — نام و نام خانوادگی')];
  }
  const reqId = `req_${String(senderId).slice(-8)}${Date.now().toString(36)}`;
  doc.requests[reqId] = {
    id: reqId, userId: String(senderId), username: sender.username || '',
    displayName: d.name, relation: d.relation || '', phone: d.phone || '',
    birthday: d.birthday || null, birthdayLabel: d.birthday?.label || '',
    status: 'pending', createdAt: Date.now(),
  };
  delete doc.sessions[senderId];
  outbox.push(out(chatId, template(getText(doc, 'pending', senderId), { name: d.name }), kbPending()));
  log(doc, 'info', 'registration', `درخواست جدید: ${d.name} (${senderId})`);

  // notify all admins
  const receiverText =
    '🔔 <b>درخواست عضویت جدید</b>\n━━━━━━━━━━━━━━━\n' +
    `👤 ${d.name}\n👪 نسبت: ${d.relation || '—'}\n📞 ${d.phone || 'ثبت نشده'}\n` +
    `🎂 ${d.birthday?.label || 'ثبت نشده'}\n🆔 <code>${senderId}</code>\n` +
    (sender.username ? `🔗 @${sender.username}\n` : '') +
    '━━━━━━━━━━━━━━━\nبا دکمه‌های زیر تأیید یا رد کنید.';
  for (const adminId of adminTargets(ctx, doc)) {
    outbox.push(out(adminId, receiverText, kbReview(reqId)));
  }
  return outbox;
}

export function adminTargets(ctx, doc) {
  const ids = new Set();
  if (isPositiveId(ctx.ownerId)) ids.add(String(ctx.ownerId));
  ctx.adminIds.forEach((id) => ids.add(String(id)));
  for (const [id, m] of Object.entries(doc.members)) {
    if (['owner', 'admin', 'moderator'].includes(m?.role) && m?.status === 'active') ids.add(String(id));
  }
  return [...ids].filter(isPositiveId);
}

/* ----------------------------- callbacks -------------------------------- */
function handleCallback(ctx, doc, { senderId, chatId, data, sender, member, admin, manager, isOwnerUser }) {
  const outbox = [];
  const say = (t, rows) => outbox.push(out(chatId, t, rows));
  if (!data || data === 'noop') return outbox;

  /* approve / reject / profile */
  if (/^(ap|rj|pr):/.test(data)) {
    if (!admin) { say('⛔️ شما اجازهٔ تأیید یا رد اعضا را ندارید.'); return outbox; }
    const [kind, reqId] = data.split(':');
    const req = doc.requests[reqId];
    if (!req) { say('این درخواست دیگر وجود ندارد.'); return outbox; }
    if (kind === 'pr') { say(requestProfileText(req), kbReview(reqId)); return outbox; }
    if (req.status !== 'pending') { say(`این درخواست قبلاً بررسی شده است (${req.status === 'approved' ? 'تأیید' : 'رد'}).`); return outbox; }
    if (kind === 'ap') {
      approve(doc, ctx, reqId, member?.name || 'ادمین', sender);
      say(`✅ <b>${req.displayName}</b> تأیید شد و به خانواده پیوست.`);
    } else {
      req.status = 'rejected';
      req.reviewedAt = Date.now();
      req.reviewedBy = member?.name || 'ادمین';
      log(doc, 'warn', 'approval', `رد شد: ${req.displayName}`);
      say(`❌ <b>${req.displayName}</b> رد شد.`);
    }
    return outbox;
  }

  /* menu */
  if (data === 'menu:home') { say(menuText(doc, member, admin), kbMenu()); return outbox; }
  if (data === 'menu:events') { say(eventsText(doc), kbBack()); return outbox; }
  if (data === 'menu:family') return [...familyOutbox(doc, member, chatId)];
  if (data === 'menu:games') { say(gamesText(doc, senderId), kbGames()); return outbox; }
  if (data === 'menu:gallery') { say(galleryText(doc), kbBack()); return outbox; }
  if (data === 'menu:guestbook') { say(guestbookText(doc), [[{ text: '✍️ نوشتن پیام', cb: 'gb:write' }], [{ text: '⬅️ بازگشت', cb: 'menu:home' }]]); return outbox; }
  if (data === 'menu:suggest') { doc.sessions[senderId] = { step: 'suggest', at: Date.now() }; say('💡 ایده یا پیشنهادت را برای خانواده بنویس. (برای انصراف «لغو» بنویس)', kbBack()); return outbox; }
  if (data === 'menu:fortune') { say(fortuneText(doc, senderId), kbBack()); return outbox; }
  if (data === 'menu:polls') return [...pollsOutbox(doc, chatId)];
  if (data === 'menu:tree') { say(treeText(doc), kbBack()); return outbox; }
  if (data === 'menu:help') { say(helpText(admin), kbMenu()); return outbox; }
  if (data === 'menu:me') { say(profileText(doc, member, senderId), kbBack()); return outbox; }
  if (data === 'gb:write') { doc.sessions[senderId] = { step: 'guestbook', at: Date.now() }; say('✍️ پیام گرم خود را برای خانواده بنویسید. (برای انصراف «لغو» بنویسید)'); return outbox; }

  /* polls */
  if (data.startsWith('poll:')) {
    const [, pollId, idx] = data.split(':');
    const poll = doc.polls.find((p) => p.id === pollId);
    if (!poll || poll.status !== 'open') { say('این نظرسنجی بسته شده است.'); return outbox; }
    const option = poll.options[Number(idx)];
    if (!option) { say('گزینهٔ نامعتبر.'); return outbox; }
    option.votes = Array.isArray(option.votes) ? option.votes : [];
    for (const o of poll.options) o.votes = (o.votes || []).filter((v) => String(v) !== String(senderId));
    option.votes.push(String(senderId));
    say(`✅ رأی شما ثبت شد:\n<b>${option.text}</b>`, [[{ text: '🗳 نظرسنجی‌های دیگر', cb: 'menu:polls' }]]);
    return outbox;
  }

  /* reviews (اقدام ادمین از پنل واتساپ/تلگرام) */
  if (data.startsWith('review:')) {
    const [, reqId, action] = data.split(':');
    if (!admin) { say('⛔️ دسترسی ندارید.'); return outbox; }
    const req = doc.requests[reqId];
    if (!req || req.status !== 'pending') { say('این درخواست دیگر در انتظار نیست.'); return outbox; }
    if (action === 'approve') { approve(doc, ctx, reqId, member?.name || 'ادمین', sender); say(`✅ ${req.displayName} تأیید شد.`); }
    else { req.status = 'rejected'; say(`❌ ${req.displayName} رد شد.`); }
    return outbox;
  }

  /* games */
  const g = gameCallback(doc, { senderId, chatId, data, member });
  if (g) return [...outbox, ...g];

  say('این گزینه دیگر فعال نیست. /start را بفرستید.', kbMenu());
  return outbox;
}

function requestProfileText(req) {
  return (
    `🪪 <b>${req.displayName}</b>\n━━━━━━━━━━━━━━━\n` +
    `👪 نسبت: ${req.relation || '—'}\n📞 تماس: ${req.phone || '—'}\n` +
    `🎂 تولد: ${req.birthdayLabel || '—'}\n🆔 <code>${req.userId}</code>\n` +
    `وضعیت: ${req.status === 'pending' ? 'در انتظار' : req.status === 'approved' ? 'تأییدشده' : 'ردشده'}`
  );
}

export function approve(doc, ctx, reqId, byName, sender) {
  const req = doc.requests[reqId];
  if (!req || req.status !== 'pending') return false;
  req.status = 'approved';
  req.reviewedAt = Date.now();
  req.reviewedBy = byName || 'ادمین';
  const id = String(req.userId);
  const existing = doc.members[id];
  doc.members[id] = {
    ...(existing || {}),
    id, name: req.displayName, username: req.username || existing?.username || '', relation: req.relation,
    phone: req.phone, birthday: req.birthday, birthdayLabel: req.birthdayLabel,
    role: existing?.role && existing.role !== 'member' ? existing.role : 'member',
    status: 'active', joinedAt: existing?.joinedAt || Date.now(), approvedAt: Date.now(), approvedBy: req.reviewedBy,
    medals: existing?.medals || [{ id: 'early', at: Date.now(), by: 'system' }],
  };
  // auto-create birthday event
  if (req.birthday?.month && req.birthday?.day) {
    const exists = doc.events.some((e) => e.type === 'birthday' && String(e.memberId) === id);
    if (!exists) doc.events.push({
      id: `ev_${id}`, type: 'birthday', title: `تولد ${req.displayName}`, month: req.birthday.month, day: req.birthday.day,
      emoji: '🎂', note: 'ثبت خودکار از پروفایل عضو', memberId: id, reminderDays: [3, 1, 0], createdAt: Date.now(),
    });
  }
  log(doc, 'success', 'approval', `تأیید شد: ${req.displayName} توسط ${req.reviewedBy}`);
  return true;
}

/* ------------------------------- views ---------------------------------- */
export function menuText(doc, member, admin) {
  const hour = new Date().getHours();
  const greet = hour < 6 ? 'شب بخیر' : hour < 12 ? 'صبح‌تان بخیر' : hour < 17 ? 'وقت‌تان بخیر' : hour < 20 ? 'عصر بخیر' : 'شب بخیر';
  const pending = Object.values(doc.requests).filter((r) => r.status === 'pending').length;
  const active = Object.values(doc.members).filter((m) => m.status === 'active').length;
  return (
    '🌿 <b>ربات خانوادهٔ مرادپور</b>\n' +
    `${greet} <b>${member?.name || 'عزیز'}</b> 🌱\n` +
    `📅 امروز: ${jalaliString()}\n━━━━━━━━━━━━━━━\n` +
    `👪 اعضای فعال: <b>${faNum(active)}</b>\n` +
    (admin && pending ? `⏳ در انتظار تأیید: <b>${faNum(pending)}</b> — /pending را بفرستید\n` : '') +
    '🎯 از منوی زیر یکی را انتخاب کنید:'
  );
}

function eventsText(doc) {
  const list = doc.events
    .map((e) => ({ ...e, days: daysUntil(e.month, e.day) }))
    .filter((e) => e.days !== null)
    .sort((a, b) => a.days - b.days)
    .slice(0, 8);
  if (!list.length) return '🎉 هنوز مناسبتی ثبت نشده است.';
  const lines = list.map((e) => {
    const when = e.days === 0 ? '🎈 امروز!' : e.days === 1 ? 'فردا' : `${faNum(e.days)} روز دیگر`;
    return `${e.emoji || '🎗️'} <b>${truncate(e.title, 32)}</b>\n   ${faNum(e.day)} ${monthName(e.month)} • ${when}`;
  });
  return `🎉 <b>مناسبت‌های نزدیک خانواده</b>\n━━━━━━━━━━━━━━━\n${lines.join('\n\n')}\n━━━━━━━━━━━━━━━\n📅 امروز: ${jalaliString()}`;
}

function familyOutbox(doc, member, chatId) {
  const active = Object.values(doc.members).filter((m) => m.status === 'active').sort((a, b) => (a.name || '').localeCompare(b.name || '', 'fa'));
  if (!active.length) return [out(chatId, '👪 هنوز عضوی تأیید نشده است.', kbBack())];
  const isPriv = ['owner', 'admin', 'moderator'].includes(member?.role);
  const lines = active.slice(0, 25).map((m, i) => `${faNum(i + 1)}. <b>${m.name}</b> — ${m.relation || 'عضو'}${isPriv && m.phone ? ` • ${faNum(m.phone)}` : ''}`);
  return [out(chatId, `👪 <b>اعضای خانواده</b> (${faNum(active.length)} نفر)\n━━━━━━━━━━━━━━━\n${lines.join('\n')}`, kbBack())];
}

function gamesText(doc, senderId) {
  const scores = Object.entries(doc.scores || {}).sort((a, b) => b[1].points - a[1].points);
  const mine = doc.scores?.[senderId]?.points || 0;
  const top = scores[0];
  const topName = top ? (doc.members[top[0]]?.name || '—') : '—';
  return (
    '🎮 <b>بازی‌های خانواده</b>\n━━━━━━━━━━━━━━━\n' +
    `🏆 قهرمان: ${topName} (${faNum(top?.[1]?.points || 0)})\n` +
    `🎯 امتیاز شما: ${faNum(mine)}\n🏅 نشان‌های شما: ${(doc.medals[senderId] || []).length ? faNum(doc.medals[senderId].length) + ' نشان' : '—'}\n` +
    '━━━━━━━━━━━━━━━\nیکی را انتخاب کنید:'
  );
}

function kbGames() {
  return [
    [{ text: '🧠 مسابقه خانواده', cb: 'game:quiz' }],
    [{ text: '🕵️ این کیه؟', cb: 'game:guess' }, { text: '🧩 چیستان', cb: 'game:riddle' }],
    [{ text: '📖 قصهٔ خانوادگی', cb: 'game:story' }],
    [{ text: '🏅 جدول امتیازها', cb: 'game:scores' }],
    [{ text: '⬅️ بازگشت', cb: 'menu:home' }],
  ];
}

function galleryText(doc) {
  const items = doc.gallery?.length ? doc.gallery : [];
  if (!items.length) return '🖼 هنوز خاطره‌ای در گالری نیست.';
  return '🖼 <b>گالری خاطره‌ها</b>\n━━━━━━━━━━━━━━━\n' + items.slice(-8).reverse().map((g, i) => `${faNum(i + 1)}. ${g.title || 'بدون عنوان'}${g.note ? `\n   ${truncate(g.note, 60)}` : ''}`).join('\n');
}

function guestbookText(doc) {
  const notes = (doc.guestbook || []).slice(-8).reverse();
  const lines = notes.length ? notes.map((g) => `💬 <b>${g.name}</b>: ${truncate(g.text, 70)}`).join('\n\n') : 'هنوز پیامی ثبت نشده است. اولین نفر باشید! 🌱';
  return `💬 <b>دفترچه پیام خانواده</b>\n━━━━━━━━━━━━━━━\n${lines}`;
}

function pollsOutbox(doc, chatId) {
  const open = (doc.polls || []).filter((p) => p.status === 'open');
  if (!open.length) return [out(chatId, '🗳 نظرسنجی فعالی نیست.', kbBack())];
  return open.slice(0, 4).map((p) => {
    const total = p.options.reduce((a, o) => a + (o.votes || []).length, 0);
    return out(chatId, `🗳 <b>${p.question}</b>\n${faNum(total)} رأی تاکنون`, p.options.map((o, i) => [{ text: truncate(o.text, 40), cb: `poll:${p.id}:${i}` }]));
  });
}

function treeText(doc) {
  const active = Object.values(doc.members).filter((m) => m.status === 'active');
  if (!active.length) return '🌳 هنوز اعضایی برای ساختن شجره‌نامه نیست.';
  const root = active.find((m) => /پدربزرگ|مادربزرگ/.test(m.relation || '')) || active[0];
  const groups = new Map();
  for (const m of active) {
    if (m.id === root.id) continue;
    const g = m.relation || 'سایر';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(m.name);
  }
  let t = `🌳 <b>شجره‌نامهٔ خانواده</b>\n━━━━━━━━━━━━━━━\n👑 ${root.name} (${root.relation || 'بزرگ خانواده'})\n\n`;
  for (const [rel, names] of groups) t += `├ <b>${rel}:</b> ${names.slice(0, 6).join('، ')}${names.length > 6 ? ` و ${faNum(names.length - 6)} نفر` : ''}\n`;
  t += `━━━━━━━━━━━━━━━\n👪 ${faNum(active.length)} عضو فعال`;
  return t;
}

function fortuneText(doc, senderId) {
  const pts = addPoints(doc, senderId, 5, 'fortune');
  return `🎲 <b>شانس امروز شما</b>\n━━━━━━━━━━━━━━━\n${FORTUNES[Math.floor(Math.random() * FORTUNES.length)]}\n\n+۵ امتیاز (${faNum(pts)} کل)`;
}

export function profileText(doc, member, senderId) {
  const m = member || {};
  const score = doc.scores?.[senderId]?.points || 0;
  const medals = (doc.medals[senderId] || []).length ? faNum(doc.medals[senderId].length) + ' نشان' : '—';
  return (
    '🪪 <b>پروفایل شما</b>\n━━━━━━━━━━━━━━━\n' +
    `👤 <b>${m.name || '—'}</b>\n👪 ${m.relation || '—'}\n🆔 <code>${senderId}</code>\n` +
    `🎂 ${m.birthdayLabel || 'ثبت نشده'}\n🎮 امتیاز: <b>${faNum(score)}</b>\n🏅 ${medals}\n` +
    (m.approvedAt ? `📅 عضو از: ${jalaliString(new Date(m.approvedAt))}\n` : '')
  );
}

export function helpText(admin) {
  return (
    '🆘 <b>راهنمای ربات</b>\n━━━━━━━━━━━━━━━\n' +
    '• <b>منو</b> — بازگشت به منوی اصلی\n' +
    '• <b>مناسبت‌ها</b>، <b>اعضای خانواده</b>، <b>بازی‌ها</b>، <b>گالری</b>\n' +
    '• <b>نظرسنجی</b>، <b>شجره‌نامه</b>، <b>دفترچه پیام</b>\n' +
    '• <b>پیشنهاد و ایده</b>، <b>جایزه خانواده</b>\n' +
    '• <b>/id</b> — آیدی عددی شما، <b>/ping</b> — تست سلامت\n' +
    (admin ? '\n🛡 <b>دستورهای ادمین</b>\n/pending · /approve ID · /reject ID · /broadcast متن · /stats\n' : '') +
    '━━━━━━━━━━━━━━━\n🌿 ربات خانوادهٔ مرادپور — همیشه روشن'
  );
}

export function statsText(doc) {
  const active = Object.values(doc.members).filter((m) => m.status === 'active').length;
  const pending = Object.values(doc.requests).filter((r) => r.status === 'pending').length;
  return (
    '📊 <b>آمار خانواده</b>\n━━━━━━━━━━━━━━━\n' +
    `👪 اعضای فعال: ${faNum(active)}\n⏳ در انتظار: ${faNum(pending)}\n` +
    `🎉 مناسبت‌ها: ${faNum(doc.events.length)}\n🗳 نظرسنجی‌ها: ${faNum(doc.polls.length)}\n` +
    `🧠 پرسش مسابقه: ${faNum(doc.quiz.length)}\n📥 دریافت: ${faNum(doc.counts.received)}\n📤 ارسال: ${faNum(doc.counts.sent)}`
  );
}

export function pendingOutbox(doc, chatId) {
  const pending = Object.values(doc.requests).filter((r) => r.status === 'pending');
  if (!pending.length) return [out(chatId, '✅ هیچ درخواست در انتظاری وجود ندارد.')];
  return pending.slice(0, 10).map((r) => out(chatId, `⏳ <b>${r.displayName}</b>\n👪 ${r.relation || '—'}\n🆔 <code>${r.userId}</code>`, kbReview(r.id)));
}

export function approveOutbox(ctx, doc, chatId, ref) {
  const req = findPending(doc, ref);
  if (!req) return [out(chatId, '❗️درخواستی با این مشخصات یافت نشد.\nقالب: <code>/approve آیدی_عددی</code>')];
  approve(doc, ctx, req.id, 'ادمین', null);
  return [out(chatId, `✅ <b>${req.displayName}</b> تأیید شد.`)];
}

export function rejectOutbox(ctx, doc, chatId, ref) {
  const req = findPending(doc, ref);
  if (!req) return [out(chatId, '❗️درخواستی با این مشخصات یافت نشد.')];
  req.status = 'rejected';
  req.reviewedAt = Date.now();
  log(doc, 'warn', 'approval', `رد شد: ${req.displayName}`);
  return [out(chatId, `❌ <b>${req.displayName}</b> رد شد.`)];
}

function findPending(doc, ref) {
  if (!ref) return null;
  const r = String(ref).trim();
  return Object.values(doc.requests).find((x) => x.status === 'pending' && (String(x.userId) === r || x.id === r)) || null;
}

function kbBack() {
  return [[{ text: '⬅️ بازگشت', cb: 'menu:home' }]];
}

/* -------------------------------- games --------------------------------- */
function ensureQuiz(doc) {
  if (!doc.quiz.length) {
    doc.quiz = QUIZ_SEED.map((q, i) => ({ ...q, id: `q${i + 1}`, active: true }));
  }
}

function addPoints(doc, memberId, points, reason) {
  const id = String(memberId);
  doc.scores[id] = doc.scores[id] || { points: 0, plays: 0, updatedAt: 0 };
  doc.scores[id].points += points;
  doc.scores[id].plays += 1;
  doc.scores[id].updatedAt = Date.now();
  const medal = points > 0 ? (doc.scores[id].points >= 150 ? 'gold' : doc.scores[id].points >= 80 ? 'silver' : doc.scores[id].points >= 30 ? 'bronze' : null) : null;
  if (medal) {
    doc.medals[id] = doc.medals[id] || [];
    if (!doc.medals[id].includes(medal)) doc.medals[id].push(medal);
  }
  return doc.scores[id].points;
}

function gameFlow(doc, ctx, { senderId, chatId, text, admin, manager }) {
  const s = doc.sessions[senderId];
  if (!s || !s.game) return null;
  const outbox = [];
  const say = (t, rows) => outbox.push(out(chatId, t, rows));
  if (Date.now() - (s.at || 0) > 15 * 60 * 1000) { delete doc.sessions[senderId]; return null; }
  if (['لغو', 'انصراف', 'منو', '/menu'].includes(text)) { delete doc.sessions[senderId]; return null; }

  if (s.game === 'quiz') {
    const q = doc.quiz.find((x) => x.id === s.qid);
    if (!q) { delete doc.sessions[senderId]; return null; }
    const idx = q.options.findIndex((o) => normalizeName(o) === normalizeName(text));
    if (idx === -1) return null;
    delete doc.sessions[senderId];
    if (idx === q.correctIndex) {
      const total = addPoints(doc, senderId, q.points || 10, 'quiz');
      say(`✅ <b>آفرین!</b> پاسخ درست بود.\n+${faNum(q.points || 10)} امتیاز (کل: ${faNum(total)})`, [[{ text: '🧠 پرسش بعدی', cb: 'game:quiz' }, { text: '🏅 امتیازها', cb: 'game:scores' }]]);
    } else {
      say(`❌ پاسخ درست: <b>${q.options[q.correctIndex]}</b>\n${q.explanation ? '📘 ' + q.explanation : 'دفعهٔ بعد حتماً! 🌱'}`, [[{ text: '🔁 پرسش دیگر', cb: 'game:quiz' }]]);
    }
    return outbox;
  }
  if (s.game === 'guess') {
    const target = doc.members[s.targetId];
    delete doc.sessions[senderId];
    if (!target) return null;
    const ok = normalizeName(text).includes(normalizeName(target.name)) || normalizeName(target.name).includes(normalizeName(text));
    if (ok) {
      const total = addPoints(doc, senderId, 8, 'guess');
      say(`✅ درست بود! <b>${target.name}</b> 🌟\n+۸ امتیاز (کل: ${faNum(total)})`, [[{ text: '🕵️ نفر بعدی', cb: 'game:guess' }]]);
    } else {
      say(`❌ نه، او <b>${target.name}</b> بود.`, [[{ text: '🕵️ دوباره', cb: 'game:guess' }]]);
    }
    return outbox;
  }
  if (s.game === 'riddle') {
    delete doc.sessions[senderId];
    const ok = (s.answer || []).some((a) => normalizeName(text).includes(normalizeName(a)) || normalizeName(a).includes(normalizeName(text)));
    if (ok) {
      const total = addPoints(doc, senderId, 7, 'riddle');
      say(`✅ آفرین! پاسخ درست بود. +۷ امتیاز (کل: ${faNum(total)})`, [[{ text: '🧩 چیستان بعدی', cb: 'game:riddle' }]]);
    } else {
      say(`❌ نه، پاسخ این بود: <b>${s.answer?.[0] || '—'}</b>\n${s.hint ? '💡 ' + s.hint : ''}`, [[{ text: '🧩 چیستان بعدی', cb: 'game:riddle' }]]);
    }
    return outbox;
  }
  if (s.game === 'story') {
    delete doc.sessions[senderId];
    let story = doc.stories.find((x) => x.active);
    if (!story) {
      story = { id: `story_${Date.now()}`, seed: 'یک شب زمستانی در خانهٔ پدربزرگ، همه دور کرسی جمع شده بودند که…', parts: [], active: true };
      doc.stories.push(story);
    }
    story.parts.push({ by: doc.members[senderId]?.name || 'عضو', text: truncate(text, 400), at: Date.now() });
    addPoints(doc, senderId, 4, 'story');
    say(`📖 قصه ادامه پیدا کرد! +۴ امتیاز\n\n🖊 <b>${doc.members[senderId]?.name || 'شما'}</b>: ${truncate(text, 200)}`, [[{ text: '📜 خواندن کل قصه', cb: 'game:story:read' }, { text: '✍️ ادامه می‌دهم', cb: 'game:story' }]]);
    return outbox;
  }
  return null;
}

function gameCallback(doc, { senderId, chatId, data }) {
  const outbox = [];
  const say = (t, rows) => outbox.push(out(chatId, t, rows));
  if (!data.startsWith('game:')) return null;
  const parts = data.split(':');
  const game = parts[1];

  if (game === 'quiz') {
    ensureQuiz(doc);
    if (parts.length === 3) {
      const s = doc.sessions[senderId];
      const q = s?.qid ? doc.quiz.find((x) => x.id === s.qid) : null;
      const idx = Number(parts[2]);
      delete doc.sessions[senderId];
      if (!q) { say('این پرسش منقضی شده. دوباره تلاش کنید.', kbGames()); return outbox; }
      if (idx === q.correctIndex) {
        const total = addPoints(doc, senderId, q.points || 10, 'quiz');
        say(`✅ <b>درست بود!</b> +${faNum(q.points || 10)} امتیاز (کل: ${faNum(total)})`, [[{ text: '🧠 پرسش بعدی', cb: 'game:quiz' }, { text: '🏅 امتیازها', cb: 'game:scores' }]]);
      } else {
        say(`❌ پاسخ درست: <b>${q.options[q.correctIndex]}</b>`, [[{ text: '🔁 پرسش دیگر', cb: 'game:quiz' }]]);
      }
      return outbox;
    }
    const active = doc.quiz.filter((q) => q.active !== false);
    const q = active[Math.floor(Math.random() * active.length)];
    if (!q) { say('🧠 پرسشی در بانک نیست.', kbGames()); return outbox; }
    doc.sessions[senderId] = { game: 'quiz', qid: q.id, at: Date.now() };
    say(`🧠 <b>مسابقهٔ خانواده</b>\n━━━━━━━━━━━━━━━\n${q.question}\n\n<i>امتیاز: ${faNum(q.points || 10)}</i>`, q.options.slice(0, 4).map((o, i) => [{ text: truncate(o, 40), cb: `game:quiz:${i}` }]));
    return outbox;
  }

  if (game === 'guess') {
    const members = Object.values(doc.members).filter((m) => m.status === 'active' && m.name);
    if (members.length < 3) { say('🕵️ برای این بازی حداقل سه عضو فعال لازم است.', kbGames()); return outbox; }
    const target = members[Math.floor(Math.random() * members.length)];
    const facts = [];
    if (target.relation) facts.push(`نسبت: ${target.relation}`);
    if (target.birthdayLabel) facts.push(`متولد ${target.birthdayLabel}`);
    if (target.bio) facts.push(`سرنخ: «${truncate(target.bio, 40)}»`);
    if (!facts.length) facts.push(`حرف اول نام: «${target.name[0]}»`);
    doc.sessions[senderId] = { game: 'guess', targetId: target.id, at: Date.now() };
    say(`🕵️ <b>این کیه؟</b>\n━━━━━━━━━━━━━━━\n${facts.join('\n')}\n\nنام او را بنویسید. (برای انصراف «لغو»)`, [[{ text: '⏭ فرد بعدی', cb: 'game:guess' }, { text: '⬅️ منوی بازی‌ها', cb: 'menu:games' }]]);
    return outbox;
  }

  if (game === 'riddle') {
    if (parts[2] === 'hint') {
      const s = doc.sessions[senderId];
      say(`💡 راهنما: ${s?.hint || 'به اطراف خانه فکر کن!'}`);
      return outbox;
    }
    const r = RIDDLES[Math.floor(Math.random() * RIDDLES.length)];
    doc.sessions[senderId] = { game: 'riddle', answer: r.a, hint: r.hint, at: Date.now() };
    say(`🧩 <b>چیستان خانواده</b>\n━━━━━━━━━━━━━━━\n${r.q}\n\nپاسخ را بنویسید.`, [[{ text: '💡 راهنما', cb: 'game:riddle:hint' }], [{ text: '⬅️ منوی بازی‌ها', cb: 'menu:games' }]]);
    return outbox;
  }

  if (game === 'story') {
    if (parts[2] === 'read') {
      const story = doc.stories.find((x) => x.active);
      if (!story) { say('هنوز قصه‌ای شروع نشده! 📖'); return outbox; }
      const body = [story.seed, ...story.parts.map((p) => `🖊 ${p.by}: ${p.text}`)].join('\n\n');
      say(`📜 <b>قصهٔ خانواده</b>\n━━━━━━━━━━━━━━━\n${truncate(body, 3500)}`);
      return outbox;
    }
    doc.sessions[senderId] = { game: 'story', at: Date.now() };
    const story = doc.stories.find((x) => x.active);
    say(`📖 <b>قصه‌سازی خانوادگی</b>\n━━━━━━━━━━━━━━━\n${story?.seed || 'یک شب زمستانی در خانهٔ پدربزرگ…'}\n\nادامهٔ قصه را بنویس. ✍️`, [[{ text: '📜 خواندن قصهٔ فعلی', cb: 'game:story:read' }]]);
    return outbox;
  }

  if (game === 'scores') {
    const rows = Object.entries(doc.scores || {}).sort((a, b) => b[1].points - a[1].points).slice(0, 10);
    if (!rows.length) { say('🏅 هنوز امتیازی ثبت نشده.', kbGames()); return outbox; }
    const medals = ['🥇', '🥈', '🥉'];
    const lines = rows.map(([id, sc], i) => `${medals[i] || faNum(i + 1) + '.'} ${doc.members[id]?.name || 'عضو'} — <b>${faNum(sc.points)}</b>`);
    say(`🏅 <b>جدول امتیازهای خانواده</b>\n━━━━━━━━━━━━━━━\n${lines.join('\n')}`, kbGames());
    return outbox;
  }
  return null;
}

/* --------------------------- session text flows -------------------------- */
function sessionFlow(doc, ctx, { senderId, chatId, text }) {
  const s = doc.sessions[senderId];
  if (!s || s.game) return null;
  if (!['guestbook', 'suggest'].includes(s.step)) return null;
  if (Date.now() - (s.at || 0) > 10 * 60 * 1000) { delete doc.sessions[senderId]; return null; }
  const outbox = [];
  if (['لغو', 'انصراف'].includes(text)) {
    delete doc.sessions[senderId];
    return [out(chatId, 'لغو شد.', kbMenu())];
  }
  if (s.step === 'guestbook') {
    doc.guestbook.push({ id: `gb_${Date.now()}`, name: doc.members[senderId]?.name || 'عضو', text: truncate(text, 500), at: Date.now() });
    if (doc.guestbook.length > 300) doc.guestbook.splice(0, doc.guestbook.length - 300);
    delete doc.sessions[senderId];
    return [out(chatId, '💬 پیام شما در دفترچه ثبت شد. ممنون! 🌿', kbMenu())];
  }
  if (s.step === 'suggest') {
    doc.suggestions.push({ id: `sg_${Date.now()}`, by: doc.members[senderId]?.name || 'عضو', memberId: String(senderId), text: truncate(text, 800), status: 'new', at: Date.now() });
    delete doc.sessions[senderId];
    outbox.push(out(chatId, '💡 پیشنهادت ثبت شد و به ادمین‌ها اطلاع داده می‌شود. سپاس! 🌱', kbMenu()));
    doc._suggestionNotify = adminTargets(ctx, doc).filter((x) => x !== String(senderId));
    for (const adminId of doc._suggestionNotify) {
      outbox.push(out(adminId, `💡 <b>پیشنهاد جدید</b>\nاز: ${doc.members[senderId]?.name || 'عضو'}\n\n${truncate(text, 500)}`));
    }
    return outbox;
  }
  return null;
}

/* ------------------------------- broadcast ------------------------------- */
export function broadcast(ctx, doc, body) {
  let count = 0;
  for (const [id, m] of Object.entries(doc.members)) {
    if (m.status !== 'active' || !isPositiveId(id)) continue;
    // the caller (runner) sends them; we append to outbox via a queue registry
    count++;
    doc._broadcastQueue = doc._broadcastQueue || [];
    doc._broadcastQueue.push({ chatId: id, text: body.replace('{name}', m.name || 'عزیز') });
  }
  log(doc, 'info', 'broadcast', `پیام همگانی برای ${count} نفر صف شد`);
  return count;
}

/* ------------------------------- scheduler ------------------------------- */
/**
 * Periodic jobs: reminders + nightly digest. Returns extra outbox entries.
 */
export function runScheduler(ctx, doc, now = new Date()) {
  const outbox = [];
  const dayKey = todayKey(now);
  const active = Object.entries(doc.members).filter(([id, m]) => m.status === 'active' && isPositiveId(id));
  if (!active.length) return outbox;

  // occasion reminders
  for (const ev of doc.events) {
    const days = daysUntil(ev.month, ev.day, now);
    if (days === null) continue;
    const remindDays = Array.isArray(ev.reminderDays) && ev.reminderDays.length ? ev.reminderDays : [3, 1, 0];
    if (!remindDays.includes(days)) continue;
    const key = `${ev.id || ev.title}:${dayKey}:${days}`;
    if (doc.sentReminders[key]) continue;
    doc.sentReminders[key] = true;
    const when = days === 0 ? '🎉 <b>امروز</b>' : days === 1 ? 'فردا' : `${faNum(days)} روز دیگر`;
    const text =
      `${ev.emoji || '🎗️'} <b>یادآوری مناسبت</b>\n━━━━━━━━━━━━━━━\n` +
      `<b>${ev.title}</b>\n📅 ${faNum(ev.day)} ${monthName(ev.month)} — ${when}\n` +
      (ev.note ? `\n📝 ${ev.note}\n` : '') +
      '\n👏 با یک پیام گرم، شادی را چند برابر کنیم.';
    for (const [id] of active) outbox.push(out(id, text));
  }
  // prune old reminder keys
  const keys = Object.keys(doc.sentReminders);
  if (keys.length > 500) doc.sentReminders = Object.fromEntries(keys.slice(-200).map((k) => [k, true]));

  // nightly digest
  const hour = now.getHours();
  const digestHour = Number(doc.settings?.dailyDigestHour ?? 20);
  if (doc.settings?.dailyDigest !== false && doc.lastDigest !== dayKey && hour >= digestHour && hour <= digestHour + 2) {
    doc.lastDigest = dayKey;
    const upcoming = doc.events
      .map((e) => ({ ...e, days: daysUntil(e.month, e.day, now) }))
      .filter((e) => e.days !== null && e.days <= 7).sort((a, b) => a.days - b.days).slice(0, 3);
    const pending = Object.values(doc.requests).filter((r) => r.status === 'pending').length;
    let text = `🌙 <b>گزارش شبانهٔ خانواده</b>\n📅 ${jalaliString(now, true)}\n━━━━━━━━━━━━━━━\n👪 اعضای فعال: ${faNum(active.length)}\n`;
    if (upcoming.length) text += '\n🎉 <b>این هفته:</b>\n' + upcoming.map((e) => `${e.emoji || '🎗️'} ${e.title} — ${e.days === 0 ? 'امروز 🎈' : e.days === 1 ? 'فردا' : faNum(e.days) + ' روز دیگر'}`).join('\n') + '\n';
    text += pending ? `\n⏳ ${faNum(pending)} درخواست عضویت در انتظار تأیید.\n` : '\nبه یاد هم باشیم 🌿\n';
    for (const [id] of active) outbox.push(out(id, text));
  }
  return outbox;
}

/* ------------------------------- polling --------------------------------- */
/**
 * Long-poll loop. Injected `client` and `persist` make it testable.
 */
export async function pollLoop({ client, ctx, doc, persist, send, onTick, signal }) {
  let offset = Number(doc.offset || 0);
  let running = true;
  const stop = () => { running = false; };
  if (signal) signal.addEventListener?.('abort', stop);

  while (running) {
    try {
      const updates = await client.getUpdates(offset, 60, 25);
      if (Array.isArray(updates) && updates.length) {
        for (const u of updates) {
          if (typeof u.update_id === 'number' && u.update_id >= offset) offset = u.update_id + 1;
          doc.counts.updates = (doc.counts.updates || 0) + 1;
          try {
            const res = handleUpdate(ctx, doc, u);
            for (const m of res.outbox) await send(m);
            // broadcast queue
            if (doc._broadcastQueue?.length) {
              const q = doc._broadcastQueue.splice(0, doc._broadcastQueue.length);
              for (const item of q) await send(item);
            }
          } catch (e) {
            doc.counts.errors = (doc.counts.errors || 0) + 1;
            log(doc, 'error', 'handler', e.message);
          }
        }
        doc.offset = offset;
        await persist(doc);
      }
    } catch (e) {
      doc.counts.errors = (doc.counts.errors || 0) + 1;
      log(doc, 'warn', 'poll', e.message);
      await sleep(e.code === 'timeout' ? 200 : 1500);
    }
    try { onTick?.(doc); } catch { /* ignore */ }
  }
  return { offset };
}

export { chunkText };
export const __internals = { addPoints, kbMenu, kbReview, findPending, adminTargets };

