/* ============================================================================
 * Events — birthdays, anniversaries with reminders + mini calendar
 * ========================================================================== */
import { h, faNum, jalaliDateString, monthName, nextOccurrenceDays, JALALI_MONTHS, toJalali, uid } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState, mutate, addLog } from '../../core/store.js';
import { ctx } from '../context.js';
import { pageHead, card, empty, modal, field, textInput, select, textarea, confirmDialog, toast, toastSuccess, sectionTitle } from '../ui.js';
import { OCCASIONS } from '../../config.js';

export function eventsView() {
  const s = getState();
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('مناسبت‌ها و یادآورها', 'تولدها، سالگردها و مناسبت‌های خانواده را ثبت کنید تا یادآوری خودکار برای همه ارسال شود.', [
    h('button.btn.btn-primary', { onclick: () => openEventForm() }, [icon('plus', 16), 'مناسبت جدید']),
  ]));

  const enriched = s.events.map((e) => ({ ...e, days: nextOccurrenceDays(e) })).sort((a, b) => (a.days ?? 999) - (b.days ?? 999));
  const thisMonth = enriched.filter((e) => e.month === toJalali(new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate()).jm);

  wrap.appendChild(h('div.grid.g-hero', [upcomingCard(enriched), calendarCard(s)]));

  if (!s.events.length) {
    wrap.appendChild(empty({ emoji: '🎉', title: 'هنوز مناسبتی ثبت نشده', text: 'با افزودن تولدها، ربات سه روز قبل، یک روز قبل و روز مناسبت به همهٔ اعضا اطلاع می‌دهد.', action: h('button.btn.btn-primary.btn-sm.mt8', { onclick: () => openEventForm() }, 'افزودن اولین مناسبت') }));
    return wrap;
  }

  wrap.appendChild(sectionTitle('همهٔ مناسبت‌ها', 'calendar'));
  const grid = h('div.grid.g3');
  for (const e of enriched) grid.appendChild(eventCard(e));
  wrap.appendChild(grid);
  return wrap;
}

function upcomingCard(list) {
  const c = card({ title: 'نزدیک‌ترین مناسبت‌ها', iconName: 'gift' });
  const next = list.filter((e) => e.days != null && e.days <= 90).slice(0, 6);
  if (!next.length) { c.appendChild(empty({ emoji: '📅', title: 'مناسبت نزدیکی نیست', text: 'مناسبت‌های بیشتر از ۹۰ روز دیگر نمایش داده نمی‌شوند.' })); return c; }
  for (const e of next) {
    c.appendChild(h('div.row.between', { style: { padding: '9px 0', borderBottom: '1px dashed var(--line)' } }, [
      h('div.row.gap8', [
        h('div.avatar.sm', { style: { fontSize: '16px', background: 'var(--gold-soft)' } }, e.emoji || '🎗️'),
        h('div', [h('b', { style: { fontSize: '12.5px' } }, e.title), h('div.tiny.faint', `${faNum(e.day)} ${monthName(e.month)}`)]),
      ]),
      h('span.pill' + (e.days === 0 ? '.danger' : e.days <= 3 ? '.warn' : '.brand'), e.days === 0 ? 'امروز 🎈' : `${faNum(e.days)} روز`),
    ]));
  }
  return c;
}

