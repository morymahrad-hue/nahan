/* ============================================================================
 * Configuration views: settings, texts, menu, admins, permissions
 * ========================================================================== */
import { h, faNum, timeAgo, jalaliDateString, uid } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState, mutate, addLog, resetState } from '../../core/store.js';
import { ctx, navigate, isOwner } from '../context.js';
import {
  pageHead, card, empty, field, textInput, textarea, select, toast, toastSuccess, confirmDialog,
  sectionTitle, avatar, tabs, switchControl, modal, iconButton, statusPill, promptDialog, kvList,
} from '../ui.js';
import { CAPABILITIES, ROLE_LABELS, APP } from '../../config.js';
import { isPositiveId, normalizeId } from '../../core/rbac.js';
import { enNum } from '../../core/util.js';

/* ------------------------------- Settings -------------------------------- */
export function settingsView() {
  const s = getState();
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('تنظیمات ربات', 'قواعد کلی خانواده، امنیت و ظاهر ربات را از اینجا کنترل کنید.', [
    h('button.btn.btn-ghost', { onclick: () => navigate('texts') }, [icon('edit', 15), 'متن‌ها']),
    h('button.btn.btn-ghost', { onclick: () => navigate('menu') }, [icon('layers', 15), 'منوی ربات']),
  ]));

  const st = getState().settings;

  const general = card({ title: 'عمومی', iconName: 'settings' });
  const nameI = textInput({ value: st.botName });
  const ownerI = textInput({ value: s.secrets.ownerId || '', ltr: true });
  general.appendChild(h('div.two-col-form', [
    field({ label: 'نام نمایشی ربات', input: nameI }),
    field({ label: 'آیدی عددی مالک', input: ownerI, hint: 'کاربر با این آیدی همیشه دسترسی کامل دارد.' }),
  ]));
  general.appendChild(h('div.row.gap8', [
    h('button.btn.btn-primary.btn-sm', { onclick: () => {
      const oid = enNum(ownerI.value.trim());
      if (oid && !isPositiveId(oid)) return toast('آیدی عددی معتبر نیست.', { type: 'error' });
      mutate((ss) => { ss.settings.botName = nameI.value.trim() || ss.settings.botName; if (oid) { ss.secrets.ownerId = oid; ss.settings.ownerId = oid; } }, 'settings');
      toastSuccess('ذخیره شد.');
      ctx.refresh && ctx.refresh();
    } }, [icon('check', 15), 'ذخیره']),
    h('span.tiny.faint', `نسخهٔ ${faNum(APP.version)} — ساخت ${APP.build}`),
  ]));

  const security = card({ title: 'امنیت و دسترسی', iconName: 'shield' });
  security.appendChild(switchControl({ checked: st.requireApproval, label: 'الزام تأیید هویت توسط ادمین', desc: 'اگر خاموش شود، هر کسی که /start بزند بلافاصله عضو می‌شود. توصیه: روشن.', onchange: (v) => mutate((ss) => { ss.settings.requireApproval = v; }, 'settings') }));
  security.appendChild(switchControl({ checked: st.lock.enabled, label: 'قفل سراسری ربات', desc: 'همهٔ اعضا (به‌جز مدیران) موقتاً از ربات بیرون می‌مانند.', onchange: (v) => { mutate((ss) => { ss.settings.lock.enabled = v; }, 'settings'); ctx.refresh && ctx.refresh(); } }));
  security.appendChild(switchControl({ checked: st.requireRelation, label: 'الزام ثبت نسبت خانوادگی', desc: 'در ثبت‌نام، نسبت با خانواده پرسیده شود.', onchange: (v) => mutate((ss) => { ss.settings.requireRelation = v; }, 'settings') }));
  security.appendChild(switchControl({ checked: st.branding?.emoji !== '❌', label: 'دریافت پیشنهاد و ایده از اعضا', desc: 'دکمهٔ «پیشنهاد و ایده» در منوی ربات نمایش داده شود.', onchange: (v) => mutate((ss) => { ss.settings.branding = { ...ss.settings.branding, suggest: v }; }, 'settings') }));

  const lockCard = card({ title: 'متن قفل سراسری', iconName: 'lock' });
  const lockT = textarea({ rows: 3, value: st.lock.text });
  lockCard.appendChild(field({ label: 'پیامی که اعضا در حالت قفل می‌بینند', input: lockT }));
  lockCard.appendChild(h('button.btn.btn-soft.btn-sm', { onclick: () => { mutate((ss) => { ss.settings.lock.text = lockT.value; }, 'settings'); toastSuccess('ذخیره شد.'); } }, [icon('check', 14), 'ذخیره']));

  const appearance = card({ title: 'ظاهر و نشان', iconName: 'palette' });
  const emojiI = textInput({ value: st.branding?.emoji || '🌿', maxlength: 4 });
  appearance.appendChild(h('div.two-col-form', [
    field({ label: 'ایموجی ربات', input: emojiI }),
    field({ label: 'رنگ برند', input: colorSwatches(st.branding?.accent) }),
  ]));
  appearance.appendChild(h('button.btn.btn-soft.btn-sm.mt8', { onclick: () => { mutate((ss) => { ss.settings.branding = { ...ss.settings.branding, emoji: emojiI.value || '🌿' }; }, 'settings'); toastSuccess('ذخیره شد.'); ctx.refresh && ctx.refresh(); } }, [icon('check', 14), 'ذخیره ظاهر']));

  wrap.appendChild(h('div.grid.g2', [general, security]));
  wrap.appendChild(h('div.grid.g2', [lockCard, appearance]));
  wrap.appendChild(dangerZone());
  return wrap;
}

