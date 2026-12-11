/* ============================================================================
 * Install & domain — publish to github.io, make the bot truly always-on
 * ========================================================================== */
import { h, faNum } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState } from '../../core/store.js';

import { pageHead, card, copyButton, toastSuccess, sectionTitle } from '../ui.js';
import { APP } from '../../config.js';

export function installView() {
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('نصب، دامنه و همیشه‌روشن', 'پنل روی GitHub Pages میزبانی می‌شود و ربات بدون قطعی کار می‌کند.', []));

  wrap.appendChild(h('div.hero', [
    h('div.hero-clock', [icon('globe', 13), 'میزبانی رایگان GitHub Pages']),
    h('h2', 'پنل شما آمادهٔ انتشار است 🌍'),
    h('p', 'این پنل یک برنامهٔ استاتیک است؛ می‌توانید آن را روی هر دامنه‌ای (از جمله github.io) پابلیش کنید. هیچ سروری لازم نیست.'),
    h('div.hero-row', [
      h('button.btn.btn-white.btn-sm', { onclick: () => window.open(APP.pagesUrl, '_blank') }, [icon('globe', 15), 'بازکردن نسخهٔ منتشرشده']),
      h('button.btn.btn-ghost.btn-sm', { style: { color: '#fff', borderColor: 'rgba(255,255,255,.3)' }, onclick: () => copyText(APP.pagesUrl, 'لینک پنل کپی شد') }, [icon('copy', 15), 'کپی آدرس']),
    ]),
  ]));

  const steps = h('div.card');
  steps.appendChild(h('div.card-head', [h('h3', [icon('cloud', 17), 'انتشار روی github.io در ۴ گام'])]));
  const items = [
    ['ساخت مخزن', 'همین مخزن (morymahrad-hue/nahan) را استفاده کنید یا پروژه را در مخزن خودتان آپلود کنید.'],
    ['فعال‌سازی GitHub Pages', 'Settings → Pages → Source را روی «GitHub Actions» بگذارید. گردش‌کار «Deploy panel» به‌صورت خودکار dist را منتشر می‌کند.'],
    ['انتظار برای انتشار', 'پس از اولین اجرای گردش‌کار، آدرس زیر فعال می‌شود:'],
    ['ورود به پنل', 'آدرس را باز کنید، توکن ربات و آیدی مالک را وارد کنید و موتور ربات را روشن کنید.'],
  ];
  items.forEach(([t, d], i) => {
    const step = h('div.install-step', [
      h('div.install-num', faNum(i + 1)),
      h('div.grow', [h('b', t), h('p', d)]),
    ]);
    if (i === 2) step.querySelector('.grow').appendChild(h('div.code.mt8', [copyButton(APP.pagesUrl), APP.pagesUrl]));
    steps.appendChild(step);
  });
  wrap.appendChild(steps);

  wrap.appendChild(inviteCard());
  wrap.appendChild(h('div.grid.g2', [
    alwaysOnCard(),
    limitsCard(),
  ]));

  wrap.appendChild(sectionTitle('گردش‌کار انتشار', 'layers'));
  const wf = h('div.card');
  wf.appendChild(h('p.small.muted', 'این فایل از قبل در مخزن قرار دارد: ', [h('code.kbd', '.github/workflows/pages.yml')]));
  wf.appendChild(h('div.code', [copyButton(WORKFLOW), WORKFLOW]));
  wrap.appendChild(wf);
  return wrap;
}

