/* ============================================================================
 * App shell — sidebar, top bar, routing bar, theme, live status
 * ========================================================================== */
import { h, faNum } from '../core/util.js';
import { icon } from './icons.js';
import { ctx, navigate } from './context.js';
import { getState } from '../core/store.js';
import { isRunning, start as startRuntime, stop as stopRuntime } from '../core/runtime.js';
import { maskToken, normalizeToken } from '../core/bale.js';
import { toast, toastSuccess } from './ui.js';

export const NAV = [
  { group: 'مدیریت خانواده' },
  { id: 'dashboard', label: 'داشبورد', icon: 'home' },
  { id: 'bot', label: 'اتصال ربات', icon: 'plug' },
  { id: 'members', label: 'اعضای خانواده', icon: 'users' },
  { id: 'approvals', label: 'تأیید هویت', icon: 'userCheck', badge: 'pending' },
  { group: 'محتوا و رویدادها' },
  { id: 'events', label: 'مناسبت‌ها', icon: 'calendar' },
  { id: 'polls', label: 'نظرسنجی', icon: 'flag' },
  { id: 'tree', label: 'شجره‌نامه', icon: 'layers' },
  { id: 'gallery', label: 'گالری خاطره‌ها', icon: 'image' },
  { id: 'guestbook', label: 'دفترچه پیام', icon: 'book' },
  { id: 'suggestions', label: 'پیشنهادها', icon: 'sparkles' },
  { group: 'ارتباط با خانواده' },
  { id: 'messages', label: 'ارسال پیام', icon: 'message' },
  { id: 'broadcast', label: 'پیام همگانی', icon: 'megaphone' },
  { id: 'notifications', label: 'یادآورها', icon: 'bell' },
  { id: 'games', label: 'بازی‌ها', icon: 'gamepad' },
  { id: 'reports', label: 'گزارش‌ها', icon: 'activity' },
  { group: 'پیکربندی' },
  { id: 'admins', label: 'مدیران', icon: 'shield', adminOnly: true },
  { id: 'permissions', label: 'دسترسی‌ها', icon: 'key', adminOnly: true },
  { id: 'settings', label: 'تنظیمات ربات', icon: 'settings', adminOnly: true },
  { id: 'texts', label: 'متن‌ها و واژه‌ها', icon: 'edit' },
  { id: 'menu', label: 'منوی ربات', icon: 'layers' },
  { id: 'commands', label: 'دستورها و کدها', icon: 'terminal' },
  { id: 'server', label: 'اتصال سرور', icon: 'plug' },
  { id: 'install', label: 'نصب و دامنه', icon: 'cloud' },
  { id: 'backup', label: 'پشتیبان و داده', icon: 'database', adminOnly: true },
  { id: 'logs', label: 'گزارش فعالیت', icon: 'file' },
  { id: 'help', label: 'راهنمای کامل', icon: 'bookOpen' },
];

const TITLES = Object.fromEntries(NAV.filter((n) => n.id).map((n) => [n.id, n.label]));

export function buildSidebar() {
  const s = getState();
  const pending = s.requests.filter((r) => r.status === 'pending').length;
  const el = h('aside.sidebar', { id: 'sidebar' });
  el.appendChild(
    h('div.brand', [
      h('div.brand-mark', '🌿'),
      h('div.brand-text', [h('b', s.settings.botName || 'خانوادهٔ مرادپور'), h('span', 'پنل مدیریت ربات بله')]),
    ])
  );
  const scroll = h('div.nav-scroll');
  for (const item of NAV) {
    if (item.group) { scroll.appendChild(h('div.nav-group', item.group)); continue; }
    if (item.adminOnly && ctx.user?.role === 'moderator') continue;
    const badge = item.badge === 'pending' && pending ? h('span.nav-badge.red', faNum(pending)) : null;
    const b = h('div.nav-item', { dataset: { route: item.id }, onclick: () => { navigate(item.id); closeSidebar(); } }, [
      icon(item.icon, 18), h('span', item.label), badge,
    ]);
    if (ctx.route.name === item.id) b.classList.add('active');
    scroll.appendChild(b);
  }
  el.appendChild(scroll);

  const running = isRunning();
  const online = s.runtime.online && running;
  const conn = h('div.conn-card', { onclick: () => { navigate('bot'); closeSidebar(); } }, [
    h('span.dot' + (online ? '.live' : s.runtime.lastError ? '.err' : '')),
    h('div.grow', [
      h('b', online ? 'ربات فعال است' : 'ربات متوقف است'),
      h('small', online ? `${s.settings.botUsername ? '@' + s.settings.botUsername : 'متصل به بله'} • ${faNum(s.runtime.updates || 0)} پیام` : 'برای اتصال کلیک کنید'),
    ]),
  ]);
  el.appendChild(h('div.sidebar-foot', [
    ctx.user?.demo ? h('div.conn-card', { onclick: () => { import('../core/auth.js').then((m) => { m.clearSession(); location.reload(); }); } }, [
      h('span.dot.warn'),
      h('div.grow', [h('b', 'حالت نمایشی'), h('small', 'برای اتصال واقعی، خارج شوید')]),
    ]) : null,
    conn,
    h('div.row.between', { style: { marginTop: '8px', padding: '0 4px' } }, [
      h('div.tiny', { style: { color: '#6fa38c' } }, `نسخهٔ ${faNum('1.0.0')}`),
      h('button.link-btn', { style: { color: '#8fbfa9', fontSize: '11px' }, onclick: () => toggleTheme() }, [icon(ctx.theme === 'dark' ? 'sun' : 'moon', 13), ' حالت' ]),
    ]),
  ]));
  return el;
}

