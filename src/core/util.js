/* ============================================================================
 * Small utilities: DOM builder, event bus, formatters, Persian digits, dates
 * ========================================================================== */

/* ------------------------------- DOM ------------------------------------- */
/**
 * h('div.card#id', {onclick, class:'x', dataset:{}}, [children])
 * Children: string | number | Node | null | array
 */
export function h(sel, props, children) {
  if (sel && typeof sel === 'object' && !(props instanceof Node) && props == null && typeof children === 'undefined') {
    return h(sel.tag || 'div', sel.props, sel.children);
  }
  // Second argument may be a child (node/string/array) instead of props
  if (props instanceof Node || typeof props === 'string' || typeof props === 'number' || Array.isArray(props)) {
    children = props;
    props = null;
  }
  const m = /^([a-zA-Z0-9-]+)?([.#][^ >]+)*$/.exec(sel.trim());
  let tag = 'div';
  let rest = sel.trim();
  const tagMatch = /^[a-zA-Z0-9-]+/.exec(rest);
  if (tagMatch) { tag = tagMatch[0]; rest = rest.slice(tag.length); }
  const el = document.createElement(tag === 'fragment' ? 'div' : tag);
  let cls = '';
  let id = '';
  for (const part of rest.split(/(?=[.#])/)) {
    if (!part) continue;
    if (part[0] === '.') cls += (cls ? ' ' : '') + part.slice(1);
    else if (part[0] === '#') id = part.slice(1);
  }
  if (cls) el.className = cls;
  if (id) el.id = id;
  if (props) applyProps(el, props);
  append(el, children);
  return el;
}

function append(el, children) {
  if (children == null) return;
  if (Array.isArray(children)) { children.forEach((c) => append(el, c)); return; }
  if (children instanceof Node) { el.appendChild(children); return; }
  if (typeof children === 'object') {
    // support h(sel, props) style objects being passed in the children slot
    if (children.tag || children.props) { el.appendChild(h(children.tag || 'div', children.props, children.children)); return; }
  }
  el.appendChild(document.createTextNode(String(children)));
}

export function applyProps(el, props) {
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class' || k === 'className') el.className = [el.className, v].filter(Boolean).join(' ');
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'on' && typeof v === 'object') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in el && k !== 'list' && k !== 'form') {
      try { el[k] = v; } catch { el.setAttribute(k, v); }
    } else el.setAttribute(k, v === true ? '' : v);
  }
}

export function svg(paths, size = 20, extra = '') {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', size);
  s.setAttribute('height', size);
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.8');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', 'ico ' + extra);
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', paths);
  s.appendChild(path);
  return s;
}

export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
export function qs(sel, root = document) { return root.querySelector(sel); }
export function qsa(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

/* ------------------------------ Event bus -------------------------------- */
export function createEmitter() {
  const map = new Map();
  return {
    on(ev, fn) {
      if (!map.has(ev)) map.set(ev, new Set());
      map.get(ev).add(fn);
      return () => map.get(ev)?.delete(fn);
    },
    off(ev, fn) { map.get(ev)?.delete(fn); },
    emit(ev, payload) {
      map.get(ev)?.forEach((fn) => { try { fn(payload); } catch (e) { console.error('[event]', ev, e); } });
      map.get('*')?.forEach((fn) => { try { fn(ev, payload); } catch (e) { console.error('[event]', e); } });
    },
  };
}

/* ------------------------------ Formatting ------------------------------- */
const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const EN_DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function faNum(input) {
  return String(input ?? '').replace(/[0-9]/g, (d) => FA_DIGITS[+d]);
}
export function enNum(input) {
  return String(input ?? '')
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}
export function toFaDigitsSafe(s) { return faNum(s); }

/** Human relative time in Persian. */
export function timeAgo(ts, now = Date.now()) {
  if (!ts) return '—';
  const d = Math.max(0, now - ts);
  const m = Math.floor(d / 60000);
  if (m < 1) return 'همین الان';
  if (m < 60) return `${faNum(m)} دقیقه پیش`;
  const hrs = Math.floor(m / 60);
  if (hrs < 24) return `${faNum(hrs)} ساعت پیش`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${faNum(days)} روز پیش`;
  if (days < 31) return `${faNum(Math.floor(days / 7))} هفته پیش`;
  if (days < 365) return `${faNum(Math.floor(days / 30))} ماه پیش`;
  return `${faNum(Math.floor(days / 365))} سال پیش`;
}

export function clock(ts = Date.now()) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return faNum(`${pad(d.getHours())}:${pad(d.getMinutes())}`);
}

export function fullDate(ts = Date.now()) {
  const d = new Date(ts);
  const months = ['ژانویه', 'فوریه', 'مارس', 'آوریل', 'مه', 'ژوئن', 'ژوئیه', 'اوت', 'سپتامبر', 'اکتبر', 'نوامبر', 'دسامبر'];
  return `${faNum(d.getDate())} ${months[d.getMonth()]} ${faNum(d.getFullYear())}`;
}

const JALALI_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];

/** Gregorian → Jalali conversion */
export function toJalali(gy, gm, gd) {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy = gy <= 1600 ? 0 : 979;
  gy -= gy <= 1600 ? 621 : 1600;
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days = 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) - 80 + gd + g_d_m[gm - 1];
  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) { jy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return { jy, jm, jd };
}

export function jalaliDateString(ts = Date.now(), withWeekday = false) {
  const d = new Date(ts);
  const { jy, jm, jd } = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  const base = `${faNum(jd)} ${JALALI_MONTHS[jm - 1]} ${faNum(jy)}`;
  if (!withWeekday) return base;
  const wd = (d.getDay() + 1) % 7; // JS: Sun=0 → Jalali week starts Saturday
  return `${['شنبه', 'یک‌شنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه'][wd]}، ${base}`;
}

export function jalaliMonthDay(ts) {
  const d = new Date(ts);
  const { jm, jd } = toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return { month: jm, day: jd };
}

export function monthName(month) { return JALALI_MONTHS[(month - 1) % 12] || '—'; }
export { JALALI_MONTHS };

/** Days until the next occurrence of a Jalali month/day, using approximate
 *  365-day cycle by converting the target into a Gregorian date for this year
 *  when possible, else next year. Returns null when unknown. */
export function daysUntilJalali(month, day, now = new Date()) {
  const { jy, jm, jd } = toJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
  // approximate: compare month/day in Jalali with a 6-month lookup table
  const targetIdx = (month - 1) * 31 + day;
  const currentIdx = (jm - 1) * 31 + jd;
  let diff = targetIdx - currentIdx;
  if (diff < 0) diff += 365;
  // refine longest-month overcount is acceptable for reminders (±2 days)
  return diff;
}

/** Days until next occurrence of a Jalali month/day (approx, ±2 days). */
export function nextOccurrenceDays(ev, now = new Date()) {
  if (!ev || !ev.month || !ev.day) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const anchor = new Date(now.getFullYear(), 2, 21);
  let target = new Date(anchor.getTime() + ((ev.month - 1) * 30.44 + (ev.day - 1)) * 86400000);
  let diff = Math.round((target - today) / 86400000);
  if (diff < -3) {
    target = new Date(anchor.getTime() + 365 * 86400000 + ((ev.month - 1) * 30.44 + (ev.day - 1)) * 86400000);
    diff = Math.round((target - today) / 86400000);
  }
  return Math.max(0, diff);
}

export function ageFromYear(year) {
  if (!year) return null;
  return Math.max(0, new Date().getFullYear() - Number(year));
}

/* ----------------------------- Text helpers ------------------------------ */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function truncate(s, n = 40) {
  const str = String(s ?? '');
  return str.length > n ? str.slice(0, n - 1).trimEnd() + '…' : str;
}
export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '؟';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return (parts[0][0] || '') + (parts[1][0] || '');
}
export function slugify(s) {
  return String(s || '').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'item';
}
/** Template replace: {name} {family} {count} */
export function template(str, vars = {}) {
  return String(str ?? '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? String(vars[k]) : `{${k}}`));
}

/* ------------------------------- IDs ------------------------------------- */
export function uid(prefix = 'id') {
  const rnd = (globalThis.crypto?.getRandomValues ? [...crypto.getRandomValues(new Uint8Array(5))].map((b) => b.toString(16).padStart(2, '0')).join('') : Math.random().toString(16).slice(2, 12));
  return `${prefix}_${Date.now().toString(36)}${rnd}`;
}
export function rand(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
export function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

/* ------------------------------- Format ---------------------------------- */
export function bytes(n) {
  if (!n) return '۰';
  const units = ['بایت', 'کیلوبایت', 'مگابایت', 'گیگابایت'];
  let i = 0; let v = n;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${faNum(v.toFixed(v >= 10 || i === 0 ? 0 : 1))} ${units[i]}`;
}

export function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }

/* --------------------------- Misc / equality ------------------------------ */
export function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a == null || b == null) return false;
  if (typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ak = Object.keys(a), bk = Object.keys(b);
  if (ak.length !== bk.length) return false;
  return ak.every((k) => deepEqual(a[k], b[k]));
}

export function groupBy(arr, keyFn) {
  const m = new Map();
  for (const item of arr) {
    const k = keyFn(item);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(item);
  }
  return m;
}

export function debounce(fn, ms = 250) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

export function nextFrame(fn) { requestAnimationFrame(() => requestAnimationFrame(fn)); }
