/* ============================================================================
 * Bot connection — token, owner id, live status, diagnostics, engine
 * ========================================================================== */
import { h, faNum, timeAgo, clock } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState, mutate, addLog } from '../../core/store.js';
import { ctx, navigate } from '../context.js';
import { normalizeToken, maskToken, tokenLooksValid, createBaleClient, gatherDiagnostics, platformBase } from '../../core/bale.js';
import { isRunning, start as startRuntime, stop as stopRuntime, ensureClient, sendDirect } from '../../core/runtime.js';
import { field, card, toast, toastSuccess, toastError, pageHead, empty, select } from '../ui.js';
import { isPositiveId } from '../../core/rbac.js';
import { PLATFORMS } from '../../config.js';
import { enNum } from '../../core/util.js';

export function botView() {
  const s = getState();
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('اتصال ربات', 'توکن ربات بله و آیدی مالک را ثبت کنید تا موتور ربات فعال شود.', [
    h('button.btn.btn-ghost', { onclick: () => navigate('install') }, [icon('cloud', 16), 'راهنمای دامنه']),
    h('button.btn.btn-ghost', { onclick: () => navigate('commands') }, [icon('terminal', 16), 'کدها']),
  ]));

  const running = isRunning();
  const online = s.runtime.online && running;
  wrap.appendChild(h('div.grid.g3', [statusCard(s, online), engineCard(s), identityCard(s)]));
  wrap.appendChild(credentialsCard(s));
  wrap.appendChild(h('div.grid.g2', [diagnosticsCard(s), liveSendCard()]));
  wrap.appendChild(engineLogCard(s));
  wrap.appendChild(botPreviewCard(s));
  return wrap;
}

function statusCard(s, online) {
  const tokenOk = Boolean(normalizeToken(s.secrets.botToken));
  const c = card({ title: 'وضعیت اتصال', iconName: 'wifi' });
  c.appendChild(h('div.row', { style: { gap: '12px', marginBottom: '10px' } }, [
    h('span', { style: { width: '12px', height: '12px', borderRadius: '99px', background: online ? 'var(--ok)' : tokenOk ? 'var(--warn)' : 'var(--text-3)', boxShadow: online ? '0 0 0 5px var(--ok-soft)' : 'none' } }),
    h('div.grow', [
      h('b', { style: { fontSize: '15px' } }, online ? 'در حال دریافت پیام' : tokenOk ? 'متوقف — آمادهٔ روشن‌شدن' : 'توکن ثبت نشده'),
      h('div.tiny.faint', online ? 'موتور هر لحظه پیام‌های جدید را می‌خواند' : tokenOk ? 'روشن کنید تا ربات پاسخ دهد' : 'برای شروع توکن را وارد کنید'),
    ]),
  ]));
  c.appendChild(h('dl.kv', [
    h('dt', 'آخرین بررسی'), h('dd', s.runtime.lastPollAt ? timeAgo(s.runtime.lastPollAt) : '—'),
    h('dt', 'پیام دریافتی'), h('dd', faNum(s.runtime.updates || 0)),
    h('dt', 'پیام ارسالی'), h('dd', faNum(s.runtime.sent || 0)),
    h('dt', 'خطاها'), h('dd', faNum(s.runtime.errors || 0)),
  ]));
  if (s.runtime.lastError) c.appendChild(h('div.banner.danger.mt8', [icon('alert', 14), h('span', s.runtime.lastError)]));
  return c;
}

function engineCard(s) {
  const running = isRunning();
  const c = card({ title: 'موتور ربات', iconName: 'power' });
  c.appendChild(h('p.small.muted', 'موتور «همیشه روشن» پیام‌های بله را بدون قطعی دریافت می‌کند و پس از هر اختلال خودش را بازیابی می‌کند.'));
  const btn = h(`button.btn.${running ? 'btn-danger' : 'btn-primary'}.btn-block.mt8`, {
    onclick: async () => {
      if (running) {
        stopRuntime('دستور کاربر');
        toast('موتور خاموش شد. ربات تا روشن‌کردن دوباره پاسخ نمی‌دهد.', { type: 'warn' });
      } else {
        if (!normalizeToken(s.secrets.botToken)) { toast('اول توکن را ثبت کنید', { type: 'warn' }); return; }
        await startRuntime();
        toastSuccess('موتور ربات روشن شد.');
      }
      ctx.refresh && ctx.refresh();
    },
  }, [icon(running ? 'stop' : 'play', 16), running ? 'خاموش‌کردن موتور' : 'روشن‌کردن موتور']);
  c.appendChild(btn);
  c.appendChild(h('div.row.gap8.mt8', [
    h('span.pill' + (s.settings.lock?.enabled ? '.danger' : '.ok'), s.settings.lock?.enabled ? 'قفل سراسری فعال' : 'قفل سراسری خاموش'),
    running ? h('span.pill.info', 'polling') : h('span.pill', 'idle'),
  ]));
  c.appendChild(h('div.hint.mt8', 'نکته: موتور تا زمانی که این تب باز باشد روشن می‌ماند. برای ۲۴/۷ واقعی، تب را پین کنید یا کد Worker را از صفحهٔ «دستورها و کدها» اجرا کنید.'));
  return c;
}

