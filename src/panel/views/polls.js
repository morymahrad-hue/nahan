/* ============================================================================
 * Polls — family surveys with live voting from inside the bot
 * ========================================================================== */
import { h, faNum, timeAgo, uid, truncate, pct } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState, mutate, addLog } from '../../core/store.js';
import { ctx } from '../context.js';
import {
  pageHead, card, empty, modal, field, textInput, textarea, toast, toastSuccess,
  confirmDialog, sectionTitle, progressBar, avatar,
} from '../ui.js';
import { toBaleKeyboard } from '../../core/bale.js';
import { sendDirect } from '../../core/runtime.js';
import { normalizeId } from '../../core/rbac.js';

export function pollsView() {
  const s = getState();
  const wrap = h('div.stack');
  const open = s.polls.filter((p) => p.status === 'open');
  const closed = s.polls.filter((p) => p.status !== 'open');
  wrap.appendChild(pageHead('نظرسنجی خانواده', 'سؤالی بپرسید، همه از داخل ربات رأی می‌دهند و نتیجه زنده دیده می‌شود.', [
    h('button.btn.btn-primary', { onclick: () => openPollForm() }, [icon('plus', 16), 'نظرسنجی جدید']),
  ]));

  wrap.appendChild(h('div.stat-strip', [
    h('div', [h('b', faNum(open.length)), h('span', 'باز')]),
    h('div', [h('b', faNum(closed.length)), h('span', 'بسته')]),
    h('div', [h('b', faNum(s.polls.reduce((a, p) => a + p.options.reduce((x, o) => x + (o.votes || []).length, 0), 0))), h('span', 'کل رأی‌ها')]),
  ]));

  if (!s.polls.length) {
    wrap.appendChild(empty({ emoji: '🗳', title: 'هنوز نظرسنجی‌ای نیست', text: 'برای انتخاب زمان مهمانی، مقصد سفر یا هر تصمیم خانوادگی یک نظرسنجی بسازید.', action: h('button.btn.btn-primary.btn-sm.mt8', { onclick: () => openPollForm() }, 'اولین نظرسنجی') }));
    return wrap;
  }

  const grid = h('div.grid.g2');
  for (const p of [...open, ...closed]) grid.appendChild(pollCard(p));
  wrap.appendChild(grid);
  return wrap;
}

function pollCard(p) {
  const s = getState();
  const total = p.options.reduce((a, o) => a + (o.votes || []).length, 0);
  const c = h('div.card.hover');
  c.appendChild(h('div.row.between', { style: { alignItems: 'flex-start' } }, [
    h('div', [h('b', { style: { fontSize: '14px' } }, p.question), h('div.tiny.faint', `${p.createdBy || 'مدیر'} • ${timeAgo(p.createdAt)}`)]),
    h('span.pill' + (p.status === 'open' ? '.ok' : ''), p.status === 'open' ? 'باز' : 'بسته'),
  ]));
  c.appendChild(h('div.divider'));
  for (let i = 0; i < p.options.length; i++) {
    const o = p.options[i];
    const votes = (o.votes || []).length;
    c.appendChild(h('div.mb12', [
      h('div.row.between.small', [h('span', o.text), h('b.nums', `${faNum(votes)} · ${faNum(pct(votes, total))}٪`)]),
      progressBar(pct(votes, total), { tone: i === p.options.length - 1 ? 'gold' : '' }),
    ]));
  }
  c.appendChild(h('div.row.between.mt8', [
    h('span.tiny.faint', `${faNum(total)} رأی`),
    h('div.row.gap4', [
      p.status === 'open' ? h('button.btn.btn-xs.btn-soft', { onclick: () => sendToFamily(p) }, [icon('send', 12), 'ارسال به خانواده']) : null,
      p.status === 'open' ? h('button.btn.btn-xs.btn-ghost', { onclick: () => { mutate((st) => { const x = st.polls.find((y) => y.id === p.id); if (x) x.status = 'closed'; }, 'polls'); toastSuccess('نظرسنجی بسته شد.'); ctx.refresh(); } }, 'بستن') : h('button.btn.btn-xs.btn-ghost', { onclick: () => { mutate((st) => { const x = st.polls.find((y) => y.id === p.id); if (x) x.status = 'open'; }, 'polls'); ctx.refresh(); } }, 'بازکردن'),
      h('button.btn.btn-xs.btn-danger.btn-icon', { onclick: async () => { if (await confirmDialog({ title: 'حذف نظرسنجی', message: 'این نظرسنجی و همهٔ رأی‌ها حذف شود؟', danger: true })) { mutate((st) => { st.polls = st.polls.filter((y) => y.id !== p.id); }, 'polls'); ctx.refresh(); } } }, [icon('trash', 12)]),
    ]),
  ]));
  return c;
}

