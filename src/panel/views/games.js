/* ============================================================================
 * Games — quiz bank, leaderboard, awards, memory + riddles config
 * ========================================================================== */
import { h, faNum, timeAgo, truncate, uid, pick, shuffle } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState, mutate, addLog } from '../../core/store.js';
import { ctx } from '../context.js';
import {
  pageHead, card, empty, modal, field, textInput, textarea, toast, toastSuccess, confirmDialog,
  dataTable, avatar, sectionTitle, tabs, iconButton, select, switchControl,
} from '../ui.js';
import { MEDALS } from '../../config.js';
import { leaderboard, levelFor } from '../../core/points.js';

let tab = 'quiz';

export function gamesView() {
  const wrap = h('div.stack');
  const s = getState();
  wrap.appendChild(pageHead('بازی‌های خانواده', 'مسابقه، چیستان، حافظه و قصه‌سازی — همه از داخل ربات بله.', [
    h('button.btn.btn-ghost', { onclick: () => navigateDash() }, [icon('trophy', 15), 'جدول امتیاز']),
    h('button.btn.btn-primary', { onclick: () => openQuizForm() }, [icon('plus', 16), 'پرسش جدید']),
  ]));

  wrap.appendChild(h('div.grid.g4', [
    miniStat('پرسش‌های مسابقه', s.games.quiz.length, 'book', ''),
    miniStat('امتیاز کل خانواده', (s.games.scores || []).reduce((a, b) => a + b.points, 0), 'trophy', 'gold'),
    miniStat('نشان‌های اعطاشده', (s.games.awards || []).length, 'star', 'info'),
    miniStat('قصه‌های فعال', (s.games.stories || []).filter((x) => x.active).length, 'bookOpen', 'warn'),
  ]));

  wrap.appendChild(tabs([
    { id: 'quiz', label: 'بانک مسابقه', count: s.games.quiz.length },
    { id: 'board', label: 'جدول امتیاز' },
    { id: 'awards', label: 'نشان‌ها', count: (s.games.awards || []).length },
    { id: 'stories', label: 'قصه‌ها', count: (s.games.stories || []).length },
  ], tab, (id) => { tab = id; ctx.refresh && ctx.refresh(); }));

  if (tab === 'quiz') wrap.appendChild(quizTab());
  if (tab === 'board') wrap.appendChild(boardTab());
  if (tab === 'awards') wrap.appendChild(awardsTab());
  if (tab === 'stories') wrap.appendChild(storiesTab());
  return wrap;
}

function navigateDash() { ctx.refresh && ctx.refresh(); }

function miniStat(label, val, ico, tone) {
  return h('div.card.stat', [
    h('div.stat-top', [
      h('div', [h('div.val', faNum(val)), h('div.lbl', label)]),
      h('div.stat-ico' + (tone ? '.' + tone : ''), [icon(ico, 19)]),
    ]),
  ]);
}

function quizTab() {
  const s = getState();
  const c = h('div.stack');
  if (!s.games.quiz.length) {
    c.appendChild(empty({ emoji: '🧠', title: 'بانک مسابقه خالی است', text: 'پرسش‌هایی از خاطرات و فرهنگ خانواده بسازید؛ اعضا در ربات جواب می‌دهند و امتیاز می‌گیرند.', action: h('div.row.gap8.mt8', [
      h('button.btn.btn-primary.btn-sm', { onclick: () => openQuizForm() }, 'پرسش دستی'),
      h('button.btn.btn-soft.btn-sm', { onclick: () => seedQuiz() }, 'افزودن پرسش‌های نمونه'),
    ]) }));
    return c;
  }
  const table = dataTable({
    columns: [
      { label: 'پرسش', render: (q) => h('div', [h('b', { style: { fontSize: '12.5px' } }, truncate(q.question, 60)), h('div.tiny.faint', q.options?.join(' • ') || '')]) },
      { label: 'پاسخ', render: (q) => h('span.pill.ok', truncate(q.options?.[q.correctIndex] || '—', 22)) },
      { label: 'امتیاز', render: (q) => faNum(q.points || 10) },
      { label: 'وضعیت', render: (q) => h('span.pill' + (q.active === false ? '' : '.brand'), q.active === false ? 'غیرفعال' : 'فعال') },
      { label: 'عملیات', render: (q) => h('div.actions-cell', [
        iconButton('edit', 'ویرایش', () => openQuizForm(q)),
        iconButton(q.active === false ? 'play' : 'stop', q.active === false ? 'فعال‌سازی' : 'غیرفعال', () => { mutate((st) => { const x = st.games.quiz.find((y) => y.id === q.id); if (x) x.active = x.active === false; }, 'games'); ctx.refresh && ctx.refresh(); }),
        iconButton('trash', 'حذف', () => { mutate((st) => { st.games.quiz = st.games.quiz.filter((y) => y.id !== q.id); }, 'games'); toastSuccess('حذف شد.'); ctx.refresh && ctx.refresh(); }, 'btn-danger'),
      ]) },
    ],
    rows: s.games.quiz,
  });
  c.appendChild(table);
  c.appendChild(h('div.row.gap8', [
    h('button.btn.btn-primary.btn-sm', { onclick: () => openQuizForm() }, [icon('plus', 14), 'پرسش جدید']),
    h('button.btn.btn-soft.btn-sm', { onclick: () => seedQuiz() }, [icon('spark', 14), 'پرسش‌های نمونه']),
  ]));
  return c;
}

