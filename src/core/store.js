/* ============================================================================
 * Store — single source of truth, persisted to localStorage (or a local dev
 * secrets file when running the dev harness).
 * ========================================================================== */

import { APP, seedSettings, defaultSettings } from '../config.js';
import { createEmitter, deepEqual, uid } from './util.js';

const emitter = createEmitter();

export function createInitialState() {
  const now = Date.now();
  return {
    meta: {
      version: APP.version,
      createdAt: now,
      updatedAt: now,
      installedAt: null,
      lastBackup: null,
      installLog: [],
    },
    settings: seedSettings(),
    secrets: {
      botToken: '',
      apiKey: '',
      ownerId: '',
    },
    admins: [],
    members: [],
    pending: [],
    requests: [],
    events: [],
    memories: [],
    gallery: [],
    polls: [],
    media: [],
    posts: [],
    moods: [],
    games: { quiz: [], scores: [], sessions: [], awards: [] },
    suggestions: [],
    guestbook: [],
    broadcast: { queue: [], history: [], cursor: 0, running: false },
    logs: { lines: [], level: 'info' },
    chat: { messages: [], favorites: [] },
    ui: {
      botChat: [],
      auth: { state: 'signed-out', step: 'identity', form: {}, error: '', pendingName: '' },
    },
    runtime: {
      online: false,
      lastError: '',
      lastSyncAt: null,
      lastPollAt: null,
      sent: 0,
      received: 0,
      updates: 0,
      errors: 0,
      startedAt: null,
      me: null,
      cursor: null,
      meError: '',
    },
    daily: { lastDigestDay: '', lastReminderDay: '', seen: {} },
    session: { nonce: '' },
  };
}

/* ----------------------------- persistence ------------------------------- */
let state = createInitialState();
let saveTimer = null;
let lastSerialized = '';

function normalize(saved) {
  const base = createInitialState();
  const merged = { ...base, ...(saved || {}) };
  merged.settings = { ...defaultSettings(), ...(saved?.settings || {}) };
  merged.settings.lock = { ...defaultSettings().lock, ...(saved?.settings?.lock || {}) };
  merged.settings.quietHours = { ...defaultSettings().quietHours, ...(saved?.settings?.quietHours || {}) };
  if (!Array.isArray(merged.settings.menuLayout) || !merged.settings.menuLayout.length) {
    merged.settings.menuLayout = defaultSettings().menuLayout;
  }
  merged.secrets = { ...base.secrets, ...(saved?.secrets || {}) };
  merged.runtime = { ...base.runtime, ...(saved?.runtime || {}) };
  merged.games = { ...base.games, ...(saved?.games || {}) };
  merged.logs = { ...base.logs, ...(saved?.logs || {}) };
  merged.chat = { ...base.chat, ...(saved?.chat || {}) };
  merged.daily = { ...base.daily, ...(saved?.daily || {}) };
  merged.ui = { ...base.ui, ...(saved?.ui || {}) };
  merged.ui.auth = { ...base.ui.auth, ...(saved?.ui?.auth || {}) };
  merged.broadcast = { ...base.broadcast, ...(saved?.broadcast || {}) };
  for (const k of ['admins', 'members', 'pending', 'requests', 'events', 'memories', 'gallery', 'polls', 'media', 'posts', 'moods', 'suggestions', 'guestbook']) {
    if (!Array.isArray(merged[k])) merged[k] = [];
  }
  merged.meta = { ...base.meta, ...(saved?.meta || {}) };
  return merged;
}

export function loadState() {
  try {
    const raw = localStorage.getItem(APP.storageKey);
    if (raw) {
      lastSerialized = raw;
      state = normalize(JSON.parse(raw));
    } else {
      state = createInitialState();
    }
  } catch (e) {
    console.warn('state load failed, starting fresh', e);
    state = createInitialState();
  }
  return state;
}

export function getState() { return state; }

