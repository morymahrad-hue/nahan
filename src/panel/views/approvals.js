/* ============================================================================
 * Approvals — verify identity of people who joined the bot
 * ========================================================================== */
import { h, faNum, timeAgo, jalaliDateString } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState, mutate, addLog } from '../../core/store.js';
import { ctx, navigate } from '../context.js';
import {
  pageHead, card, avatar, empty, modal, toastSuccess, toast, toastError, confirmDialog,
  statusPill, tabs, sectionTitle, promptDialog, kvList,
} from '../ui.js';
import { approveRequest, rejectRequest } from '../../bot/auth.js';
import { sendDirect } from '../../core/runtime.js';
import { template } from '../../core/util.js';

let tab = 'pending';

export function approvalsView() {
  const s = getState();
  const wrap = h('div.stack');
  const pending = s.requests.filter((r) => r.status === 'pending');
  wrap.appendChild(pageHead('تأیید هویت اعضا', 'هر کاربری که به ربات پیام می‌دهد ابتدا در صف تأیید قرار می‌گیرد. هویت را بررسی و تأیید کنید.', [
    h('button.btn.btn-ghost', { onclick: () => approveAll() }, [icon('check', 16), 'تأیید همه']),
    h('button.btn.btn-primary', { onclick: () => openManualAdd() }, [icon('plus', 16), 'افزودن دستی']),
  ]));

  if (pending.length) {
    wrap.appendChild(h('div.banner.warn', [icon('bell', 16), h('span', [h('b', `${faNum(pending.length)} درخواست`), ' منتظر تصمیم شماست. با تأیید، به منوی ربات دسترسی پیدا می‌کنند.'])]));
  }

  wrap.appendChild(tabs([
    { id: 'pending', label: 'در انتظار', count: pending.length },
    { id: 'approved', label: 'تأییدشده' },
    { id: 'rejected', label: 'ردشده' },
    { id: 'blocked', label: 'مسدود' },
    { id: 'all', label: 'همه' },
  ], tab, (id) => { tab = id; ctx.refresh && ctx.refresh(); }));

  const list = s.requests.filter((r) => tab === 'all' ? true : r.status === tab).sort((a, b) => b.createdAt - a.createdAt);

  if (!list.length) {
    wrap.appendChild(empty({ emoji: tab === 'pending' ? '✅' : '🗂', title: tab === 'pending' ? 'همهٔ درخواست‌ها بررسی شده‌اند' : 'موردی در این فهرست نیست', text: tab === 'pending' ? 'به‌محض پیام دادن عضو تازه، درخواستش اینجا ظاهر می‌شود.' : '' }));
    return wrap;
  }

  const grid = h('div.grid.g2');
  for (const r of list) grid.appendChild(requestCard(r));
  wrap.appendChild(grid);
  return wrap;
}

function requestCard(r) {
  const c = h('div.card.hover');
  c.appendChild(h('div.row.between', { style: { alignItems: 'flex-start' } }, [
    h('div.row', { style: { gap: '11px' } }, [
      avatar(r.displayName, 'lg'),
      h('div', [
        h('b', { style: { fontSize: '14.5px' } }, r.displayName || 'بدون نام'),
        h('div.small.muted', r.relation || 'نسبت ثبت نشده'),
      ]),
    ]),
    statusPill(r.status),
  ]));
  c.appendChild(h('div.divider'));
  c.appendChild(kvList([
    ['آیدی عددی', r.userId],
    ['نام کاربری', r.username ? '@' + r.username : '—'],
    ['تماس', r.phone || '—'],
    ['تولد', r.birthdayLabel || '—'],
    ['زمان درخواست', jalaliDateString(r.createdAt) + ' • ' + timeAgo(r.createdAt)],
    ['بررسی‌کننده', r.reviewedBy || '—'],
  ]));
  if (r.note) c.appendChild(h('div.banner.warn.mt8', [icon('info', 14), h('span', r.note)]));

  const actions = h('div.row.gap8.mt12');
  if (r.status === 'pending') {
    actions.append(
      h('button.btn.btn-primary.btn-sm.grow', { onclick: () => doApprove(r) }, [icon('check', 15), 'تأیید هویت']),
      h('button.btn.btn-danger.btn-sm', { onclick: () => doReject(r) }, [icon('x', 15), 'رد']),
      h('button.btn.btn-ghost.btn-sm.btn-icon', { title: 'پیام', onclick: () => msgUser(r) }, [icon('message', 15)]),
    );
  } else {
    actions.append(
      h('button.btn.btn-ghost.btn-sm', { onclick: () => { mutate((st) => { const x = st.requests.find((y) => y.id === r.id); if (x) { x.status = 'pending'; x.reviewedAt = null; } }, 'requests'); ctx.refresh && ctx.refresh(); } }, [icon('refresh', 14), 'بازبینی مجدد']),
      h('button.btn.btn-ghost.btn-sm', { onclick: () => msgUser(r) }, [icon('message', 14), 'پیام']),
      h('button.btn.btn-danger.btn-sm.btn-icon', { title: 'حذف درخواست', onclick: () => removeReq(r) }, [icon('trash', 14)]),
    );
  }
  c.appendChild(actions);
  return c;
}

