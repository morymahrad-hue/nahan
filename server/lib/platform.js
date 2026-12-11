/* ============================================================================
 * server/lib/platform.js — thin platform layer
 * ----------------------------------------------------------------------------
 * Runs on Node.js 18+ and on Cloudflare Workers (no Node built-ins imported at
 * module scope except guarded, dynamic ones). Gives us:
 *   • store       — panel-state storage (fs in Node, KV in Workers)
 *   • bot store   — runtime bot data (members/requests/...), persisted
 *   • secret      — token from env
 *   • crypto helpers
 * ========================================================================== */

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type, authorization, x-api-key',
      'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
      ...headers,
    },
  });
}

export function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export function text(body, status = 200) {
  return new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}

export function cors() {
  return new Response(null, {
    status: 204,
    headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type, authorization, x-api-key',
      'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'access-control-max-age': '86400',
    },
  });
}

export const isNode = typeof process !== 'undefined' && Boolean(process.versions?.node);
export const isWorker = !isNode;

/* ------------------------------- platform -------------------------------- */
export function detectPlatform(runtime) {
  return runtime === 'worker' ? 'worker' : 'node';
}

export const DEFAULT_PLATFORM = {
  id: 'bale',
  label: 'بله',
  api: 'https://tapi.bale.ai/bot',
  web: 'https://ble.ir/',
};

export const PLATFORMS = {
  bale: DEFAULT_PLATFORM,
  telegram: { id: 'telegram', label: 'تلگرام', api: 'https://api.telegram.org/bot', web: 'https://t.me/' },
};

export function apiBase(platform) {
  return (PLATFORMS[platform] || PLATFORMS.bale).api;
}

/* -------------------------------- crypto --------------------------------- */
export async function sha256Hex(text) {
  const buf = new TextEncoder().encode(String(text));
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomId(prefix = 'id', len = 8) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return `${prefix}_${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export function timingSafeEqualStr(a, b) {
  const x = String(a || '');
  const y = String(b || '');
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

/* ------------------------------ Node stores ------------------------------ */
function nodeStore(dir, fallback = {}) {
  return {
    async read(key) {
      const fs = await import('node:fs/promises');
      const path = await import('node:path');
      try {
        const raw = await fs.readFile(path.join(dir, `${key}.json`), 'utf8');
        return JSON.parse(raw);
      } catch { return structuredClone(fallback); }
    },
    async write(key, value) {
      const fs = await import('node:fs/promises');
      const path = await import('node:path');
      await fs.mkdir(dir, { recursive: true });
      const file = path.join(dir, `${key}.json`);
      const tmp = `${file}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(value, null, 2));
      await fs.rename(tmp, file);
      return true;
    },
  };
}

/* ------------------------------ Worker store ----------------------------- */
function kvStore(kv) {
  return {
    async read(key) {
      if (!kv) return null;
      try { return await kv.get(key, 'json'); } catch { return null; }
    },
    async write(key, value) {
      if (!kv) return false;
      await kv.put(key, JSON.stringify(value));
      return true;
    },
  };
}

/**
 * Build the platform context for this request.
 * @param {{runtime?:'node'|'worker', env?:object, dataDir?:string}} opts
 */
export function createPlatform({ runtime = 'node', env = {}, dataDir = './data' } = {}) {
  const platform = detectPlatform(runtime);
  const panelData = platform === 'worker'
    ? kvStore(env.PANEL_DATA)
    : nodeStore(`${dataDir}/panel`, defaultPanelDoc());
  const botData = platform === 'worker'
    ? kvStore(env.BOT_DATA)
    : nodeStore(`${dataDir}/bot`, defaultBotDoc());

  return {
    platform,
    env,
    panelData,
    botData,
    token: String(env.BOT_TOKEN || '').trim(),
    platformId: String(env.PLATFORM || 'bale').trim() || 'bale',
    apiBase: String(env.BOT_API_BASE || '').trim() || apiBase(env.PLATFORM || 'bale'),
    panelKey: String(env.PANEL_KEY || '').trim(),
    ownerId: String(env.OWNER_ID || '').trim(),
    webhookSecret: String(env.WEBHOOK_SECRET || '').trim(),
    adminIds: String(env.ADMIN_IDS || '').split(',').map((x) => x.trim()).filter(Boolean),
    dataDir,
  };
}

export function defaultPanelDoc() {
  return { settings: null, admins: [], members: [], requests: [], events: [], gallery: [], polls: [], guestbook: [], suggestions: [], games: { quiz: [], scores: [], awards: [], stories: [] }, meta: { updatedAt: 0, createdAt: 0, version: '1.0.0' } };
}

export function defaultBotDoc() {
  return {
    members: {},      // id -> member
    requests: {},     // id -> request
    texts: {},        // overridable texts
    settings: {},     // runtime settings
    events: [],       // [{id,type,title,month,day,reminderDays,note}]
    polls: [],        // [{id,question,options:[{text,votes:[]}],status}]
    quiz: [],         // [{id,question,options,correctIndex,points,explanation,active}]
    scores: {},       // id -> {points, plays, updatedAt}
    medals: {},       // id -> [medalId]
    guestbook: [],    // [{id,name,text,at}]
    suggestions: [],  // [{id,by,text,status,at}]
    stories: [],      // [{id,seed,parts:[{by,text,at}],active}]
    sessions: {},     // id -> {step,data,at}
    polls_answers: {},
    sentReminders: {}, // key -> dayKey
    lastDigest: '',
    counts: { received: 0, sent: 0, errors: 0, updates: 0 },
    logs: [],         // [{at,level,source,message}]
  };
}

export { nodeStore, kvStore };
