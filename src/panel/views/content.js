/* ============================================================================
 * Content views: gallery, guestbook, suggestions, notifications
 * ========================================================================== */
import { h, faNum, timeAgo, truncate, uid, jalaliMonthDay, monthName, nextOccurrenceDays } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState, mutate, addLog } from '../../core/store.js';
import { ctx } from '../context.js';
import {
  pageHead, card, empty, modal, field, textInput, textarea, select, toast, toastSuccess, confirmDialog,
  sectionTitle, tabs, avatar, statusPill, switchControl,
} from '../ui.js';

/* ------------------------------- Gallery --------------------------------- */
export function galleryView() {
  const s = getState();
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('گالری خاطره‌ها', 'عکس‌ها و خاطره‌های خانوادگی. عکس‌ها از طریق لینک یا آپلود در مرورگر ذخیره می‌شوند.', [
    h('button.btn.btn-primary', { onclick: () => openGalleryForm() }, [icon('plus', 16), 'خاطرهٔ جدید']),
  ]));

  if (!s.gallery.length) {
    wrap.appendChild(empty({ emoji: '🖼', title: 'گالری خالی است', text: 'اولین خاطره را با یک عکس و توضیح ثبت کنید.', action: h('button.btn.btn-primary.btn-sm.mt8', { onclick: () => openGalleryForm() }, 'افزودن خاطره') }));
    return wrap;
  }

  const grid = h('div.grid.g3');
  for (const g of s.gallery.slice().reverse()) grid.appendChild(galleryCard(g));
  wrap.appendChild(grid);
  return wrap;
}

function galleryCard(g) {
  const c = h('div.card.flush.hover');
  const media = h('div', { style: { height: '160px', overflow: 'hidden', background: 'var(--surface-3)', position: 'relative' } });
  if (g.url && /\.(jpe?g|png|webp|gif)$/i.test(g.url)) {
    media.appendChild(h('img', { src: g.url, alt: g.title, style: { width: '100%', height: '100%', objectFit: 'cover' }, onerror: (e) => { e.target.style.display = 'none'; } }));
  } else if (g.dataUrl) {
    media.appendChild(h('img', { src: g.dataUrl, alt: g.title, style: { width: '100%', height: '100%', objectFit: 'cover' } }));
  } else {
    media.appendChild(h('div', { style: { display: 'grid', placeItems: 'center', height: '100%', fontSize: '40px' } }, '🖼'));
  }
  if (g.published === false) media.appendChild(h('span.pill.warn', { style: { position: 'absolute', top: '8px', insetInlineStart: '8px' } }, 'منتشر نشده'));
  c.appendChild(media);
  const body = h('div', { style: { padding: '13px' } });
  body.appendChild(h('b', { style: { fontSize: '13.5px' } }, g.title));
  if (g.note) body.appendChild(h('div.small.muted.clamp2.mt8', g.note));
  body.appendChild(h('div.row.between.mt12', [
    h('span.tiny.faint', `${g.author || 'خانواده'} • ${timeAgo(g.createdAt)}`),
    h('div.row.gap4', [
      h('button.btn.btn-xs.btn-ghost.btn-icon', { title: 'ویرایش', onclick: () => openGalleryForm(g) }, [icon('edit', 13)]),
      h('button.btn.btn-xs.btn-ghost.btn-icon', { title: g.published === false ? 'انتشار' : 'پنهان', onclick: () => { mutate((st) => { const x = st.gallery.find((y) => y.id === g.id); if (x) x.published = x.published === false; }, 'gallery'); ctx.refresh && ctx.refresh(); } }, [icon(g.published === false ? 'eye' : 'eyeOff', 13)]),
      h('button.btn.btn-xs.btn-danger.btn-icon', { title: 'حذف', onclick: async () => { const ok = await confirmDialog({ title: 'حذف خاطره', message: `«${g.title}» حذف شود؟`, danger: true }); if (!ok) return; mutate((st) => { st.gallery = st.gallery.filter((y) => y.id !== g.id); }, 'gallery'); toastSuccess('حذف شد.'); ctx.refresh && ctx.refresh(); } }, [icon('trash', 13)]),
    ]),
  ]));
  c.appendChild(body);
  return c;
}

