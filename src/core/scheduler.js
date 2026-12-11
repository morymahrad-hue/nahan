/* ============================================================================
 * Scheduler — daily reminders, digests, and queue processing
 * Runs after each poll cycle (at most once a minute).
 * ========================================================================== */

import { mutate, todayKey, isQuietNow } from './store.js';
import { normalizeId } from './rbac.js';
import { template, faNum, jalaliDateString, monthName, pick, uid, nextOccurrenceDays } from './util.js';

let lastRun = 0;

export async function runScheduler(state, io) {
  const now = Date.now();
  if (now - lastRun < 60_000) return;
  lastRun = now;

  await processBroadcastQueue(state, io);
  await processScheduledBroadcasts(state, io);
  if (isQuietNow(state)) return;

  const dayKey = todayKey();
  const hour = new Date().getHours();

  if (state.settings.dailyDigest && state.daily.lastDigestDay !== dayKey && hour >= (state.settings.dailyDigestHour ?? 20)) {
    await sendDigest(state, io);
    mutate((s) => { s.daily.lastDigestDay = dayKey; }, 'daily');
  }

  await sendOccasionReminders(state, io, dayKey);
}

/* -------------------------------------------------------------------------- */
/*                        Scheduled broadcasts                                */
/* -------------------------------------------------------------------------- */
async function processScheduledBroadcasts(state, io) {
  const list = state.broadcast?.scheduled || [];
  const due = list.filter((x) => x.at <= Date.now());
  if (!due.length) return;
  const owner = normalizeId(state.settings.ownerId || state.secrets?.ownerId);
  for (const job of due) {
    const targets = pickAudience(state, job.audience);
    for (const m of targets) {
      try { await io.send(m.id, String(job.text).replace('{name}', m.name || 'عزیز')); } catch { /* ignore */ }
    }
    mutate((s) => {
      s.broadcast.scheduled = (s.broadcast.scheduled || []).filter((x) => x.id !== job.id);
      s.broadcast.history.unshift({ id: job.id, text: job.text, count: targets.length, ok: targets.length, at: Date.now(), scheduled: true });
      s.broadcast.history = s.broadcast.history.slice(0, 30);
    }, 'broadcast');
    if (owner) { try { await io.send(owner, `📣 پیام زمان‌بندی‌شده ارسال شد.`); } catch { /* ignore */ } }
  }
}

function pickAudience(state, kind) {
  const active = state.members.filter((m) => m.status === 'active' && /^\d{3,}$/.test(normalizeId(m.id)));
  if (kind === 'owners') return active.filter((m) => ['owner', 'admin', 'moderator'].includes(m.role));
  return active;
}

/* -------------------------------------------------------------------------- */
/*                              Digests                                       */
/* -------------------------------------------------------------------------- */

async function sendDigest(state, io) {
  const actives = state.members.filter((m) => m.status === 'active' && /^\d{5,}$/.test(normalizeId(m.id)));
  if (!actives.length) return;
  const upcoming = state.events
    .map((e) => ({ ...e, days: nextOccurrenceDays(e) }))
    .filter((e) => e.days !== null && e.days <= 7)
    .sort((a, b) => a.days - b.days)
    .slice(0, 3);
  const birthdays = upcoming.filter((e) => e.type === 'birthday');
  let text =
    `🌙 <b>گزارش شبانهٔ خانوادهٔ مرادپور</b>\n` +
    `📅 ${jalaliDateString(new Date(), true)}\n` +
    `━━━━━━━━━━━━━━━\n` +
    `👪 اعضای فعال: ${faNum(actives.length)}\n`;
  if (upcoming.length) {
    text += `\n🎉 <b>این هفته:</b>\n` + upcoming.map((e) => {
      const when = e.days === 0 ? 'امروز 🎈' : e.days === 1 ? 'فردا' : `${faNum(e.days)} روز دیگر`;
      return `${e.emoji || '🎗️'} ${e.title} — ${when}`;
    }).join('\n') + '\n';
  }
  text += `\n${birthdays.length ? 'برای تولدها آماده‌اید؟ 🎂' : 'به یاد هم باشیم 🌿'}\n` +
    `<i>این گزارش هر شب برای اعضای خانواده ارسال می‌شود.</i>`;
  await fanout(actives, text, io);
  mutate((s) => s.logs.lines.push({ id: uid('log'), at: Date.now(), level: 'info', source: 'scheduler', message: `گزارش شبانه برای ${actives.length} نفر ارسال شد` }));
}

