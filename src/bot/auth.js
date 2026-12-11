/* ============================================================================
 * Authentication / onboarding
 * ----------------------------------------------------------------------------
 * Every new user must register: name → relation → phone → birthday, then an
 * admin approves the request. Until approval the bot only accepts this flow.
 * ========================================================================== */

import { RELATION_OPTIONS, PHONE_RE, LIMITS } from '../config.js';
import { mutate, addLog } from '../core/store.js';
import { notifyAdmins } from './router.js';
import { template, uid, enNum, faNum, pick, truncate } from '../core/util.js';
import { toBaleKeyboard } from '../core/bale.js';
import { isPositiveId, normalizeId } from '../core/rbac.js';

const DRAFTS = new Map();

export const REG_STEPS = ['name', 'relation', 'phone', 'birthday', 'confirm'];

const STEP_TITLES = {
  name: 'نام و نام خانوادگی',
  relation: 'نسبت با خانواده',
  phone: 'شماره تماس',
  birthday: 'تاریخ تولد',
  confirm: 'تأیید نهایی',
};

export function getDraft(chatId) {
  return DRAFTS.get(String(chatId)) || null;
}

export function clearDraft(chatId) {
  DRAFTS.delete(String(chatId));
}

function setDraft(chatId, patch) {
  const cur = DRAFTS.get(String(chatId)) || { step: 'name', data: {}, startedAt: Date.now() };
  const next = { ...cur, ...patch, data: { ...cur.data, ...(patch.data || {}) }, updatedAt: Date.now() };
  DRAFTS.set(String(chatId), next);
  return next;
}

function stepPrompt(step, draft) {
  switch (step) {
    case 'name':
      return `📝 <b>گام ۱ از ۴ — نام شما</b>\nنام و نام خانوادگی خودتان را بنویسید.\nمثال: محمد مرادپور\n\n<i>برای انصراف بنویسید: لغو</i>`;
    case 'relation':
      return `👪 <b>گام ۲ از ۴ — نسبت شما با خانواده</b>\n` +
        RELATION_OPTIONS.slice(0, 16).map((r) => `• ${r}`).join(' ') +
        `\n\nیکی از موارد بالا را بنویسید یا نسبت خودتان را تایپ کنید.`;
    case 'phone':
      return `📞 <b>گام ۳ از ۴ — شماره تماس</b>\nشماره موبایل خود را بنویسید (مثال: ۰۹۱۲۱۲۳۴۵۶۷) یا دکمهٔ «شماره ندارم» را بزنید.`;
    case 'birthday':
      return `🎂 <b>گام ۴ از ۴ — تولد شما</b>\nروز و ماه تولدتان را به شکل <code>ماه/روز</code> بفرستید (مثال: ۰۴/۱۲ یعنی ۱۲ تیر) یا «رد کردن» را بزنید.`;
    case 'confirm':
      return confirmText(draft);
    default:
      return 'در حال ثبت‌نام هستیم…';
  }
}

function confirmText(draft) {
  const d = draft?.data || {};
  return (
    `🪪 <b>بازبینی اطلاعات</b>\n` +
    `━━━━━━━━━━━━━━━\n` +
    `👤 نام: ${d.name || '—'}\n` +
    `👪 نسبت: ${d.relation || '—'}\n` +
    `📞 تماس: ${d.phone || 'ثبت نشده'}\n` +
    `🎂 تولد: ${d.birthdayLabel || 'ثبت نشده'}\n` +
    `🆔 آیدی عددی: <code>${d.userId || '—'}</code>\n` +
    `━━━━━━━━━━━━━━━\n` +
    `اگر درست است «✅ ثبت درخواست» را بزنید.`
  );
}

function relationKeyboard() {
  const rows = [];
  const common = ['پدر', 'مادر', 'پسر', 'دختر', 'برادر', 'خواهر', 'عمو', 'دایی', 'عمه', 'خاله', 'پسرعمو', 'دخترخاله', 'همسر', 'نوه'];
  for (let i = 0; i < common.length; i += 3) rows.push(common.slice(i, i + 3).map((r) => ({ text: r, cb: `rel:${r}` })));
  return { inline_keyboard: rows.map((row) => row.map((b) => ({ text: b.text, callback_data: b.cb }))) };
}