function openGalleryForm(existing) {
  const g = existing || {};
  const isNew = !existing;
  const titleI = textInput({ value: g.title || '', placeholder: 'مثلاً عروسی دخترخاله — تابستان ۱۴۰۳' });
  const urlI = textInput({ value: g.url || '', placeholder: 'https://…', ltr: true });
  const noteI = textarea({ value: g.note || '', rows: 3, placeholder: 'قصهٔ این عکس…' });
  const authorI = textInput({ value: g.author || '', placeholder: 'مثلاً دایی محمد' });
  const fileI = h('input', { type: 'file', accept: 'image/*', style: { fontSize: '12px' } });
  const preview = h('div', { style: { minHeight: '80px', borderRadius: '12px', background: 'var(--surface-3)', display: 'grid', placeItems: 'center', overflow: 'hidden' } });
  let dataUrl = g.dataUrl || '';
  const refreshPreview = () => {
    preview.innerHTML = '';
    const src = dataUrl || urlI.value;
    if (src) preview.appendChild(h('img', { src, style: { maxWidth: '100%', maxHeight: '160px', objectFit: 'contain' } }));
    else preview.appendChild(h('span.small.faint', 'پیش‌نمایش عکس'));
  };
  fileI.addEventListener('change', () => {
    const file = fileI.files[0];
    if (!file) return;
    if (file.size > 1_200_000) return toast('برای ذخیرهٔ محلی، حجم عکس باید کمتر از ۱.۲ مگابایت باشد.', { type: 'warn' });
    const reader = new FileReader();
    reader.onload = () => { dataUrl = reader.result; refreshPreview(); };
    reader.readAsDataURL(file);
  });
  urlI.addEventListener('input', refreshPreview);
  setTimeout(refreshPreview, 0);

  const body = h('div.form-grid');
  body.append(
    field({ label: 'عنوان', input: titleI, full: true }),
    field({ label: 'لینک عکس', input: urlI, full: true, hint: 'می‌توانید لینک اینترنتی بگذارید یا فایل را آپلود کنید.' }),
    field({ label: 'آپلود عکس', input: fileI, full: true }),
    field({ label: 'پیش‌نمایش', input: preview, full: true }),
    field({ label: 'توضیح / خاطره', input: noteI, full: true }),
    field({ label: 'توسط چه کسی ثبت شد', input: authorI, full: true }),
  );
  const mo = modal({
    title: isNew ? 'خاطرهٔ جدید' : 'ویرایش خاطره', wide: true, body,
    footer: [
      h('button.btn.btn-ghost', { onclick: () => mo.close() }, 'انصراف'),
      h('button.btn.btn-primary', {
        onclick: () => {
          const title = titleI.value.trim();
          if (!title) return toast('عنوان را وارد کنید.', { type: 'error' });
          mutate((s) => {
            if (isNew) s.gallery.push({ id: uid('gal'), title, url: urlI.value.trim(), dataUrl, note: noteI.value.trim(), author: authorI.value.trim() || ctx.user?.name, createdAt: Date.now(), published: true });
            else Object.assign(g, { title, url: urlI.value.trim(), dataUrl, note: noteI.value.trim(), author: authorI.value.trim(), updatedAt: Date.now() });
          }, 'gallery');
          toastSuccess('ذخیره شد.');
          mo.close(); ctx.refresh && ctx.refresh();
        },
      }, 'ذخیره'),
    ],
  });
}