function identityCard(s) {
  const me = s.runtime.me;
  const c = card({ title: 'خودشناسی ربات', iconName: 'robot' });
  if (!me) {
    c.appendChild(empty({ emoji: '🤖', title: 'ربات شناسایی نشده', text: 'با ثبت توکن معتبر و روشن‌کردن موتور، هویت ربات اینجا نمایش داده می‌شود.' }));
    return c;
  }
  c.appendChild(h('div.row', { style: { gap: '12px', marginBottom: '12px' } }, [
    h('div.avatar.lg', { style: { background: 'linear-gradient(135deg,#0e7490,#155e75)' } }, '🤖'),
    h('div', [h('b', { style: { fontSize: '15px' } }, me.first_name || '—'), h('div.small.muted', me.username ? '@' + me.username : 'بدون نام کاربری')]),
  ]));
  c.appendChild(h('dl.kv', [
    h('dt', 'شناسهٔ ربات'), h('dd', { style: { direction: 'ltr', textAlign: 'right' } }, String(me.id || '—')),
    h('dt', 'نوع'), h('dd', me.is_bot ? 'ربات' : 'حساب'),
    h('dt', 'توکن'), h('dd', maskToken(s.secrets.botToken)),
  ]));
  if (me.username) {
    const pf = PLATFORMS[getState().settings.platform || 'bale'];
    c.appendChild(h('button.btn.btn-soft.btn-block.mt12', { onclick: () => window.open(pf.web + me.username, '_blank') }, [icon('link', 15), `بازکردن ربات در ${pf.label}`]));
  }
  return c;
}

function credentialsCard(s) {
  const c = card({ title: 'کلیدهای اتصال', iconName: 'key', action: h('span.pill', 'فقط در این مرورگر') });
  const tokenInput = h('input.input.ltr', { type: 'password', placeholder: '123456789:AAH…', value: s.secrets.botToken || '' });
  const ownerInput = h('input.input.ltr', { value: s.secrets.ownerId || '', placeholder: 'آیدی عددی مالک', inputmode: 'numeric' });
  const apiKeyInput = h('input.input.ltr', { value: s.secrets.apiKey || '', placeholder: 'برای ساخت، دکمهٔ تولید را بزنید', readonly: true, style: { fontSize: '11px' } });
  const platformSel = select({ value: s.settings.platform || 'bale', options: [{ value: 'bale', label: 'بله (Bale)' }, { value: 'telegram', label: 'تلگرام (Telegram)' }], onchange: (e) => { mutate((ss) => { ss.settings.platform = e.target.value; }, 'settings'); ensureClient(); ctx.refresh(); toast('پیام‌رسان تغییر کرد. دوباره تست کنید.', { type: 'info' }); } });
  const pfHint = PLATFORMS[s.settings.platform || 'bale'].hint;
  const mask = h('button.btn.btn-sm.btn-ghost', { onclick: () => { tokenInput.type = tokenInput.type === 'password' ? 'text' : 'password'; } }, [icon('eye', 14)]);

  const grid = h('div.form-grid');
  grid.append(
    field({ label: 'پیام‌رسان', input: platformSel, hint: pfHint }),
    h('div.field', { style: { gridColumn: '1/-1' } }, [
      h('label', [icon('key', 14), 'توکن ربات بله']),
      h('div.input-group', [tokenInput, mask, h('button.btn.btn-ghost', { onclick: () => verifyToken(tokenInput.value) }, [icon('wifi', 15), 'تست'])]),
      h('div.hint', 'توکن را از ربات‌های بله بگیرید. ساختار: ارقام:حروف'),
    ]),
    field({ label: 'آیدی عددی مالک', input: ownerInput, hint: 'همان عضوی که همه دسترسی‌ها را دارد.' })
  );
  c.appendChild(grid);
  c.appendChild(h('div.field', [h('label', [icon('hash', 14), 'کلید API داخلی']), apiKeyInput,
    h('div.hint', 'برای اتصال سرویس‌های خارجی (وب‌هوک، همگام‌سازی یا ربات کمکی).')]));
  c.appendChild(h('div.row.gap8.mt8', [
    h('button.btn.btn-primary', { onclick: () => saveCreds(tokenInput.value, ownerInput.value) }, [icon('check', 16), 'ذخیرهٔ کلیدها']),
    h('button.btn.btn-ghost', { onclick: () => { mutate((ss) => { ss.secrets.apiKey = 'mfb_' + Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''); }, 'apikey'); toastSuccess('کلید API جدید ساخته شد.'); ctx.refresh && ctx.refresh(); } }, [icon('zap', 15), 'تولید کلید API']),
    h('button.btn.btn-ghost', { onclick: () => { mutate((ss) => { ss.secrets.apiKey = ''; }, 'apikey'); toast('کلید API حذف شد', { type: 'warn' }); ctx.refresh && ctx.refresh(); } }, [icon('trash', 15), 'حذف کلید']),
  ]));
  c.appendChild(h('div.banner.info.mt12', [icon('shield', 15), h('span', 'اطلاعات فقط در localStorage همین مرورگر ذخیره می‌شود. برای انتقال بین دستگاه‌ها از «پشتیبان رمزگذاری‌شده» استفاده کنید.')]));
  return c;
}

