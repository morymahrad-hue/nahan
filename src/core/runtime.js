/* ============================================================================
 * Runtime — the always-on engine
 * ----------------------------------------------------------------------------
 * Runs inside the web panel (only while a tab is open, or as a background tab
 * with a wake-lock). It long-polls Bale's getUpdates, routes every update to
 * the bot, retries with backoff, and resumes from the last offset after a
 * reload. The panel shows a live heartbeat.
 * ========================================================================== */

import { getState, mutate, addLog, emit, on } from './store.js';
import { createBaleClient, normalizeToken, BaleError, platformBase } from './bale.js';
import { handleUpdate, notifyAdmins } from '../bot/router.js';
import { LIMITS } from '../config.js';


import { runScheduler } from './scheduler.js';

let client = null;
let timer = null;
let running = false;
let stopRequested = false;
let consecutiveErrors = 0;
let inflight = false;
let wakeLock = null;
let lastStatus = 'idle';
const queue = [];
let sending = false;

export function isRunning() { return running; }
export function getClient() { return client; }
export function getStatus() { return lastStatus; }

function setRuntime(patch) {
  mutate((s) => { Object.assign(s.runtime, patch); }, 'runtime');
}

export function buildClientFor(s = getState()) {
  const token = normalizeToken(s.secrets.botToken);
  // In server mode the browser has no token on purpose: createBaleClient
  // switches to the relay transport and the server supplies the credentials.
  if (!token && !s.settings?.serverMode) return null;
  const platform = s.settings.platform || 'bale';
  return createBaleClient({ token, base: platformBase(platform) });
}

export function setClientToken(token) {
  const t = normalizeToken(token);
  client = t ? buildClientFor() : null;
  return client;
}

/**
 * Server mode: the token lives on the deployed server, the browser never sees
 * it. Calls are relayed, so a client with an empty token is valid.
 */
export function isServerMode() {
  const s = getState();
  if (!s.settings?.serverMode) return false;
  const token = normalizeToken(s.secrets.botToken);
  return !token;
}

export function ensureClient() {
  const token = normalizeToken(getState().secrets.botToken);
  if (!token) {
    if (!isServerMode()) return null;
    if (!client || client.token !== '') client = buildClientFor();
    return client;
  }
  if (!client || client.token !== token) client = buildClientFor();
  return client;
}

/* -------------------------------- sending -------------------------------- */
let lastSendAt = 0;
export function enqueueSend(chatId, text, extra = {}) {
  queue.push({ chatId: String(chatId), text, extra, tries: 0, at: Date.now() });
  pump();
}

async function pump() {
  if (sending) return;
  sending = true;
  try {
    while (queue.length) {
      const job = queue.shift();
      const gap = Date.now() - lastSendAt;
      if (gap < LIMITS.sendGapMs) await sleep(LIMITS.sendGapMs - gap);
      try {
        await sendDirect(job.chatId, job.text, job.extra);
      } catch (e) {
        if (job.tries < 2 && e.code !== 'token') {
          job.tries++;
          await sleep(400 * job.tries);
          queue.unshift(job);
        } else {
          addLog('error', 'send', `ارسال به ${job.chatId} ناموفق: ${e?.message || e || 'خطای نامشخص'}`);
          setRuntime({ errors: (getState().runtime.errors || 0) + 1 });
        }
      }
      lastSendAt = Date.now();
    }
  } finally {
    sending = false;
  }
}

export async function sendDirect(chatId, text, extra = {}) {
  const c = ensureClient();
  if (!c) throw new BaleError('توکن تنظیم نشده', 'no-token');
  if (text == null || text === '') return null;
  const body = String(text);
  const kb = extra.keyboard;
  if (body.length > LIMITS.text) {
    const parts = chunkText(body, LIMITS.text);
    let last = null;
    for (let i = 0; i < parts.length; i++) {
      last = await c.sendMessage(chatId, parts[i], i === parts.length - 1 ? { keyboard: kb } : {});
    }
    setRuntime({ sent: (getState().runtime.sent || 0) + parts.length });
    return last;
  }
  const res = await c.sendMessage(chatId, body, extra);
  setRuntime({ sent: (getState().runtime.sent || 0) + 1 });
  return res;
}