/* ------------------------------ Guestbook -------------------------------- */
export function guestbookView() {
  const s = getState();
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('دفترچه پیام خانواده', 'پیام‌های گرمی که اعضا برای هم نوشته‌اند.', [
    h('button.btn.btn-primary', { onclick: () => addNote() }, [icon('plus', 16), 'پیام مدیر']),
  ]));
  if (!s.guestbook.length) {
    wrap.appendChild(empty({ emoji: '💬', title: 'دفترچه خالی است', text: 'اعضا می‌توانند از منوی ربات «دفترچه پیام» پیام بگذارند.' }));
    return wrap;
  }
  const grid = h('div.grid.g3');
  for (const g of s.guestbook.slice().reverse()) {
    const c = h('div.card.hover');
    c.appendChild(h('div.row', { style: { gap: '9px' } }, [avatar(g.name, 'sm'), h('div', [h('b', { style: { fontSize: '12.5px' } }, g.name), h('div.tiny.faint', timeAgo(g.at))])]));
    c.appendChild(h('p.small', { style: { margin: '10px 0 0', lineHeight: 1.9 } }, g.text));
    c.appendChild(h('div.row.between.mt8', [
      h('span.pill.sm', 'دفترچه'),
      h('button.btn.btn-xs.btn-danger.btn-icon', { onclick: async () => { if (await confirmDialog({ title: 'حذف پیام', message: 'این پیام حذف شود؟', danger: true })) { mutate((st) => { st.guestbook = st.guestbook.filter((y) => y.id !== g.id); }, 'guestbook'); ctx.refresh && ctx.refresh(); } } }, [icon('trash', 12)]),
    ]));
    grid.appendChild(c);
  }
  wrap.appendChild(grid);
  return wrap;
}

function addNote() {
  const nameI = textInput({ value: ctx.user?.name || 'مدیر' });
  const textI = textarea({ rows: 3, placeholder: 'پیام گرم…' });
  const mo = modal({
    title: 'افزودن پیام به دفترچه',
    body: h('div', [field({ label: 'از طرف', input: nameI }), field({ label: 'متن', input: textI })]),
    footer: [
      h('button.btn.btn-ghost', { onclick: () => mo.close() }, 'انصراف'),
      h('button.btn.btn-primary', { onclick: () => { if (!textI.value.trim()) return; mutate((s) => { s.guestbook.push({ id: uid('gb'), name: nameI.value || 'مدیر', text: textI.value.trim(), at: Date.now(), byAdmin: true }); }, 'guestbook'); toastSuccess('پیام ثبت شد.'); mo.close(); ctx.refresh && ctx.refresh(); } }, 'ثبت'),
    ],
  });
}

/* ----------------------------- Suggestions ------------------------------- */
export function suggestionsView() {
  const s = getState();
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('پیشنهادها و ایده‌ها', 'ایده‌هایی که اعضای خانواده از داخل ربات فرستاده‌اند.', [
    h('span.pill.info', `${faNum(s.suggestions.filter((x) => x.status === 'new').length)} جدید`),
  ]));
  if (!s.suggestions.length) {
    wrap.appendChild(empty({ emoji: '💡', title: 'پیشنهادی ثبت نشده', text: 'اعضا از دکمهٔ «پیشنهاد و ایده» در منوی ربات می‌توانند ایده بفرستند.' }));
    return wrap;
  }
  const grid = h('div.grid.g2');
  for (const sg of s.suggestions.slice().reverse()) {
    const c = h('div.card');
    c.append(
      h('div.row.between', [h('div.row.gap8', [avatar(sg.by, 'sm'), h('div', [h('b', { style: { fontSize: '12.5px' } }, sg.by), h('div.tiny.faint', timeAgo(sg.at))])]), statusPill(sg.status === 'done' ? 'approved' : sg.status === 'new' ? 'new' : 'pending')]),
      h('p.small', { style: { margin: '10px 0', lineHeight: 1.9 } }, sg.text),
      h('div.row.gap8', [
        h('button.btn.btn-xs.btn-ghost', { onclick: () => { mutate((st) => { const x = st.suggestions.find((y) => y.id === sg.id); if (x) x.status = 'review'; }, 'suggestions'); ctx.refresh && ctx.refresh(); } }, 'در بررسی'),
        h('button.btn.btn-xs.btn-soft', { onclick: () => { mutate((st) => { const x = st.suggestions.find((y) => y.id === sg.id); if (x) x.status = 'done'; }, 'suggestions'); toastSuccess('علامت‌گذاری شد.'); ctx.refresh && ctx.refresh(); } }, 'انجام شد'),
        h('button.btn.btn-xs.btn-danger', { onclick: () => { mutate((st) => { st.suggestions = st.suggestions.filter((y) => y.id !== sg.id); }, 'suggestions'); ctx.refresh && ctx.refresh(); } }, 'حذف'),
      ])
    );
    grid.appendChild(c);
  }
  wrap.appendChild(grid);
  return wrap;
}

