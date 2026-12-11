/* ============================================================================
 * Commands & Code — the bot blueprint, generated from live panel state
 * ========================================================================== */
import { h, faNum } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState } from '../../core/store.js';
import { ctx } from '../context.js';
import { pageHead, card, codeBlock, copyButton, tabs, toast, toastSuccess, empty, sectionTitle, download } from '../ui.js';
import { generateNodeBot, generateWorker, generateApiSnippets } from '../../core/configExport.js';
import { APP } from '../../config.js';

let tab = 'node';

const COMMANDS = [
  ['/start', 'شروع و نمایش منوی اصلی'],
  ['/menu', 'همان منوی اصلی'],
  ['/id', 'نمایش آیدی عددی شما'],
  ['/me', 'پروفایل و نشان‌ها'],
  ['/events', 'مناسبت‌های پیش‌رو'],
  ['/family', 'فهرست اعضای خانواده'],
  ['/games', 'بازی‌ها'],
  ['/gallery', 'گالری خاطره‌ها'],
  ['/guestbook', 'دفترچه پیام'],
  ['/suggest', 'ارسال پیشنهاد'],
  ['/fortune', 'شانس روزانه'],
  ['/pending', 'درخواست‌های در انتظار (مدیر)'],
  ['/approve ID', 'تأیید عضو (مدیر)'],
  ['/reject ID', 'رد عضو (مدیر)'],
  ['/broadcast متن', 'پیام همگانی (مدیر)'],
  ['/send ID متن', 'پیام به یک نفر (مدیر)'],
  ['/stats', 'آمار خانواده (مدیر)'],
];

export function commandsView() {
  const s = getState();
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('دستورها و کدها', 'همهٔ کدهای ربات با تنظیمات پنل شما آماده است — کپی کنید و اجرا کنید.', [
    h('button.btn.btn-ghost', { onclick: () => copyAll() }, [icon('copy', 15), 'کپی همهٔ تنظیمات']),
  ]));

  wrap.appendChild(tabs([
    { id: 'node', label: 'ربات Node.js' },
    { id: 'worker', label: 'Cloudflare Worker' },
    { id: 'api', label: 'API و cURL' },
    { id: 'commands', label: 'فهرست دستورها' },
  ], tab, (id) => { tab = id; ctx.refresh && ctx.refresh(); }));

  if (tab === 'node') wrap.appendChild(nodeTab(s));
  if (tab === 'worker') wrap.appendChild(workerTab(s));
  if (tab === 'api') wrap.appendChild(apiTab(s));
  if (tab === 'commands') wrap.appendChild(commandsTab());
  return wrap;
}

function nodeTab(s) {
  const code = generateNodeBot(s);
  const c = card({ title: 'ربات کامل — Node.js', iconName: 'terminal', action: h('div.row.gap8', [
    copyButton(code, 'کپی کد'),
    h('button.btn.btn-xs.btn-soft', { onclick: () => download('moradpour-family-bot.mjs', code, 'text/javascript') }, [icon('download', 12), 'دانلود']),
  ]) });
  c.appendChild(h('div.banner.info.mb12', [icon('info', 15), h('span', 'برای اجرای ۲۴ ساعته روی سرور، این فایل را با '), h('code.kbd', 'node family-bot.mjs'), h('span', ' اجرا کنید. همهٔ تنظیمات پنل (مناسبت‌ها، مسابقه، متن‌ها) داخل آن قرار گرفته است.')]));
  c.appendChild(h('div.code', [code]));
  c.appendChild(h('div.row.between.mt12', [
    h('span.tiny.faint', `${faNum(Math.round(code.length / 1024))} کیلوبایت • کامل و آمادهٔ اجرا`),
  ]));
  return c;
}

function workerTab(s) {
  const code = generateWorker(s);
  const c = card({ title: 'Cloudflare Worker', iconName: 'cloud', action: h('div.row.gap8', [
    copyButton(code, 'کپی کد'),
    h('button.btn.btn-xs.btn-soft', { onclick: () => download('worker.js', code, 'text/javascript') }, [icon('download', 12), 'دانلود']),
  ]) });
  c.appendChild(h('div.banner.warn.mb12', [icon('info', 15), h('span', 'روش Webhook برای آپ‌تایم ۲۴/۷ و رایگان است. پس از ست‌کردن وب‌هوک، پنل را از حالت polling خارج کنید.')]));
  c.appendChild(h('div.code', [code]));
  return c;
}

function apiTab(s) {
  const sn = generateApiSnippets(s);
  const c = h('div.stack');
  c.appendChild(card({ title: 'کلید API داخلی', iconName: 'key', body: s.secrets.apiKey ? h('div', [
    h('div.code', [copyButton(s.secrets.apiKey), s.secrets.apiKey]),
    h('div.hint.mt8', 'این کلید را در سرویس‌های خارجی ست کنید. قابل تغییر از صفحهٔ «اتصال ربات».'),
  ]) : h('div.small.muted', 'چون هنوز کلید API نساخته‌اید. از صفحهٔ «اتصال ربات» بسازید.') }));
  for (const [name, code] of Object.entries(sn)) {
    c.appendChild(card({ title: name, iconName: 'code', action: copyButton(code, 'کپی'), body: h('div.code', [code]) }));
  }
  return c;
}

function commandsTab() {
  const s = getState();
  const c = card({ title: 'فهرست دستورها', iconName: 'terminal' });
  const table = h('div.table-wrap');
  const t = h('table.tbl');
  t.appendChild(h('thead', h('tr', [h('th', 'دستور'), h('th', 'توضیح')])));
  const tb = h('tbody');
  for (const [cmd, desc] of COMMANDS) {
    tb.appendChild(h('tr', [
      h('td', h('code.kbd', cmd)),
      h('td', desc),
    ]));
  }
  t.appendChild(tb); table.appendChild(t); c.appendChild(table);

  const reg = card({ title: 'ثبت دستورها در بله (اختیاری)', iconName: 'robot', body: h('div', [
    h('p.small.muted', 'برای نمایش فهرست دستورها در منوی ربات بله، این درخواست را یک‌بار ارسال کنید:'),
    h('div.code', [copyButton(regCode()), regCode()]),
  ]) });
  return h('div.stack', [c, reg]);
}

function regCode() {
  return `curl -s -X POST "https://tapi.bale.ai/bot<TOKEN>/setMyCommands" \\
 -H "Content-Type: application/json" \\
 -d '{"commands":[{"command":"start","description":"شروع"},{"command":"menu","description":"منو"},{"command":"id","description":"آیدی عددی"},{"command":"pending","description":"درخواست‌های در انتظار"}]}'`;
}

function copyAll() {
  const s = getState();
  const snapshot = JSON.stringify({ settings: s.settings, quiz: s.games.quiz.length, events: s.events.length, app: APP.name }, null, 2);
  navigator.clipboard.writeText(snapshot).then(() => toastSuccess('خلاصهٔ تنظیمات کپی شد.'));
}
