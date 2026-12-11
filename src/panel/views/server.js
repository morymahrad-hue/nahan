/* ============================================================================
 * «اتصال سرور» — make an always-on deployment talk to this panel
 * ----------------------------------------------------------------------------
 * The static panel cannot keep a bot online (a closed browser tab stops it).
 * A server/Worker can. This view: (1) collects URL + key, (2) proves it with a
 * live health probe, (3) shows exactly what to deploy if nothing is running,
 * and (4) pulls live members/requests into the panel.
 * ========================================================================== */
import { h, faNum } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState, mutate, addLog } from '../../core/store.js';
import { ctx } from '../context.js';
import { pageHead, card, copyButton, toastSuccess, toast, statusPill, download, busyAction, modal } from '../ui.js';
import { bridge, loadBridgeConfig, saveBridgeConfig, friendlyError } from '../../core/bridge.js';
import { generateNodeBot } from '../../core/configExport.js';

let form = null;
let probe = null;   // { ok, data } | { ok:false, error }
let busy = false;

function cfgNow() {
  if (!form) {
    const saved = loadBridgeConfig();
    const s = getState();
    form = {
      url: saved.url || '',
      key: saved.key || '',
      remember: saved.remember !== false,
      ownerId: s.secrets?.ownerId || '',
      token: s.secrets?.botToken || '',
    };
  }
  return form;
}

export function serverView() {
  const f = cfgNow();
  const wrap = h('div.stack');

  wrap.appendChild(pageHead('اتصال سرور', 'ربات را روی یک سرور همیشه‌روشن اجرا کنید تا پنل و خانواده همیشه در دسترس باشند.', [
    h('button.btn.btn-ghost', { onclick: () => helpModal() }, [icon('bookOpen', 15), 'راهنمای استقرار']),
  ]));

  wrap.appendChild(h('div.banner.info', [
    icon('info', 16),
    h('div', [
      h('b', 'چرا سرور لازم است؟ '),
      'این پنل یک صفحهٔ استاتیک است؛ اگر مرورگر بسته شود، پنل متوقف می‌شود. سرور ۲۴/۷ مستقل اجرا می‌شود، '
      + 'اعضا را تأیید می‌کند و پیام‌ها را بی‌وقفه پاسخ می‌دهد. اتصال، فقط یک آدرس + کلید است.',
    ]),
  ]));

  /* ---------------------------- connection form --------------------------- */
  const c = card({ title: 'اطلاعات اتصال', iconName: 'plug' });
  const grid = h('div.grid.g2');

  grid.appendChild(h('label.field', [
    h('span.field-label', 'آدرس سرور (HTTPS)'),
    h('input.input.ltr', {
      type: 'url', placeholder: 'https://moradpour-bot.onrender.com', value: f.url,
      oninput: (e) => { f.url = e.target.value.trim(); },
    }),
    h('span.hint', 'بدون / انتهایی. برای Worker: https://<name>.<account>.workers.dev'),
  ]));

  grid.appendChild(h('label.field', [
    h('span.field-label', 'کلید اتصال (PANEL_KEY)'),
    h('input.input.ltr', {
      type: 'password', placeholder: 'کلیدی که در secrets سرور گذاشتید', value: f.key,
      oninput: (e) => { f.key = e.target.value.trim(); },
    }),
    h('span.hint', 'همان مقدار secret با نام PANEL_KEY. هرگز در خودِ ربات ذخیره نمی‌شود.'),
  ]));

  c.appendChild(grid);

  c.appendChild(h('div.row.gap10.mt16', [
    (() => {
      const b = h('button.btn.btn-primary', {}, [icon('activity', 15), 'تست اتصال']);
      b.onclick = busyAction(b, () => testConnection());
      return b;
    })(),
    (() => {
      const b = h('button.btn.btn-soft', {}, [icon('download', 15), 'دریافت وضعیت اعضا']);
      b.onclick = busyAction(b, () => pullState());
      return b;
    })(),
    (() => {
      const b = h('button.btn.btn-ghost', {}, [icon('upload', 15), 'ارسال تنظیمات پنل']);
      b.onclick = busyAction(b, () => pushSettings());
      return b;
    })(),
  ]));

  if (probe) c.appendChild(probeCard(probe));
  wrap.appendChild(c);

  /* ------------------------------ deploy guide --------------------------- */
  wrap.appendChild(deployCard());

  /* ------------------------------- runtime ------------------------------- */
  wrap.appendChild(runtimeCard());

  return wrap;
}

