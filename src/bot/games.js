/* ============================================================================
 * Family games: quiz, guess-the-member, emoji memory, riddle, story chain
 * ========================================================================== */

import { mutate, addLog } from '../core/store.js';
import { toBaleKeyboard } from '../core/bale.js';
import { faNum, uid, pick, shuffle, truncate, enNum } from '../core/util.js';
import { medalFor } from '../core/points.js';

function normalizeNameLocal(s) {
  return String(s || '').trim().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').replace(/[.,،!?؟«»"']/g, '').toLowerCase();
}

const SESS = new Map(); // memberId -> { game, data, at }

function keyOf(user) { return String(user.member?.id || user.id); }

export function getSessionFor(user) {
  const s = SESS.get(keyOf(user));
  if (s && Date.now() - s.at > 15 * 60e3) { SESS.delete(keyOf(user)); return null; }
  return s || null;
}

function setSession(user, data) {
  SESS.set(keyOf(user), { ...data, at: Date.now() });
}

function clearSessionFor(user) { SESS.delete(keyOf(user)); }

export async function showGamesMenu(state, user, chatId, reply) {
  const scores = (state.games.scores || []).slice().sort((a, b) => b.points - a.points);
  const mine = scores.find((s) => String(s.memberId) === keyOf(user));
  const top = scores[0];
  const topName = top ? (state.members.find((m) => String(m.id) === String(top.memberId))?.name || '—') : '—';
  const text =
    `🎮 <b>بازی‌های خانواده</b>\n` +
    `━━━━━━━━━━━━━━━\n` +
    `🏆 قهرمان فعلی: ${topName} (${faNum(top?.points || 0)} امتیاز)\n` +
    `🎯 امتیاز شما: ${faNum(mine?.points || 0)}\n` +
    `━━━━━━━━━━━━━━━\n` +
    `یکی را انتخاب کنید:`;
  const kb = toBaleKeyboard([
    [{ text: '🧠 مسابقه خانواده', cb: 'game:quiz' }],
    [{ text: '🕵️ این کیه؟', cb: 'game:guess' }, { text: '🧩 چیستان', cb: 'game:riddle' }],
    [{ text: '🧠 حافظهٔ تصویری', cb: 'game:memory' }],
    [{ text: '📖 قصه‌سازی خانوادگی', cb: 'game:story' }],
    [{ text: '🏅 جدول امتیازها', cb: 'game:scores' }],
    [{ text: '⬅️ بازگشت', cb: 'menu:home' }],
  ]);
  await reply(chatId, text, { keyboard: kb });
}

/* -------------------------------------------------------------------------- */
/*                                   Quiz                                     */
/* -------------------------------------------------------------------------- */

async function startQuiz(state, user, chatId, reply) {
  const pool = (state.games.quiz || []).filter((q) => q.active !== false && q.question && Array.isArray(q.options) && q.options.length >= 2);
  if (!pool.length) {
    await reply(chatId, '🧠 هنوز پرسشی در بانک مسابقه نیست.\nادمین می‌تواند از پنل، پرسش‌ها را اضافه کند.', { keyboard: toBaleKeyboard([[{ text: '⬅️ بازگشت', cb: 'menu:games' }]]) });
    return;
  }
  const q = pick(pool);
  const opts = q.options.slice(0, 4);
  setSession(user, { game: 'quiz', qid: q.id });
  const rows = opts.map((opt, i) => [{ text: truncate(opt, 40), cb: `game:quiz:${i}` }]);
  rows.push([{ text: '⏭ پرسش دیگر', cb: 'game:quiz' }]);
  rows.push([{ text: '⬅️ منوی بازی‌ها', cb: 'menu:games' }]);
  await reply(chatId, `🧠 <b>مسابقهٔ خانواده</b>\n━━━━━━━━━━━━━━━\n${q.question}\n\n<i>امتیاز این پرسش: ${faNum(q.points || 10)}</i>`, { keyboard: toBaleKeyboard(rows) });
}

