/* ============================================================================
 * App entry — boot, auth gate, shell and router
 * ========================================================================== */
import { getState, loadState, on, emit } from './core/store.js';
import { bootRuntime, start as startRuntime, isRunning } from './core/runtime.js';
import { resumeSession, readSession } from './core/auth.js';
import { normalizeToken } from './core/bale.js';
import { h, clear, faNum } from './core/util.js';
import { CSS } from './panel/css.js';
import { icon } from './panel/icons.js';
import { bindRenderer, registerRoute, navigate, parseHash, ctx, isAdmin } from './panel/context.js';
import { buildSidebar, buildTopbar, toggleTheme, openSidebar } from './panel/shell.js';
import { renderGate } from './panel/views/gate.js';
import { toast, toastSuccess, toastError } from './panel/ui.js';

import { dashboardView } from './panel/views/dashboard.js';
import { botView } from './panel/views/bot.js';
import { membersView } from './panel/views/members.js';
import { approvalsView } from './panel/views/approvals.js';
import { eventsView } from './panel/views/events.js';
import { messagesView } from './panel/views/messages.js';
import { broadcastView } from './panel/views/broadcast.js';
import { galleryView, guestbookView, suggestionsView, notificationsView } from './panel/views/content.js';
import { gamesView } from './panel/views/games.js';
import { reportsView } from './panel/views/reports.js';
import { settingsView, textsView, menuView, adminsView, permissionsView } from './panel/views/config.js';
import { commandsView } from './panel/views/commands.js';
import { installView } from './panel/views/install.js';
import { backupView } from './panel/views/backup.js';
import { logsView } from './panel/views/logs.js';
import { helpView } from './panel/views/help.js';
import { pollsView } from './panel/views/polls.js';
import { treeView } from './panel/views/tree.js';

/* --------------------------------- styles -------------------------------- */
function injectStyles() {
  if (document.getElementById('mfb-styles')) return;
  const st = document.createElement('style');
  st.id = 'mfb-styles';
  st.textContent = CSS;
  document.head.appendChild(st);
}

/* -------------------------------- routing -------------------------------- */
const ROUTES = {
  dashboard: dashboardView,
  bot: botView,
  members: membersView,
  approvals: approvalsView,
  events: eventsView,
  polls: pollsView,
  tree: treeView,
  gallery: galleryView,
  guestbook: guestbookView,
  suggestions: suggestionsView,
  messages: messagesView,
  broadcast: broadcastView,
  notifications: notificationsView,
  games: gamesView,
  reports: reportsView,
  admins: adminsView,
  permissions: permissionsView,
  settings: settingsView,
  texts: textsView,
  menu: menuView,
  commands: commandsView,
  install: installView,
  backup: backupView,
  logs: logsView,
  help: helpView,
};
const ADMIN_ONLY = new Set(['admins', 'permissions', 'settings', 'backup']);
for (const [name, view] of Object.entries(ROUTES)) registerRoute(name, view);

/* ------------------------------- rendering ------------------------------- */
let root = null;
let mode = 'booting'; // booting | gate | app | first-run

// Expose the real renderer through the context so views call ctx.render()
ctx.render = () => { if (mode === 'app') { render(); } };
ctx.refresh = ctx.render;

function appRoot() {
  return document.getElementById('app') || document.body;
}

function render() {
  if (mode !== 'app') return;
  if (mode !== 'app') return;

  const s = getState();
  const existing = document.querySelector('.app');
  const content = existing?.querySelector('.content');
  const view = renderCurrentView();

  if (!existing) {
    root = h('div.app');
    root.append(buildSidebar(), h('div.main', [buildTopbar(), h('div.content')]));
    appRoot().appendChild(root);
  } else {
    // refresh sidebar + topbar active state cheaply
    const oldSide = existing.querySelector('.sidebar');
    const newSide = buildSidebar();
    if (oldSide) oldSide.replaceWith(newSide);
    const oldTop = existing.querySelector('.topbar');
    const newTop = buildTopbar();
    if (oldTop) oldTop.replaceWith(newTop);
  }
  const c = document.querySelector('.content');
  clear(c);
  c.appendChild(view);
  document.title = `${{ dashboard: 'داشبورد', bot: 'اتصال ربات', members: 'اعضای خانواده', approvals: 'تأیید هویت', events: 'مناسبت‌ها', messages: 'پیام‌ها', broadcast: 'پیام همگانی', games: 'بازی‌ها', settings: 'تنظیمات' }[ctx.route.name] || 'پنل'} — ${s.settings.botName}`;
}

function renderCurrentView() {
  const name = ctx.route.name;
  if (ADMIN_ONLY.has(name) && !isAdminForPanel()) {
    return h('div.card', h('div.empty', [h('div.e-ico', '🔒'), h('b', 'دسترسی محدود'), h('p', 'این بخش فقط برای مالک و مدیران است.')]));
  }
  try {
    return ROUTES[name]?.() || dashboardView();
  } catch (e) {
    console.error('view error', name, e);
    return h('div.card', h('div.empty', [h('div.e-ico', '⚠️'), h('b', 'خطا در نمایش این بخش'), h('p', String(e.message))]));
  }
}