export async function sendPhoto(chatId, url, caption = '', extra = {}) {
  const c = ensureClient();
  if (!c) throw new BaleError('توکن تنظیم نشده', 'no-token');
  const res = await c.sendPhoto(chatId, url, caption, extra);
  setRuntime({ sent: (getState().runtime.sent || 0) + 1 });
  return res;
}

function chunkText(text, size) {
  const out = [];
  let rest = text;
  while (rest.length > size) {
    let cut = rest.lastIndexOf('\n', size);
    if (cut < size * 0.5) cut = rest.lastIndexOf(' ', size);
    if (cut < size * 0.5) cut = size;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^\n/, '');
  }
  if (rest.trim()) out.push(rest);
  return out;
}

/* --------------------------------- polling ------------------------------- */
export async function start({ silent = false } = {}) {
  if (getState().meta.demoSeeded && !normalizeToken(getState().secrets.botToken)) {
    addLog('info', 'runtime', 'حالت نمایشی: موتور واقعی غیرفعال است.');
    emit('runtime:status', { running: false, status: 'demo' });
    if (!silent) emit('runtime:demo');
    return false;
  }
  const c = ensureClient();
  if (!c) {
    if (!silent) emit('runtime:need-token');
    return false;
  }
  if (isServerMode()) {
    // The bot polls on the server; the panel only sends through the relay.
    running = true;
    stopRequested = false;
    lastStatus = 'server';
    setRuntime({ online: true, startedAt: getState().runtime.startedAt || Date.now(), lastError: '', remote: true });
    addLog('info', 'runtime', 'موتور ربات روی سرور اجرا می‌شود — پنل فقط پیام می‌فرستد');
    emit('runtime:status', { running: true, status: 'server' });
    await verifyToken();
    return true;
  }
  if (running) return true;
  running = true;
  stopRequested = false;
  consecutiveErrors = 0;
  lastStatus = 'starting';
  setRuntime({ online: true, startedAt: Date.now(), lastError: '' });
  addLog('info', 'runtime', 'موتور ربات روشن شد');
  emit('runtime:status', { running: true, status: 'starting' });
  await requestWakeLock();
  await verifyToken();
  loop();
  return true;
}

export function stop(reason = '') {
  stopRequested = true;
  running = false;
  clearTimeout(timer);
  timer = null;
  lastStatus = 'stopped';
  setRuntime({ online: false });
  releaseWakeLock();
  addLog('warn', 'runtime', `موتور ربات خاموش شد${reason ? ' — ' + reason : ''}`);
  emit('runtime:status', { running: false, status: 'stopped' });
}

async function verifyToken() {
  try {
    const me = await ensureClient().getMe();
    setRuntime({ me: { id: me.id, first_name: me.first_name, username: me.username, is_bot: me.is_bot }, meError: '' });
    mutate((s) => {
      s.settings.botUsername = me.username || '';
      s.settings.botName = s.settings.botName || me.first_name || 'ربات خانواده';
      if (!s.secrets.ownerId && me.id && false) s.secrets.ownerId = String(me.id);
    }, 'settings');
    addLog('success', 'runtime', `اتصال برقرار شد — ${me.first_name || me.username} (${me.id})`);
    emit('runtime:token-ok', me);
  } catch (e) {
    setRuntime({ meError: e.message });
    addLog('error', 'runtime', `getMe ناموفق: ${e.message}`);
    emit('runtime:token-error', e);
  }
}