function answerQuiz(state, user, chatId, idx, reply, message, opts = {}) {
  const s = getSessionFor(user);
  if (!s || s.game !== 'quiz') {
    return reply(chatId, 'این پرسش منقضی شده است. دوباره از منوی بازی‌ها شروع کنید.', { keyboard: toBaleKeyboard([[{ text: '🎮 بازی‌ها', cb: 'menu:games' }]]) });
  }
  const q = state.games.quiz.find((x) => x.id === s.qid);
  clearSessionFor(user);
  if (!q) return reply(chatId, 'پرسش پیدا نشد.');
  const selected = q.options[Number(idx)];
  const correct = selected === q.options[q.correctIndex];
  if (correct) {
    awardPoints(state, user, q.points || 10, 'quiz', `پاسخ درست: ${truncate(q.question, 30)}`);
    return reply(chatId, message || 'quizCorrect', { keyboard: toBaleKeyboard([[{ text: '🧠 پرسش بعدی', cb: 'game:quiz' }, { text: '🏅 امتیازها', cb: 'game:scores' }]]) });
  }
  return reply(chatId, message || 'quizWrong', { keyboard: toBaleKeyboard([[{ text: '🔁 پرسش دیگر', cb: 'game:quiz' }, { text: '🏅 امتیازها', cb: 'game:scores' }]]) });
}

function buildQuizFeedback(state, user, idx, correct) {
  const q = state.games.quiz.find((x) => x.id === getSessionFor(user)?.qid);
  if (!q) return correct ? '✅ درست بود!' : '❌ اشتباه بود.';
  if (correct) {
    return `✅ <b>آفرین!</b> پاسخ درست بود.\n+${faNum(q.points || 10)} امتیاز به شما اضافه شد.`;
  }
  const right = q.options[q.correctIndex];
  return `❌ پاسخ درست: <b>${right}</b>\n${q.explanation ? '📘 ' + q.explanation : 'دفعهٔ بعد حتماً! 🌱'}`;
}

/* -------------------------------------------------------------------------- */
/*                               Guess member                                 */
/* -------------------------------------------------------------------------- */

async function startGuess(state, user, chatId, reply) {
  const active = state.members.filter((m) => m.status === 'active' && m.name);
  if (active.length < 3) return reply(chatId, '🕵️ برای این بازی حداقل سه عضو فعال لازم است.');
  const target = pick(active);
  const facts = [];
  if (target.relation) facts.push(`نسبت: ${target.relation}`);
  if (target.birthdayLabel) facts.push(`متولد ${target.birthdayLabel}`);
  if (target.bio) facts.push(`سرنخ: «${truncate(target.bio, 40)}»`);
  if (!facts.length) facts.push(`حرف اول نام: «${target.name[0]}»`);
  setSession(user, { game: 'guess', targetId: String(target.id) });
  await reply(chatId, `🕵️ <b>این کیه؟</b>\n━━━━━━━━━━━━━━━\n${facts.join('\n')}\n\nنام او را بنویسید. (برای انصراف «لغو»)`, { keyboard: toBaleKeyboard([[{ text: '⏭ فرد بعدی', cb: 'game:guess' }, { text: '⬅️ منوی بازی‌ها', cb: 'menu:games' }]]) });
}

async function answerGuess(state, user, chatId, text, reply) {
  const s = getSessionFor(user);
  if (!s || s.game !== 'guess') return false;
  const target = state.members.find((m) => String(m.id) === s.targetId);
  clearSessionFor(user);
  if (!target) return false;
  const ok = normalizeNameLocal(text).includes(normalizeNameLocal(target.name)) || normalizeNameLocal(target.name).includes(normalizeNameLocal(text));
  if (ok) {
    awardPoints(state, user, 8, 'guess', 'حدس درست عضو خانواده');
    await reply(chatId, `✅ درست بود! <b>${target.name}</b> 🌟\n+${faNum(8)} امتیاز`, { keyboard: toBaleKeyboard([[{ text: '🕵️ نفر بعدی', cb: 'game:guess' }, { text: '🏅 امتیازها', cb: 'game:scores' }]]) });
  } else {
    await reply(chatId, `❌ نه، او <b>${target.name}</b> بود.\n${target.relation ? `نسبت: ${target.relation}` : ''}\nدفعهٔ بعد بهتر! 🌱`, { keyboard: toBaleKeyboard([[{ text: '🕵️ دوباره', cb: 'game:guess' }, { text: '⬅️ منوی بازی‌ها', cb: 'menu:games' }]]) });
  }
  return true;
}

/* -------------------------------------------------------------------------- */
/*                                  Riddle                                    */
/* -------------------------------------------------------------------------- */

