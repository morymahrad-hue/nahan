/* ============================================================================
 * server/bot/bridge.js — the panel <-> server contract
 * ----------------------------------------------------------------------------
 * This is the exact "پل سرور" documented inside the panel. Any server that
 * implements these endpoints is compatible with the «اتصال سرور» tab.
 *
 *   GET  /api/status   → { ok, mode, members, pending, uptimeSec, ... }
 *   GET  /api/state    → full bot state (needs x-api-key)
 *   POST /api/send     → { chatId, text, rows? }
 *   POST /api/broadcast→ { text }        (supports {name} placeholder)
 *   POST /api/approve  → { id }          (request id or user id)
 *   POST /api/reject   → { id }
 *   POST /api/sync     → { settings?, texts?, events?, polls?, quiz? }
 *
 * The panel talks to any implementation of this contract, including the
 * Cloudflare Worker in `worker/index.js` and the Node server in
 * `server/index.js`.
 * ========================================================================== */

export const BRIDGE_CONTRACT = {
  version: 1,
  auth: 'x-api-key header (or Authorization: Bearer)',
  endpoints: [
    { method: 'GET', path: '/api/status', auth: false, body: null },
    { method: 'GET', path: '/api/state', auth: true, body: null },
    { method: 'POST', path: '/api/send', auth: true, body: { chatId: 'string', text: 'string' } },
    { method: 'POST', path: '/api/broadcast', auth: true, body: { text: 'string' } },
    { method: 'POST', path: '/api/approve', auth: true, body: { id: 'string' } },
    { method: 'POST', path: '/api/reject', auth: true, body: { id: 'string' } },
    { method: 'POST', path: '/api/sync', auth: true, body: { settings: 'object?', texts: 'object?', events: 'array?', polls: 'array?', quiz: 'array?' } },
  ],
};

/**
 * Framework-agnostic bridge request handler.
 * Give it a `deps` object and it handles the contract for any server.
 * @param {Request} request
 * @param {{doc:object, ctx:object, persist:()=>Promise<void>, send:(m:object)=>Promise<void>, panelKey:string, stats?:object}} deps
 */
