/* ============================================================================
 * Export the bot blueprint as runnable code
 * ----------------------------------------------------------------------------
 * Users asked to "code the bot from the panel": this module turns the live
 * panel state (menu, texts, quiz, members, settings) into a self-contained,
 * deployable bot script so the same family bot can also run on a server or a
 * Cloudflare Worker for true 24/7 uptime.
 * ========================================================================== */

import { APP, RELATION_OPTIONS } from '../config.js';

function js(v) { return JSON.stringify(v, null, 2); }

/** A Node.js long-polling bot (Bale) generated from current panel state. */
export function generateNodeBot(state) {
  const cfg = {
    token: 'YOUR_BOT_TOKEN',
    ownerId: state.secrets.ownerId || 'YOUR_NUMERIC_ID',
    botName: state.settings.botName,
    requireApproval: state.settings.requireApproval !== false,
    welcomeText: state.settings.welcomeText,
    pendingText: state.settings.pendingText,
    approvedText: state.settings.approvedText,
    rejectedText: state.settings.rejectedText,
    relationships: RELATION_OPTIONS,
    quiz: state.games.quiz.map((q) => ({ question: q.question, options: q.options, correctIndex: q.correctIndex, points: q.points || 10 })),
    events: state.events.map((e) => ({ type: e.type, title: e.title, month: e.month, day: e.day, emoji: e.emoji || '🎗️' })),
  };
  return `#!/usr/bin/env node
/**
 * ${APP.name} — ${APP.name}
 * ربات کامل خانواده، تولیدشده از پنل مدیریت.
 * ----------------------------------------------------------------------------
 * اجرا:
 *   1) توکن ربات و آیدی عددی مالک را در CONFIG پایین بگذارید.
 *   2) node family-bot.mjs
 *   3) همین فایل را روی هر سروری (VPS، Render، Railway، یا Worker) اجرا کنید
 *      تا ربات به‌صورت ۲۴ ساعته و مستقل از مرورگر کار کند.
 * ----------------------------------------------------------------------------
 * این فایل هیچ وابستگی خارجی ندارد (Node 18+).
 */
const CONFIG = ${js(cfg)};

const API = 'https://tapi.bale.ai/bot' + CONFIG.token;
const members = new Map();   // id -> {name, relation, status, role}
const pending = new Map();   // id -> request
const sessions = new Map();  // id -> {step, data}

const relKey = () => CONFIG.relationships.join(' | ');

async function api(method, body = {}) {
  const res = await fetch(\`\${API}/\${method}\`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.description || 'Bale API error');
  return data.result;
}
const send = (chatId, text, keyboard) =>
  api('sendMessage', { chat_id: String(chatId), text, ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}) });

const menu = () => [
  [{ text: '🎉 مناسبت‌ها', callback_data: 'menu:events' }, { text: '👪 خانواده', callback_data: 'menu:family' }],
  [{ text: '🎮 بازی‌ها', callback_data: 'menu:games' }, { text: '🆘 راهنما', callback_data: 'menu:help' }],
];

function todayFa() {
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'full' }).format(new Date());
}

async function approve(chatId, id) {
  const req = pending.get(String(id));
  if (!req) return send(chatId, 'درخواستی یافت نشد.');
  pending.delete(String(id));
  members.set(String(id), { ...req, status: 'active', role: 'member' });
  await send(id, CONFIG.approvedText.replace('{name}', req.name), menu());
  await send(chatId, \`✅ \${req.name} تأیید شد.\`);
}

async function showMenu(chatId, id) {
  const m = members.get(String(id));
  await send(chatId, \`🌿 <b>\${CONFIG.botName}</b>\\n\${todayFa()}\\nسلام \${m ? m.name : 'عزیز'} 👋\\nعضو خانوادهٔ ما هستید ✔️\`, menu());
}

async function onUpdate(u) {
  const msg = u.message || u.callback_query?.message;
  if (!msg) return;
  const chatId = String(msg.chat.id);
  const from = msg.from || msg.chat;
  const id = String(from.id);
  const text = (u.message?.text || '').trim();
  const data = u.callback_query?.data || '';
  const isOwner = id === String(CONFIG.ownerId);
  const member = members.get(id);

  // ===== admin commands =====
  if (isOwner) {
    if (text === '/pending') {
      if (!pending.size) return send(chatId, 'درخواستی نیست.');
      for (const [pid, r] of pending) {
        await send(chatId, \`⏳ \${r.name} — \${r.relation}\\nID: \${pid}\`, [[
          { text: '✅ تأیید', callback_data: 'ap:' + pid }, { text: '❌ رد', callback_data: 'rj:' + pid },
        ]]);
      }
      return;
    }
    if (text.startsWith('/approve')) return approve(chatId, text.split(/\\s+/)[1]);
    if (text.startsWith('/reject')) {
      const rid = text.split(/\\s+/)[1];
      const r = pending.get(rid); pending.delete(rid);
      if (r) await send(rid, CONFIG.rejectedText.replace('{name}', r.name));
      return send(chatId, r ? '❌ رد شد.' : 'یافت نشد.');
    }
    if (text.startsWith('/broadcast ')) {
      const body = text.replace('/broadcast', '').trim();
      let n = 0;
      for (const [mid, m] of members) if (m.status === 'active') { try { await send(mid, body); n++; } catch {} }
      return send(chatId, \`📣 به \${n} نفر ارسال شد.\`);
    }
  }

  // ===== callbacks =====
  if (u.callback_query) {
    await api('answerCallbackQuery', { callback_query_id: u.callback_query.id }).catch(() => {});
    if (!member && !isOwner) {
      if (data.startsWith('rel:')) { const d = sessions.get(id); if (d) { d.data.relation = data.slice(4); d.step = 'phone'; sessions.set(id, d); return send(chatId, '📞 شماره تماس خود را بنویسید.'); } }
      return;
    }
    if (data.startsWith('ap:') && isOwner) return approve(chatId, data.slice(3));
    if (data.startsWith('rj:') && isOwner) { const r = pending.get(data.slice(3)); pending.delete(data.slice(3)); if (r) await send(data.slice(3), CONFIG.rejectedText.replace('{name}', r.name)); return send(chatId, '❌ رد شد.'); }
    if (data === 'menu:home') return showMenu(chatId, id);
    if (data === 'menu:family') return send(chatId, '👪 اعضا:\\n' + [...members.values()].filter(m => m.status === 'active').map(m => '• ' + m.name + (m.relation ? ' — ' + m.relation : '')).join('\\n'), menu());
    if (data === 'menu:events') {
      const evs = CONFIG.events.map(e => \`\${e.emoji} \${e.title} — \${e.day}/\${e.month}\`).join('\\n') || 'مناسبت ثبت نشده.';
      return send(chatId, '🎉 مناسبت‌های خانواده:\\n' + evs, menu());
    }
    if (data === 'menu:games') {
      const q = CONFIG.quiz[0];
      return send(chatId, '🧠 ' + (q ? q.question : 'پرسشی ثبت نشده.'), q ? q.options.map((o, i) => [{ text: o, callback_data: 'quiz:' + i }]) : menu());
    }
    if (data === 'menu:help') return send(chatId, '🆘 منو: ' + '\\\\n/start — منو\\\\n/id — آیدی عددی', menu());
    if (data.startsWith('quiz:')) {
      const q = CONFIG.quiz[0];
      const ok = q && Number(data.slice(5)) === q.correctIndex;
      return send(chatId, ok ? '✅ آفرین! درست بود.' : '❌ اشتباه بود.', menu());
    }
    return;
  }

  // ===== member commands =====
  if (member) {
    if (text === '/start' || !text) return showMenu(chatId, id);
    if (text === '/id' || text === 'آیدی') return send(chatId, '🆔 آیدی عددی شما: ' + id);
    return send(chatId, 'از منو استفاده کنید 👇', menu());
  }

  // ===== guest registration =====
  const s = sessions.get(id) || { step: 'name', data: {} };
  if (text === '/start' || (!s.data.name && !text)) {
    sessions.set(id, { step: 'name', data: {} });
    return send(chatId, CONFIG.welcomeText.replace('{name}', from.first_name || 'عزیز') + '\\n\\nنام و نام خانوادگی خود را بنویسید.');
  }
  if (s.step === 'name' && text) {
    s.data.name = text; s.step = 'relation'; sessions.set(id, s);
    return send(chatId, 'نسبت شما با خانواده؟\\n' + relKey(), CONFIG.relationships.slice(0, 8).reduce((rows, r, i) => { if (i % 2 === 0) rows.push([]); rows[rows.length - 1].push({ text: r, callback_data: 'rel:' + r }); return rows; }, []));
  }
  if (s.step === 'relation' && text) {
    s.data.relation = text; s.step = 'phone'; sessions.set(id, s);
    return send(chatId, '📞 شماره تماس خود را بنویسید یا «ندارم» بنویسید.');
  }
  if (s.step === 'phone') {
    s.data.phone = text === 'ندارم' ? '' : text;
    sessions.delete(id);
    pending.set(id, s.data);
    await send(chatId, CONFIG.pendingText.replace('{name}', s.data.name));
    await send(CONFIG.ownerId, \`🔔 درخواست جدید\\n👤 \${s.data.name}\\n👪 \${s.data.relation}\\n📞 \${s.data.phone || '—'}\\n🆔 \${id}\`, [[{ text: '✅ تأیید', callback_data: 'ap:' + id }, { text: '❌ رد', callback_data: 'rj:' + id }]]);
    return;
  }
}

async function main() {
  console.log('🌿 ربات خانوادهٔ مرادپور روشن شد…');
  const me = await api('getMe');
  console.log('متصل شد:', me.first_name || me.username);
  let offset = 0;
  for (;;) {
    try {
      const updates = await api('getUpdates', { offset, limit: 50, timeout: 25 });
      for (const u of updates) {
        offset = u.update_id + 1;
        onUpdate(u).catch((e) => console.error('handler', e.message));
      }
    } catch (e) {
      console.error('poll error:', e.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
`;
}