const RIDDLES = [
  { q: 'آن چیست که هرچه از آن بگیری، بیشتر می‌شود؟', a: ['چاه', 'چاه آب', 'گودال'], hint: 'در حیاط خانهٔ قدیمی هم بود' },
  { q: 'آن چیست که سر ندارد اما کلاه دارد؟', a: ['قارچ', 'میخ', 'پیچ'], hint: 'در آشپزخانه پیدایش می‌کنی' },
  { q: 'دو مادر و دو دختر با هم به مهمانی رفتند، سه نفر بودند. چطور؟', a: ['مادربزرگ مادر دختر', 'مادربزرگ، مادر، دختر', 'سه نسل'], hint: 'سه نسل خانواده' },
  { q: 'آن چیست که وقتی پر می‌شود، سبک‌تر می‌شود؟', a: ['بادکنک', 'بالون'], hint: 'در تولدها دیده می‌شود' },
  { q: 'خانه‌ای که هرچه بزرگ‌تر شود، کوچک‌تر به نظر می‌رسد چیست؟', a: ['سایه', 'عکس'], hint: 'در عکس‌های خانوادگی' },
];

async function startRiddle(state, user, chatId, reply) {
  const r = pick(RIDDLES);
  setSession(user, { game: 'riddle', answer: r.a, hint: r.hint });
  await reply(chatId, `🧩 <b>چیستان خانواده</b>\n━━━━━━━━━━━━━━━\n${r.q}\n\nپاسخ را بنویسید. اگر گیر کردید دکمهٔ راهنما را بزنید.`, { keyboard: toBaleKeyboard([[{ text: '💡 راهنما', cb: 'game:riddle:hint' }], [{ text: '⬅️ منوی بازی‌ها', cb: 'menu:games' }]]) });
}

function answerRiddle(user, chatId, text, reply) {
  const s = getSessionFor(user);
  if (!s || s.game !== 'riddle') return false;
  const ok = s.answer.some((a) => normalizeNameLocal(a) === normalizeNameLocal(text) || normalizeNameLocal(text).includes(normalizeNameLocal(a)));
  clearSessionFor(user);
  if (ok) {
    awardPoints(user, 7, 'riddle', 'چیستان درست');
    return reply(chatId, `✅ آفرین! پاسخ درست بود. +${faNum(7)} امتیاز`, { keyboard: toBaleKeyboard([[{ text: '🧩 چیستان بعدی', cb: 'game:riddle' }, { text: '🏅 امتیازها', cb: 'game:scores' }]]) });
  }
  return reply(chatId, `❌ نه، پاسخ این بود: <b>${s.answer[0]}</b>\n${s.hint ? '💡 ' + s.hint : ''}`, { keyboard: toBaleKeyboard([[{ text: '🧩 چیستان بعدی', cb: 'game:riddle' }]]) });
}

/* -------------------------------------------------------------------------- */
/*                                Emoji memory                                */
/* -------------------------------------------------------------------------- */

const EMOJIS = ['🌿', '🍎', '🌞', '🐈', '☕️', '🎈', '🍰', '🌸', '📚', '🎵'];

async function startMemory(state, user, chatId, reply) {
  const seq = shuffle(EMOJIS).slice(0, 4);
  const shown = seq.join(' ');
  const askIdx = 1 + Math.floor(Math.random() * 3);
  const options = shuffle([seq[askIdx], ...shuffle(EMOJIS.filter((e) => !seq.includes(e))).slice(0, 3)]);
  setSession(user, { game: 'memory', correct: seq[askIdx] });
  await reply(
    chatId,
    `🧠 <b>حافظهٔ تصویری</b>\n━━━━━━━━━━━━━━━\nبه این ترتیب دقت کنید:\n\n<b>${shown}</b>\n\n👆 ایموجی شمارهٔ <b>${faNum(askIdx + 1)}</b> کدام بود؟`,
    { keyboard: toBaleKeyboard(options.map((o, i) => [{ text: o, cb: `game:memory:${i}` }]).concat([[{ text: '⬅️ منوی بازی‌ها', cb: 'menu:games' }]])) }
  );
  // keep options in session
  const s = SESS.get(keyOf(user));
  if (s) s.options = options;
}