export function save(immediate = false) {
  clearTimeout(saveTimer);
  const doSave = () => {
    try {
      const ser = JSON.stringify(state);
      if (ser === lastSerialized) return;
      localStorage.setItem(APP.storageKey, ser);
      lastSerialized = ser;
      emitter.emit('saved');
    } catch (e) {
      console.error('save failed', e);
      emitter.emit('save-error', e);
    }
  };
  if (immediate) doSave();
  else saveTimer = setTimeout(doSave, 120);
}

/**
 * Mutate the store. Emits 'change' with the changed top-level keys.
 * mutate(draft => { draft.members.push(...) }) — mutates in place.
 */
export function mutate(fn, evt = 'change') {
  const before = snapshotKeys();
  const result = fn(state);
  state.meta.updatedAt = Date.now();
  const after = snapshotKeys();
  const changed = new Set();
  for (const k of Object.keys(after)) {
    if (!deepEqual(before[k], after[k])) changed.add(k);
  }
  save();
  emitter.emit('change', { keys: changed, evt });
  emitter.emit(evt, state);
  return result;
}

const CACHE = new WeakMap();
function snapshotKeys() {
  let snap = CACHE.get(state);
  if (!snap) { snap = {}; CACHE.set(state, snap); }
  for (const k of Object.keys(state)) {
    // shallow clone one level to detect mutations
    const v = state[k];
    snap[k] = v && typeof v === 'object' ? cloneShallow(v) : v;
  }
  return snap;
}
function cloneShallow(v) {
  if (Array.isArray(v)) return v.slice();
  const o = { ...v };
  for (const k of Object.keys(o)) if (o[k] && typeof o[k] === 'object') o[k] = Array.isArray(o[k]) ? o[k].slice() : { ...o[k] };
  return o;
}

export function replaceState(next, opts = {}) {
  state = normalize(next);
  CACHE.delete(state);
  if (opts.emit !== false) emitter.emit('change', { keys: new Set(Object.keys(state)), evt: 'replace' });
  save(true);
}

export function resetState(partial = false) {
  const base = createInitialState();
  if (partial) {
    base.admins = state.admins;
    base.secrets = state.secrets;
    base.members = state.members;
    base.settings.ownerId = state.secrets.ownerId;
  }
  state = base;
  CACHE.delete(state);
  emitter.emit('change', { keys: new Set(Object.keys(state)), evt: 'reset' });
  emitter.emit('reset');
  save(true);
}

/** Merge a backup object into state (restore). */
export function applyBackup(data) {
  if (!data || typeof data !== 'object' || !data.settings) throw new Error('ساختار فایل پشتیبان معتبر نیست.');
  const known = ['settings', 'secrets', 'admins', 'members', 'pending', 'requests', 'events', 'memories', 'gallery', 'polls', 'media', 'posts', 'moods', 'games', 'suggestions', 'guestbook', 'broadcast', 'logs', 'chat'];
  const next = createInitialState();
  for (const k of known) if (data[k] !== undefined) next[k] = data[k];
  replaceState(next);
  return true;
}

export function exportData({ includeSecrets = true } = {}) {
  const data = structuredClone(state);
  delete data.ui;
  delete data.runtime;
  data.meta.lastBackup = Date.now();
  if (!includeSecrets) data.secrets = { botToken: '*'.repeat(8), apiKey: '*'.repeat(8), ownerId: state.secrets.ownerId };
  return data;
}

export const on = emitter.on;
export const off = emitter.off;
export const emit = emitter.emit;

/* ---------------------------- convenience ops ---------------------------- */
export function addLog(level, source, message) {
  return mutate((s) => {
    s.logs.lines.push({ id: uid('log'), at: Date.now(), level, source, message: String(message).slice(0, 500) });
    if (s.logs.lines.length > 2500) s.logs.lines.splice(0, s.logs.lines.length - 2500);
  }, 'log');
}

export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function isQuietNow(s = state, now = new Date()) {
  const q = s.settings.quietHours || {};
  if (!q || q.from == null || q.to == null) return false;
  const h = now.getHours();
  if (q.from === q.to) return false;
  if (q.from < q.to) return h >= q.from && h < q.to;
  return h >= q.from || h < q.to;
}