function calendarCard(s) {
  const now = new Date();
  const { jm, jd } = toJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const c = card({ title: `تقویم ${JALALI_MONTHS[jm - 1]}`, iconName: 'calendar' });
  const cal = h('div.mini-cal');
  for (const d of ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج']) cal.appendChild(h('div.d.head', d));
  const monthEvents = s.events.filter((e) => e.month === jm);
  const daysInMonth = jm <= 6 ? 31 : 30;
  for (let d = 1; d <= daysInMonth; d++) {
    const ev = monthEvents.find((e) => e.day === d);
    const cell = h('div.d' + (ev ? '.ev' : '') + (d === jd ? '.today' : ''), { title: ev ? ev.title : '' }, faNum(d));
    cal.appendChild(cell);
  }
  c.appendChild(cal);
  c.appendChild(h('div.row.gap8.mt12', [
    h('span.pill.brand.sm', 'امروز'),
    h('span.pill.gold.sm', `${faNum(monthEvents.length)} مناسبت این ماه`),
  ]));
  return c;
}

function eventCard(e) {
  const c = h('div.card.hover');
  c.appendChild(h('div.row.between', { style: { alignItems: 'flex-start' } }, [
    h('div.row.gap8', [
      h('div.avatar.lg', { style: { fontSize: '22px', background: 'var(--gold-soft)' } }, e.emoji || '🎗️'),
      h('div', [h('b', { style: { fontSize: '13.5px' } }, e.title), h('div.tiny.faint', `${faNum(e.day)} ${monthName(e.month)}${e.year ? ' — ' + faNum(e.year) : ''}`)]),
    ]),
    e.days != null ? h('span.pill.sm' + (e.days === 0 ? '.danger' : '.warn'), e.days === 0 ? 'امروز' : `${faNum(e.days)} روز`) : null,
  ]));
  if (e.note) c.appendChild(h('p.small.muted.mt8.clamp2', e.note));
  const remind = (e.reminderDays || [3, 1, 0]).map((d) => d === 0 ? 'روز مناسبت' : `${faNum(d)} روز قبل`).join(' • ');
  c.appendChild(h('div.tiny.faint.mt8', [icon('bell', 11), ' ' + remind]));
  c.appendChild(h('div.row.gap8.mt12', [
    h('button.btn.btn-sm.btn-ghost.grow', { onclick: () => openEventForm(e) }, [icon('edit', 14), 'ویرایش']),
    h('button.btn.btn-sm.btn-ghost', { onclick: () => testReminder(e) }, [icon('send', 14), 'تست یادآور']),
    h('button.btn.btn-sm.btn-danger.btn-icon', { onclick: () => removeEvent(e) }, [icon('trash', 14)]),
  ]));
  return c;
}

export function openEventForm(existing) {
  const e = existing || {};
  const isNew = !existing;
  const titleI = textInput({ value: e.title || '', placeholder: 'مثلاً تولد مادربزرگ' });
  const typeSel = select({ value: e.type || 'birthday', options: OCCASIONS.map((o) => ({ value: o.id, label: `${o.emoji} ${o.label}` })) });
  const monthSel = select({ value: e.month || 1, options: JALALI_MONTHS.map((m, i) => ({ value: i + 1, label: m })) });
  const dayI = h('input.input', { type: 'number', min: 1, max: 31, value: e.day || 1 });
  const yearI = h('input.input', { type: 'number', min: 1200, max: 1500, value: e.year || '' , placeholder: 'اختیاری — سال تولد (شمسی)' });
  const emojiI = textInput({ value: e.emoji || '🎂', maxlength: 4 });
  const noteI = textarea({ value: e.note || '', rows: 2, placeholder: 'توضیح یا برنامه (اختیاری)' });
  const memberSel = select({ value: e.memberId || '', options: [{ value: '', label: 'بدون اتصال به عضو' }, ...getState().members.map((m) => ({ value: m.id, label: m.name }))] });
  const reminders = h('div.row.gap8');
  const chosen = new Set(e.reminderDays || [3, 1, 0]);
  for (const d of [7, 3, 1, 0]) {
    const cb = h('label.checkbox-line', [h('input', { type: 'checkbox', checked: chosen.has(d) }), d === 0 ? 'روز مناسبت' : `${faNum(d)} روز قبل`]);
    cb.querySelector('input').addEventListener('change', (ev) => { ev.target.checked ? chosen.add(d) : chosen.delete(d); });
    reminders.appendChild(cb);
  }

  const body = h('div.form-grid');
  body.append(
    field({ label: 'عنوان مناسبت', input: titleI, full: true }),
    field({ label: 'نوع', input: typeSel }),
    field({ label: 'آیکن (ایموجی)', input: emojiI }),
    field({ label: 'ماه (شمسی)', input: monthSel }),
    field({ label: 'روز', input: dayI }),
    field({ label: 'سال', input: yearI, full: true, hint: 'برای محاسبهٔ سن؛ اختیاری.' }),
    field({ label: 'عضو مرتبط', input: memberSel, full: true }),
    field({ label: 'یادآوری‌ها', input: reminders, full: true }),
    field({ label: 'یادداشت', input: noteI, full: true }),
  );

  const mo = modal({
    title: isNew ? 'مناسبت جدید' : 'ویرایش مناسبت',
    wide: true,
    body,
    footer: [
      h('button.btn.btn-ghost', { onclick: () => mo.close() }, 'انصراف'),
      h('button.btn.btn-primary', {
        onclick: () => {
          const title = titleI.value.trim();
          if (title.length < 2) return toast('عنوان را وارد کنید.', { type: 'error' });
          const data = {
            title, type: typeSel.value, month: Number(monthSel.value), day: Number(dayI.value),
            year: yearI.value ? Number(yearI.value) : null, emoji: emojiI.value || '🎗️', note: noteI.value.trim(),
            memberId: memberSel.value, reminderDays: [...chosen].sort((a, b) => b - a),
          };
          mutate((s) => {
            if (isNew) {
              s.events.push({ ...data, id: uid('ev'), createdAt: Date.now(), updatedAt: Date.now(), createdBy: ctx.user?.name || 'panel' });
              addLog('info', 'events', `مناسبت جدید: ${title}`);
            } else {
              Object.assign(e, data, { updatedAt: Date.now() });
              addLog('info', 'events', `مناسبت ویرایش شد: ${title}`);
            }
          }, 'events');
          toastSuccess('مناسبت ذخیره شد.');
          mo.close(); ctx.refresh && ctx.refresh();
        },
      }, [icon('check', 15), 'ذخیره']),
    ],
  });
}

async function removeEvent(e) {
  const ok = await confirmDialog({ title: 'حذف مناسبت', message: `«${e.title}» حذف شود؟`, danger: true });
  if (!ok) return;
  mutate((s) => { s.events = s.events.filter((x) => x.id !== e.id); }, 'events');
  toastSuccess('مناسبت حذف شد.');
  ctx.refresh && ctx.refresh();
}

async function testReminder(e) {
  const { sendDirect } = await import('../../core/runtime.js');
  const owner = getState().secrets.ownerId;
  if (!owner) return toast('آیدی مالک تنظیم نشده است.', { type: 'warn' });
  try {
    await sendDirect(owner, `🔔 <b>تست یادآور</b>\n${e.emoji || '🎗️'} ${e.title}\n${faNum(e.day)} ${monthName(e.month)}\n\nاین یک پیام آزمایشی است.`);
    toastSuccess('یادآور آزمایشی برای شما ارسال شد.');
  } catch (err) { toast(err.message, { type: 'error', title: 'ارسال ناموفق' }); }
}