function answerMemory(state, user, chatId, idx, reply) {
  const s = getSessionFor(user);
  if (!s || s.game !== 'memory') return reply(chatId, 'این بازی منقضی شده است.', { keyboard: toBaleKeyboard([[{ text: '🎮 بازی‌ها', cb: 'menu:games' }]]) });
  clearSessionFor(user);
  const selected = s.options?.[Number(idx)];
  if (selected === s.correct) {
    awardPoints(state, user, 6, 'memory', 'حافظهٔ تصویری');
    return reply(chatId, `✅ درست بود! +${faNum(6)} امتیاز`, { keyboard: toBaleKeyboard([[{ text: '🧠 دور بعد', cb: 'game:memory' }, { text: '🏅 امتیازها', cb: 'game:scores' }]]) });
  }
  return reply(chatId, `❌ نه، درستش ${s.correct} بود.`, { keyboard: toBaleKeyboard([[{ text: '🧠 دور بعد', cb: 'game:memory' }]]) });
}

/* -------------------------------------------------------------------------- */
/*                                Story chain                                 */
/* -------------------------------------------------------------------------- */

const STORY_SEEDS = [
  'یک شب زمستانی در خانهٔ پدربزرگ، همه دور کرسی جمع شده بودند که…',
  'مادربزرگ گفت: «من از یک سفر عجیب برگشتم…»',
  'در عروسی دخترخاله، اتفاقی افتاد که هیچ‌کس انتظارش را نداشت…',
  'پیدا شدن آلبوم عکس قدیمی در انباری، شروع ماجرای عجیبی بود…',
];

async function startStory(state, user, chatId, reply) {
  const existing = state.games.stories?.find((s) => s.active);
  const seed = existing?.seed || pick(STORY_SEEDS);
  setSession(user, { game: 'story' });
  await reply(
    chatId,
    `📖 <b>قصه‌سازی خانوادگی</b>\n━━━━━━━━━━━━━━━\n${seed}\n\nادامهٔ قصه را بنویس. یکی یکی همه اضافه می‌کنیم و آخر یک قصهٔ خانوادگی می‌شود! ✍️`,
    { keyboard: toBaleKeyboard([[{ text: '📜 خواندن قصهٔ فعلی', cb: 'game:story:read' }], [{ text: '⬅️ منوی بازی‌ها', cb: 'menu:games' }]]) }
  );
}

function appendStory(state, user, text, chatId, reply) {
  const s = getSessionFor(user);
  if (!s || s.game !== 'story') return false;
  clearSessionFor(user);
  let story = state.games.stories?.find((x) => x.active);
  mutate((st) => {
    st.games.stories = st.games.stories || [];
    if (!story) {
      story = { id: uid('story'), seed: pick(STORY_SEEDS), parts: [], active: true, createdAt: Date.now() };
      st.games.stories.push(story);
      story = st.games.stories[st.games.stories.length - 1];
    }
    const target = st.games.stories.find((x) => x.id === story.id);
    target.parts.push({ by: user.member?.name || 'عضو', text: text.slice(0, 400), at: Date.now() });
  }, 'story');
  awardPoints(state, user, 4, 'story', 'سهیم شدن در قصهٔ خانواده');
  reply(chatId, `📖 قصه ادامه پیدا کرد! +${faNum(4)} امتیاز\n\n🖊 <b>${user.member?.name || 'شما'}</b>: ${truncate(text, 200)}`, { keyboard: toBaleKeyboard([[{ text: '📜 خواندن کل قصه', cb: 'game:story:read' }, { text: '✍️ ادامه می‌دهم', cb: 'game:story' }]]) });
  return true;
}

/* -------------------------------------------------------------------------- */
/*                                 Scores                                     */
/* -------------------------------------------------------------------------- */

export async function showScores(state, user, chatId, reply) {
  const rows = (state.games.scores || []).slice().sort((a, b) => b.points - a.points).slice(0, 10);
  if (!rows.length) return reply(chatId, '🏅 هنوز امتیازی ثبت نشده. اولین بازی را شروع کنید!', { keyboard: toBaleKeyboard([[{ text: '🎮 بازی‌ها', cb: 'menu:games' }]]) });
  const medals = ['🥇', '🥈', '🥉'];
  const lines = rows.map((r, i) => {
    const m = state.members.find((x) => String(x.id) === String(r.memberId));
    return `${medals[i] || faNum(i + 1) + '.'} ${m?.name || 'عضو'} — <b>${faNum(r.points)}</b>`;
  });
  await reply(chatId, `🏅 <b>جدول امتیازهای خانواده</b>\n━━━━━━━━━━━━━━━\n${lines.join('\n')}`, { keyboard: toBaleKeyboard([[{ text: '🎮 بازی‌ها', cb: 'menu:games' }]]) });
}

/* -------------------------------------------------------------------------- */
/*                              Public exports                                */
/* -------------------------------------------------------------------------- */

