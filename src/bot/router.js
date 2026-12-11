/* ============================================================================
 * Bot router — decides what to do with every incoming Bale update.
 * Pure-ish: receives (state, update, reply) so it can be unit-tested without
 * any network. The runtime wires the real network sender.
 * ========================================================================== */

import { getState, mutate, addLog } from '../core/store.js';
import { userFor, canApprove, canManage, isPositiveId, normalizeId } from '../core/rbac.js';
import { findMember, findPending } from '../core/rbac.js';
import { template, enNum, uid, pick, truncate, faNum, jalaliDateString } from '../core/util.js';
import { RELATION_OPTIONS, PHONE_RE, LIMITS, APP } from '../config.js';
import * as auth from './auth.js';
import * as menu from './menu.js';
import * as commands from './commands.js';
import { pendingKeyboard } from './auth.js';

const recent = new Map(); // chatId -> { text, at } throttle for duplicate prompts

function recordChat(chatId, name, direction, text) {
  mutate((s) => {
    s.ui.botChat.push({ id: uid('bc'), at: Date.now(), chatId: String(chatId), name, direction, text: String(text).slice(0, 2000) });
    if (s.ui.botChat.length > 500) s.ui.botChat.splice(0, s.ui.botChat.length - 500);
  }, 'botchat');
}

function shouldPrompt(chatId, key, ttl = 60000) {
  const k = `${chatId}:${key}`;
  const last = recent.get(k);
  const now = Date.now();
  if (last && now - last < ttl) return false;
  recent.set(k, now);
  if (recent.size > 2000) recent.clear();
  return true;
}

export function extractUpdate(update) {
  if (!update) return null;
  if (update.message) return { kind: 'message', ...update.message };
  if (update.edited_message) return { kind: 'edited', ...update.edited_message };
  if (update.callback_query) return { kind: 'callback', ...update.callback_query };
  if (update.channel_post) return { kind: 'channel', ...update.channel_post };
  return null;
}

export function senderOf(msg) {
  const from = msg?.from || {};
  return {
    id: normalizeId(from.id ?? msg?.chat?.id),
    username: from.username || '',
    first_name: from.first_name || '',
    last_name: from.last_name || '',
    name: [from.first_name, from.last_name].filter(Boolean).join(' ') || from.username || 'کاربر',
  };
}

/**
 * Main entry. Returns a list of outbox operations (so runtime can send them
 * and tests can assert them).
 * @param {object} state
 * @param {object} update
 * @param {(chatId:string, text:string, extra?:object)=>Promise|any} reply
 */
export async function handleUpdate(state, update, reply) {
  const msg = extractUpdate(update);
  if (!msg) return;
  const sender = senderOf(msg);
  const chatId = normalizeId(msg.chat?.id ?? sender.id);
  const text = String(msg.text || msg.caption || '').trim();
  const isCallback = msg.kind === 'callback';
  const callbackData = isCallback ? String(msg.data || '') : '';

  // 1) block non-message kinds we do not support
  if (!chatId || !sender.id) return;

  recordChat(chatId, sender.name, 'in', text || (msg.contact ? '[مخاطب]' : '[پیام]'));

  const settings = state.settings;
  const user = userFor(state, { id: sender.id, username: sender.username, first_name: sender.first_name });

  // 2) global lock
  if (settings.lock?.enabled && !['owner', 'admin'].includes(user.role)) {
    if (shouldPrompt(chatId, 'lock', 6 * 3600e3)) {
      await send(reply, chatId, settings.lock.text || '⛔️ ربات موقتاً غیرفعال است.');
    }
    return;
  }

  // 3) blocked users
  if (user.member?.status === 'blocked') {
    if (shouldPrompt(chatId, 'blocked', 6 * 3600e3)) {
      await send(reply, chatId, template(settings.blockedText, { name: sender.name }));
    }
    return;
  }

  // 4) admin callbacks (approve / reject from notification buttons)
  if (isCallback && canApprove(user)) {
    const handled = await commands.handleCallback(state, user, sender, chatId, callbackData, reply);
    if (handled) return;
  }

  // 5) registration / approval gate
  if (user.role === 'guest') {
    if (isCallback && callbackData.startsWith('reg:')) {
      await auth.handleRegCallback(state, sender, chatId, callbackData, reply);
      return;
    }
    const pending = findPending(state, sender.id);
    if (pending) {
      if (shouldPrompt(chatId, 'awaiting', 12 * 3600e3)) {
        await send(reply, chatId, template(settings.pendingText, { name: sender.name }), pendingKeyboard());
      }
      return;
    }
    if (!settings.requireApproval) {
      // open mode: auto-admit as member
      await auth.autoAdmit(state, sender, chatId, reply);
      return;
    }
    await auth.runRegistration(state, sender, chatId, text, msg, reply);
    return;
  }

  // 6) member/admin routing
  auth.clearSession(sender.id);
  await commands.route(state, user, sender, chatId, text, msg, reply, { isCallback, callbackData });
}

export async function send(reply, chatId, text, extra = {}) {
  const chunk = String(text ?? '').slice(0, LIMITS.text);
  let out = { chatId, text: chunk, extra };
  if (text === null || text === undefined) return;
  recordChat(chatId, 'ربات', 'out', chunk);
  await reply(chatId, chunk, extra);
}

export function notifyAdmins(state, text, keyboard) {
  const ids = new Set();
  if (state.secrets.ownerId) ids.add(normalizeId(state.secrets.ownerId));
  state.admins.forEach((a) => ids.add(normalizeId(a.id)));
  state.members.filter((m) => ['owner', 'admin', 'moderator'].includes(m.role) && m.status === 'active').forEach((m) => ids.add(normalizeId(m.id)));
  return [...ids].filter(isPositiveId).map((id) => ({ chatId: id, text, extra: { keyboard } }));
}

export { auth, menu, commands };
