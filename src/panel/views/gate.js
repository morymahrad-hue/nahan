/* ============================================================================
 * Authentication gate — token + owner id sign-in / setup wizard
 * ========================================================================== */
import { h } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState, mutate } from '../../core/store.js';
import { signIn, signInDemo, verifyServerPairing } from '../../core/auth.js';
import { loadBridgeConfig, saveBridgeConfig } from '../../core/bridge.js';

import { toast } from '../ui.js';
import { enNum } from '../../core/util.js';
import { isPositiveId } from '../../core/rbac.js';


let step = 'creds';
let busy = false;
let error = '';
let form = { token: '', ownerId: '', remember: true, serverUrl: '', serverKey: '', mode: 'server' };

export function resetGate() {
  const b = loadBridgeConfig();
  step = 'creds'; busy = false; error = '';
  form = {
    token: getState().secrets.botToken || '', ownerId: getState().secrets.ownerId || '', remember: true,
    serverUrl: b.url || '', serverKey: b.key || '',
    // Server pairing is the reliable path (no CORS, no third-party proxies),
    // so it is the default even before a URL has been saved.
    mode: b.url || !getState().secrets.botToken ? 'server' : 'token',
  };
}

export function renderGate(host) {
  resetGateIfEmpty();
  const root = h('div.gate');

  const art = h('div.gate-art', [
    h('div.ga-brand', [
      h('div.brand-mark', { style: { width: '46px', height: '46px', fontSize: '24px' } }, '🌿'),
      h('div', [h('b', { style: { fontSize: '16px' } }, 'خانوادهٔ مرادپور'), h('div', { style: { fontSize: '11.5px', color: 'rgba(255,255,255,.65)' } }, 'پنل مدیریت ربات بله')]),
    ]),
    h('div.ga-copy', [
      h('h2', 'قلب خانواده، در یک ربات 🌿'),
      h('p', 'اعضا را تأیید کنید، تولدها را فراموش نکنید، خاطره بسازید و همه را کنار هم نگه دارید. پنل کامل مدیریت ربات — یا فقط با مرورگر، یا متصل به سرور برای کار ۲۴/۷.'),
      h('div.ga-chips', [
        h('span.ga-chip', '🔐 احراز هویت دو مرحله‌ای'),
        h('span.ga-chip', '♾️ همیشه روشن'),
        h('span.ga-chip', '👪 مدیریت کامل اعضا'),
        h('span.ga-chip', '🎮 بازی و خاطره'),
      ]),
    ]),
    h('div.ga-foot', [icon('shield', 14), ' بدون سرور: کلیدها فقط در مرورگر شما می‌مانند. با سرور: توکن روی سرور می‌ماند و مرورگر هرگز آن را نمی‌بیند.']),
  ]);

  const card = h('div.gate-card');
  card.appendChild(h('div.logo', '🌿'));
  card.appendChild(h('h1', step === 'intro' ? 'خوش آمدید' : 'ورود به پنل مدیریت'));
  card.appendChild(h('p', step === 'intro' ? 'برای شروع، ربات بلهٔ خود را به پنل وصل کنید.' : 'توکن ربات و آیدی عددی مالک را وارد کنید. اطلاعات اتصال فقط در این مرورگر ذخیره می‌شود.'));

  const inner = h('div.card');
  if (step === 'creds') inner.appendChild(credsForm(host));
  else if (step === 'project') inner.appendChild(projectStep(host));
  card.appendChild(inner);
  card.appendChild(h('div.gate-switch', [
    h('span', 'توکن ندارید؟'),
    h('button.link-btn', { onclick: () => { step = step === 'project' ? 'creds' : 'project'; host.render(); } }, step === 'project' ? 'بازگشت به ورود' : 'راهنمای دریافت توکن'),
    h('span', '·'),
    h('button.link-btn', {
      onclick: async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.textContent = 'در حال آماده‌سازی…';
        try {
          const res = await signInDemo();
          host.onSuccess(res.user);
        } catch (err) {
          btn.disabled = false;
          btn.textContent = 'ورود با دادهٔ نمونه';
          toast(err.message, { type: 'error', title: 'خطا' });
        }
      },
    }, 'ورود با دادهٔ نمونه'),
  ]));
  card.appendChild(h('div.secure-note', [
    icon('lock', 13),
    h('span', 'توکن ربات مانند رمز است. حالت «سرور» امن‌ترین راه است: توکن فقط روی سرور شما ذخیره می‌شود.'),
  ]));

  if (step === 'project') card.appendChild(projectGuide());

  root.append(art, h('div.gate-form-wrap', card));
  return root;
}