function probeCard(p) {
  if (!p.ok) {
    return h('div.banner.warn.mt16', [icon('alert', 16), h('div', [
      h('b', 'اتصال برقرار نشد. '),
      p.error,
      h('div.hint.mt8', 'نکته‌ها: آدرس با https شروع شود، سرور در حال اجرا باشد، و PANEL_KEY درست باشد.'),
    ])]);
  }
  const d = p.data || {};
  return h('div.card-soft.mt16', [
    h('div.row.between', [
      h('div.row.gap8', [statusPill('online'), h('b', 'سرور پاسخ می‌دهد')]),
      h('span.tiny.faint', d.mode === 'webhook' ? 'حالت webhook (پایدارتر)' : 'حالت polling'),
    ]),
    h('div.grid.g3.mt12', [
      stat('اعضای فعال', faNum(d.members ?? 0)),
      stat('در انتظار تأیید', faNum(d.pending ?? 0)),
      stat('پیام ارسال‌شده', faNum(d.sent ?? 0)),
      stat('دریافت‌شده', faNum(d.received ?? 0)),
      stat('مناسبت‌ها', faNum(d.events ?? 0)),
      stat('نظرسنجی‌ها', faNum(d.polls ?? 0)),
    ]),
    d.lastError ? h('div.banner.warn.mt12', [icon('alert', 15), h('span', d.lastError)]) : null,
  ]);
}

function stat(label, value) {
  return h('div.stat-mini', [h('b', value), h('span', label)]);
}

async function testConnection() {
  const f = cfgNow();
  if (!f.url) return toast('آدرس سرور را وارد کنید.', { type: 'warn' });
  probe = null;
  try {
    const data = await bridge.status(f);
    probe = { ok: true, data };
    if (f.remember) saveBridgeConfig({ url: f.url, key: f.key, remember: true });
    toastSuccess('سرور در دسترس است ✓');
  } catch (e) {
    probe = { ok: false, error: friendlyError(e) };
    toast(friendlyError(e), { type: 'error' });
  }
  ctx.refresh && ctx.refresh();
}

async function pullState() {
  const f = cfgNow();
  if (!f.url || !f.key) return toast('آدرس و کلید اتصال را وارد کنید.', { type: 'warn' });
  {
    try {
      const data = await bridge.state(f);
      const members = Array.isArray(data.members) ? data.members : [];
      const requests = Array.isArray(data.requests) ? data.requests : [];
      mutate((s) => {
        // merge by external id — never clobber local edits blindly
        for (const m of members) {
          const id = String(m.id);
          const idx = s.members.findIndex((x) => String(x.telegramId || x.baleId || x.userId || '') === id);
          const mapped = {
            id: idx >= 0 ? s.members[idx].id : `m_ext_${id}`,
            name: m.name || 'بدون نام',
            relation: m.relation || 'عضو',
            phone: m.phone || '',
            birthday: m.birthdayLabel || '',
            role: ['owner', 'admin', 'moderator'].includes(m.role) ? m.role : 'member',
            status: m.status === 'active' ? 'active' : (m.status || 'pending'),
            baleId: id,
            telegramId: id,
            joinedAt: m.approvedAt || m.joinedAt || Date.now(),
            source: 'server',
          };
          if (idx >= 0) Object.assign(s.members[idx], mapped);
          else s.members.push(mapped);
        }
        const pend = requests.filter((r) => r.status === 'pending');
        s.requests = pend.map((r) => ({
          id: `r_ext_${r.id}`,
          externalId: r.id,
          name: r.displayName || 'بدون نام',
          relation: r.relation || '—',
          phone: r.phone || '',
          birthday: r.birthdayLabel || '',
          userId: String(r.userId || ''),
          status: 'pending',
          createdAt: r.createdAt || Date.now(),
          source: 'server',
        }));
        s.pending = s.requests.slice();
        s.runtime = { ...s.runtime, online: true, lastSyncAt: Date.now(), sent: data.counts?.sent || 0, received: data.counts?.received || 0 };
        addLog('success', 'server', `دریافت وضعیت از سرور: ${members.length} عضو، ${pend.length} در انتظار`);
      });
      const cur = loadBridgeConfig();
      saveBridgeConfig({ ...cur, url: f.url, key: f.remember ? f.key : cur.key, remember: f.remember, lastSyncAt: Date.now() });
      toastSuccess(`${faNum(members.length)} عضو و ${faNum(requests.filter((r) => r.status === 'pending').length)} درخواست همگام شد.`);
      ctx.refresh && ctx.refresh();
    } catch (e) {
      toast(friendlyError(e), { type: 'error' });
    }
  }
}