/** A Cloudflare Worker (webhook) variant for zero-cost 24/7 hosting. */
export function generateWorker(state) {
  const cfg = {
    botName: state.settings.botName,
    ownerId: state.secrets.ownerId || 'OWNER_NUMERIC_ID',
    welcomeText: state.settings.welcomeText,
    quiz: state.games.quiz.slice(0, 20).map((q) => ({ q: q.question, o: q.options, c: q.correctIndex })),
    events: state.events.map((e) => ({ t: e.title, m: e.month, d: e.day })),
  };
  return `/**
 * ${APP.name} — Cloudflare Worker (Bale webhook)
 * ----------------------------------------------------------------------------
 * 1) در پنل کلادفلر یک Worker بسازید و این کد را جای‌گذاری کنید.
 * 2) متغیر محیطی BOT_TOKEN را روی توکن ربات بگذارید (Settings → Variables → Secret).
 * 3) آدرس Worker را به‌عنوان وب‌هوک ست کنید:
 *    https://api.telegram.org/bot<TOKEN>/setWebhook?url=<WORKER_URL>
 *    (برای بله: https://tapi.bale.ai/bot<TOKEN>/setWebhook?url=<WORKER_URL>)
 * این روش ربات را ۲۴/۷ و بدون هیچ مرورگر یا سروری زنده نگه می‌دارد.
 */
const CONFIG = ${js(cfg)};
const API = (token) => 'https://tapi.bale.ai/bot' + token;

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') return new Response('family bot is alive 🌿');
    const token = env.BOT_TOKEN;
    const update = await request.json();
    const msg = update.message || update.callback_query?.message;
    if (!msg) return new Response('ok');
    const chatId = String(msg.chat.id);
    const from = msg.from || msg.chat;
    const id = String(from.id);
    const text = (update.message?.text || '').trim();
    const isOwner = id === String(CONFIG.ownerId);

    const call = (method, body) => fetch(\`\${API(token)}/\${method}\`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const send = (cid, t, kb) => call('sendMessage', { chat_id: String(cid), text: t, ...(kb ? { reply_markup: { inline_keyboard: kb } } : {}) });

    const menu = [[{ text: '🎉 مناسبت‌ها', callback_data: 'events' }, { text: '🆘 راهنما', callback_data: 'help' }]];

    if (isOwner && text.startsWith('/broadcast ')) {
      return new Response('برای ارسال همگانی در Worker از پنل استفاده کنید.');
    }
    if (text === '/start' || !text) {
      await send(chatId, \`🌿 \${CONFIG.botName}\\nسلام \${from.first_name || 'عزیز'} 👋\\nبرای عضویت، ادمین خانواده باید هویت شما را تأیید کند.\`, menu);
    } else if (text === '/id' || text === 'آیدی') {
      await send(chatId, '🆔 آیدی عددی شما: ' + id);
    } else if (text === '/events' || update.callback_query?.data === 'events') {
      const body = CONFIG.events.map((e) => \`\${e.t} — \${e.d}/\${e.m}\`).join('\\n') || 'مناسبت ثبت نشده.';
      await send(chatId, '🎉 مناسبت‌های خانواده:\\n' + body, menu);
    } else {
      await send(chatId, 'از منو استفاده کنید 👇', menu);
    }
    return new Response('ok');
  },
};
`;
}

/** Ready-to-paste cURL snippets for the API key integrations. */
export function generateApiSnippets(state) {
  const token = '<BOT_TOKEN>';
  return {
    getMe: `curl -s "https://tapi.bale.ai/bot${token}/getMe"`,
    send: `curl -s -X POST "https://tapi.bale.ai/bot${token}/sendMessage" \\
  -H "Content-Type: application/json" \\
  -d '{"chat_id":"${state.secrets.ownerId || 'CHAT_ID'}","text":"سلام خانواده 🌿"}'`,
    updates: `curl -s "https://tapi.bale.ai/bot${token}/getUpdates?offset=0&limit=50"`,
    webhook: `curl -s -X POST "https://tapi.bale.ai/bot${token}/setWebhook" \\
  -H "Content-Type: application/json" \\
  -d '{"url":"https://your-worker.example.com/"}'`,
    proxy: `const PROXY = 'https://api.allorigins.win/raw?url=';
const url = 'https://tapi.bale.ai/bot' + token + '/sendMessage';
await fetch(PROXY + encodeURIComponent(url), {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ chat_id: id, text: 'سلام' }),
});`,
  };
}
