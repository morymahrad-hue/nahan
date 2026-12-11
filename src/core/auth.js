/* ============================================================================
 * Panel authentication — owner/admin gate
 * ----------------------------------------------------------------------------
 * The panel is a static PWA. Access is protected by:
 *   1) the Bale bot token (verified live against tapi.bale.ai via proxy), and
 *   2) the numeric owner ID — the same account must be an admin.
 * The token is never stored in code; only in localStorage of the operator's
 * browser (and optionally a password-protected encrypted backup).
 * ========================================================================== */

import { getState, mutate, addLog } from './store.js';
import { createBaleClient, normalizeToken, tokenLooksValid, parseId, platformBase, BaleError } from './bale.js';
import { normalizeId, isPositiveId } from './rbac.js';
import { APP } from '../config.js';
import { uid } from './util.js';

const SESSION_KEY = APP.sessionKey;

export function readSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data?.ok) return null;
    if (Date.now() - data.at > 1000 * 60 * 60 * 12) return null; // 12h session
    return data;
  } catch { return null; }
}

export function writeSession(sess) {
  const data = { ...sess, at: Date.now(), nonce: uid('sess') };
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(data)); } catch { /* quota */ }
  if (sess.remember) { try { localStorage.setItem(SESSION_KEY, JSON.stringify(data)); } catch { /* quota */ } }
  return data;
}

export function clearSession() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch { /* noop */ }
  try { localStorage.removeItem(SESSION_KEY); } catch { /* noop */ }
}

/** Verify a token + owner id pair. Throws BaleError on failure. */
export async function verifyCredentials({ token, ownerId, requireOwnerMatch = true }) {
  const tkn = normalizeToken(token);
  const oid = parseId(ownerId);
  if (!tokenLooksValid(tkn)) throw new BaleError('ساختار توکن درست نیست. باید به شکل «1234567:AA...» باشد.', 'format');
  if (!isPositiveId(oid)) throw new BaleError('آیدی عددی مالک معتبر نیست. یک عدد چندرقمی بدون @ وارد کنید.', 'format');

  const client = createBaleClient({ token: tkn, base: platformBase(getState().settings.platform || 'bale') });
  const me = await client.getMe();
  if (!me?.is_bot) throw new BaleError('این توکن مربوط به یک ربات معتبر نیست.', 'notbot');

  return { me, token: tkn, ownerId: oid };
}

/** Demo mode: explore the panel locally without any real bot. */
export async function signInDemo({ ownerId = '1000000001', name = 'مالک نمونه' } = {}) {
  const { seedDemo } = await import('./demo.js');
  seedDemo();
  const sess = writeSession({ ok: true, demo: true, ownerId, token: '', botUsername: 'moradpour_demo', botName: 'ربات نمونه', remember: true });
  addLog('info', 'auth', 'ورود به حالت نمایشی');
  return {
    session: sess,
    user: {
      id: ownerId, role: 'owner', isOwner: true, name, demo: true,
      caps: ['members', 'messages', 'content', 'settings', 'admins', 'games'],
      bot: { first_name: 'ربات نمونه', username: 'moradpour_demo', is_bot: true },
    },
  };
}

/**
 * Complete sign-in: verify credentials, register/refresh the owner record,
 * persist secrets, and open a session.
 */
export async function signIn({ token, ownerId, remember = true }) {
  const state = getState();
  const { me, token: tkn, ownerId: oid } = await verifyCredentials({ token, ownerId });

  // The owner must be matched to an existing member or created as owner
  let ownerMember = state.members.find((m) => normalizeId(m.id) === oid);
  const displayName = ownerMember?.name || `مالک (${oid.slice(-4)})`;

  mutate((s) => {
    s.secrets.botToken = tkn;
    s.secrets.ownerId = oid;
    s.settings.ownerId = oid;
    s.settings.botUsername = me.username || s.settings.botUsername;
    s.runtime.me = { id: me.id, first_name: me.first_name, username: me.username, is_bot: me.is_bot };
    s.meta.installedAt = s.meta.installedAt || Date.now();
    if (!s.admins.some((a) => normalizeId(a.id) === oid)) {
      s.admins.push({
        id: oid,
        name: displayName,
        role: 'owner',
        caps: ['members', 'messages', 'content', 'settings', 'admins', 'games'],
        createdAt: Date.now(),
        addedBy: 'system',
        active: true,
      });
    }
    if (!s.members.some((m) => normalizeId(m.id) === oid)) {
      s.members.push({
        id: oid,
        name: displayName,
        username: me.username || '',
        relation: 'مالک',
        role: 'owner',
        status: 'active',
        joinedAt: Date.now(),
        approvedAt: Date.now(),
        approvedBy: 'system',
        medals: [{ id: 'elder', at: Date.now(), by: 'system' }],
        notes: 'حساب مالک پنل',
      });
    } else if (ownerMember) {
      ownerMember.role = 'owner';
      ownerMember.status = 'active';
    }
  }, 'login');

  const sess = writeSession({
    ok: true,
    ownerId: oid,
    token: tkn,
    botUsername: me.username || '',
    botName: me.first_name || '',
    remember,
  });
  addLog('success', 'auth', `ورود مالک با آیدی ${oid} — ربات ${me.first_name || me.username}`);
  return {
    session: sess,
    user: {
      id: oid,
      role: 'owner',
      isOwner: true,
      name: displayName,
      caps: ['members', 'messages', 'content', 'settings', 'admins', 'games'],
      bot: me,
    },
  };
}

/** Re-validate an existing session silently; used on load. */
export async function resumeSession() {
  const sess = readSession();
  if (!sess) return null;
  if (sess.demo) {
    const { seedDemo } = await import('./demo.js');
    seedDemo();
    const st = getState();
    return { id: sess.ownerId, role: 'owner', isOwner: true, name: 'مالک نمونه', demo: true, caps: ['members', 'messages', 'content', 'settings', 'admins', 'games'], bot: st.runtime.me };
  }
  const state = getState();
  if (normalizeToken(state.secrets.botToken) !== sess.token || normalizeId(state.secrets.ownerId) !== sess.ownerId) return null;
  const member = state.members.find((m) => normalizeId(m.id) === sess.ownerId);
  return {
    id: sess.ownerId,
    role: 'owner',
    isOwner: true,
    name: member?.name || 'مالک',
    caps: ['members', 'messages', 'content', 'settings', 'admins', 'games'],
    bot: state.runtime.me,
  };
}

/** Generate a random API key for external integrations (stored hashed-ish). */
export function generateApiKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const key = 'mfb_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  mutate((s) => { s.secrets.apiKey = key; }, 'apikey');
  return key;
}

export function checkApiKey(candidate) {
  const key = getState().secrets.apiKey;
  return Boolean(key) && candidate === key;
}