export function buildTopbar() {
  const s = getState();
  const title = TITLES[ctx.route.name] || 'داشبورد';
  const isDemo = Boolean(ctx.user?.demo);
  const running = isRunning();
  const online = s.runtime.online && running;
  const bar = h('header.topbar');
  bar.append(
    h('button.btn.btn-sm.btn-icon.btn-ghost.hide-lg', { onclick: () => openSidebar(), title: 'منو' }, [icon('menu', 17)]),
    h('div.page-title', [icon('compass', 17, 'text-brand'), h('span', title), h('span.crumb.hide-sm', 'خانهٔ مرادپور')]),
    h('div.topbar-spacer'),
    h('div.topbar-actions', [
      isDemo ? h('span.pill.warn', [icon('spark', 12), 'حالت نمایشی']) : null,
      h('span.pill' + (online ? '.ok' : '.warn'), { id: 'glance-status' }, [h('span.dot' + (online ? '.live' : '')), online ? 'فعال' : 'آماده']),
      h('button.btn.btn-sm.btn-ghost.hide-sm', { title: 'بازکردن ربات در بله', onclick: () => openBot() }, [icon('robot', 15), 'بازکردن ربات']),
      h('button.btn.btn-sm.btn-icon.btn-ghost', { title: 'روشن/خاموش ربات', onclick: () => toggleRuntime() }, [icon(running ? 'stop' : 'play', 15)]),
      h('button.btn.btn-sm.btn-icon.btn-ghost', { title: 'حالت شب', onclick: () => toggleTheme() }, [icon(ctx.theme === 'dark' ? 'sun' : 'moon', 15)]),
    ])
  );
  return bar;
}

export function openBot() {
  const s = getState();
  const uname = s.settings.botUsername;
  if (!uname) { toast('نام کاربری ربات هنوز مشخص نیست. ابتدا در صفحهٔ «اتصال ربات» توکن را ثبت کنید.', { type: 'warn' }); navigate('bot'); return; }
  const pf = s.settings.platform === 'telegram' ? 'https://t.me/' : 'https://ble.ir/';
  window.open(pf + uname, '_blank', 'noopener');
}

export async function toggleRuntime() {
  if (isRunning()) { stopRuntime('خاموش‌سازی دستی'); toast('موتور ربات خاموش شد.', { type: 'info' }); }
  else {
    if (!normalizeToken(getState().secrets.botToken)) { toast('ابتدا توکن ربات را در صفحهٔ «اتصال ربات» ثبت کنید.', { type: 'warn' }); navigate('bot'); return; }
    await startRuntime();
    toastSuccess('موتور ربات روشن شد و در حال دریافت پیام‌هاست.');
  }
  document.dispatchEvent(new CustomEvent('shell:refresh'));
}

export function toggleTheme() {
  ctx.theme = ctx.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = ctx.theme;
  try { localStorage.setItem('mfb_theme', ctx.theme); } catch { /* noop */ }
  document.dispatchEvent(new CustomEvent('shell:refresh'));
}

export function openSidebar() {
  document.getElementById('sidebar')?.classList.add('open');
  let scrim = document.querySelector('.scrim');
  if (!scrim) {
    scrim = h('div.scrim', { onclick: () => closeSidebar() });
    document.body.appendChild(scrim);
  }
  scrim.hidden = false;
}
export function closeSidebar() {
  document.getElementById('sidebar')?.classList.remove('open');
  const scrim = document.querySelector('.scrim');
  if (scrim) scrim.hidden = true;
}

export { maskToken };