function stepKeyboard(step) {
  if (step === 'relation') return toBaleKeyboard([[{ text: '🌱 دورافتاده / سایر', cb: 'rel:سایر' }]]);
  if (step === 'phone') return toBaleKeyboard([[{ text: '📵 شماره ندارم', cb: 'reg:skip-phone' }]]);
  if (step === 'birthday') return toBaleKeyboard([[{ text: '⏭ رد کردن', cb: 'reg:skip-birthday' }]]);
  if (step === 'confirm') return toBaleKeyboard([
    [{ text: '✅ ثبت درخواست', cb: 'reg:submit' }],
    [{ text: '✏️ ویرایش نام', cb: 'reg:edit-name' }, { text: '🔄 از اول', cb: 'reg:restart' }],
  ]);
  return undefined;
}

function reviewKeyboard(reqId) {
  return toBaleKeyboard([[
    { text: '✅ تأیید', cb: `ap:${reqId}` },
    { text: '❌ رد', cb: `rj:${reqId}` },
    { text: '👤 پروفایل', cb: `pr:${reqId}` },
  ]]);
}

export function pendingKeyboard() {
  return toBaleKeyboard([
    [{ text: '🔄 بررسی وضعیت', cb: 'reg:status' }],
    [{ text: '✏️ ویرایش اطلاعات', cb: 'reg:restart' }],
  ]);
}

function parseBirthday(raw, now = new Date()) {
  const cleaned = enNum(String(raw || '')).replace(/[^\d/،,.-]/g, '').replace(/[،,.-]/g, '/');
  const m = /^(\d{1,2})\s*\/\s*(\d{1,2})$/.exec(cleaned);
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  if (month < 1 || month > 12) return null;
  const maxDay = month <= 6 ? 31 : 30;
  if (day < 1 || day > maxDay) return null;
  const months = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  return { month, day, label: `${faNum(day)} ${months[month - 1]}` };
}

/* -------------------------------------------------------------------------- */
/*                                   Flows                                    */
/* -------------------------------------------------------------------------- */

async function say(reply, chatId, text, keyboard) {
  await reply(chatId, text, keyboard ? { keyboard } : {});
}

/**
 * Entry point for a guest's message. Handles both first contact and every
 * subsequent registration step.
 */