/* --------------------------- Notifications ------------------------------- */
export function notificationsView() {
  const s = getState();
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('یادآورها و اطلاع‌رسانی', 'ربات چه چیزهایی و چه زمانی به اعضا اطلاع بدهد.', []));

  const cfg = card({ title: 'اطلاع‌رسانی خودکار', iconName: 'bell' });
  cfg.appendChild(switchControl({ checked: s.settings.dailyDigest, label: 'گزارش شبانه', desc: 'هر شب خلاصهٔ مناسبت‌ها و اعضای فعال برای همه ارسال می‌شود.', onchange: (v) => mutate((st) => { st.settings.dailyDigest = v; }, 'settings') }));
  cfg.appendChild(switchControl({ checked: s.settings.notifyAdminNew !== false, label: 'اطلاع مدیران از درخواست جدید', desc: 'با هر درخواست عضویت، به همهٔ ادمین‌ها دکمه‌های تأیید/رد ارسال می‌شود.', onchange: (v) => mutate((st) => { st.settings.notifyAdminNew = v; }, 'settings') }));
  cfg.appendChild(switchControl({ checked: s.settings.publicRefresh, label: 'یادآوری مناسبت‌ها', desc: 'سه روز قبل، یک روز قبل و روز مناسبت.', onchange: (v) => mutate((st) => { st.settings.publicRefresh = v; }, 'settings') }));

  const quiet = card({ title: 'ساعات سکوت', iconName: 'moon' });
  const fromI = h('input.input', { type: 'number', min: 0, max: 23, value: s.settings.quietHours.from });
  const toI = h('input.input', { type: 'number', min: 0, max: 23, value: s.settings.quietHours.to });
  quiet.appendChild(h('div.two-col-form', [field({ label: 'از ساعت', input: fromI }), field({ label: 'تا ساعت', input: toI })]));
  quiet.appendChild(h('div.hint', 'پیام‌های خودکار در این بازه ارسال نمی‌شوند.'));
  quiet.appendChild(h('button.btn.btn-soft.mt8', { onclick: () => { mutate((st) => { st.settings.quietHours = { from: Number(fromI.value), to: Number(toI.value) }; }, 'settings'); toastSuccess('ذخیره شد.'); } }, [icon('check', 15), 'ذخیره']));

  const testing = card({ title: 'ارسال آزمایشی', iconName: 'send' });
  testing.appendChild(h('p.small.muted', 'یک یادآور نمونه به خودتان بفرستید تا مطمئن شوید همه‌چیز درست است.'));
  testing.appendChild(h('button.btn.btn-primary', { onclick: async () => {
    const { sendDirect } = await import('../../core/runtime.js');
    const owner = getState().secrets.ownerId;
    try { await sendDirect(owner, '🔔 <b>یادآوری آزمایشی</b>\nاین پیام از پنل مدیریت ارسال شد.\n🌿 خانوادهٔ مرادپور'); toastSuccess('ارسال شد.'); }
    catch (e) { toast(e.message, { type: 'error' }); }
  } }, [icon('bell', 15), 'ارسال یادآور آزمایشی']));

  wrap.appendChild(h('div.grid.g3', [cfg, quiet, testing]));
  return wrap;
}