function colorSwatches(current) {
  const colors = ['#15803d', '#0e7490', '#b7791f', '#7c3aed', '#be123c', '#1d4ed8'];
  const row = h('div.row.gap8');
  for (const c of colors) {
    const b = h('button.swatch' + (c === current ? '.on' : ''), { style: { background: c }, title: c, onclick: () => { document.documentElement.style.setProperty('--brand', c); mutate((s) => { s.settings.branding = { ...s.settings.branding, accent: c }; }, 'settings'); } });
    row.appendChild(b);
  }
  return row;
}

function dangerZone() {
  const c = card({ title: 'ناحیهٔ خطر', iconName: 'alert', cls: 'tight' });
  c.style.borderColor = 'color-mix(in srgb, var(--danger) 30%, transparent)';
  c.appendChild(h('div.row.between.wrap', [
    h('div', [h('b.small', 'پاک‌سازی کامل داده‌ها'), h('div.tiny.faint', 'همهٔ اعضا، رویدادها و تنظیمات حذف می‌شوند. کلیدها حفظ می‌شوند.')]),
    h('div.row.gap8', [
      h('button.btn.btn-sm.btn-ghost', { onclick: async () => { if (await confirmDialog({ title: 'بازنشانی داده‌ها', message: 'همهٔ داده‌ها پاک شود؟ (کلیدهای اتصال می‌مانند)', danger: true, confirmText: 'پاک کن' })) { resetState(true); toastSuccess('داده‌ها پاک شدند.'); ctx.refresh && ctx.refresh(); } } }, 'پاک‌سازی جزئی'),
      h('button.btn.btn-sm.btn-danger', { onclick: async () => { if (await confirmDialog({ title: 'بازنشانی کامل', message: 'همه چیز شامل کلیدها پاک شود؟ باید از نو وارد شوید.', danger: true, confirmText: 'همه را پاک کن' })) { resetState(false); location.reload(); } } }, 'بازنشانی کامل'),
    ]),
  ]));
  return c;
}

/* --------------------------------- Texts --------------------------------- */
const TEXT_KEYS = [
  ['welcomeText', 'پیام خوش‌آمد', 'اولین پیامی که کاربر تازه می‌بیند. متغیر: {name}'],
  ['pendingText', 'پیام پس از ثبت درخواست', 'به کاربر گفته می‌شود منتظر تأیید باشد.'],
  ['approvedText', 'پیام تأیید عضویت', 'وقتی ادمین هویت را تأیید می‌کند. متغیر: {name}'],
  ['rejectedText', 'پیام رد درخواست', 'وقتی درخواست رد می‌شود. متغیر: {name}'],
  ['blockedText', 'پیام مسدودشدن', 'به کاربر مسدودشده نمایش داده می‌شود.'],
  ['authFooter', 'پانوشت احراز هویت', 'زیر پیام خوش‌آمد اضافه می‌شود.'],
];