export async function runRegistration(state, sender, chatId, text, msg, reply) {
  const existing = findExistingRequest(state, sender.id);
  if (existing) {
    await say(reply, chatId, template(state.settings.pendingText, { name: sender.name }), pendingKeyboard());
    return;
  }

  let draft = getDraft(chatId);
  const lower = enNum(text || '').toLowerCase();

  if (lower === 'لغو' || lower === 'انصراف' || lower === '/cancel') {
    clearDraft(chatId);
    await say(reply, chatId, 'ثبت‌نام لغو شد. هر زمان خواستید دوباره /start را بفرستید. 🙏');
    return;
  }

  if (!draft) {
    if (text === '/start' || !text || /^\/?شروع$/.test(text) || /^start$/i.test(text)) {
      draft = setDraft(chatId, { step: 'name', data: { name: '', userId: normalizeId(sender.id), relation: '' } });
      await reply(chatId, state.settings.welcomeText.replace('{name}', sender.first_name || 'عزیز') + '\n\n' + state.settings.authFooter);
      await say(reply, chatId, stepPrompt('name', draft));
      return;
    }
    // any other text: begin by treating it as the name
    draft = setDraft(chatId, { step: 'name', data: { name: '', userId: normalizeId(sender.id) } });
    await say(reply, chatId, stepPrompt('name', draft));
    return;
  }

  const step = draft.step;

  if (step === 'name') {
    const name = String(text || '').trim().replace(/\s+/g, ' ');
    if (name.length < 3 || name.length > 60 || /^\/\w+/.test(name)) {
      await say(reply, chatId, '❗️نام باید بین ۳ تا ۶۰ نویسه باشد. لطفاً دوباره بنویسید.');
      return;
    }
    draft = setDraft(chatId, { step: 'relation', data: { name } });
    await say(reply, chatId, stepPrompt('relation', draft), relationKeyboard());
    return;
  }

  if (step === 'relation') {
    const rel = String(text || '').trim();
    if (rel.length < 2 || rel.length > 30) {
      await say(reply, chatId, '❗️لطفاً نسبت خود را از فهرست بنویسید یا تایپ کنید (مثلاً «پسرعمو»).');
      return;
    }
    draft = setDraft(chatId, { step: 'phone', data: { relation: rel } });
    await say(reply, chatId, stepPrompt('phone', draft), stepKeyboard('phone'));
    return;
  }

  if (step === 'phone') {
    const phone = enNum(String(text || '')).replace(/[^\d+]/g, '');
    if (msg?.contact?.phone_number) {
      draft = setDraft(chatId, { step: 'birthday', data: { phone: enNum(msg.contact.phone_number) } });
      await say(reply, chatId, stepPrompt('birthday', draft), stepKeyboard('birthday'));
      return;
    }
    if (!PHONE_RE.test(phone)) {
      await say(reply, chatId, '❗️شماره معتبر نیست. مثل ۰۹۱۲۱۲۳۴۵۶۷ بنویسید یا «شماره ندارم» را بزنید.', stepKeyboard('phone'));
      return;
    }
    draft = setDraft(chatId, { step: 'birthday', data: { phone } });
    await say(reply, chatId, stepPrompt('birthday', draft), stepKeyboard('birthday'));
    return;
  }

  if (step === 'birthday') {
    const bd = parseBirthday(text);
    if (!bd) {
      await say(reply, chatId, '❗️قالب درست نیست. مثل ۰۴/۱۲ بنویسید (ماه/روز) یا «رد کردن» را بزنید.', stepKeyboard('birthday'));
      return;
    }
    draft = setDraft(chatId, { step: 'confirm', data: { birthday: { month: bd.month, day: bd.day }, birthdayLabel: bd.label } });
    await say(reply, chatId, stepPrompt('confirm', draft), stepKeyboard('confirm'));
    return;
  }

  if (step === 'confirm') {
    await say(reply, chatId, 'برای تکمیل، دکمهٔ «✅ ثبت درخواست» را بزنید.', stepKeyboard('confirm'));
    return;
  }

  // unknown step — restart safely
  clearDraft(chatId);
  await say(reply, chatId, 'بیایید از اول شروع کنیم. /start را بفرستید.');
}

function findExistingRequest(state, userId) {
  const id = normalizeId(userId);
  return state.requests.find((r) => normalizeId(r.userId) === id && r.status === 'pending') || null;
}

