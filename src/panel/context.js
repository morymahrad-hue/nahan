/* ============================================================================
 * Shared panel context: route management, state access, navigation
 * ========================================================================== */
import { getState, on, emit, mutate } from '../core/store.js';
import { createBaleClient, normalizeToken } from '../core/bale.js';
import { enNum, faNum, uid } from '../core/util.js';

export const ctx = {
  route: { name: 'dashboard', params: {} },
  user: null,
  theme: 'light',
  listeners: new Set(),
  navigate,
  setUser(u) { this.user = u; this.render(); },
  client() {
    const token = normalizeToken(getState().secrets.botToken);
    return token ? createBaleClient({ token }) : null;
  },
  state: getState,
  toast: null,
  render: () => {},
};

const routes = new Map();

export function registerRoute(name, view) {
  routes.set(name, view);
}

export function hasRoute(name) { return routes.has(name); }

export function navigate(name, params = {}) {
  if (!routes.has(name)) name = 'dashboard';
  ctx.route = { name, params };
  if (location.hash !== `#/${name}`) {
    history.replaceState(null, '', `#/${name}`);
  }
  emit('route', ctx.route);
  ctx.refresh && ctx.refresh();
  try { document.querySelector('.content')?.scrollTo?.({ top: 0 }); window.scrollTo({ top: 0 }); } catch { /* jsdom */ }
}

export function refresh() { ctx.refresh && ctx.refresh(); }

let renderFn = null;
export function bindRenderer(fn) {
  renderFn = fn;
  ctx.render = () => renderFn?.();
}

export function currentView() {
  return routes.get(ctx.route.name) || routes.get('dashboard');
}

export function parseHash() {
  const hash = location.hash.replace(/^#\/?/, '');
  const [name, query] = hash.split('?');
  const params = {};
  if (query) new URLSearchParams(query).forEach((v, k) => { params[k] = v; });
  if (name && routes.has(name)) return { name, params };
  return { name: 'dashboard', params: {} };
}

/** Admin access control for the authenticated session. */
export function isOwner() {
  return ctx.user?.role === 'owner' || ctx.user?.isOwner;
}
export function isAdmin() {
  return ['owner', 'admin'].includes(ctx.user?.role) || ctx.user?.isOwner;
}
export function can(cap) {
  if (isOwner()) return true;
  const caps = ctx.user?.caps || [];
  return caps.includes(cap);
}

export function requireAdmin(view) {
  return () => {
    if (!isAdmin()) {
      return renderDenied();
    }
    return view();
  };
}

function renderDenied() {
  const { h } = window.__ui__ || {};
  const wrap = document.createElement('div');
  wrap.className = 'card';
  wrap.innerHTML = '<div class="empty"><div class="e-ico">🔒</div><b>دسترسی محدود</b><p>این بخش فقط برای مدیران خانواده در دسترس است. با حساب مالک وارد شوید یا از ادمین دسترسی بگیرید.</p></div>';
  return wrap;
}

export function nowId() { return uid('id'); }
export { enNum, faNum };