export function textsView() {
  const s = getState();
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('متن‌ها و پیام‌ها', 'لحن ربات با خانوادهٔ شما. هر متن را می‌توانید کامل شخصی‌سازی کنید.', []));
  const grid = h('div.grid.g2');
  for (const [key, label, hint] of TEXT_KEYS) {
    const ta = textarea({ rows: 4, value: s.settings[key] || '' });
    const c = card({ title: label, iconName: 'message' });
    c.appendChild(field({ label: '', input: ta, hint }));
    c.appendChild(h('div.row.gap8', [
      h('button.btn.btn-soft.btn-sm', { onclick: () => { mutate((st) => { st.settings[key] = ta.value; }, 'settings'); toastSuccess('ذخیره شد.'); } }, [icon('check', 14), 'ذخیره']),
      h('button.btn.btn-ghost.btn-sm', { onclick: () => { mutate((st) => { st.settings[key] = defaultText(key); }, 'settings'); ctx.refresh && ctx.refresh(); } }, 'بازگردانی پیش‌فرض'),
    ]));
    grid.appendChild(c);
  }
  wrap.appendChild(grid);
  return wrap;
}

function defaultText(key) {
  const d = {
    welcomeText: 'سلام {name} عزیز! 🌿\nبه جمع خانوادهٔ مرادپور خوش آمدی.',
    pendingText: 'درخواستت ثبت شد ✅\nبه‌زودی یکی از ادمین‌ها هویتت را تأیید می‌کند.',
    approvedText: 'تبریک {name} جان! 🎉 عضویتت تأیید شد.',
    rejectedText: 'سلام {name} عزیز، متأسفانه درخواست شما تأیید نشد.',
    blockedText: 'دسترسی شما به ربات محدود شده است.',
    authFooter: 'ورود به ربات فقط با تأیید ادمین خانواده امکان‌پذیر است.',
  };
  return d[key] || '';
}

/* --------------------------------- Menu ---------------------------------- */
export function menuView() {
  const s = getState();
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('منوی ربات', 'ترتیب و نمایش دکمه‌های منوی اصلی ربات را تعیین کنید.', []));
  const labels = { events: '🎉 مناسبت‌ها', family: '👪 اعضای خانواده', games: '🎮 بازی‌ها', gallery: '🖼 گالری', help: '🆘 راهنما', settings: '⚙️ تنظیمات' };
  const cardV = card({ title: 'دکمه‌های منو', iconName: 'layers' });
  for (const item of s.settings.menuLayout || []) {
    cardV.appendChild(switchControl({ checked: item.enabled !== false, label: labels[item.key] || item.key, desc: 'نمایش این دکمه در منوی اصلی ربات.', onchange: (v) => mutate((st) => { const x = st.settings.menuLayout.find((y) => y.key === item.key); if (x) x.enabled = v; }, 'settings') }));
  }
  wrap.appendChild(h('div.grid.g2', [cardV, menuPreview(s)]));
  return wrap;
}

function menuPreview(s) {
  const c = card({ title: 'پیش‌نمایش منو', iconName: 'smartphone' });
  const labels = { events: '🎉 مناسبت‌ها', family: '👪 اعضای خانواده', games: '🎮 بازی‌ها', gallery: '🖼 گالری', help: '🆘 راهنما', settings: '⚙️ تنظیمات' };
  const box = h('div.chat', { style: { borderRadius: '13px', border: '1px solid var(--line)' } });
  box.appendChild(h('div.bubble.them', `🌿 ${s.settings.botName}\nصبح‌تان بخیر، سارا عزیز 🌱\nاز منوی زیر یکی را انتخاب کنید:`));
  const kb = h('div', { style: { display: 'grid', gap: '5px', marginTop: '6px' } });
  const enabled = (s.settings.menuLayout || []).filter((x) => x.enabled !== false);
  for (let i = 0; i < enabled.length; i += 2) {
    const row = h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px' } });
    for (const it of enabled.slice(i, i + 2)) {
      row.appendChild(h('div', { style: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '8px', padding: '5px 8px', textAlign: 'center', fontSize: '11px', fontWeight: 600 } }, labels[it.key] || it.key));
    }
    kb.appendChild(row);
  }
  box.appendChild(kb);
  c.appendChild(box);
  return c;
}