async function loop() {
  if (stopRequested) return;
  if (isServerMode()) return;
  if (inflight) { scheduleNext(300); return; }
  inflight = true;
  const startedAt = Date.now();
  try {
    lastStatus = 'polling';
    emit('runtime:status', { running: true, status: 'polling' });
    const c = ensureClient();
    if (!c) { running = false; inflight = false; return; }
    // Bale respects offset; we ask for a small batch with short long-poll
    const cur = getState().runtime.cursor || 0;
    let updates;
    try {
      updates = await c.getUpdates(cur, 50, 20);
    } catch (e) {
      if (e.code === 'timeout' && running) {
        consecutiveErrors = 0;
        inflight = false;
        lastStatus = 'idle-poll';
        emit('runtime:status', { running: true, status: 'idle' });
        scheduleNext(200);
        await housekeeping();
        return;
      }
      throw e;
    }
    setRuntime({ lastPollAt: Date.now(), online: true, lastError: '' });
    consecutiveErrors = 0;
    lastStatus = 'live';

    if (Array.isArray(updates) && updates.length) {
      let maxId = cur;
      for (const u of updates) {
        if (typeof u.update_id === 'number' && u.update_id >= maxId) maxId = u.update_id + 1;
        setRuntime({ updates: (getState().runtime.updates || 0) + 1, received: (getState().runtime.received || 1) + 1 });
        try {
          await handleUpdate(getState(), u, (chatId, text, extra) => sendDirect(chatId, text, extra));
        } catch (e) {
          console.error('handler error', e);
          setRuntime({ errors: (getState().runtime.errors || 0) + 1 });
          addLog('error', 'handler', e?.message || String(e) || 'خطای نامشخص');
        }
      }
      setRuntime({ cursor: maxId });
    }
    emit('runtime:beat', { at: Date.now(), updates: updates?.length || 0, duration: Date.now() - startedAt });
  } catch (e) {
    handleRuntimeError(e);
  } finally {
    inflight = false;
    if (running) scheduleNext(backoff());
  }
}

function handleRuntimeError(e) {
  consecutiveErrors++;
  setRuntime({ lastError: e.message, errors: (getState().runtime.errors || 0) + 1 });
  if (e.code === 'token' || e.code === 'no-token') {
    addLog('error', 'runtime', `توقف به دلیل مشکل توکن: ${e.message}`);
    running = false;
    setRuntime({ online: false, online_error: e.message });
    emit('runtime:token-error', e);
    emit('runtime:status', { running: false, status: 'token-error', error: e.message });
    return;
  }
  addLog('warn', 'runtime', `خطای موقت (${e.code || 'net'}): ${e.message} — تلاش دوباره`);
  emit('runtime:status', { running, status: 'error', error: e.message });
}

function backoff() {
  if (consecutiveErrors <= 1) return 600;
  return Math.min(15000, 800 * Math.pow(1.7, consecutiveErrors));
}

function scheduleNext(ms) {
  clearTimeout(timer);
  if (!running || stopRequested) return;
  timer = setTimeout(loop, Math.max(150, ms));
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

/* ------------------------------- watchdog -------------------------------- */
let watchdog = null;
export function startWatchdog() {
  if (watchdog) return;
  watchdog = setInterval(() => {
    const s = getState();
    if (!s.runtime.online) return;
    const last = Math.max(s.runtime.lastPollAt || 0, s.runtime.startedAt || 0);
    if (tsStale(last, 90000)) {
      addLog('warn', 'runtime', 'موتور بی‌پاسخ — راه‌اندازی مجدد خودکار');
      running = false;
      clearTimeout(timer);
      start({ silent: true });
    }
  }, 45000);
}

function tsStale(ts, ms) { return Date.now() - ts > ms; }

/* --------------------------- background support -------------------------- */
async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener?.('release', () => { wakeLock = null; });
    }
  } catch { /* user agent may deny */ }
}
async function releaseWakeLock() {
  try { await wakeLock?.release(); } catch { /* noop */ }
  wakeLock = null;
}

export function handleVisibility() {
  if (document.visibilityState === 'visible' && getState().runtime.online && !running) {
    start({ silent: true });
  }
}

/* ---------------------------- periodic tasks ----------------------------- */
async function housekeeping() {
  try {
    await runScheduler(getState(), { send: sendDirect, notify: notifyAdmins });
  } catch (e) {
    console.error('scheduler', e);
  }
}

/* ------------------------------ bootstrap -------------------------------- */
let booted = false;
export function bootRuntime() {
  if (booted) return;
  booted = true;
  const s = getState();
  ensureClient();
  startWatchdog();
  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('online', () => { if (getState().runtime.online) start({ silent: true }); });
  // auto-resume if the panel was left "online" and a token exists
  if (s.runtime.online && normalizeToken(s.secrets.botToken)) {
    setTimeout(() => start({ silent: true }), 800);
  }
}