export function seedQuiz() {
  const samples = [
    { question: 'روز خانواده در کدام فصل بیشتر دور هم جمع می‌شوند؟', options: ['بهار', 'زمستان', 'تابستان', 'پاییز'], correctIndex: 0, points: 10 },
    { question: 'غذای محبوب مهمانی‌های خانواده چیست؟', options: ['قورمه‌سبزی', 'پیتزا', 'سوشی', 'کباب'], correctIndex: 0, points: 10 },
    { question: 'پدربزرگ اهل کدام تفریح بود؟', options: ['کوهنوردی', 'ماهیگیری', 'شعرخوانی', 'باغبانی'], correctIndex: 3, points: 15 },
    { question: 'چه کسی عکاس خانواده است؟', options: ['محمد', 'سارا', 'علی', 'زهرا'], correctIndex: 0, points: 10 },
    { question: 'شب یلدا چه چیزی سر سفره هست؟', options: ['هندوانه و انار', 'کیک', 'آش', 'پیتزا'], correctIndex: 0, points: 5 },
  ];
  mutate((s) => {
    for (const q of samples) {
      s.games.quiz.push({ ...q, id: uid('q'), active: true, createdAt: Date.now(), createdBy: ctx.user?.name || 'panel' });
    }
  }, 'games');
  toastSuccess(`${faNum(samples.length)} پرسش نمونه اضافه شد.`);
  ctx.refresh && ctx.refresh();
}

function openQuizForm(existing) {
  const q = existing || {};
  const isNew = !existing;
  const questionI = textarea({ value: q.question || '', rows: 2, placeholder: 'متن پرسش…' });
  const optInputs = [0, 1, 2, 3].map((i) => textInput({ value: q.options?.[i] || '', placeholder: `گزینهٔ ${faNum(i + 1)}` }));
  const correctSel = select({ value: q.correctIndex ?? 0, options: [0, 1, 2, 3].map((i) => ({ value: i, label: `گزینهٔ ${faNum(i + 1)}` })) });
  const pointsI = h('input.input', { type: 'number', value: q.points || 10, min: 1, max: 100 });
  const explI = textInput({ value: q.explanation || '', placeholder: 'توضیح پاسخ (اختیاری)' });
  const body = h('div.form-grid');
  body.append(
    field({ label: 'متن پرسش', input: questionI, full: true }),
    ...optInputs.map((inp, i) => field({ label: `گزینهٔ ${faNum(i + 1)}`, input: inp })),
    field({ label: 'پاسخ درست', input: correctSel }),
    field({ label: 'امتیاز', input: pointsI }),
    field({ label: 'توضیح', input: explI, full: true }),
  );
  const mo = modal({
    title: isNew ? 'پرسش جدید' : 'ویرایش پرسش', wide: true, body,
    footer: [
      h('button.btn.btn-ghost', { onclick: () => mo.close() }, 'انصراف'),
      h('button.btn.btn-primary', { onclick: () => {
        const question = questionI.value.trim();
        const options = optInputs.map((i) => i.value.trim()).filter(Boolean);
        if (question.length < 5) return toast('متن پرسش کوتاه است.', { type: 'error' });
        if (options.length < 2) return toast('حداقل دو گزینه لازم است.', { type: 'error' });
        const correctIndex = Math.min(Number(correctSel.value), options.length - 1);
        mutate((s) => {
          if (isNew) s.games.quiz.push({ id: uid('q'), question, options, correctIndex, points: Number(pointsI.value) || 10, explanation: explI.value, active: true, createdAt: Date.now() });
          else Object.assign(q, { question, options, correctIndex, points: Number(pointsI.value), explanation: explI.value });
        }, 'games');
        toastSuccess('پرسش ذخیره شد.');
        mo.close(); ctx.refresh && ctx.refresh();
      } }, 'ذخیره'),
    ],
  });
}