function resetGateIfEmpty() {
  const b = loadBridgeConfig();
  if (!form.token) form.token = getState().secrets.botToken || '';
  if (!form.ownerId) form.ownerId = getState().secrets.ownerId || '';
  if (!form.serverUrl && b.url) { form.serverUrl = b.url; form.serverKey = b.key || ''; form.mode = 'server'; }
  if (step === 'project') return;
}

function credsForm(host) {
  const wrap = h('div');
  const onSuccess = host;
  const tokenInput = h('input.input.ltr', { type: 'password', placeholder: '123456789:AAH...', value: form.token, autocomplete: 'off' });
  const ownerInput = h('input.input.ltr', { placeholder: 'مثلاً 123456789', value: form.ownerId, inputmode: 'numeric' });
  const platformPick = h('div.row.gap8', { style: { marginBottom: '13px' } });
  const remember = h('input', { type: 'checkbox', checked: form.remember });
  const btn = h('button.btn.btn-primary.btn-lg.btn-block', [icon('login', 17), 'اتصال و ورود']);

  wrap.appendChild(h('div.steps', [h('i.on'), h('i.on'), h('i')]));

  // ---- connection mode: server (recommended) vs. browser-only token ----
  const modeRow = h('div.row.gap8', { style: { marginBottom: '14px' } });
  const mkMode = (id, label, desc) => {
    const b = h('button.btn.btn-sm' + (form.mode === id ? '.btn-soft' : '.btn-ghost'), {
      type: 'button',
      onclick: () => { form.mode = id; error = ''; onSuccess.render(); },
    }, label);
    b.title = desc;
    return b;
  };
  modeRow.append(
    mkMode('server', '🔗 اتصال به سرور', 'توکن روی سرور می‌ماند — امن‌ترین و پایدارترین'),
    mkMode('token', '🔑 ورود با توکن', 'فقط مرورگر، بدون سرور'),
  );
  wrap.appendChild(h('div.field', [h('label', [icon('plug', 14), 'روش اتصال']), modeRow]));

  if (form.mode === 'server') {
    const urlInput = h('input.input.ltr', { type: 'url', placeholder: 'https://moradpour-bot.onrender.com', value: form.serverUrl });
    const keyInput = h('input.input.ltr', { type: 'password', placeholder: 'PANEL_KEY', value: form.serverKey, autocomplete: 'off' });
    wrap.appendChild(h('div.field', [
      h('label', [icon('globe', 14), 'آدرس سرور']),
      urlInput,
      h('div.hint', 'آدرس سروری که ربات ۲۴/۷ روی آن اجرا می‌شود (Render / Fly / Worker / VPS).'),
    ]));
    wrap.appendChild(h('div.field', [
      h('label', [icon('key', 14), 'کلید اتصال (PANEL_KEY)']),
      keyInput,
      h('div.hint', 'همان مقداری که به‌عنوان secret با نام PANEL_KEY روی سرور گذاشته‌اید.'),
    ]));
    wrap.appendChild(h('div.deploy-help', [
      h('div.tiny.faint', { style: { marginBottom: '7px' } }, 'سرور ندارید؟ رایگان راه‌اندازی کنید:'),
      h('div.row.gap8', { style: { flexWrap: 'wrap' } }, [
        h('a.btn.btn-sm.btn-soft', { href: 'https://render.com/deploy?repo=https://github.com/morymahrad-hue/nahan', target: '_blank', rel: 'noopener' }, '🚀 Render (چند دقیقه‌ای)'),
        h('a.btn.btn-sm.btn-ghost', { href: 'https://github.com/morymahrad-hue/nahan/blob/main/docs/ALWAYS_ON.md', target: '_blank', rel: 'noopener' }, '☁️ Cloudflare Worker (همیشه‌روشن)'),
      ]),
    ]));
    wrap.appendChild(h('label.checkbox-line', { style: { marginBottom: '12px' } }, [remember, ' ' + 'مرا به خاطر بسپار (نشست ۱۲ ساعته)']));
    if (error) wrap.appendChild(h('div.banner.danger', { style: { marginBottom: '12px' } }, [icon('alert', 15), h('span', error)]));
    const sBtn = h('button.btn.btn-primary.btn-lg.btn-block', [icon('plug', 17), 'اتصال به سرور']);
    wrap.appendChild(sBtn);
    sBtn.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      if (busy) return;
      const url = urlInput.value.trim();
      const key = keyInput.value.trim();
      if (!url) { urlInput.classList.add('invalid'); urlInput.focus(); return; }
      urlInput.classList.remove('invalid');
      busy = true; error = '';
      btn.disabled = true; btn.innerHTML = '';
      btn.append(h('span.typing', [h('i'), h('i'), h('i')]), ' در حال بررسی سرور…');
      try {
        const res = await verifyServerPairing({ url, key });
        saveBridgeConfig({ url: res.url, key, remember: remember.checked });
        const ownerId = res.ownerId || getState().secrets.ownerId || '';
        if (!isPositiveId(ownerId)) {
          throw Object.assign(new Error('مالک سرور مشخص نیست — OWNER_ID را روی سرور تنظیم کنید.'), { code: 'server' });
        }
        const signed = await signIn({ token: '', ownerId, remember: remember.checked, viaServer: res });
        onSuccess.onSuccess(signed.user);
      } catch (e) {
        error = friendlyError(e);
        busy = false;
        if (btn.isConnected) { btn.disabled = false; btn.innerHTML = ''; btn.append(icon('plug', 17), 'اتصال به سرور'); }
        onSuccess.render();
      }
    });
    return wrap;
  }

  const platforms = [['bale', 'بله', '🌿'], ['telegram', 'تلگرام', '✈️']];
  const current = getState().settings.platform || 'bale';
  for (const [id, label, emoji] of platforms) {
    const b = h('button.btn.btn-sm' + (current === id ? '.btn-soft' : '.btn-ghost'), {
      type: 'button',
      onclick: () => { mutate((s) => { s.settings.platform = id; }, 'settings'); onSuccess.render(); },
    }, `${emoji} ${label}`);
    platformPick.appendChild(b);
  }
  wrap.appendChild(h('div.field', [h('label', [icon('globe', 14), 'پیام‌رسان']), platformPick]));
  wrap.appendChild(h('div.field', [
    h('label', [icon('key', 14), 'توکن ربات بله']),
    tokenInput,
    h('div.hint', 'از BotFather بله یا بخش «ربات‌های من» در ble.ir بگیرید.'),
  ]));
  wrap.appendChild(h('div.field', [
    h('label', [icon('hash', 14), 'آیدی عددی مالک (ادمین اصلی)']),
    ownerInput,
    h('div.hint', 'آیدی عددی خودتان در بله. عددی است که هنگام پیام دادن به ربات با /id می‌بینید.'),
  ]));
  wrap.appendChild(h('label.checkbox-line', { style: { marginBottom: '12px' } }, [remember, ' ' + 'مرا به خاطر بسپار (نشست ۱۲ ساعته)']));
  if (error) wrap.appendChild(h('div.banner.danger', { style: { marginBottom: '12px' } }, [icon('alert', 15), h('span', error)]));
  wrap.appendChild(btn);

  btn.addEventListener('click', async () => {
    if (busy) return;
    const token = tokenInput.value.trim();
    const ownerId = enNum(ownerInput.value.trim());
    if (!token) { tokenInput.classList.add('invalid'); tokenInput.focus(); return; }
    if (!isPositiveId(ownerId)) { ownerInput.classList.add('invalid'); return; }
    tokenInput.classList.remove('invalid'); ownerInput.classList.remove('invalid');
    busy = true; error = '';
    btn.disabled = true; btn.innerHTML = ''; btn.append(h('span.typing', [h('i'), h('i'), h('i')]), ' در حال بررسی…');
    try {
      form.token = token; form.ownerId = ownerId;
      const res = await signIn({ token, ownerId, remember: remember.checked });
      host.onSuccess(res.user);
    } catch (e) {
      error = friendlyError(e);
      busy = false;
      host.render();
    }
  });

  ownerInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') btn.click(); });
  tokenInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') ownerInput.focus(); });
  setTimeout(() => (form.token ? ownerInput : tokenInput).focus(), 120);
  return wrap;
}

