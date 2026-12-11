/* ============================================================================
 * Broadcast — send a message to the whole family (chunked queue)
 * ========================================================================== */
import { h, faNum, timeAgo, truncate, toJalali } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState, mutate, addLog } from '../../core/store.js';
import { ctx } from '../context.js';
import { pageHead, card, empty, field, textarea, select, toast, toastSuccess, toastError, confirmDialog, sectionTitle, avatar, modal } from '../ui.js';
import { sendDirect } from '../../core/runtime.js';
import { normalizeId } from '../../core/rbac.js';

export function broadcastView() {
  const s = getState();
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('پیام همگانی', 'یک پیام برای همهٔ اعضای فعال خانواده بفرستید. ارسال به‌صورت زمان‌بندی‌شده و تکه‌تکه انجام می‌شود.', [
    h('span.pill', `${faNum(s.members.filter((m) => m.status === 'active').length)} مخاطب`),
  ]));

  const textI = textarea({ rows: 6, placeholder: 'سلام خانواده 🌿\nفردا شب دور هم جمع می‌شویم…' });
  const tokenTag = h('div.row.gap8');
  for (const [tag, val] of [['نام', '{name}'], ['تاریخ', '{date}'], ['تعداد اعضا', '{count}']]) {
    tokenTag.appendChild(h('button.btn.btn-xs.btn-ghost', { onclick: () => { textI.value += ' ' + val; textI.focus(); } }, tag));
  }
  const audienceSel = select({
    value: 'active',
    options: [
      { value: 'active', label: 'همهٔ اعضای فعال' },
      { value: 'owners', label: 'فقط مدیران' },
      { value: 'players', label: 'فقط شرکت‌کنندگان بازی' },
      { value: 'birthday', label: 'متولدان این ماه' },
    ],
  });
  const countBadge = h('span.pill.brand', `${faNum(audience(audienceSel.value).length)} نفر`);
  audienceSel.addEventListener('change', () => { countBadge.textContent = `${faNum(audience(audienceSel.value).length)} نفر`; });

  const preview = h('div.chat', { style: { borderRadius: '13px', border: '1px solid var(--line)', minHeight: '110px', maxHeight: '220px' } });
  const updatePreview = () => {
    preview.innerHTML = '';
    if (!textI.value.trim()) { preview.appendChild(h('div.center.small.faint', { style: { margin: 'auto' } }, 'پیش‌نمایش پیام…')); return; }
    const b = h('div.bubble.us', textI.value.replace('{name}', 'سارا').replace('{date}', 'امروز').replace('{count}', faNum(audience(audienceSel.value).length)));
    preview.appendChild(b);
  };
  textI.addEventListener('input', updatePreview);
  setTimeout(updatePreview, 0);

  const form = card({ title: 'متن پیام', iconName: 'megaphone' });
  form.appendChild(h('div.row.gap8.mb8', [tokenTag, h('div.grow'), countBadge]));
  form.appendChild(field({ label: 'متن', input: textI, hint: 'متغیرها هنگام ارسال جای‌گذاری می‌شوند.' }));
  form.appendChild(h('div.two-col-form', [
    field({ label: 'مخاطبان', input: audienceSel }),
    field({ label: 'پیش‌نمایش', input: preview }),
  ]));
  const sendBtn = h('button.btn.btn-primary.btn-lg', { onclick: () => doBroadcast(textI.value, audienceSel.value) }, [icon('send', 17), 'ارسال به همه']);
  const schedBtn = h('button.btn.btn-gold.btn-lg', { onclick: () => schedule(textI.value, audienceSel.value) }, [icon('clock', 17), 'زمان‌بندی']);
  form.appendChild(h('div.row.gap8.mt8', [sendBtn, schedBtn, h('div.grow'), h('span.small.faint', 'ارسال با فاصلهٔ ایمن انجام می‌شود تا محدودیت بله فعال نشود.')]));

  const side = h('div.stack', [
    card({
      title: 'قواعد ارسال', iconName: 'shield',
      body: h('ul.list-reset.small.muted', { style: { display: 'grid', gap: '7px' } }, [
        'لیست به تکه‌های کوچک تقسیم شده و با مکث ارسال می‌شود.',
        'اعضای مسدود و در انتظار هرگز پیام نمی‌گیرند.',
        'در ساعات سکوت (تنظیمات) ارسال خودکار متوقف می‌شود.',
        'پس از پایان، گزارش موفقیت‌ها در تاریخچه ثبت می‌شود.',
      ].map((t) => h('li', { style: { display: 'flex', gap: '7px' } }, [icon('check', 13), h('span', t)]))),
    }),
    historyCard(s),
  ]);

  wrap.appendChild(h('div.split', [form, side]));
  wrap.appendChild(scheduledCard(s));
  return wrap;
}

function jalaliMonth(d) {
  return toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate()).jm;
}