/** Handle callback data during registration (relation pick, skips, submit). */
export async function handleRegCallback(state, sender, chatId, data, reply) {
  const draft = getDraft(chatId);
  if (data === 'reg:status') {
    const req = findExistingRequest(state, sender.id);
    if (!req) {
      await reply(chatId, 'درخواستی از شما ثبت نشده است. برای شروع /start را بفرستید.');
      return true;
    }
    await reply(chatId, `⏳ درخواست شما در صف بررسی است.\nنسبت ثبت‌شده: ${req.relation || '—'}\nزمان ثبت: ${new Date(req.createdAt).toLocaleString('fa-IR')}`);
    return true;
  }

  if (!draft) {
    if (data === 'reg:restart') {
      clearDraft(chatId);
      await runRegistration(state, sender, chatId, '/start', null, reply);
      return true;
    }
    await reply(chatId, 'برای شروع ثبت‌نام /start را بفرستید.');
    return true;
  }

  if (data === 'reg:restart') {
    clearDraft(chatId);
    setDraft(chatId, { step: 'name', data: { name: '', userId: normalizeId(sender.id) } });
    await say(reply, chatId, '🔄 از اول شروع کردیم.\n\n' + stepPrompt('name', getDraft(chatId)));
    return true;
  }
  if (data === 'reg:edit-name') {
    setDraft(chatId, { step: 'name' });
    await say(reply, chatId, stepPrompt('name', getDraft(chatId)));
    return true;
  }
  if (data.startsWith('rel:') && draft.step === 'relation') {
    const rel = data.slice(4);
    setDraft(chatId, { step: 'phone', data: { relation: rel } });
    await say(reply, chatId, `انتخاب شد: <b>${rel}</b>\n\n` + stepPrompt('phone', getDraft(chatId)), stepKeyboard('phone'));
    return true;
  }
  if (data === 'reg:skip-phone' && draft.step === 'phone') {
    setDraft(chatId, { step: 'birthday', data: { phone: '' } });
    await say(reply, chatId, stepPrompt('birthday', getDraft(chatId)), stepKeyboard('birthday'));
    return true;
  }
  if (data === 'reg:skip-birthday' && draft.step === 'birthday') {
    setDraft(chatId, { step: 'confirm', data: { birthday: null, birthdayLabel: '' } });
    await say(reply, chatId, stepPrompt('confirm', getDraft(chatId)), stepKeyboard('confirm'));
    return true;
  }
  if (data === 'reg:submit' && draft.step === 'confirm') {
    await submitRequest(state, sender, chatId, draft, reply);
    return true;
  }
  await reply(chatId, 'این مرحله منقضی شده است. /start را بفرستید.');
  return true;
}

async function submitRequest(state, sender, chatId, draft, reply) {
  const d = draft.data || {};
  if (!d.name || d.name.length < 3) {
    setDraft(chatId, { step: 'name' });
    await reply(chatId, '❗️نام معتبر ثبت نشده بود. دوباره بنویسید:\n' + stepPrompt('name', getDraft(chatId)));
    return;
  }
  const reqId = uid('req');
  const now = Date.now();
  mutate((s) => {
    s.requests.push({
      id: reqId,
      userId: normalizeId(sender.id),
      username: sender.username || '',
      displayName: d.name,
      relation: d.relation || '',
      phone: d.phone || '',
      birthday: d.birthday || null,
      birthdayLabel: d.birthdayLabel || '',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
      note: '',
      reviewedBy: '',
      reviewedAt: null,
    });
    s.pending = s.requests.filter((r) => r.status === 'pending');
  }, 'request');
  clearDraft(chatId);
  await reply(chatId, template(state.settings.pendingText, { name: d.name }), pendingKeyboard());

  const reviewText =
    `🔔 <b>درخواست عضویت جدید</b>\n` +
    `━━━━━━━━━━━━━━━\n` +
    `👤 ${d.name}\n` +
    `👪 نسبت: ${d.relation || '—'}\n` +
    `📞 ${d.phone || 'ثبت نشده'}\n` +
    `🎂 ${d.birthdayLabel || 'ثبت نشده'}\n` +
    `🆔 <code>${normalizeId(sender.id)}</code>\n` +
    (sender.username ? `🔗 @${sender.username}\n` : '') +
    `━━━━━━━━━━━━━━━\nبا دکمه‌های زیر تأیید یا رد کنید.`;

  if (state.settings.notifyAdminNew !== false) {
    const targets = notifyAdmins(state, reviewText, reviewKeyboard(reqId));
    for (const t of targets) {
      try { await reply(t.chatId, t.text, t.extra); } catch { /* ignore */ }
    }
  }
  addLog('info', 'auth', `درخواست جدید: ${d.name} (${normalizeId(sender.id)})`);
}

/** Open registration mode: no approval needed. */
export async function autoAdmit(state, sender, chatId, reply) {
  const member = {
    id: normalizeId(sender.id),
    name: sender.name || sender.first_name || 'عضو جدید',
    username: sender.username || '',
    relation: '',
    phone: '',
    birthday: null,
    birthdayLabel: '',
    role: 'member',
    status: 'active',
    joinedAt: Date.now(),
    approvedAt: Date.now(),
    approvedBy: 'auto',
    bio: '',
    medals: [],
    lastSeen: Date.now(),
    notes: '',
    autoAdmitted: true,
  };
  mutate((s) => {
    if (!s.members.some((m) => normalizeId(m.id) === member.id)) s.members.push(member);
  }, 'member');
  await reply(chatId, template(state.settings.approvedText, { name: member.name }), { keyboard: mainMenuInline() });
  addLog('info', 'auth', `عضویت خودکار: ${member.name}`);
}