function isAdminForPanel() {
  return ctx.user?.role === 'owner' || ctx.user?.role === 'admin' || ctx.user?.isOwner;
}

/* ------------------------------- boot ------------------------------------ */
async function boot() {
  injectStyles();
  document.documentElement.dataset.theme = document.documentElement.dataset.theme || 'light';
  try {
    const savedTheme = localStorage.getItem('mfb_theme');
    if (savedTheme) { ctx.theme = savedTheme; document.documentElement.dataset.theme = savedTheme; }
  } catch { /* noop */ }

  loadState();
  registerServiceWorker();

  const s = getState();
  const hasToken = Boolean(normalizeToken(s.secrets.botToken));
  const session = readSession();

  if (!hasToken && !s.meta.installedAt) {
    // First ever visit → onboarding gate
    mode = 'gate';
    mountGate();
    return;
  }

  if (!session && hasToken) {
    // token exists but session expired → require re-auth
    mode = 'gate';
    mountGate();
    return;
  }

  const user = await resumeSession();
  if (!user) {
    mode = 'gate';
    mountGate();
    return;
  }

  ctx.user = user;
  ctx.theme = ctx.theme || 'light';
  mode = 'app';
  const route = parseHash();
  ctx.route = route;
  bootRuntime();
  render();
  refreshBoot();
  maybeAutoStart();

  window.addEventListener('hashchange', () => {
    const r = parseHash();
    ctx.route = r;
    render();
  });

  on('change', () => {
    if (mode === 'app') scheduleRender();
  });
  document.addEventListener('shell:refresh', () => { if (mode === 'app') render(); });
  document.addEventListener('runtime:tick', () => { if (mode === 'app') updateGlance(); });
  setInterval(() => { if (mode === 'app') updateGlance(); }, 2500);
}

let renderTimer = null;
function scheduleRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(() => { render(); }, 60);
}

function updateGlance() {
  const el = document.getElementById('glance-status');
  if (!el) return;
  const s = getState();
  const running = isRunning();
  const online = s.runtime.online && running;
  el.className = 'pill' + (online ? ' ok' : ' warn');
  clear(el);
  el.append(h('span.dot' + (online ? '.live' : '')), online ? 'فعال' : 'آماده');
}

function maybeAutoStart() {
  const s = getState();
  if (s.runtime.online && normalizeToken(s.secrets.botToken)) {
    setTimeout(() => { if (!isRunning()) startRuntime({ silent: true }); }, 1200);
  }
}

function refreshBoot() {
  const boot = document.getElementById('boot');
  if (boot) { boot.classList.add('out'); setTimeout(() => boot.remove(), 500); }
  window.__APP_BOOTED__ = true;
}

/* ------------------------------- gate ------------------------------------ */
function mountGate() {
  const app = appRoot();
  clear(app);
  const host = h('div');
  const re = () => {
    clear(host);
    host.appendChild(renderGate({
      render: re,
      onSuccess: async (user) => {
        ctx.user = user;
        mode = 'app';
        const s = getState();
        s.meta.installedAt = s.meta.installedAt || Date.now();
        ctx.route = { name: 'dashboard', params: {} };
        bootAfterLogin();
      },
    }));
  };
  re();
  app.appendChild(host);
  refreshBoot();
}

async function bootAfterLogin() {
  mode = 'app';
  bootRuntime();
  render();
  toastSuccess('خوش آمدید! پنل مدیریت خانواده آماده است.');
  // auto-start the engine if a token exists
  if (normalizeToken(getState().secrets.botToken)) {
    startRuntime({ silent: true }).catch(() => {});
  }
  on('change', () => { if (mode === 'app') scheduleRender(); });
  document.addEventListener('shell:refresh', () => { if (mode === 'app') render(); });
  document.addEventListener('runtime:tick', () => { if (mode === 'app') updateGlance(); });
  setInterval(() => { if (mode === 'app') updateGlance(); }, 2500);
  window.addEventListener('hashchange', () => {
    const r = parseHash();
    if (ctx.route.name !== r.name || JSON.stringify(ctx.route.params) !== JSON.stringify(r.params)) {
      ctx.route = r;
      render();
    }
  });
}

/* ---------------------------- service worker ----------------------------- */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol === 'file:') return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  });
}

/* ------------------------------- start ----------------------------------- */
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => boot().catch(fatal));
} else {
  boot().catch(fatal);
}

function fatal(e) {
  console.error(e);
  const app = appRoot();
  app.innerHTML = '';
  app.appendChild(h('div', { style: { padding: '40px', textAlign: 'center', fontFamily: 'Tahoma' } }, [
    h('div', { style: { fontSize: '40px' } }, '⚠️'),
    h('h2', 'خطا در راه‌اندازی پنل'),
    h('p', { style: { color: '#666', fontSize: '13px' } }, String(e?.message || e)),
    h('button.btn.btn-primary', { onclick: () => location.reload() }, 'تلاش دوباره'),
  ]));
  refreshBoot();
}

// expose for debugging in the console
window.MFB = { getState, render, ctx, navigate };