async function verifyToken(raw) {
  const token = normalizeToken(raw);
  if (!token) return toast('توکن خالی است', { type: 'warn' });
  if (!tokenLooksValid(token)) return toast('ساختار توکن درست نیست. باید شبیه 1234567:AA... باشد.', { type: 'error', title: 'توکن نامعتبر' });
  const dismiss = toast('در حال بررسی توکن با بله…', { type: 'info', timeout: 0 });
  try {
    const me = await createBaleClient({ token, base: platformBase(getState().settings.platform || 'bale') }).getMe();
    mutate((s) => { s.runtime.me = { id: me.id, first_name: me.first_name, username: me.username, is_bot: me.is_bot }; s.runtime.meError = ''; }, 'runtime');
    dismiss();
    toastSuccess(`اتصال موفق: ${me.first_name || me.username}`, 'توکن معتبر است');
    addLog('success', 'bot', 'تست توکن موفق بود');
    ctx.refresh && ctx.refresh();
  } catch (e) {
    dismiss();
    toastError(e.message, 'تست توکن ناموفق');
  }
}

function saveCreds(token, ownerId) {
  const tkn = normalizeToken(token);
  const oid = enNum(String(ownerId || '').trim());
  if (!tokenLooksValid(tkn)) return toast('ساختار توکن معتبر نیست.', { type: 'error' });
  if (oid && !isPositiveId(oid)) return toast('آیدی عددی باید فقط رقم باشد (حداقل ۳ رقم).', { type: 'error' });
  mutate((s) => {
    s.secrets.botToken = tkn;
    if (oid) { s.secrets.ownerId = oid; s.settings.ownerId = oid; }
    s.runtime.meError = '';
  }, 'settings');
  ensureClient();
  toastSuccess('کلیدها ذخیره شد. موتور را روشن کنید تا ربات فعال شود.');
  ctx.refresh && ctx.refresh();
}

