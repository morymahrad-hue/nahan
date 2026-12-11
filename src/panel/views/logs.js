/* ============================================================================
 * Logs + bot chat transcript
 * ========================================================================== */
import { h, faNum, clock, timeAgo, jalaliDateString } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState, mutate } from '../../core/store.js';
import { ctx } from '../context.js';
import { pageHead, card, empty, tabs, toast, download, searchInput, select } from '../ui.js';

let tab = 'logs';
let levelFilter = 'all';
let sourceFilter = 'all';
let q = '';

export function logsView() {
  const s = getState();
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('گزارش فعالیت', 'همهٔ رویدادهای سیستم، پیام‌های ربات و گفتگوها.', [
    h('button.btn.btn-ghost', { onclick: () => downloadLogs() }, [icon('download', 15), 'دانلود']),
    h('button.btn.btn-danger', { onclick: () => { mutate((st) => { st.logs.lines = []; st.ui.botChat = []; }, 'logs'); toast('گزارش‌ها پاک شد.', { type: 'warn' }); ctx.refresh && ctx.refresh(); } }, [icon('trash', 15), 'پاک‌سازی']),
  ]));

  const lines = s.logs.lines;
  wrap.appendChild(h('div.stat-strip', [
    h('div', [h('b', faNum(lines.length)), h('span', 'رویداد')]),
    h('div', [h('b', faNum(lines.filter((l) => l.level === 'error').length)), h('span', 'خطا')]),
    h('div', [h('b', faNum(s.ui.botChat.length)), h('span', 'پیام ربات')]),
    h('div', [h('b', faNum(lines.filter((l) => l.level === 'success').length)), h('span', 'موفق')]),
  ]));

  wrap.appendChild(tabs([
    { id: 'logs', label: 'رویدادهای سیستم', count: lines.length },
    { id: 'chat', label: 'گفتگوی ربات', count: s.ui.botChat.length },
  ], tab, (id) => { tab = id; ctx.refresh && ctx.refresh(); }));

  if (tab === 'logs') wrap.appendChild(logsTab(s));
  else wrap.appendChild(chatTab(s));
  return wrap;
}

function logsTab(s) {
  const sources = [...new Set(s.logs.lines.map((l) => l.source))];
  const bar = h('div.toolbar', [
    searchInput('جستجو در گزارش‌ها…', (v) => { q = v; ctx.refresh && ctx.refresh(); }),
    select({ value: levelFilter, options: [{ value: 'all', label: 'همه سطح‌ها' }, { value: 'info', label: 'Info' }, { value: 'success', label: 'Success' }, { value: 'warn', label: 'Warn' }, { value: 'error', label: 'Error' }], onchange: (e) => { levelFilter = e.target.value; ctx.refresh && ctx.refresh(); } }),
    select({ value: sourceFilter, options: [{ value: 'all', label: 'همه منابع' }, ...sources.map((x) => ({ value: x, label: x }))], onchange: (e) => { sourceFilter = e.target.value; ctx.refresh && ctx.refresh(); } }),
    h('div.grow'),
    h('span.pill', `${faNum(filtered(s).length)} رکورد`),
  ]);
  const filteredLines = filtered(s);
  const box = h('div.card', { style: { maxHeight: '600px', overflow: 'auto', padding: '10px 14px' } });
  if (!filteredLines.length) box.appendChild(empty({ emoji: '📋', title: 'رویدادی نیست', text: 'با روشن‌کردن ربات یا انجام کارها، رویدادها اینجا ثبت می‌شوند.' }));
  for (const l of filteredLines.slice().reverse().slice(0, 400)) {
    box.appendChild(h('div.log-line', [
      h('span.lvl.' + l.level, l.level),
      h('span.src', l.source),
      h('span.msg', l.message),
      h('span.t', clock(l.at)),
    ]));
  }
  return h('div.stack', [bar, box]);
}

function filtered(s) {
  return s.logs.lines.filter((l) => {
    if (levelFilter !== 'all' && l.level !== levelFilter) return false;
    if (sourceFilter !== 'all' && l.source !== sourceFilter) return false;
    if (q && !l.message.toLowerCase().includes(q.toLowerCase()) && !l.source.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });
}

function chatTab(s) {
  const box = h('div.chat-box', { style: { height: 'min(620px,72vh)' } });
  const body = h('div.chat.grow');
  if (!s.ui.botChat.length) {
    body.appendChild(empty({ emoji: '💬', title: 'گفتگویی ثبت نشده', text: 'به‌محض پیام دادن اعضا، همهٔ گفتگوها اینجا نمایش داده می‌شود.' }));
  }
  for (const m of s.ui.botChat.slice(-200)) {
    body.appendChild(h('div.bubble.' + (m.direction === 'out' ? 'us' : 'them'), [
      m.direction === 'in' ? h('div', { style: { fontSize: '10px', opacity: .7, marginBottom: '2px' } }, m.name) : null,
      m.text,
      h('div.meta', [clock(m.at)]),
    ]));
  }
  setTimeout(() => { body.scrollTop = body.scrollHeight; }, 40);
  box.appendChild(body);
  return box;
}

function downloadLogs() {
  const s = getState();
  const text = s.logs.lines.map((l) => `[${new Date(l.at).toISOString()}] ${l.level.toUpperCase()} (${l.source}) ${l.message}`).join('\n');
  download(`logs-${Date.now()}.txt`, text, 'text/plain;charset=utf-8');
  toast('فایل گزارش دانلود شد.', { type: 'success' });
}