export { mainMenuInline };

function mainMenuInline() {
  return toBaleKeyboard([
    [{ text: '🎉 مناسبت‌ها', cb: 'menu:events' }, { text: '👪 اعضای خانواده', cb: 'menu:family' }],
    [{ text: '🎮 بازی‌ها', cb: 'menu:games' }, { text: '🖼 گالری', cb: 'menu:gallery' }],
    [{ text: '💬 پیام به خانواده', cb: 'menu:guestbook' }],
    [{ text: '🏡 منوی اصلی', cb: 'menu:home' }],
  ]);
}

/* -------------------------------------------------------------------------- */
/*                       Approval / rejection by admins                       */
/* -------------------------------------------------------------------------- */

export function approveRequest(state, reqId, adminName) {
  let result = null;
  mutate((s) => {
    const req = s.requests.find((r) => r.id === reqId);
    if (!req || req.status !== 'pending') return;
    req.status = 'approved';
    req.reviewedAt = Date.now();
    req.reviewedBy = adminName || 'admin';
    const now = Date.now();
    let member = s.members.find((m) => normalizeId(m.id) === normalizeId(req.userId));
    if (!member) {
      member = {
        id: normalizeId(req.userId),
        name: req.displayName,
        username: req.username,
        relation: req.relation,
        phone: req.phone,
        birthday: req.birthday,
        birthdayLabel: req.birthdayLabel,
        role: 'member',
        status: 'active',
        joinedAt: now,
        approvedAt: now,
        approvedBy: req.reviewedBy,
        bio: '',
        medals: [{ id: 'early', at: now, by: 'system' }],
        lastSeen: now,
        notes: '',
      };
      s.members.push(member);
    } else {
      Object.assign(member, {
        name: req.displayName || member.name,
        relation: req.relation || member.relation,
        phone: req.phone || member.phone,
        birthday: req.birthday || member.birthday,
        birthdayLabel: req.birthdayLabel || member.birthdayLabel,
        status: 'active',
        approvedAt: now,
      });
    }
    if (req.birthday?.month && req.birthday?.day) {
      const exists = s.events.some((e) => e.type === 'birthday' && normalizeId(e.memberId) === normalizeId(req.userId) && e.month === req.birthday.month && e.day === req.birthday.day);
      if (!exists) {
        s.events.push({
          id: uid('ev'),
          type: 'birthday',
          title: `تولد ${req.displayName}`,
          month: req.birthday.month,
          day: req.birthday.day,
          year: null,
          emoji: '🎂',
          note: 'ثبت خودکار از پروفایل عضو',
          memberId: normalizeId(req.userId),
          members: [normalizeId(req.userId)],
          reminderDays: [3, 1, 0],
          createdAt: now,
          updatedAt: now,
          createdBy: 'system',
        });
      }
    }
    s.pending = s.requests.filter((r) => r.status === 'pending');
    result = { member, req };
  }, 'approval');
  return result;
}

export function rejectRequest(state, reqId, adminName, reason = '') {
  let result = null;
  mutate((s) => {
    const req = s.requests.find((r) => r.id === reqId);
    if (!req || req.status !== 'pending') return;
    req.status = 'rejected';
    req.reviewedAt = Date.now();
    req.reviewedBy = adminName || 'admin';
    req.note = reason;
    s.pending = s.requests.filter((r) => r.status === 'pending');
    result = req;
  }, 'approval');
  return result;
}

/* ---------------------------- session helpers ---------------------------- */
const SESSIONS = new Map();
export function setSession(userId, data) { SESSIONS.set(String(userId), data); }
export function getSession(userId) { return SESSIONS.get(String(userId)) || null; }
export function clearSession(userId) { SESSIONS.delete(String(userId)); }