function botPreviewCard(s) {
  const c = card({ title: 'پیش‌نمایش گفتگوی ربات', iconName: 'smartphone', action: h('span.pill.sm', 'منوی واقعی') });
  const box = h('div.chat-box', { style: { height: '340px' } });
  const body = h('div.chat.grow');
  body.appendChild(h('div.bubble.them', `🌿 ${s.settings.botName}\nصبح بخیر، سارا عزیز 🌱\nاز منوی زیر انتخاب کنید:`));
  const rows = [
    ['🎉 مناسبت‌ها', '👪 اعضای خانواده'],
    ['🎮 بازی‌ها', '🖼 گالری'],
    ['💬 دفترچه پیام'],
    ['💡 پیشنهاد و ایده', '🎲 جایزه خانواده'],
    ['🗳 نظرسنجی', '🌳 شجره‌نامه'],
    ['🆘 راهنما', '⚙️ تنظیمات من'],
  ];
  const kb = h('div', { style: { display: 'grid', gap: '5px', marginTop: '2px' } });
  for (const row of rows) {
    const r = h('div', { style: { display: 'grid', gridTemplateColumns: `repeat(${row.length}, 1fr)`, gap: '5px' } });
    for (const label of row) r.appendChild(h('div', { style: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '8px', padding: '6px 4px', textAlign: 'center', fontSize: '10.5px', fontWeight: 600 } }, label));
    kb.appendChild(r);
  }
  body.appendChild(kb);
  box.appendChild(body);
  c.appendChild(box);
  c.appendChild(h('div.hint.mt8', 'این همان منویی است که اعضای تأییدشده می‌بینند. برای تغییر دکمه‌ها به «منوی ربات» بروید.'));
  return c;
}

function diagnosticsCard(s) {
  const c = card({ title: 'تست سلامت', iconName: 'activity' });
  const out = h('div.stack', { style: { gap: '8px' } });
  c.appendChild(h('p.small.muted', 'اتصال به سرور بله، اعتبار توکن و آمادگی دریافت پیام‌ها را بررسی می‌کند.'));
  c.appendChild(h('button.btn.btn-soft.btn-block', {
    onclick: async () => {
      out.innerHTML = '';
      out.appendChild(h('div.typing', [h('i'), h('i'), h('i'), h('span.small.muted', ' در حال تست…')]));
      try {
        const res = await gatherDiagnostics(s.secrets.botToken);
        out.innerHTML = '';
        for (const st of res.steps) {
          out.appendChild(h('div.row.gap8', [
            h('span.pill' + (st.ok ? '.ok' : '.danger'), st.ok ? '✓' : '✗'),
            h('div', [h('b.small', st.name), h('div.tiny.faint', st.detail)]),
          ]));
        }
      } catch (e) {
        out.innerHTML = '';
        out.appendChild(h('div.banner.danger', [icon('alert', 14), h('span', e.message)]));
      }
    },
  }, [icon('activity', 16), 'اجرای تست سلامت']));
  c.appendChild(out);
  return c;
}

function liveSendCard() {
  const c = card({ title: 'ارسال آزمایشی', iconName: 'send' });
  const chat = h('input.input.ltr', { placeholder: 'آیدی مقصد (مثلاً مالک)', value: getState().secrets.ownerId || '' });
  const msg = h('textarea.textarea', { rows: 3, value: 'سلام خانواده 🌿 این یک پیام آزمایشی از پنل است.' });
  c.appendChild(h('div.field', [h('label', 'مقصد'), chat]));
  c.appendChild(h('div.field', [h('label', 'متن'), msg]));
  c.appendChild(h('button.btn.btn-primary.btn-block', {
    onclick: async () => {
      const id = enNum(chat.value.trim());
      if (!isPositiveId(id)) return toast('آیدی مقصد معتبر نیست.', { type: 'error' });
      const b = h('span');
      try {
        await sendDirect(id, msg.value);
        toastSuccess('پیام با موفقیت ارسال شد.');
      } catch (e) { toastError(e.message, 'ارسال ناموفق'); }
    },
  }, [icon('send', 15), 'ارسال پیام آزمایشی']));
  c.appendChild(h('div.hint.mt8', 'اگر پیام نرسید، مطمئن شوید کاربر قبلاً به ربات /start داده است.'));
  return c;
}

function engineLogCard(s) {
  const lines = (s.logs?.lines || []).filter((l) => ['runtime', 'bot', 'send'].includes(l.source)).slice(-12).reverse();
  const c = card({ title: 'گزارش موتور', iconName: 'terminal', action: h('button.link-btn', { onclick: () => navigate('logs') }, 'همه') });
  if (!lines.length) { c.appendChild(empty({ emoji: '📡', title: 'هنوز رویدادی ثبت نشده' })); return c; }
  const box = h('div', { style: { maxHeight: '260px', overflow: 'auto' } });
  for (const l of lines) {
    box.appendChild(h('div.log-line', [
      h('span.lvl.' + l.level, l.level),
      h('span.src', l.source),
      h('span.msg', l.message),
      h('span.t', clock(l.at)),
    ]));
  }
  c.appendChild(box);
  return c;
}
