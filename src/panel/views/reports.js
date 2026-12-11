/* ============================================================================
 * Reports — family analytics
 * ========================================================================== */
import { h, faNum, timeAgo, jalaliDateString, monthName, nextOccurrenceDays, pct, toJalali } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState } from '../../core/store.js';
import { pageHead, card, sectionTitle, avatar, empty, sparkline, progressBar, statCard } from '../ui.js';
import { ROLE_LABELS } from '../../config.js';
import { leaderboard } from '../../core/points.js';

export function reportsView() {
  const s = getState();
  const wrap = h('div.stack');
  const active = s.members.filter((m) => m.status === 'active');
  wrap.appendChild(pageHead('گزارش‌ها', 'تصویر کامل خانواده در یک نگاه — اعضا، فعالیت، مناسبت و بازی.', []));

  const last14 = dayBuckets(14);
  wrap.appendChild(h('div.grid.g4', [
    statCard({ label: 'اعضای فعال', value: faNum(active.length), icon: 'users', spark: last14.map((d) => d.members) }),
    statCard({ label: 'نرخ تأیید', value: faNum(pct(s.requests.filter((r) => r.status === 'approved').length, s.requests.length)) + '٪', icon: 'userCheck', tone: 'gold' }),
    statCard({ label: 'پیام‌های ربات', value: faNum((s.runtime.updates || 0) + (s.runtime.sent || 0)), icon: 'message', tone: 'info' }),
    statCard({ label: 'امتیاز بازی', value: faNum((s.games.scores || []).reduce((a, b) => a + b.points, 0)), icon: 'trophy', tone: 'warn' }),
  ]));

  wrap.appendChild(h('div.grid.g2', [rolesCard(s), statusCard(s)]));
  wrap.appendChild(h('div.grid.g2', [activityCard(s), eventsBreakdown(s)]));
  wrap.appendChild(h('div.grid.g2', [topPlayers(s), relationsCard(s)]));
  return wrap;
}

function dayBuckets(n) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push({ day: i, members: 0 });
  return out;
}

function rolesCard(s) {
  const counts = {};
  for (const m of s.members) counts[m.role || 'member'] = (counts[m.role || 'member'] || 0) + 1;
  const c = card({ title: 'ترکیب نقش‌ها', iconName: 'users' });
  const total = s.members.length || 1;
  for (const [role, count] of Object.entries(counts)) {
    c.appendChild(h('div.mb12', [
      h('div.row.between.small', [h('span', ROLE_LABELS[role] || role), h('b', faNum(count))]),
      progressBar((count / total) * 100, { tone: role === 'owner' ? 'gold' : '' }),
    ]));
  }
  if (!s.members.length) c.appendChild(empty({ emoji: '👪', title: 'اعضایی ثبت نشده' }));
  return c;
}

function statusCard(s) {
  const counts = {};
  for (const m of s.members) counts[m.status || 'active'] = (counts[m.status || 'active'] || 0) + 1;
  const labels = { active: 'فعال', blocked: 'مسدود', pending: 'در انتظار' };
  const c = card({ title: 'وضعیت اعضا', iconName: 'activity' });
  const total = s.members.length || 1;
  for (const [st, count] of Object.entries(counts)) {
    const tone = st === 'active' ? '' : st === 'blocked' ? '' : 'gold';
    c.appendChild(h('div.mb12', [
      h('div.row.between.small', [h('span', labels[st] || st), h('b', faNum(count))]),
      progressBar((count / total) * 100, { tone }),
    ]));
  }
  c.appendChild(h('div.divider'));
  c.appendChild(h('div.small.muted', `مجموع درخواست‌ها: ${faNum(s.requests.length)} — تأییدشده: ${faNum(s.requests.filter((r) => r.status === 'approved').length)}`));
  return c;
}

function activityCard(s) {
  const c = card({ title: 'فعالیت موتور ربات', iconName: 'wifi' });
  const items = [
    ['پیام دریافتی', s.runtime.updates || 0],
    ['پیام ارسالی', s.runtime.sent || 0],
    ['خطاها', s.runtime.errors || 0],
    ['آخرین بررسی', s.runtime.lastPollAt ? timeAgo(s.runtime.lastPollAt) : '—'],
    ['آخرین تلاش اتصال', s.runtime.startedAt ? timeAgo(s.runtime.startedAt) : '—'],
  ];
  c.appendChild(h('dl.kv', items.flatMap(([k, v]) => [h('dt', k), h('dd', typeof v === 'number' ? faNum(v) : v)])));
  return c;
}

function eventsBreakdown(s) {
  const c = card({ title: 'مناسبت‌ها', iconName: 'calendar' });
  if (!s.events.length) { c.appendChild(empty({ emoji: '🎉', title: 'مناسبتی ثبت نشده' })); return c; }
  const groups = {};
  for (const e of s.events) (groups[e.type] ||= []).push(e);
  const labels = { birthday: 'تولد 🎂', anniversary: 'سالگرد 💍', wedding: 'ازدواج 💒', memorial: 'یادبود 🕯️', custom: 'دیگر 🎗️' };
  for (const [type, arr] of Object.entries(groups)) {
    c.appendChild(h('div.row.between.mb8', [h('span.small', labels[type] || type), h('span.pill.brand', faNum(arr.length))]));
  }
  const thisMonth = toJalali(new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate()).jm;
  const inMonth = s.events.filter((e) => e.month === thisMonth);
  c.appendChild(h('div.divider'));
  c.appendChild(h('div.small.muted', `در ${monthName(thisMonth)}: ${faNum(inMonth.length)} مناسبت`));
  return c;
}

function topPlayers(s) {
  const board = leaderboard(s.games.scores || [], s.members, 5);
  const c = card({ title: 'فعال‌ترین اعضای بازی', iconName: 'trophy' });
  if (!board.length) { c.appendChild(empty({ emoji: '🎮', title: 'هنوز بازی‌ای ثبت نشده' })); return c; }
  for (const r of board) {
    c.appendChild(h('div.rank-row', [
      h('span.rank-no', r.medal || faNum(r.rank)),
      avatar(r.name, 'sm'),
      h('div.grow', [h('b', { style: { fontSize: '12.5px' } }, r.name), h('div.tiny.faint', `${r.relation || 'عضو'}`)]),
      h('b.nums', faNum(r.points)),
    ]));
  }
  return c;
}

function relationsCard(s) {
  const counts = {};
  for (const m of s.members) if (m.relation) counts[m.relation] = (counts[m.relation] || 0) + 1;
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const c = card({ title: 'تنوع نسبت‌های خانوادگی', iconName: 'heart' });
  if (!entries.length) { c.appendChild(empty({ emoji: '🌳', title: 'نسبتی ثبت نشده' })); return c; }
  const max = entries[0][1];
  for (const [rel, count] of entries) {
    c.appendChild(h('div.mb12', [
      h('div.row.between.small', [h('span', rel), h('b', faNum(count))]),
      progressBar((count / max) * 100, { tone: 'blue' }),
    ]));
  }
  return c;
}