async function pushSettings() {
  const f = cfgNow();
  if (!f.url || !f.key) return toast('آدرس و کلید اتصال را وارد کنید.', { type: 'warn' });
  {
    const s = getState();
    try {
      await bridge.sync(f, {
        settings: { botName: s.settings?.botName || '', quietHours: s.settings?.quietHours, lock: s.settings?.lock },
        events: (s.events || []).map((e) => ({ id: e.id, type: e.type || 'occasion', title: e.title, month: e.month || e.jMonth, day: e.day || e.jDay, emoji: e.emoji || '🎗️', note: e.note || '', reminderDays: e.reminderDays || [3, 1, 0] })),
        polls: (s.polls || []).map((p) => ({ id: p.id, question: p.question || p.title, status: p.status || 'open', options: (p.options || []).map((o) => ({ text: typeof o === 'string' ? o : o.text, votes: o.votes || [] })) })),
        quiz: (s.games?.quiz || []).map((q) => ({ id: q.id, question: q.question, options: q.options || [], correctIndex: q.correctIndex ?? q.answer ?? 0, points: q.points || 10, explanation: q.explanation || '', active: q.active !== false })),
      });
      toastSuccess('تنظیمات پنل روی سرور اعمال شد.');
      addLog('success', 'server', 'تنظیمات پنل به سرور ارسال شد');
    } catch (e) {
      toast(friendlyError(e), { type: 'error' });
    }
  }
}

/* -------------------------------- deploy -------------------------------- */
function deployCard() {
  const s = getState();
  const code = generateNodeBot(s);
  const c = card({ title: 'استقرار همیشه‌روشن — سه گزینه', iconName: 'cloud' });
  c.appendChild(h('div.tabs-inline', [
    opt('①', 'GitHub Actions', 'رایگان‌ترین', 'بدون کارت بانکی؛ مخزن Public. سرور با cron هر ۵ دقیقه زنده می‌ماند و وضعیت در شاخهٔ bot-state ذخیره می‌شود.'),
    opt('②', 'Cloudflare Worker', 'پایدارترین', 'وب‌هوک روی لبه، بدون سرور؛ نیاز به KV دارد. برای ۲۴/۷ واقعی بهترین گزینه.'),
    opt('③', 'Render / Fly', 'ساده‌ترین', 'Dockerfile و render.yaml/fly.toml آماده است؛ فقط BOT_TOKEN و OWNER_ID را بگذارید.'),
  ]));
  c.appendChild(h('div.banner.warn.mt16', [
    icon('alert', 16),
    h('div', [
      h('b', 'تنها کار دستی: '),
      'گذاشتن توکن ربات و آیدی عددی به‌عنوان secret. توکن را هرگز در چت نفرستید — مستقیم در پنل میزبان (GitHub/Render/Fly) ثبت کنید.',
    ]),
  ]));
  c.appendChild(h('div.code.mt12', [
    copyButton(ACTIONS_SNIPPET, 'کپی مراحل'),
    ACTIONS_SNIPPET,
  ]));
  c.appendChild(h('div.row.gap8.mt12', [
    h('button.btn.btn-soft.btn-sm', { onclick: () => download('moradpour-family-bot.mjs', code, 'text/javascript') }, [icon('download', 14), 'دانلود ربات Node.js']),
    h('button.btn.btn-ghost.btn-sm', { onclick: () => helpModal() }, [icon('bookOpen', 14), 'راهنمای کامل']),
  ]));
  return c;
}

function opt(num, title, badge, desc) {
  return h('div.deploy-opt', [
    h('div.row.between', [h('span.deploy-num', num), h('span.badge.soft', badge)]),
    h('b', title),
    h('p.tiny.muted', desc),
  ]);
}