/* -------------------------------- Admins --------------------------------- */
export function adminsView() {
  const s = getState();
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('مدیران خانواده', 'این افراد می‌توانند درخواست‌ها را تأیید کنند و به پنل دسترسی داشته باشند.', [
    h('button.btn.btn-primary', { onclick: () => openAdminForm() }, [icon('plus', 16), 'افزودن مدیر']),
  ]));

  wrap.appendChild(h('div.banner.info', [icon('info', 15), h('span', 'مالک همیشه دسترسی کامل دارد. ادمین‌ها می‌توانند اعضا را تأیید یا رد کنند و در پنل وارد شوند (با همان توکن و آیدی مالک).')]));

  if (!s.admins.length) {
    wrap.appendChild(empty({ emoji: '🛡', title: 'مدیری ثبت نشده', text: 'یک یا دو نفر از معتمدهای خانواده را مدیر کنید تا تأیید هویت بر عهدهٔ آن‌ها باشد.' }));
    return wrap;
  }
  const grid = h('div.grid.g2');
  for (const a of s.admins) grid.appendChild(adminCard(a));
  wrap.appendChild(grid);
  return wrap;
}

function adminCard(a) {
  const member = getState().members.find((m) => normalizeId(m.id) === normalizeId(a.id));
  const c = h('div.card.hover');
  c.appendChild(h('div.row.between', { style: { alignItems: 'flex-start' } }, [
    h('div.row', { style: { gap: '11px' } }, [avatar(a.name, 'lg'), h('div', [
      h('b', { style: { fontSize: '14px' } }, a.name),
      h('div.small.muted', a.role === 'owner' ? 'مالک / بنیان‌گذار' : a.role === 'moderator' ? 'ناظر تأیید هویت' : 'مدیر'),
      h('div.tiny.faint.mt8', 'ID: ' + a.id),
    ])]),
    h('div.row.gap4', [
      h('span.pill' + (a.active === false ? '' : '.ok'), a.active === false ? 'غیرفعال' : 'فعال'),
      a.role === 'owner' ? h('span.pill.gold', 'مالک') : null,
    ]),
  ]));
  const caps = a.caps || [];
  c.appendChild(h('div.divider'));
  c.appendChild(h('div.tag-list', CAPABILITIES.map((cap) => h('span.pill.sm' + (caps.includes(cap.id) ? '.brand' : ''), (caps.includes(cap.id) ? '✓ ' : '') + cap.label.split(' ')[0]))));
  c.appendChild(h('div.row.gap8.mt12', [
    h('button.btn.btn-sm.btn-ghost.grow', { onclick: () => openAdminForm(a) }, [icon('edit', 14), 'ویرایش']),
    a.role !== 'owner' ? h('button.btn.btn-sm.btn-danger.btn-icon', { onclick: async () => { if (await confirmDialog({ title: 'حذف مدیر', message: `${a.name} از مدیران حذف شود؟`, danger: true })) { mutate((s) => { s.admins = s.admins.filter((x) => x.id !== a.id); }, 'admins'); ctx.refresh && ctx.refresh(); } } }, [icon('trash', 14)]) : null,
  ]));
  return c;
}

function openAdminForm(existing) {
  const a = existing || {};
  const isNew = !existing;
  const nameI = textInput({ value: a.name || '', placeholder: 'نام مدیر' });
  const idI = textInput({ value: a.id || '', ltr: true, placeholder: 'آیدی عددی بله' });
  const roleSel = select({ value: a.role || 'admin', options: [{ value: 'admin', label: 'مدیر' }, { value: 'moderator', label: 'ناظر (تأیید هویت)' }] });
  const caps = new Set(a.caps || ['members', 'messages']);
  const capChecks = h('div.perm-grid');
  for (const cap of CAPABILITIES) {
    const cb = h('label.check' + (caps.has(cap.id) ? '.on' : ''), [h('input', { type: 'checkbox', checked: caps.has(cap.id) }), h('div', [h('b', cap.label)])]);
    cb.querySelector('input').addEventListener('change', (e) => { e.target.checked ? caps.add(cap.id) : caps.delete(cap.id); cb.classList.toggle('on', e.target.checked); });
    capChecks.appendChild(cb);
  }
  const body = h('div', [
    h('div.two-col-form', [field({ label: 'نام', input: nameI }), field({ label: 'آیدی عددی', input: idI, hint: 'با /id در ربات' })]),
    field({ label: 'نقش', input: roleSel }),
    field({ label: 'دسترسی‌ها', input: capChecks, hint: 'فقط درون پنل اعمال می‌شود؛ در ربات مدیر و ناظر یکسان عمل می‌کنند.' }),
  ]);
  const mo = modal({
    title: isNew ? 'افزودن مدیر' : 'ویرایش مدیر', wide: true, body,
    footer: [
      h('button.btn.btn-ghost', { onclick: () => mo.close() }, 'انصراف'),
      h('button.btn.btn-primary', { onclick: () => {
        const name = nameI.value.trim();
        const id = enNum(idI.value.trim());
        if (name.length < 2) return toast('نام را وارد کنید.', { type: 'error' });
        if (!isPositiveId(id)) return toast('آیدی عددی معتبر نیست.', { type: 'error' });
        mutate((s) => {
          if (isNew) s.admins.push({ id, name, role: roleSel.value, caps: [...caps], active: true, createdAt: Date.now(), addedBy: ctx.user?.name || 'owner' });
          else Object.assign(a, { name, id, role: roleSel.value, caps: [...caps] });
        }, 'admins');
        addLog('info', 'admins', `مدیر ${isNew ? 'افزوده' : 'ویرایش'} شد: ${name}`);
        toastSuccess('ذخیره شد.');
        mo.close(); ctx.refresh && ctx.refresh();
      } }, 'ذخیره'),
    ],
  });
}