function audience(kind) {
  const s = getState();
  const active = s.members.filter((m) => m.status === 'active' && /^\d{3,}$/.test(normalizeId(m.id)));
  if (kind === 'active') return active;
  if (kind === 'owners') return active.filter((m) => ['owner', 'admin', 'moderator'].includes(m.role));
  if (kind === 'players') return active.filter((m) => (s.games.scores || []).some((x) => String(x.memberId) === String(m.id)));
  if (kind === 'birthday') {
    const jm = jalaliMonth(new Date());
    return active.filter((m) => m.birthday && Number(m.birthday.month) === jm);
  }
  return active;
}

async function doBroadcast(text, audienceKind) {
  if (!text.trim()) return toast('متن پیام خالی است.', { type: 'error' });
  const list = audience(audienceKind);
  if (!list.length) return toast('مخاطبی برای ارسال نیست.', { type: 'warn' });
  const ok = await confirmDialog({ title: 'ارسال همگانی', message: `پیام برای ${faNum(list.length)} عضو ارسال می‌شود. ادامه می‌دهید؟`, confirmText: 'ارسال کن' });
  if (!ok) return;
  if (!getState().secrets.botToken) return toast('توکن ربات تنظیم نشده است.', { type: 'error' });
  const dismiss = toast(`ارسال به ${faNum(list.length)} نفر آغاز شد…`, { type: 'info', timeout: 0 });
  let sent = 0; const failed = [];
  for (const m of list) {
    const body = text.replace('{name}', m.name || 'عزیز').replace('{date}', '').replace('{count}', faNum(list.length));
    try { await sendDirect(m.id, body); sent++; } catch { failed.push(m.name); }
    await new Promise((r) => setTimeout(r, 120));
    dismiss();
    if (sent % 5 === 0) toast(`پیشرفت: ${faNum(sent)} / ${faNum(list.length)}`, { type: 'info', timeout: 1400 });
  }
  mutate((s) => {
    s.broadcast.history.unshift({ id: 'bcast_' + Date.now(), text, count: list.length, ok: sent, failed: failed.length, at: Date.now() });
    s.broadcast.history = s.broadcast.history.slice(0, 30);
  }, 'broadcast');
  addLog('info', 'broadcast', `پیام همگانی به ${sent} نفر ارسال شد`);
  if (failed.length) toast(`${faNum(failed.length)} نفر پیام را دریافت نکردند (احتمالاً ربات را بلاک کرده‌اند).`, { type: 'warn' });
  else toastSuccess(`پیام با موفقیت به ${faNum(sent)} نفر ارسال شد.`);
  ctx.refresh && ctx.refresh();
}

function schedule(text, audienceKind) {
  if (!text.trim()) return toast('متن پیام خالی است.', { type: 'error' });
  const dateI = h('input.input.ltr', { type: 'datetime-local' });
  const m = modal({
    title: 'زمان‌بندی ارسال',
    narrow: true,
    body: h('div', [h('div.field', [h('label', 'زمان ارسال'), dateI, h('div.hint', 'به وقت همین دستگاه.')])]),
    footer: [
      h('button.btn.btn-ghost', { onclick: () => m.close() }, 'انصراف'),
      h('button.btn.btn-primary', { onclick: () => {
        const at = new Date(dateI.value).getTime();
        if (!at || at < Date.now()) return toast('زمان معتبر در آینده انتخاب کنید.', { type: 'error' });
        mutate((s) => {
          s.broadcast.scheduled = s.broadcast.scheduled || [];
          s.broadcast.scheduled.push({ id: 'sch_' + Date.now(), text, audience: audienceKind, at, createdAt: Date.now() });
        }, 'broadcast');
        toastSuccess('پیام زمان‌بندی شد.');
        m.close(); ctx.refresh && ctx.refresh();
      } }, 'زمان‌بندی'),
    ],
  });
}

function scheduledCard(s) {
  const list = s.broadcast.scheduled || [];
  if (!list.length) return h('div');
  const items = list.map((x) => card({
    title: truncate(x.text, 30), iconName: 'clock',
    body: h('div', [
      h('div.small.muted', truncate(x.text, 90)),
      h('div.row.between.mt8', [
        h('span.pill.warn', new Date(x.at).toLocaleString('fa-IR')),
        h('button.btn.btn-xs.btn-danger', { onclick: () => { mutate((st) => { st.broadcast.scheduled = st.broadcast.scheduled.filter((y) => y.id !== x.id); }, 'broadcast'); ctx.refresh && ctx.refresh(); } }, 'لغو'),
      ]),
    ]),
  }));
  return h('div.stack', [
    sectionTitle('ارسال‌های زمان‌بندی‌شده', 'clock'),
    h('div.grid.g2', items),
  ]);
}

function historyCard(s) {
  const hist = (s.broadcast.history || []).slice(0, 6);
  return card({
    title: 'تاریخچه', iconName: 'activity',
    body: hist.length ? h('div', hist.map((x) => h('div.rank-row', [
      h('div.grow', { style: { minWidth: 0 } }, [h('div.small.ellipsis', truncate(x.text, 40)), h('div.tiny.faint', `${timeAgo(x.at)} • ${faNum(x.count)} مخاطب`)]),
      h('span.pill.ok.sm', `${faNum(x.ok)} ✓`),
    ]))) : empty({ emoji: '📭', title: 'هنوز پیامی ارسال نشده' }),
  });
}
