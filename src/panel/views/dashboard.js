/* ============================================================================
 * Dashboard — command center
 * ========================================================================== */
import { h, faNum, jalaliDateString, timeAgo, monthName, nextOccurrenceDays, truncate, initials } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState, mutate } from '../../core/store.js';
import { ctx, navigate } from '../context.js';
import { isRunning, start as startRuntime } from '../../core/runtime.js';
import { statCard, card, sectionTitle, avatar, statusPill, empty, toastSuccess, toast } from '../ui.js';
import { leaderboard } from '../../core/points.js';
import { normalizeToken } from '../../core/bale.js';

export function dashboardView() {
  const s = getState();
  const wrap = h('div.stack');

  // hero
  const pending = s.requests.filter((r) => r.status === 'pending');
  const upcoming = s.events.map((e) => ({ ...e, days: nextOccurrenceDays(e) })).filter((e) => e.days != null && e.days <= 30).sort((a, b) => a.days - b.days).slice(0, 3);
  const online = s.runtime.online && isRunning();
  const hour = new Date().getHours();
  const greet = hour < 6 ? 'شب بخیر' : hour < 12 ? 'صبح بخیر' : hour < 17 ? 'سلام' : hour < 20 ? 'عصر بخیر' : 'شب بخیر';

  const hero = h('div.hero', [
    h('div.row.between.wrap', [
      h('div', [
        h('div.hero-clock', [icon('clock', 13), jalaliDateString(Date.now(), true)]),
        h('h2', `${greet} ${ctx.user?.name || 'مالک'} 🌿`),
        h('p', pending.length ? `${faNum(pending.length)} درخواست عضویت منتظر تأیید شماست. خانواده منتظر است!` : 'همه‌چیز مرتب است. امروز چه خبر تازه‌ای برای خانواده دارید؟'),
      ]),
      h('span.pill' + (online ? '.ok' : '.warn'), { style: { height: '28px' } }, [h('span.dot' + (online ? '.live' : '')), online ? 'ربات فعال' : 'ربات آماده']),
    ]),
    h('div.hero-row', [
      pending.length ? h('button.btn.btn-white.btn-sm', { onclick: () => navigate('approvals') }, [icon('userCheck', 15), `تأیید ${faNum(pending.length)} درخواست`]) : null,
      h('button.btn.btn-ghost.btn-sm', { style: { color: '#fff', borderColor: 'rgba(255,255,255,.3)' }, onclick: () => navigate('broadcast') }, [icon('megaphone', 15), 'پیام همگانی']),
      h('button.btn.btn-ghost.btn-sm', { style: { color: '#fff', borderColor: 'rgba(255,255,255,.3)' }, onclick: () => navigate('events') }, [icon('calendar', 15), 'مناسبت جدید']),
    ]),
    h('div.stat-inline', [
      h('div', [h('b', faNum(s.members.filter((m) => m.status === 'active').length)), h('span', 'عضو فعال')]),
      h('div', [h('b', faNum(s.requests.length)), h('span', 'درخواست کل')]),
      h('div', [h('b', faNum(s.runtime.updates || 0)), h('span', 'پیام دریافتی')]),
      h('div', [h('b', faNum(s.events.length)), h('span', 'مناسبت')]),
    ]),
  ]);

  // next occasion card
  const nextCard = h('div.card');
  nextCard.appendChild(h('div.card-head', [h('h3', [icon('gift', 17), 'نزدیک‌ترین مناسبت']), h('button.link-btn', { onclick: () => navigate('events') }, 'همه')]));
  if (upcoming.length) {
    const e = upcoming[0];
    nextCard.appendChild(h('div.row', { style: { gap: '12px' } }, [
      h('div.avatar.lg', { style: { fontSize: '24px' } }, e.emoji || '🎗️'),
      h('div.grow', [
        h('b', { style: { fontSize: '14px' } }, e.title),
        h('div.small.muted', `${faNum(e.day)} ${monthName(e.month)}`),
        h('span.pill.warn.sm.mt8', e.days === 0 ? 'همین امروز' : `${faNum(e.days)} روز مانده`),
      ]),
    ]));
    if (upcoming[1]) nextCard.appendChild(h('div.divider'));
    for (const x of upcoming.slice(1)) {
      nextCard.appendChild(h('div.row.between', { style: { padding: '4px 0' } }, [
        h('div.row.gap8', [h('span', x.emoji || '🎗️'), h('span.small', truncate(x.title, 28))]),
        h('span.tiny.faint', x.days === 0 ? 'امروز' : `${faNum(x.days)} روز`),
      ]));
    }
  } else {
    nextCard.appendChild(empty({ emoji: '🎉', title: 'مناسبت نزدیکی نیست', text: 'تولدها و سالگردها را ثبت کنید تا هیچ مناسبتی از دست نرود.', action: h('button.btn.btn-soft.btn-sm.mt8', { onclick: () => navigate('events') }, 'افزودن مناسبت') }));
  }

  // stats
  const stats = h('div.grid.g4', [
    statCard({ label: 'اعضای فعال', value: faNum(s.members.filter((m) => m.status === 'active').length), icon: 'users' }),
    statCard({ label: 'در انتظار تأیید', value: faNum(pending.length), icon: 'userCheck', tone: pending.length ? 'warn' : '' }),
    statCard({ label: 'مناسبت‌های ثبت‌شده', value: faNum(s.events.length), icon: 'calendar', tone: 'gold' }),
    statCard({ label: 'امتیازهای بازی', value: faNum((s.games.scores || []).reduce((a, b) => a + (b.points || 0), 0)), icon: 'trophy', tone: 'info' }),
  ]);

  // quick actions
  const quick = h('div.card', [
    h('div.card-head', [h('h3', [icon('zap', 17), 'دسترسی سریع'])]),
    h('div.quick-grid', [
      quickItem('userCheck', 'تأیید هویت', pending.length ? `${faNum(pending.length)} در انتظار` : 'درخواستی نیست', () => navigate('approvals')),
      quickItem('megaphone', 'پیام همگانی', 'به همهٔ اعضا', () => navigate('broadcast')),
      quickItem('calendar', 'مناسبت جدید', 'تولد و سالگرد', () => navigate('events')),
      quickItem('image', 'گالری', `${faNum(s.gallery.length)} خاطره`, () => navigate('gallery')),
      quickItem('gamepad', 'بازی‌ها', `${faNum(s.games.quiz.length)} مسابقه`, () => navigate('games')),
      quickItem('settings', 'تنظیمات', 'پیکربندی ربات', () => navigate('settings')),
    ]),
  ]);

  // recent activity
  const logs = (s.logs?.lines || []).slice(-7).reverse();
  const activity = h('div.card', [
    h('div.card-head', [h('h3', [icon('activity', 17), 'آخرین فعالیت']), h('button.link-btn', { onclick: () => navigate('logs') }, 'همه')]),
    logs.length ? h('ul.list-reset', logs.map((l) => h('li.row.between', { style: { padding: '6px 0', borderBottom: '1px dashed var(--line)' } }, [
      h('span.small', { style: { display: 'flex', gap: '6px', alignItems: 'center' } }, [levelDot(l.level), truncate(l.message, 46)]),
      h('span.tiny.faint.nowrap', timeAgo(l.at)),
    ]))) : empty({ emoji: '📋', title: 'فعالیتی ثبت نشده', text: 'به‌زودی فعالیت اعضا و ربات اینجا نمایش داده می‌شود.' }),
  ]);

  // leaderboard
  const board = leaderboard(s.games.scores || [], s.members, 6);
  const lbCard = h('div.card', [
    h('div.card-head', [h('h3', [icon('trophy', 17), 'قهرمانان خانواده']), h('button.link-btn', { onclick: () => navigate('games') }, 'بازی‌ها')]),
    board.length ? h('div', board.map((r) => h('div.rank-row', [
      h('span.rank-no', r.medal || faNum(r.rank)),
      avatar(r.name, 'sm'),
      h('div.grow', [h('b', { style: { fontSize: '12px' } }, r.name), h('div.tiny.faint', r.relation || 'عضو')]),
      h('b.nums', { style: { fontSize: '12px' } }, faNum(r.points)),
    ]))) : empty({ emoji: '🎮', title: 'هنوز بازی‌ای انجام نشده', text: 'اولین مسابقه را از پنل بسازید.' }),
  ]);

  // connection card
  const connCard = h('div.card', [
    h('div.card-head', [h('h3', [icon('wifi', 17), 'وضعیت اتصال']), h('button.link-btn', { onclick: () => navigate('bot') }, 'تنظیم')]),
    h('div.row', { style: { gap: '14px' } }, [
      statusRing(s, online),
      h('div.grow', [
        h('dl.kv', [
          h('dt', 'توکن'),
          h('dd', s.secrets.botToken ? 'ثبت شده ✓' : 'ثبت نشده'),
          h('dt', 'آخرین بررسی'),
          h('dd', s.runtime.lastPollAt ? timeAgo(s.runtime.lastPollAt) : '—'),
          h('dt', 'خطاها'),
          h('dd', faNum(s.runtime.errors || 0)),
        ]),
        !normalizeToken(s.secrets.botToken) ? h('button.btn.btn-primary.btn-sm.mt8', { onclick: () => navigate('bot') }, 'اتصال ربات') : null,
      ]),
    ]),
  ]);

  const top = h('div.grid.g-hero', [hero, nextCard]);
  const mid = h('div.grid.g3', [quick, lbCard, connCard]);
  const bottom = h('div.grid.g2', [activity, birthdaysCard(s)]);
  wrap.append(stats, top, mid, bottom);
  return wrap;
}