export async function handleBridge(request, deps) {
  const url = new URL(request.url);
  const path = url.pathname;
  const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' },
  });

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, x-api-key, authorization', 'access-control-allow-methods': 'GET,POST,OPTIONS' } });
  }
  if (!path.startsWith('/api/')) return json({ ok: false, error: 'not found' }, 404);

  const { doc, ctx, persist, send, panelKey = '', stats = {} } = deps;
  const needsAuth = path !== '/api/status';
  const key = request.headers.get('x-api-key') || (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (needsAuth && (!panelKey || key !== panelKey)) return json({ ok: false, error: 'کلید API نامعتبر است.' }, 401);

  const members = Object.values(doc.members || {});
  const requests = Object.values(doc.requests || {});

  if (request.method === 'GET' && path === '/api/status') {
    return json({
      ok: true, mode: stats.mode || 'polling', bridge: 1,
      members: members.filter((m) => m.status === 'active').length,
      pending: requests.filter((r) => r.status === 'pending').length,
      events: (doc.events || []).length, polls: (doc.polls || []).length,
      uptimeSec: stats.uptimeSec || 0, sent: doc.counts?.sent || 0,
      received: doc.counts?.received || 0, lastError: stats.lastError || null,
      time: new Date().toISOString(),
    });
  }
  if (request.method === 'GET' && path === '/api/state') {
    return json({
      ok: true,
      members, requests: requests.filter((r) => r.status !== 'archived'),
      events: doc.events || [], polls: doc.polls || [], quiz: doc.quiz || [],
      guestbook: doc.guestbook || [], suggestions: doc.suggestions || [],
      stories: doc.stories || [], scores: doc.scores || {}, medals: doc.medals || {},
      texts: doc.texts || {}, settings: doc.settings || {},
      counts: doc.counts || {}, logs: (doc.logs || []).slice(-80),
    });
  }

  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch { return json({ ok: false, error: 'بدنهٔ JSON نامعتبر' }, 400); }
  }

  if (request.method === 'POST' && path === '/api/send') {
    if (!body.chatId || !body.text) return json({ ok: false, error: 'chatId و text الزامی است' }, 400);
    await send({ chatId: String(body.chatId), text: String(body.text), rows: body.rows });
    return json({ ok: true });
  }

  if (request.method === 'POST' && path === '/api/broadcast') {
    if (!body.text) return json({ ok: false, error: 'text الزامی است' }, 400);
    let sent = 0;
    for (const [id, m] of Object.entries(doc.members || {})) {
      if (m.status !== 'active' || !/^\d{3,}$/.test(id)) continue;
      await send({ chatId: id, text: String(body.text).replace(/\{name\}/g, m.name || 'عزیز') });
      sent++;
    }
    await persist();
    return json({ ok: true, sent });
  }

  if (request.method === 'POST' && (path === '/api/approve' || path === '/api/reject')) {
    const ref = String(body.id || body.userId || '');
    const req = requests.find((r) => r.status === 'pending' && (r.id === ref || String(r.userId) === ref));
    if (!req) return json({ ok: false, error: 'درخواست در انتظار یافت نشد' }, 404);
    if (path === '/api/approve') {
      req.status = 'approved';
      req.reviewedAt = Date.now();
      req.reviewedBy = body.by || 'panel';
      doc.members[String(req.userId)] = {
        ...(doc.members[String(req.userId)] || {}),
        id: String(req.userId), name: req.displayName, username: req.username || '',
        relation: req.relation, phone: req.phone || '', birthday: req.birthday || null,
        birthdayLabel: req.birthdayLabel || '', role: 'member', status: 'active',
        joinedAt: Date.now(), approvedAt: Date.now(), approvedBy: req.reviewedBy, medals: [{ id: 'early', at: Date.now() }],
      };
      if (req.birthday?.month && req.birthday?.day && !(doc.events || []).some((e) => e.type === 'birthday' && String(e.memberId) === String(req.userId))) {
        doc.events.push({ id: `ev_${req.userId}`, type: 'birthday', title: `تولد ${req.displayName}`, month: req.birthday.month, day: req.birthday.day, emoji: '🎂', reminderDays: [3, 1, 0], memberId: String(req.userId) });
      }
      await send({ chatId: String(req.userId), text: `تبریک ${req.displayName} جان! 🎉\nعضویتت تأیید شد و همهٔ امکانات خانواده در اختیار توست.` });
    } else {
      req.status = 'rejected';
      req.reviewedAt = Date.now();
      await send({ chatId: String(req.userId), text: `سلام ${req.displayName} عزیز،\nمتأسفانه درخواست عضویت شما تأیید نشد. 🙏` });
    }
    await persist();
    return json({ ok: true });
  }

  /**
   * /api/bale — server-side Bot API relay.
   * The browser calls this; *the server* talks to Bale. This is what makes the
   * panel work without routing the bot token through public CORS proxies.
   * Auth: PANEL_KEY. The token itself is never returned in responses.
   */
  if (request.method === 'POST' && path === '/api/bale') {
    const method = String(body.method || '').trim();
    if (!/^[A-Za-z][A-Za-z0-9_]{1,40}$/.test(method)) return json({ ok: false, error: 'متد نامعتبر است' }, 400);
    const params = body.params && typeof body.params === 'object' ? body.params : {};
    const token = String(doc.settings?.botToken || ctx.token || '').trim();
    if (!token) return json({ ok: false, error: 'توکن ربات روی سرور تنظیم نشده است (BOT_TOKEN).' }, 503);
    if (method === 'getMe' || method === 'getUpdates') {
      // these are handled by the running bot; expose safe info instead of
      // double-consuming updates
      if (method === 'getMe') {
        try {
          const r = await fetch(`${ctx.apiBase}${token}/getMe`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
          const data = await r.json();
          if (!data.ok) return json({ ok: false, error: data.description || 'getMe ناموفق', code: 'bale' }, 400);
          return json({ ok: true, result: data.result });
        } catch (e) {
          return json({ ok: false, error: 'ارتباط سرور با بله برقرار نشد: ' + e.message }, 502);
        }
      }
      return json({ ok: false, error: 'getUpdates فقط در خود ربات اجرا می‌شود.' }, 400);
    }
    try {
      const r = await fetch(`${ctx.apiBase}${token}/${method}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params),
      });
      const text = await r.text();
      let data;
      try { data = JSON.parse(text); } catch { data = { ok: r.ok, raw: text.slice(0, 400) }; }
      if (!data.ok) return json({ ok: false, error: data.description || 'پاسخ ناموفق از بله', code: 'bale' }, 400);
      return json({ ok: true, result: data.result });
    } catch (e) {
      return json({ ok: false, error: 'ارتباط سرور با بله برقرار نشد: ' + e.message }, 502);
    }
  }

  if (request.method === 'POST' && path === '/api/sync') {
    if (body.settings) doc.settings = { ...doc.settings, ...body.settings };
    if (body.texts) doc.texts = { ...doc.texts, ...body.texts };
    if (Array.isArray(body.events)) doc.events = body.events;
    if (Array.isArray(body.polls)) doc.polls = body.polls;
    if (Array.isArray(body.quiz)) doc.quiz = body.quiz;
    await persist();
    return json({ ok: true });
  }

  return json({ ok: false, error: 'endpoint ناشناخته' }, 404);
}