function inviteCard() {
  const s = getState();
  const uname = s.settings.botUsername || '<bot_username>';
  const pf = s.settings.platform === 'telegram' ? 'https://t.me/' : 'https://ble.ir/';
  const link = pf + uname;
  const familyName = 'خانوادهٔ مرادپور';
  const text = `🌿 سلام!\nبه ${familyName} خوش آمدی.\nبرای عضویت در ربات خانواده، این لینک را باز کن:\n${link}\n\nپس از شروع گفتگو، منتظر تأیید ادمین‌ها بمان. ✅`;
  const c = card({ title: 'دعوت از اعضای خانواده', iconName: 'heart' });
  c.appendChild(h('p.small.muted', 'این متن دعوت را کپی و در گروه خانوادگی بفرستید. هر کسی که لینک را باز کند، بلافاصله وارد فرایند احراز هویت می‌شود.'));
  c.appendChild(h('div.code', [copyButton(text, 'کپی دعوت'), text]));
  c.appendChild(h('div.row.gap8.mt12', [
    h('span.pill.bale', uname === '<bot_username>' ? 'نام کاربری ربات ثبت نشده' : '@' + uname),
    h('div.grow'),
    h('button.btn.btn-sm.btn-soft', { onclick: () => copyText(link, 'لینک ربات کپی شد') }, [icon('link', 14), 'کپی لینک']),
    h('button.btn.btn-sm.btn-ghost', { onclick: () => window.open(link.startsWith('http') ? link : '#', '_blank') }, [icon('globe', 14), 'بازکردن']),
  ]));
  return c;
}

function alwaysOnCard() {
  const c = card({ title: 'چطور ربات همیشه روشن بماند؟', iconName: 'zap' });
  const rows = [
    ['۱', 'پنل را در یک تب باز نگه دارید', 'موتور polling تا وقتی تب باز است پیام‌ها را دریافت می‌کند. تب پین‌شده در مرورگر موبایل/دسکتاپ کافی است.'],
    ['۲', 'نصب به‌عنوان اپ (PWA)', 'از منوی مرورگر «افزودن به صفحهٔ اصلی» را بزنید تا پنل مثل اپ اجرا شود و با یک کلیک روشن بماند.'],
    ['۳', 'برای ۲۴/۷ واقعی: Worker یا سرور', 'کد آمادهٔ Cloudflare Worker یا Node.js را از صفحهٔ «دستورها و کدها» بردارید تا ربات مستقل از مرورگر کار کند.'],
  ];
  for (const [n, t, d] of rows) {
    c.appendChild(h('div.install-step', [h('div.install-num', n), h('div', [h('b', t), h('p', d)])]));
  }
  c.appendChild(h('div.banner.ok.mt8', [icon('check', 15), h('span', 'موتور ربات دارای watchdog است: اگر اتصال قطع شود، خودکار راه‌اندازی دوباره می‌شود.')]));
  return c;
}

function limitsCard() {
  const c = card({ title: 'محدودیت‌ها و نکات', iconName: 'info' });
  c.appendChild(h('div', { style: { display: 'grid', gap: '10px', fontSize: '12.5px', lineHeight: 1.9 } }, [
    h('div.row.gap8', [icon('shield', 14), h('span', 'توکن فقط در مرورگر شما ذخیره می‌شود؛ روی GitHub هیچ کلیدی قرار نمی‌گیرد.')]),
    h('div.row.gap8', [icon('wifi', 14), h('span', 'درخواست‌ها از طریق یک پراکسی CORS به بله می‌رسند تا محدودیت دامنهٔ github.io دور زده شود.')]),
    h('div.row.gap8', [icon('clock', 14), h('span', 'در حالت polling، اگر تب بسته شود ربات پیام نمی‌دهد؛ برای پایداری کامل از Worker استفاده کنید.')]),
    h('div.row.gap8', [icon('database', 14), h('span', 'همهٔ داده‌ها در localStorage مرورگر است؛ برای پشتیبان از صفحهٔ «پشتیبان و داده» استفاده کنید.')]),
  ]));
  return c;
}

function copyText(txt, msg) {
  navigator.clipboard.writeText(txt).then(() => toastSuccess(msg)).catch(() => {});
}

const WORKFLOW = `name: Deploy panel
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm }
      - run: npm ci
      - run: npm run build
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with: { path: dist }
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: \${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4`;