function boardTab() {
  const s = getState();
  const rows = (s.games.scores || []).slice().sort((a, b) => b.points - a.points);
  if (!rows.length) return empty({ emoji: '🏆', title: 'هنوز امتیازی ثبت نشده', text: 'اعضا با بازی در ربات امتیاز می‌گیرند.' });
  const grid = h('div.stack');
  // podium
  const top3 = rows.slice(0, 3);
  const podium = h('div.grid.g3');
  for (const [i, r] of top3.entries()) {
    const m = s.members.find((x) => String(x.id) === String(r.memberId));
    podium.appendChild(h('div.card.center', { style: { paddingTop: '22px' } }, [
      h('div', { style: { fontSize: '26px' } }, ['🥇', '🥈', '🥉'][i]),
      avatar(m?.name || 'عضو', 'xl'),
      h('b', { style: { display: 'block', marginTop: '8px', fontSize: '14px' } }, m?.name || 'عضو'),
      h('div.tiny.faint', m?.relation || 'عضو خانواده'),
      h('div.pill.gold.mt8', `${faNum(r.points)} امتیاز`),
      h('div.tiny.faint.mt8', `${levelFor(r.points).emoji} ${levelFor(r.points).label}`),
    ]));
  }
  grid.appendChild(podium);
  grid.appendChild(dataTable({
    columns: [
      { label: '#', render: (r) => { const idx = rows.indexOf(r) + 1; return h('b', ['🥇', '🥈', '🥉'][idx - 1] || faNum(idx)); } },
      { label: 'عضو', render: (r) => { const m = s.members.find((x) => String(x.id) === String(r.memberId)); return h('div.cell-main', [avatar(m?.name || 'عضو', 'sm'), h('b', m?.name || 'عضو')]); } },
      { label: 'امتیاز', render: (r) => h('b.nums', faNum(r.points)) },
      { label: 'بازی‌ها', render: (r) => faNum(r.plays || 0) },
      { label: 'سطح', render: (r) => h('span.pill', `${levelFor(r.points).emoji} ${levelFor(r.points).label}`) },
      { label: 'آخرین بازی', render: (r) => h('span.tiny.faint', r.updatedAt ? timeAgo(r.updatedAt) : '—') },
      { label: 'عملیات', render: (r) => iconButton('refresh', 'صفر کردن', async () => { if (await confirmDialog({ title: 'صفر کردن امتیاز', message: 'امتیاز این عضو صفر شود؟', danger: true })) { mutate((st) => { const x = st.games.scores.find((y) => y.memberId === r.memberId); if (x) { x.points = 0; x.plays = 0; } }, 'games'); ctx.refresh && ctx.refresh(); } }, 'btn-danger') },
    ],
    rows,
  }));
  return grid;
}

function awardsTab() {
  const s = getState();
  const awards = (s.games.awards || []).slice().reverse();
  if (!awards.length) return empty({ emoji: '🏅', title: 'نشانی اعطا نشده', text: 'با بازی اعضا، نشان‌های خودکار داده می‌شود.' });
  return dataTable({
    columns: [
      { label: 'عضو', render: (a) => { const m = s.members.find((x) => String(x.id) === String(a.memberId)); return h('div.cell-main', [avatar(m?.name || 'عضو', 'sm'), h('b', m?.name || 'عضو')]); } },
      { label: 'امتیاز', render: (a) => h('span.pill.gold', '+' + faNum(a.points)) },
      { label: 'بابت', render: (a) => a.label || a.reason },
      { label: 'زمان', render: (a) => h('span.tiny.faint', timeAgo(a.at)) },
    ],
    rows: awards.slice(0, 80),
  });
}

function storiesTab() {
  const s = getState();
  const stories = (s.games.stories || []).slice().reverse();
  if (!stories.length) return empty({ emoji: '📖', title: 'قصه‌ای شروع نشده', text: 'اعضا از منوی بازی، قصه‌سازی خانوادگی را شروع می‌کنند.' });
  return h('div.grid.g2', stories.map((st) => card({
    title: truncate(st.seed, 40), iconName: 'bookOpen',
    action: h('span.pill' + (st.active ? '.brand' : ''), st.active ? 'فعال' : 'پایان‌یافته'),
    body: h('div', [
      ...st.parts.slice(-4).map((p) => h('div', { style: { padding: '5px 0', borderBottom: '1px dashed var(--line)' } }, [h('b.small', p.by + ': '), h('span.small', p.text)])),
      h('div.row.between.mt8', [
        h('span.tiny.faint', `${faNum(st.parts.length)} بخش`),
        h('div.row.gap4', [
          h('button.btn.btn-xs.btn-ghost', { onclick: () => { mutate((x) => { const y = x.games.stories.find((z) => z.id === st.id); if (y) y.active = !y.active; }, 'games'); ctx.refresh && ctx.refresh(); } }, st.active ? 'پایان' : 'فعال'),
          h('button.btn.btn-xs.btn-danger.btn-icon', { onclick: () => { mutate((x) => { x.games.stories = x.games.stories.filter((z) => z.id !== st.id); }, 'games'); ctx.refresh && ctx.refresh(); } }, [icon('trash', 12)]),
        ]),
      ]),
    ]),
  })));
}
