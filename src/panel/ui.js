/* ============================================================================
 * UI kit — toasts, modals, confirm, forms, selects, tabs and shared bits
 * ========================================================================== */
import { h, clear, faNum, esc, initials, uid, clamp } from '../core/util.js';
import { icon } from './icons.js';

/* -------------------------------- Toasts --------------------------------- */
export function toast(message, { type = 'info', title = '', timeout = 3800 } = {}) {
  let root = document.querySelector('.toasts');
  if (!root) { root = h('div.toasts'); document.body.appendChild(root); }
  const icons = { success: 'check', error: 'alert', info: 'info', warn: 'alert' };
  const el = h('div.toast.' + type);
  el.appendChild(h('div.t-ico', [icon(icons[type] || 'info', 13)]));
  const body = h('div.t-body');
  if (title) body.appendChild(h('b', title));
  body.appendChild(h('div', message));
  el.appendChild(body);
  const x = h('button.t-x', { onclick: () => dismiss() }, [icon('x', 13)]);
  el.appendChild(x);
  root.appendChild(el);
  let done = false;
  function dismiss() {
    if (done) return; done = true;
    el.classList.add('out');
    setTimeout(() => el.remove(), 260);
  }
  if (timeout) setTimeout(dismiss, timeout);
  return dismiss;
}

export const toastSuccess = (m, t) => toast(m, { type: 'success', title: t });
export const toastError = (m, t) => toast(m, { type: 'error', title: t || 'خطا' });

export function toastErrorObj(e, fallback = 'عملیات ناموفق بود') {
  return toast(e?.message || fallback, { type: 'error', title: 'خطا' });
}

/* -------------------------------- Modals --------------------------------- */
let modalStack = 0;

export function modal({ title, body, footer, wide = false, xwide = false, narrow = false, onClose, closeOnBackdrop = true }) {
  modalStack++;
  const root = h('div.modal-root');
  const backdrop = h('div.modal-backdrop', {
    onclick: () => { if (closeOnBackdrop) close(); },
  });
  const dialog = h(`div.modal${wide ? '.wide' : ''}${xwide ? '.xwide' : ''}${narrow ? '.narrow' : ''}`, { role: 'dialog', 'aria-modal': 'true' });
  const head = h('div.modal-head', [
    h('h3', title || ''),
    h('button.close-x', { onclick: () => close(), title: 'بستن', 'aria-label': 'بستن' }, [icon('x', 16)]),
  ]);
  const bodyEl = h('div.modal-body');
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else if (body instanceof Node) bodyEl.appendChild(body);
  else if (Array.isArray(body)) body.forEach((b) => bodyEl.appendChild(b));
  const footEl = h('div.modal-foot');
  if (footer) {
    if (typeof footer === 'string') footEl.innerHTML = footer;
    else if (footer instanceof Node) footEl.appendChild(footer);
    else if (Array.isArray(footer)) footer.forEach((f) => footEl.appendChild(f));
    dialog.append(head, bodyEl, footEl);
  } else {
    dialog.append(head, bodyEl);
  }
  root.append(backdrop, dialog);

  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
  }
  function close() {
    if (!root.isConnected) return;
    document.removeEventListener('keydown', onKey, true);
    root.remove();
    modalStack = Math.max(0, modalStack - 1);
    onClose?.();
  }
  document.addEventListener('keydown', onKey, true);
  document.body.appendChild(root);
  setTimeout(() => {
    const focusable = dialog.querySelector('input,textarea,select,button.btn-primary');
    focusable?.focus?.();
  }, 60);
  return { close, root, body: bodyEl, head, foot: footEl };
}