export async function awardPoints(state, user, points, reason, label) {
  const memberId = keyOf(user);
  mutate((s) => {
    s.games.scores = s.games.scores || [];
    let rec = s.games.scores.find((x) => String(x.memberId) === memberId);
    if (!rec) { rec = { memberId, points: 0, plays: 0, updatedAt: Date.now(), history: [] }; s.games.scores.push(rec); }
    rec.points += points;
    rec.plays += 1;
    rec.updatedAt = Date.now();
    rec.history = rec.history || [];
    rec.history.push({ at: rec.updatedAt, points, reason, label });
    if (rec.history.length > 100) rec.history.shift();
    s.games.awards.push({ id: uid('aw'), memberId, points, reason, label, at: Date.now() });
    if (s.games.awards.length > 500) s.games.awards.shift();
    const member = s.members.find((m) => String(m.id) === memberId);
    if (member) {
      member.medals = member.medals || [];
      const m = medalFor(rec.points, reason);
      if (m && !member.medals.some((x) => x.id === m)) member.medals.push({ id: m, at: Date.now(), by: 'games' });
    }
  }, 'games');
  addLog('info', 'games', `${user.member?.name || 'عضو'} +${points} (${label})`);
  const rec = state.games.scores.find((x) => String(x.memberId) === memberId);
  return rec?.points || points;
}

export async function handleText(state, user, sender, chatId, text, reply) {
  const s = getSessionFor(user);
  if (!s) return false;
  const t = String(text || '').trim();
  if (!t) return false;
  if (t === 'لغو' || t === 'انصراف' || t === 'منو') {
    clearSessionFor(user);
    return false;
  }
  if (s.game === 'guess') return answerGuess(state, user, chatId, t, reply);
  if (s.game === 'riddle') return answerRiddle(user, chatId, t, reply);
  if (s.game === 'story') return appendStory(state, user, t, chatId, reply);
  if (s.game === 'quiz') {
    // allow typing the answer text instead of clicking
    const q = state.games.quiz.find((x) => x.id === s.qid);
    if (q) {
      const idx = q.options.findIndex((o) => normalizeNameLocal(o) === normalizeNameLocal(t));
      if (idx >= 0) return answerQuiz(state, user, chatId, idx, reply, buildQuizFeedback(state, user, idx, true));
    }
    return false;
  }
  return false;
}

export async function handleCallback(state, user, sender, chatId, data, reply) {
  const parts = data.split(':');
  const game = parts[1];
  if (game === 'quiz') {
    if (parts.length === 3) {
      const s = getSessionFor(user);
      const idx = Number(parts[2]);
      const q = s ? state.games.quiz.find((x) => x.id === s.qid) : null;
      const correct = q ? q.options[idx] === q.options[q.correctIndex] : false;
      const feedback = buildQuizFeedback(state, user, idx, correct);
      await answerQuiz(state, user, chatId, idx, reply, feedback);
      return true;
    }
    return startQuiz(state, user, chatId, reply), true;
  }
  if (game === 'guess') return startGuess(state, user, chatId, reply), true;
  if (game === 'riddle') {
    if (parts[2] === 'hint') {
      const s = getSessionFor(user);
      if (!s || s.game !== 'riddle') return reply(chatId, 'چیستانی در جریان نیست. دوباره شروع کنید.'), true;
      return reply(chatId, `💡 راهنما: ${s.hint || 'به اطراف خانه فکر کن!'}`), true;
    }
    return startRiddle(state, user, chatId, reply), true;
  }
  if (game === 'memory') {
    if (parts.length === 3) {
      await answerMemory(state, user, chatId, parts[2], reply);
      return true;
    }
    return startMemory(state, user, chatId, reply), true;
  }
  if (game === 'story') {
    if (parts[2] === 'read') {
      const story = state.games.stories?.find((x) => x.active);
      if (!story) return reply(chatId, 'هنوز قصه‌ای شروع نشده! 📖'), true;
      const body = [story.seed, ...story.parts.map((p) => `🖊 ${p.by}: ${p.text}`)].join('\n\n');
      return reply(chatId, `📜 <b>قصهٔ خانواده</b>\n━━━━━━━━━━━━━━━\n${truncate(body, 3500)}`), true;
    }
    return startStory(state, user, chatId, reply), true;
  }
  if (game === 'scores') return showScores(state, user, chatId, reply), true;
  return false;
}

// compatibility export used by commands.js
export { startQuiz };