const ACTIONS_SNIPPET = `# ۱) در GitHub → Settings → Secrets and variables → Actions
#    New repository secret:
BOT_TOKEN = <توکن ربات بله>
OWNER_ID  = <آیدی عددی شما>

# ۲) Actions → bot-always-on → Run workflow   ✅
# ۳) اینجا آدرس Worker/Render را وارد کنید و «تست اتصال» را بزنید.`;

/* ------------------------------- runtime -------------------------------- */
function runtimeCard() {
  const s = getState();
  const cfg = loadBridgeConfig();
  const rows = [
    ['وضعیت اتصال', probe?.ok ? 'متصل' : cfg.url ? 'تنظیم‌شده (تست نشده)' : 'تنظیم نشده'],
    ['آدرس سرور', cfg.url || '—'],
    ['آخرین همگام‌سازی', cfg.lastSyncAt ? new Date(cfg.lastSyncAt).toLocaleString('fa-IR') : '—'],
    ['اعضای پنل', faNum((s.members || []).length)],
    ['در انتظار تأیید', faNum((s.requests || []).filter((r) => r.status === 'pending').length)],
  ];
  const c = card({ title: 'وضعیت اتصال فعلی', iconName: 'activity' });
  const list = h('div.kv');
  for (const [k, v] of rows) {
    list.appendChild(h('dt', k));
    list.appendChild(h('dd', v));
  }
  c.appendChild(list);
  c.appendChild(h('div.hint.mt12', 'همگام‌سازی هیچ‌گاه توکن ربات را از سرور به مرورگر نمی‌آورد.'));
  return c;
}

/* -------------------------------- help ---------------------------------- */
function helpModal() {
  const s = getState();
  const code = generateNodeBot(s);
  const mo = modal({
    title: 'راهنمای استقرار همیشه‌روشن',
    wide: true,
    body: h('div.stack', [
      h('div.step-list', [
        h('div.step', [h('span.step-n', '۱'), h('div', [h('b', 'توکن را از بله بگیرید'), h('p.small.muted', 'در بله به @BotFather پیام دهید و توکن ربات را بگیرید. آیدی عددی خود را با /id در ربات یا از پروفایل بله بردارید.')])]),
        h('div.step', [h('span.step-n', '۲'), h('div', [h('b', 'روی GitHub Actions روشن کنید (بدون هزینه)'), h('p.small.muted', 'فایل .github/workflows/bot.yml در مخزن است. فقط دو secret بگذارید: BOT_TOKEN و OWNER_ID. سپس Actions → bot-always-on → Run workflow.')])]),
        h('div.step', [h('span.step-n', '۳'), h('div', [h('b', 'یا Cloudflare Worker'), h('p.small.muted', 'wrangler kv namespace create BOT_DATA و PANEL_DATA، سپس secret ها و wrangler deploy. در پایان صفحهٔ /setup را باز کنید.')])]),
        h('div.step', [h('span.step-n', '۴'), h('div', [h('b', 'یا Render/Fly با Docker'), h('p.small.muted', 'render.yaml یا fly.toml را استفاده کنید؛ env های BOT_TOKEN، OWNER_ID و PANEL_KEY را بگذارید.')])]),
        h('div.step', [h('span.step-n', '۵'), h('div', [h('b', 'اتصال به پنل'), h('p.small.muted', 'آدرس سرور و PANEL_KEY را در همین صفحه وارد کنید و «تست اتصال» بزنید.')])]),
      ]),
      h('div.banner.info', [icon('shield', 16), h('div', [
        h('b', 'امنیت: '),
        'توکن فقط در secrets میزبان ذخیره می‌شود؛ نه در پنل، نه در GitHub Pages، نه در این صفحه. '
        + 'PANEL_KEY فقط برای API مدیریتی است و در localStorage مرورگر شما نگه داشته می‌شود.',
      ])]),
      h('div.hint', 'کد کامل ربات Node.js (با تنظیمات فعلی پنل) داخل تب «ربات Node.js» آمادهٔ دانلود است.'),
      h('details', [h('summary.small', 'نمایش کد ربات (برای محیط‌های دیگر)'), h('div.code.maxh', [code])]),
    ]),
    footer: h('button.btn.btn-primary', { onclick: () => mo.close() }, 'متوجه شدم'),
  });
}