function openPollForm() {
  const qI = textInput({ placeholder: 'مثلاً: مقصد پیک‌نیک خانوادگی کجا باشد؟' });
  const opts = [textInput({ placeholder: 'گزینه ۱' }), textInput({ placeholder: 'گزینه ۲' })];
  const list = h('div.stack', { style: { gap: '8px' } }, opts.map((o) => o));
  const addBtn = h('button.btn.btn-sm.btn-ghost', { onclick: () => { const i = opts.length + 1; const inp = textInput({ placeholder: `گزینه ${faNum(i)}` }); opts.push(inp); list.appendChild(inp); } }, [icon('plus', 13), 'گزینهٔ بیشتر']);
  const sendNow = h('input', { type: 'checkbox', checked: true });
  const multi = h('input', { type: 'checkbox' });

  const mo = modal({
    title: 'نظرسنجی جدید', wide: true,
    body: h('div', [
      field({ label: 'پرسش', input: qI, full: true }),
      field({ label: 'گزینه‌ها', input: list, full: true }),
      addBtn,
      h('div.row.gap12.mt12', [
        h('label.checkbox-line', [sendNow, 'همین حالا برای همه ارسال شود']),
        h('label.checkbox-line', [multi, 'امکان انتخاب چندگانه']),
      ]),
    ]),
    footer: [
      h('button.btn.btn-ghost', { onclick: () => mo.close() }, 'انصراف'),
      h('button.btn.btn-primary', {
        onclick: () => {
          const question = qI.value.trim();
          const options = opts.map((o) => o.value.trim()).filter(Boolean);
          if (question.length < 4) return toast('پرسش کوتاه است.', { type: 'error' });
          if (options.length < 2) return toast('حداقل دو گزینه لازم است.', { type: 'error' });
          const poll = { id: uid('poll'), question, options: options.map((text) => ({ text, votes: [] })), status: 'open', createdAt: Date.now(), createdBy: ctx.user?.name || 'مدیر', multi: multi.checked };
          mutate((st) => { st.polls.push(poll); }, 'polls');
          toastSuccess('نظرسنجی ساخته شد.');
          mo.close();
          if (sendNow.checked) sendToFamily(poll);
          ctx.refresh();
        },
      }, [icon('check', 15), 'ساخت']),
    ],
  });
}

async function sendToFamily(poll) {
  const s = getState();
  const targets = s.members.filter((m) => m.status === 'active' && /^\d{3,}$/.test(normalizeId(m.id)));
  if (!targets.length) return toast('عضوی برای ارسال نیست.', { type: 'warn' });
  if (!s.secrets.botToken) return toast('ابتدا توکن ربات را ثبت کنید. (در حالت نمایشی ارسال واقعی انجام نمی‌شود)', { type: 'warn' });
  const keyboard = toBaleKeyboard(poll.options.map((o, i) => [{ text: truncate(o.text, 40), cb: `poll:${poll.id}:${i}` }]));
  let ok = 0;
  const dismiss = toast(`ارسال نظرسنجی به ${faNum(targets.length)} نفر…`, { type: 'info', timeout: 0 });
  for (const m of targets) {
    try { await sendDirect(m.id, `🗳 <b>نظرسنجی خانواده</b>\n${poll.question}\n\nلطفاً رأی دهید:`, { keyboard }); ok++; } catch { /* ignore */ }
    await new Promise((r) => setTimeout(r, 110));
  }
  dismiss();
  addLog('info', 'polls', `نظرسنجی ارسال شد: ${poll.question} (${ok} نفر)`);
  toastSuccess(`نظرسنجی برای ${faNum(ok)} نفر ارسال شد.`);
}

/** Called from the bot when a member taps a poll option. */
export function recordVote(pollId, optionIndex, memberId, multi = false) {
  let result = null;
  mutate((s) => {
    const p = s.polls.find((x) => x.id === pollId);
    if (!p || p.status !== 'open') return;
    const idx = Number(optionIndex);
    if (!p.options[idx]) return;
    for (const o of p.options) {
      const existing = (o.votes || []).indexOf(String(memberId));
      if (o === p.options[idx]) {
        if (existing === -1) o.votes.push(String(memberId));
        else if (!multi) { /* keep */ }
      } else if (!multi && existing !== -1) {
        o.votes.splice(existing, 1);
      }
    }
    result = p;
  }, 'polls');
  return result;
}