export function confirmDialog({ title = 'تأیید عملیات', message = 'مطمئن هستید؟', confirmText = 'تأیید', cancelText = 'انصراف', danger = false, iconName }) {
  return new Promise((resolve) => {
    const box = h('div', { style: { display: 'flex', gap: '14px', alignItems: 'flex-start' } }, [
      h('div.avatar.lg' + (danger ? '' : ''), { style: { background: danger ? 'var(--danger-soft)' : 'var(--brand-soft)', color: danger ? 'var(--danger)' : 'var(--brand)', width: '46px', height: '46px', borderRadius: '14px' } }, [icon(iconName || (danger ? 'alert' : 'info'), 22)]),
      h('div', [h('b', { style: { fontSize: '14px' } }, title), h('p.muted', { style: { margin: '6px 0 0', fontSize: '12.5px', lineHeight: 1.9 } }, message)]),
    ]);
    const m = modal({
      title: 'تأیید',
      narrow: true,
      body: box,
      footer: [
        h('button.btn.btn-ghost', { onclick: () => { m.close(); resolve(false); } }, cancelText),
        h(`button.btn.${danger ? 'btn-danger' : 'btn-primary'}`, { onclick: () => { m.close(); resolve(true); } }, [icon(danger ? 'trash' : 'check', 16), confirmText]),
      ],
      onClose: () => resolve(false),
    });
  });
}