function quickItem(ico, title, sub, onclick) {
  return h('button.quick', { onclick }, [
    h('b', [icon(ico, 16), title]),
    h('small', sub),
  ]);
}

function levelDot(level) {
  const color = { info: 'var(--info)', success: 'var(--ok)', warn: 'var(--warn)', error: 'var(--danger)' }[level] || 'var(--text-3)';
  return h('span', { style: { width: '7px', height: '7px', borderRadius: '99px', background: color, flex: 'none' } });
}

function statusRing(s, online) {
  const circle = 2 * Math.PI * 46;
  const pct = online ? 1 : 0;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  const bg = document.createElementNS(ns, 'circle');
  bg.setAttribute('cx', '50'); bg.setAttribute('cy', '50'); bg.setAttribute('r', '46');
  bg.setAttribute('fill', 'none'); bg.setAttribute('stroke', 'var(--line)'); bg.setAttribute('stroke-width', '7');
  const fg = document.createElementNS(ns, 'circle');
  fg.setAttribute('cx', '50'); fg.setAttribute('cy', '50'); fg.setAttribute('r', '46');
  fg.setAttribute('fill', 'none'); fg.setAttribute('stroke', online ? 'var(--brand)' : 'var(--warn)'); fg.setAttribute('stroke-width', '7');
  fg.setAttribute('stroke-linecap', 'round');
  fg.setAttribute('stroke-dasharray', `${circle * pct} ${circle}`);
  svg.append(bg, fg);
  return h('div.status-ring', [svg, h('div.inner', [h('b', online ? 'فعال' : 'آماده'), h('span', online ? 'دریافت زنده' : 'اتصال برقرار')])]);
}

function birthdaysCard(s) {
  const list = s.events.filter((e) => e.type === 'birthday').map((e) => ({ ...e, days: nextOccurrenceDays(e) })).filter((e) => e.days <= 60).sort((a, b) => a.days - b.days).slice(0, 5);
  return h('div.card', [
    h('div.card-head', [h('h3', [icon('cake', 17), 'تولدهای پیش‌رو']), h('button.link-btn', { onclick: () => navigate('events') }, 'مدیریت')]),
    list.length ? h('div', list.map((e) => h('div.rank-row', [
      h('div.avatar.sm', { style: { background: 'var(--gold-soft)', color: 'var(--gold)', fontSize: '15px' } }, '🎂'),
      h('div.grow', [h('b', { style: { fontSize: '12px' } }, e.title.replace(/^تولد\s*/, '')), h('div.tiny.faint', `${faNum(e.day)} ${monthName(e.month)}`)]),
      h('span.pill.gold.sm', e.days === 0 ? 'امروز' : `${faNum(e.days)} روز`),
    ]))) : empty({ emoji: '🎂', title: 'تولدی ثبت نشده', text: 'با ثبت تولد اعضا، یادآوری خودکار فعال می‌شود.' }),
  ]);
}