function friendlyError(e) {
  const map = {
    format: e.message,
    notbot: 'این توکن یک ربات واقعی نیست.',
    token: 'توکن ربات نامعتبر است یا منقضی شده. آن را دوباره از بله بگیرید.',
    cors: 'ارتباط از مرورگر مسدود شد (CORS). چند دقیقهٔ دیگر دوباره تلاش کنید یا از پراکسی جایگزین استفاده کنید.',
    timeout: 'پاسخی از سرور بله دریافت نشد. اتصال اینترنت یا فیلترشکن را بررسی کنید.',
    network: 'خطای شبکه در ارتباط با بله. اتصال خود را بررسی کنید.',
    relay: 'اتصال به سرور برقرار نشد — آدرس سرور را در «اتصال سرور» بررسی کنید.',
    auth: 'کلید اتصال سرور (PANEL_KEY) درست نیست.',
    server: e.message,
    notoken: 'توکن ربات روی سرور تنظیم نشده است.',
    cors: 'مرورگر اجازهٔ تماس مستقیم با بله را نداد (CORS). راه‌حل: از حالت «اتصال به سرور» استفاده کنید — امن‌تر و پایدارتر است.',
    api: e.message,
  };
  return map[e.code] || e.message || 'خطای ناشناخته هنگام اتصال.';
}