export function promptDialog({ title = 'ورود اطلاعات', label = '', value = '', placeholder = '', type = 'text', help = '', validate }) {
  return new Promise((resolve) => {
    const input = h('input.input', { value, placeholder, type });
    const err = h('div.err');
    const body = h('div', [
      label ? h('div.field', [h('label', label), input, help ? h('div.hint', help) : null, err]) : input,
    ]);
    const submit = () => {
      const v = input.value.trim();
      err.textContent = '';
      if (validate) {
        const msg = validate(v);
        if (msg) { err.textContent = msg; input.classList.add('invalid'); return; }
      }
      m.close();
      resolve(v);
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    const m = modal({
      title,
      narrow: true,
      body,
      footer: [
        h('button.btn.btn-ghost', { onclick: () => { m.close(); resolve(null); } }, 'انصراف'),
        h('button.btn.btn-primary', { onclick: submit }, 'ثبت'),
      ],
      onClose: () => resolve(null),
    });
    setTimeout(() => input.focus(), 80);
  });
}

/* ------------------------------- Form kit -------------------------------- */
export function field({ label, input, hint, error, full = false, tip }) {
  return h('div.field' + (full ? '.full' : ''), [
    label ? h('label', [label, tip ? h('span.tip', { 'data-tip': tip }, '?') : null]) : null,
    input,
    error ? h('div.err', error) : null,
    hint ? h('div.hint', hint) : null,
  ]);
}

export function textInput({ value = '', placeholder = '', type = 'text', ltr = false, name, oninput, onchange, maxlength, min, max, required, autofocus, id }) {
  return h('input.input' + (ltr ? '.ltr' : ''), {
    value: value ?? '', placeholder, type, name, oninput, onchange, maxlength, min, max, required, autofocus, id,
  });
}

export function textarea({ value = '', placeholder = '', rows = 4, name, oninput, ltr = false, maxlength }) {
  return h('textarea.textarea' + (ltr ? '.ltr' : ''), { value: value ?? '', placeholder, rows, name, oninput, maxlength });
}

export function select({ value, options, name, onchange, id }) {
  const el = h('select.select', { name, onchange, id });
  for (const o of options) {
    const opt = h('option', { value: o.value }, o.label);
    if (String(o.value) === String(value)) opt.selected = true;
    el.appendChild(opt);
  }
  return el;
}

export function switchControl({ checked = false, onchange, label, desc }) {
  const sw = h('button.switch' + (checked ? '.on' : ''), {
    type: 'button', role: 'switch', 'aria-checked': checked ? 'true' : 'false',
    onclick: () => {
      const on = !sw.classList.contains('on');
      sw.classList.toggle('on', on);
      sw.setAttribute('aria-checked', on ? 'true' : 'false');
      onchange?.(on);
    },
  });
  const row = h('div.switch-row', [
    h('div.grow', [label ? h('b', label) : null, desc ? h('small', desc) : null]),
    sw,
  ]);
  row._switch = sw;
  return row;
}

export function tabs(items, activeId, onChange) {
  const bar = h('div.tabs');
  for (const it of items) {
    const b = h('button.tab' + (it.id === activeId ? '.active' : ''), {
      onclick: () => { bar.querySelectorAll('.tab').forEach((x) => x.classList.remove('active')); b.classList.add('active'); onChange(it.id); },
    }, [it.emoji ? h('span', it.emoji) : null, it.label, it.count != null ? h('span.pill.sm', faNum(it.count)) : null]);
    bar.appendChild(b);
  }
  return bar;
}

export function empty({ emoji = '🌿', title, text, action }) {
  return h('div.empty', [
    h('div.e-ico', emoji),
    h('b', title || 'هنوز چیزی ثبت نشده'),
    text ? h('p', text) : null,
    action || null,
  ]);
}

export function statusPill(status) {
  const map = {
    active: ['ok', 'فعال'], pending: ['warn', 'در انتظار'], approved: ['ok', 'تأییدشده'], rejected: ['danger', 'رد شده'],
    blocked: ['danger', 'مسدود'], left: ['', 'خروج'], online: ['ok', 'آنلاین'], offline: ['', 'آفلاین'], new: ['info', 'جدید'],
    read: ['ok', 'خوانده‌شده'], draft: ['', 'پیش‌نویس'], paused: ['warn', 'متوقف'], sent: ['info', 'ارسال‌شده'],
    scheduled: ['warn', 'زمان‌بندی'], archived: ['', 'بایگانی'], error: ['danger', 'خطا'], success: ['ok', 'موفق'],
  };
  const [cls, label] = map[status] || ['', status];
  return h(`span.pill.${cls}`, label);
}

export function avatar(name, size = '', cls = '') {
  const idx = Math.abs([...(name || '')].reduce((a, c) => a + c.charCodeAt(0), 0)) % 8;
  return h(`div.avatar.avatar-${idx}${size ? '.' + size : ''}${cls ? '.' + cls : ''}`, initials(name || '?'));
}

export function statCard({ label, value, icon: iconName, tone = '', delta, spark, sub }) {
  const card = h('div.card.hover.stat');
  card.appendChild(h('div.stat-top', [
    h('div', [h('div.val', value), h('div.lbl', label)]),
    h(`div.stat-ico.${tone}`, [icon(iconName || 'activity', 19)]),
  ]));
  if (delta != null) {
    card.appendChild(h(`div.delta.${delta >= 0 ? 'up' : 'down'}`, `${delta >= 0 ? '▲' : '▼'} ${faNum(Math.abs(delta))}٪`));
  }
  if (sub) card.appendChild(h('div.lbl', { style: { marginTop: '4px' } }, sub));
  if (spark && spark.length > 1) card.appendChild(sparkline(spark));
  return card;
}

export function sparkline(values, { color } = {}) {
  const w = 100, hgt = 34, max = Math.max(...values, 1), min = Math.min(...values, 0);
  const pts = values.map((v, i) => [i * (w / (values.length - 1)), hgt - ((v - min) / (max - min || 1)) * (hgt - 6) - 3]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${w},${hgt} L0,${hgt} Z`;
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('class', 'spark');
  s.setAttribute('viewBox', `0 0 ${w} ${hgt}`);
  s.setAttribute('preserveAspectRatio', 'none');
  const f = document.createElementNS(ns, 'path'); f.setAttribute('d', area); f.setAttribute('class', 'fill'); f.setAttribute('fill', color || 'rgba(22,163,74,.14)');
  const p = document.createElementNS(ns, 'path'); p.setAttribute('d', line); p.setAttribute('class', 'line'); if (color) p.setAttribute('stroke', color);
  s.append(f, p);
  return s;
}

export function copyButton(text, label = 'کپی') {
  const b = h('button.copy-btn', label);
  b.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = h('textarea', { value: text });
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    b.classList.add('done'); b.textContent = '✓ کپی شد';
    setTimeout(() => { b.classList.remove('done'); b.textContent = label; }, 1600);
  });
  return b;
}

export function codeBlock(code, { label } = {}) {
  return h('div.code', [label ? copyButton(code, label) : copyButton(code), code]);
}

export function pageHead(title, desc, actions) {
  return h('div.page-head', [
    h('div', [h('h1', title), desc ? h('p', desc) : null]),
    actions ? h('div.actions', actions) : null,
  ]);
}

export function card({ title, iconName, action, body, sub, cls = '' }) {
  const el = h(`div.card${cls ? '.' + cls : ''}`);
  if (title) {
    el.appendChild(h('div.card-head', [
      h('h3', [iconName ? icon(iconName, 17) : null, title]),
      action || null,
    ]));
  }
  if (sub) el.appendChild(h('div.card-sub', sub));
  if (typeof body === 'string') el.appendChild(h('div', { html: body }));
  else if (body instanceof Node) el.appendChild(body);
  else if (Array.isArray(body)) body.forEach((b) => el.appendChild(b));
  return el;
}

export function sectionTitle(title, iconName, right) {
  return h('div.section-title', [iconName ? icon(iconName, 16) : null, h('span', title), h('span.line'), right || null]);
}

export function kvList(rows) {
  const dl = h('dl.kv');
  for (const [k, v] of rows) {
    if (v == null) continue;
    dl.appendChild(h('dt', k));
    const dd = h('dd');
    if (v instanceof Node) dd.appendChild(v); else dd.textContent = v;
    dl.appendChild(dd);
  }
  return dl;
}

export function dataTable({ columns, rows, onRowClick, emptyText }) {
  if (!rows.length) return empty({ title: emptyText || 'موردی یافت نشد', text: 'هنوز داده‌ای در این بخش نیست.' });
  const wrap = h('div.table-wrap');
  const table = h('table.tbl');
  const thead = h('thead', [h('tr', columns.map((c) => h('th', c.label)))]);
  const tbody = h('tbody');
  for (const row of rows) {
    const tr = h('tr');
    if (onRowClick) { tr.style.cursor = 'pointer'; tr.addEventListener('click', (e) => { if (e.target.closest('button,a')) return; onRowClick(row); }); }
    for (const c of columns) {
      const td = h('td');
      const val = c.render ? c.render(row) : row[c.key];
      if (val instanceof Node) td.appendChild(val); else if (val != null) td.textContent = val;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.append(thead, tbody);
  wrap.appendChild(table);
  return wrap;
}

/**
 * Wrap an async click handler with a busy state so double-clicks cannot fire
 * the action twice. Shows a small spinner in the button while running.
 */
export function busyAction(btn, fn) {
  return async (e) => {
    if (btn.dataset.busy === '1') return;
    btn.dataset.busy = '1';
    btn.classList.add('is-busy');
    const original = btn.innerHTML;
    btn.style.opacity = '.7';
    btn.style.pointerEvents = 'none';
    try {
      await fn(e);
    } catch (err) {
      toast(err?.message || 'خطا', { type: 'error' });
    } finally {
      btn.dataset.busy = '';
      btn.classList.remove('is-busy');
      btn.style.opacity = '';
      btn.style.pointerEvents = '';
      if (btn.isConnected) btn.innerHTML = original;
    }
  };
}

export function iconButton(name, title, onclick, cls = 'btn-ghost') {
  return h(`button.btn.btn-sm.btn-icon.${cls}`, { title, onclick, 'aria-label': title }, [icon(name, 15)]);
}

export function searchInput(placeholder, oninput) {
  return h('div.search', [
    icon('search', 16),
    h('input.input', { placeholder, oninput: (e) => oninput(e.target.value.trim()) }),
  ]);
}

export function progressBar(value, { tone = '', label } = {}) {
  const wrap = h('div', [label ? h('div.row.between.small', [h('span', label), h('span.nums', faNum(Math.round(value)) + '٪')]) : null,
    h(`div.progress.${tone}`, [h('i', { style: { width: clamp(value, 0, 100) + '%' } })])]);
  return wrap;
}

export function serializeForm(root) {
  const data = {};
  root.querySelectorAll('input,select,textarea').forEach((el) => {
    if (!el.name) return;
    if (el.type === 'checkbox') data[el.name] = el.checked;
    else if (el.type === 'number') data[el.name] = el.value === '' ? null : Number(el.value);
    else data[el.name] = el.value;
  });
  return data;
}

export function download(filename, content, type = 'application/json') {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function relTime(ts) {
  const d = Math.floor((Date.now() - ts) / 1000);
  if (d < 10) return 'همین الان';
  if (d < 60) return `${faNum(d)} ثانیه پیش`;
  if (d < 3600) return `${faNum(Math.floor(d / 60))} دقیقه پیش`;
  if (d < 86400) return `${faNum(Math.floor(d / 3600))} ساعت پیش`;
  return `${faNum(Math.floor(d / 86400))} روز پیش`;
}

export { esc, faNum, initials, uid, clamp, icon };
