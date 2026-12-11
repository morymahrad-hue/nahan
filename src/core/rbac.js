/* ============================================================================
 * Role-based access control for the bot
 * ========================================================================== */

import { ROLE_ORDER, ROLE_LABELS } from '../config.js';

export { ROLE_LABELS, ROLE_ORDER };

export function roleRank(role) {
  const i = ROLE_ORDER.indexOf(role);
  return i === -1 ? 99 : i;
}

export function isAtLeast(userRole, minRole) {
  return roleRank(userRole) <= roleRank(minRole);
}

export function isPositiveId(id) {
  return /^\d{3,}$/.test(String(id || '').trim());
}

export function normalizeId(id) {
  return String(id ?? '').trim().replace(/^@/, '');
}

/**
 * Find the member record for a platform sender.
 * @param {object} state
 * @param {object} from  { id, username, first_name, last_name }
 */
export function findMember(state, from) {
  const id = normalizeId(from?.id);
  if (!id) return null;
  return state.members.find((m) => normalizeId(m.id) === id) || null;
}

export function findPending(state, id) {
  const norm = normalizeId(id);
  return state.pending.find((p) => normalizeId(p.id) === norm) || null;
}

/** Returns a user object { id, role, member } or { id, role:'guest' } */
export function userFor(state, from) {
  const id = normalizeId(from?.id);
  const member = findMember(state, from);
  if (!member) {
    const ownerId = normalizeId(state.secrets.ownerId || state.settings.ownerId);
    if (id && id === ownerId) {
      return { id, role: 'owner', member: null, ownerVirtual: true };
    }
    return { id, role: 'guest', member: null };
  }
  const ownerId = normalizeId(state.secrets.ownerId || state.settings.ownerId);
  let role = member.role || 'member';
  if (id && id === ownerId) role = 'owner';
  if (member.status === 'blocked') role = 'blocked';
  if (member.status === 'pending') role = 'guest';
  return { id, role, member };
}

export function canUseBot(user) {
  if (!user) return false;
  return ['owner', 'admin', 'moderator', 'member'].includes(user.role);
}

export function canApprove(user) {
  return user && ['owner', 'admin', 'moderator'].includes(user.role);
}

export function canManage(user) {
  return user && ['owner', 'admin'].includes(user.role);
}

export function isOwner(user) { return user?.role === 'owner'; }

/** Count active family members (used to gate the bot lock/limits). */
export function activeCount(state) {
  return state.members.filter((m) => m.status === 'active').length;
}