function projectStep(host) {
  const wrap = h('div');
  wrap.appendChild(h('div.steps', [h('i'), h('i'), h('i.on')]));
  wrap.appendChild(h('div.banner.info', { style: { marginBottom: '14px' } }, [icon('info', 16), h('span', 'برای دریافت توکن و آیدی، این سه گام را دنبال کنید.')]));
  const steps = [
    ['۱ — ساخت ربات', 'در بله به ربات @botfather پیام دهید (یا از بخش «ساخت ربات» در ble.ir) و دستور /newbot را بزنید. نام و نام کاربری ربات را انتخاب کنید.'],
    ['۲ — دریافت توکن', 'پس از ساخت، BotFather توکنی مثل ۱۲۳۴۵۶:AA... می‌دهد. همان را در فیلد توکن وارد کنید.'],
    ['۳ — آیدی عددی', 'به ربات تازه‌ساختهٔ خود پیام دهید و بنویسید /id یا آیدی. ربات آیدی عددی شما را نشان می‌دهد. همین عدد را وارد کنید.'],
  ];
  for (const [t, d] of steps) {
    wrap.appendChild(h('div.install-step', [h('div.install-num', t.slice(0, 1)), h('div', [h('b', t.slice(4)), h('p', d)])]));
  }
  wrap.appendChild(h('button.btn.btn-primary.btn-block.mt12', { onclick: () => { step = 'creds'; host.render(); } }, 'متوجه شدم، بازگشت به ورود'));
  return wrap;
}

function projectGuide() {
  return h('div', { style: { marginTop: '14px' } });
}