const approving = new Set();

async function doApprove(r) {
  if (approving.has(r.id)) return;
  approving.add(r.id);
  try {
    const res = approveRequest(getState(), r.id, ctx.user?.name || 'ادمین');
    if (!res) { toast('این درخواست قبلاً بررسی شده.', { type: 'warn' }); return; }
    addLog('success', 'approvals', `تأیید هویت: ${r.displayName}`);
    try {
      await sendDirect(r.userId, template(getState().settings.approvedText, { name: r.displayName }));
      toastSuccess(`${r.displayName} تأیید شد و به او اطلاع داده شد.`);
    } catch (e) {
      toastSuccess(`${r.displayName} تأیید شد، اما ارسال پیام به او ناموفق بود (شاید هنوز /start نداده).`);
    }
    ctx.refresh && ctx.refresh();
  } finally {
    approving.delete(r.id);
  }
}

async function doReject(r) {
  const reason = await promptDialog({ title: 'رد درخواست', label: 'دلیل (اختیاری، فقط برای مدیران)', placeholder: 'مثلاً: هویت نامشخص' });
  if (reason === null) return;
  rejectRequest(getState(), r.id, ctx.user?.name || 'ادمین', reason);
  addLog('warn', 'approvals', `رد هویت: ${r.displayName}`);
  try { await sendDirect(r.userId, template(getState().settings.rejectedText, { name: r.displayName })); } catch { /* noop */ }
  toast('درخواست رد شد.', { type: 'warn' });
  ctx.refresh && ctx.refresh();
}

async function msgUser(r) {
  navigate('messages', { to: r.userId });
}

async function removeReq(r) {
  const ok = await confirmDialog({ title: 'حذف درخواست', message: `درخواست «${r.displayName}» از فهرست حذف شود؟`, danger: true });
  if (!ok) return;
  mutate((s) => { s.requests = s.requests.filter((x) => x.id !== r.id); }, 'requests');
  ctx.refresh && ctx.refresh();
}

async function approveAll() {
  const s = getState();
  const pending = s.requests.filter((r) => r.status === 'pending');
  if (!pending.length) return toast('درخواست در انتظاری نیست.', { type: 'info' });
  const ok = await confirmDialog({ title: 'تأیید همهٔ درخواست‌ها', message: `${faNum(pending.length)} نفر به‌صورت یکجا تأیید شوند؟`, confirmText: 'همه را تأیید کن' });
  if (!ok) return;
  let count = 0;
  for (const r of pending) { if (approveRequest(getState(), r.id, ctx.user?.name || 'ادمین')) count++; }
  addLog('success', 'approvals', `${count} درخواست یکجا تأیید شد`);
  toastSuccess(`${faNum(count)} عضو تأیید شد.`);
  ctx.refresh && ctx.refresh();
}

function openManualAdd() {
  const nameI = h('input.input', { placeholder: 'نام کامل' });
  const idI = h('input.input.ltr', { placeholder: 'آیدی عددی' });
  const relI = h('input.input', { placeholder: 'نسبت (مثلاً دخترعمو)' });
  const mo = modal({
    title: 'افزودن و تأیید فوری عضو',
    body: h('div', [
      h('div.field', [h('label', 'نام'), nameI]),
      h('div.field', [h('label', 'آیدی عددی'), idI]),
      h('div.field', [h('label', 'نسبت'), relI]),
    ]),
    footer: [
      h('button.btn.btn-ghost', { onclick: () => mo.close() }, 'انصراف'),
      h('button.btn.btn-primary', {
        onclick: () => {
          const name = nameI.value.trim();
          const id = idI.value.trim();
          if (name.length < 3 || !/^\d{3,}$/.test(id)) return toast('نام و آیدی معتبر وارد کنید.', { type: 'error' });
          mutate((s) => {
            s.requests.push({ id: 'req_' + Date.now(), userId: id, username: '', displayName: name, relation: relI.value.trim(), phone: '', birthday: null, birthdayLabel: '', status: 'pending', createdAt: Date.now(), updatedAt: Date.now(), note: 'ایجاد دستی توسط مدیر', reviewedBy: '', reviewedAt: null });
          }, 'requests');
          const req = getState().requests[getState().requests.length - 1];
          approveRequest(getState(), req.id, ctx.user?.name || 'ادمین');
          toastSuccess('عضو افزوده و تأیید شد.');
          mo.close(); ctx.refresh && ctx.refresh();
        },
      }, 'افزودن و تأیید'),
    ],
  });
}