/* ------------------------------ Permissions ------------------------------ */
export function permissionsView() {
  const s = getState();
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('دسترسی‌ها و نقش‌ها', 'چه کسی چه کاری می‌تواند بکند. مالک همیشه کامل است.', []));

  const roles = ['owner', 'admin', 'moderator', 'member'];
  const caps = [
    ['members', 'تأیید و مدیریت اعضا'],
    ['messages', 'ارسال پیام و همگانی'],
    ['content', 'مناسبت و گالری'],
    ['settings', 'تغییر تنظیمات'],
    ['admins', 'مدیریت مدیران'],
    ['games', 'نظارت بر بازی'],
    ['panel', 'ورود به پنل (با کلید مالک)'],
  ];
  const matrix = { owner: caps.map((c) => c[0]), admin: ['members', 'messages', 'content', 'settings', 'games', 'panel'], moderator: ['members'], member: [] };

  const table = h('div.table-wrap');
  const t = h('table.tbl');
  t.appendChild(h('thead', h('tr', [h('th', 'قابلیت'), ...roles.map((r) => h('th', ROLE_LABELS[r]))])));
  const tb = h('tbody');
  for (const [id, label] of caps) {
    tb.appendChild(h('tr', [
      h('td', h('b', { style: { fontSize: '12.5px' } }, label)),
      ...roles.map((r) => h('td', matrix[r].includes(id) ? h('span.pill.ok', '✓') : h('span.tiny.faint', '—'))),
    ]));
  }
  t.appendChild(tb);
  table.appendChild(t);
  wrap.appendChild(table);

  wrap.appendChild(h('div.grid.g2', [
    card({ title: 'چطور دسترسی بدهیم؟', iconName: 'key', body: h('ol.small.muted', { style: { paddingInlineStart: '18px', display: 'grid', gap: '8px', lineHeight: 1.9 } }, [
      h('li', 'عضو را از صفحهٔ «اعضای خانواده» باز کنید.'),
      h('li', 'نقش او را به «مدیر» یا «ناظر» تغییر دهید.'),
      h('li', 'یا از صفحهٔ «مدیران» یک مدیر اضافه کنید.'),
      h('li', 'برای ورود به پنل، مدیر باید کلید مالک را داشته باشد.'),
    ]) }),
    card({ title: 'امنیت کلیدها', iconName: 'lock', body: h('div.small.muted', { style: { display: 'grid', gap: '8px', lineHeight: 1.9 } }, [
      h('div', '• توکن ربات فقط در مرورگر مالک ذخیره می‌شود.'),
      h('div', '• جلسهٔ ورود پس از ۱۲ ساعت منقضی می‌شود.'),
      h('div', '• هر بار ورود، توکن به‌صورت زنده با بله بررسی می‌شود.'),
      h('div.row.gap8.mt8', [h('button.btn.btn-sm.btn-danger', { onclick: () => { import('../../core/auth.js').then((m) => { m.clearSession(); location.reload(); }); } }, [icon('logout', 14), 'خروج از پنل'])]),
    ]) }),
  ]));
  return wrap;
}