/* -------------------------------------------------------------------------- */
/*                          Occasion reminders                                */
/* -------------------------------------------------------------------------- */

async function sendOccasionReminders(state, io, dayKey) {
  const seen = state.daily.seen || {};
  const actives = state.members.filter((m) => m.status === 'active' && /^\d{5,}$/.test(normalizeId(m.id)));
  if (!actives.length) return;
  for (const ev of state.events) {
    const days = nextOccurrenceDays(ev);
    if (days === null) continue;
    const remindDays = Array.isArray(ev.reminderDays) && ev.reminderDays.length ? ev.reminderDays : [3, 1, 0];
    if (!remindDays.includes(days)) continue;
    const key = `${ev.id}:${dayKey}:${days}`;
    if (seen[key]) continue;
    seen[key] = Date.now();
    const when = days === 0 ? '🎉 <b>امروز</b>' : days === 1 ? 'فردا' : `${faNum(days)} روز دیگر`;
    const target = ev.type === 'birthday' && ev.title ? `تولد <b>${ev.title.replace(/^تولد\s*/, '')}</b>` : `<b>${ev.title}</b>`;
    const text =
      `${ev.emoji || '🎗️'} <b>یادآوری مناسبت</b>\n━━━━━━━━━━━━━━━\n` +
      `${target}\n📅 ${faNum(ev.day)} ${monthName(ev.month)} — ${when}\n` +
      (ev.note ? `\n📝 ${ev.note}\n` : '') +
      `\n👏 با یک پیام گرم، شادی را چند برابر کنیم.`;
    await fanout(actives, text, io, { onlyIfNotRecent: false });
  }
  mutate((s) => { s.daily.seen = seen; });
}

async function fanout(members, text, io, opts = {}) {
  for (const m of members) {
    try {
      await io.send(m.id, text);
    } catch { /* ignore individual failures */ }
  }
}

/* -------------------------------------------------------------------------- */
/*                          Broadcast queue (chunked)                         */
/* -------------------------------------------------------------------------- */

async function processBroadcastQueue(state, io) {
  if (!state.broadcast?.running) return;
  const b = state.broadcast;
  const targets = Array.isArray(b.queue) ? b.queue : [];
  if (!targets.length) {
    mutate((s) => { s.broadcast.running = false; s.broadcast.cursor = 0; }, 'broadcast');
    return;
  }
  if (b.cursor >= targets.length) {
    finishBroadcast(targets.length);
    return;
  }
  const batch = targets.slice(b.cursor, b.cursor + 8);
  let ok = 0;
  for (const id of batch) {
    try { await io.send(id, b.text); ok++; } catch { /* keep going */ }
  }
  const nextCursor = b.cursor + batch.length;
  mutate((s) => {
    s.broadcast.cursor = nextCursor;
    s.broadcast.okCount = (s.broadcast.okCount || 0) + ok;
  }, 'broadcast');
  if (nextCursor >= targets.length) finishBroadcast(targets.length);
}

function finishBroadcast(count) {
  mutate((s) => {
    s.broadcast.running = false;
    s.broadcast.history.unshift({
      id: s.broadcast.jobId || uid('bc'),
      text: s.broadcast.text || '',
      count,
      ok: s.broadcast.okCount || 0,
      at: Date.now(),
    });
    s.broadcast.history = s.broadcast.history.slice(0, 30);
    s.broadcast.queue = [];
    s.broadcast.cursor = 0;
    s.broadcast.okCount = 0;
  }, 'broadcast');
}
