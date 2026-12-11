/* ============================================================================
 * Fake Bot API — a local HTTPS-less stand-in for tapi.bale.ai
 * Lets us run the real bot end-to-end (polling + sending) with zero secrets.
 *   node server/test/fakeBotApi.js --port 5055
 * ========================================================================== */
import { createServer } from 'node:http';

export function createFakeBotApi({ token = '9000000001:FAKE_TOKEN_FOR_LOCAL_TESTS_000000', quiet = true } = {}) {
  const state = {
    messages: [],      // {method, chatId, text, at}
    updates: [],       // raw updates
    // Like the real API, ids are monotonic and never reused across restarts.
    updateId: Number(process.env.FAKE_BASE_UPDATE_ID || 0) || Date.now() % 1e9,
    me: { id: 9000000001, is_bot: true, first_name: 'ربات آزمایشی وابسته', username: 'moradpour_test_bot' },
    calls: {},
    rateLimit: 0,
  };

  function pushUpdate(update) {
    const u = { update_id: ++state.updateId, ...update };
    state.updates.push(u);
    return u;
  }

  function message(id, text, from = { id: 1000000001, first_name: 'سارا', username: 'sara' }, extra = {}) {
    return pushUpdate({ message: { message_id: state.updateId, from, chat: { id: from.id, type: 'private' }, text, ...extra } });
  }

  function callback(id, data, from = { id: 1000000001, first_name: 'سارا', username: 'sara' }) {
    return pushUpdate({ callback_query: { id: `cb_${state.updateId}`, from, message: { message_id: state.updateId, chat: { id: from.id } }, data } });
  }

  const handler = async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const m = /^\/bot([^/]+)\/(\w+)/.exec(url.pathname);
    const send = (code, obj) => {
      res.writeHead(code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(obj));
    };

    if (url.pathname === '/_state') return send(200, { ok: true, result: state });
    if (url.pathname === '/_message') {
      let body = '';
      for await (const c of req) body += c;
      const { text, from, data } = JSON.parse(body || '{}');
      if (data) callback(from || undefined, data, from);
      else message(state.updateId + 1, text, from);
      return send(200, { ok: true });
    }
    if (url.pathname === '/_reset') { state.updates = []; state.messages = []; state.calls = {}; return send(200, { ok: true }); }

    if (!m) return send(404, { ok: false, description: 'not found' });
    const [, gotToken, method] = m;
    state.calls[method] = (state.calls[method] || 0) + 1;
    if (gotToken !== token) return send(401, { ok: false, description: 'Unauthorized' });
    if (state.rateLimit > 0) { state.rateLimit--; return send(429, { ok: false, description: 'Too Many Requests' }); }

    let body = {};
    if (req.method === 'POST') {
      let raw = '';
      for await (const c of req) raw += c;
      try { body = raw ? JSON.parse(raw) : {}; } catch { body = {}; }
    }

    switch (method) {
      case 'getMe':
        return send(200, { ok: true, result: state.me });
      case 'getUpdates': {
        const offset = Number(url.searchParams.get('offset') || body.offset || 0);
        const limit = Number(body.limit || url.searchParams.get('limit') || 100);
        // Real Bot API semantics: an offset confirms (drops) everything below it.
        if (offset > 0) state.updates = state.updates.filter((u) => u.update_id >= offset);
        const pendingUpdates = state.updates.filter((u) => u.update_id >= offset).slice(0, limit);
        if (pendingUpdates.length) return send(200, { ok: true, result: pendingUpdates });
        // simulate long-poll: the client posts JSON, so read `body`, not the query string
        await new Promise((r) => setTimeout(r, Number(body.timeout || url.searchParams.get('timeout') || 0) > 0 ? 350 : 20));
        const again = state.updates.filter((u) => u.update_id >= offset).slice(0, limit);
        return send(200, { ok: true, result: again });
      }
      case 'sendMessage':
      case 'sendPhoto': {
        const chatId = String(url.searchParams.get('chat_id') || body.chat_id);
        const textValue = String(url.searchParams.get('text') || body.text || body.caption || '');
        state.messages.push({ method, chatId, text: textValue, rows: body.reply_markup || null, at: Date.now() });
        if (!quiet) console.log(`→ [${chatId}] ${textValue.slice(0, 80)}`);
        return send(200, { ok: true, result: { message_id: state.messages.length, chat: { id: chatId }, text: textValue } });
      }
      case 'answerCallbackQuery':
        return send(200, { ok: true, result: true });
      case 'setWebhook':
        state.webhook = body.url;
        return send(200, { ok: true, result: true });
      case 'deleteWebhook':
        state.webhook = null;
        return send(200, { ok: true, result: true });
      case 'getWebhookInfo':
        return send(200, { ok: true, result: { url: state.webhook || '' } });
      case 'setMyCommands':
        state.commands = body.commands;
        return send(200, { ok: true, result: true });
      case 'getChat':
        return send(200, { ok: true, result: { id: Number(url.searchParams.get('chat_id') || body.chat_id || 0), type: 'private' } });
      default:
        return send(404, { ok: false, description: `Method ${method} not found` });
    }
  };

  const server = createServer((req, res) => { handler(req, res).catch((e) => { res.writeHead(500); res.end(JSON.stringify({ ok: false, description: e.message })); }); });

  return {
    state, server, handler, pushUpdate, message, callback,
    get baseUrl() { return `http://127.0.0.1:${this.port}/bot`; },
    port: 0,
    listen(port = 0) {
      return new Promise((resolve) => server.listen(port, '127.0.0.1', () => {
        this.port = server.address().port;
        resolve(this.port);
      }));
    },
    close() { return new Promise((r) => server.close(() => r())); },
  };
}

/* CLI mode */
const isMain = process.argv[1] && process.argv[1].endsWith('fakeBotApi.js');
if (isMain) {
  const portArg = process.argv.indexOf('--port');
  const port = portArg > -1 ? Number(process.argv[portArg + 1]) : 5055;
  const fake = createFakeBotApi({ quiet: false });
  await fake.listen(port);
  console.log(`🧪 Fake Bot API running: ${fake.baseUrl}<TOKEN>/`);
  console.log(`   token: ${fake.state.me.username ? 'see server/test/fakeBotApi.js' : ''}`);
  console.log(`   POST /_message {text,from,data} → inject an update`);
  console.log(`   GET  /_state → sent messages & updates`);
}
