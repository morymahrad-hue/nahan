/* ============================================================================
 * server/bot/fa.js — Persian formatting helpers (no dependencies)
 * ========================================================================== */

const FA = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function faNum(input) {
  return String(input ?? '').replace(/[0-9]/g, (d) => FA[+d]);
}

export function enNum(input) {
  return String(input ?? '')
    .replace(/[۰-۹]/g, (d) => String(FA.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

export function template(str, vars = {}) {
  return String(str ?? '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? String(vars[k]) : `{${k}}`));
}

export const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
export const WEEKDAYS = ['شنبه', 'یک‌شنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه'];

export function toJalali(gy, gm, gd) {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy = gy <= 1600 ? 0 : 979;
  let y = gy - (gy <= 1600 ? 621 : 1600);
  const y2 = gm > 2 ? y + 1 : y;
  let days = 365 * y + Math.floor((y2 + 3) / 4) - Math.floor((y2 + 99) / 100) + Math.floor((y2 + 399) / 400) - 80 + gd + gdm[gm - 1];
  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) { jy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return { jy, jm, jd };
}

export function jalaliString(date = new Date(), withWeekday = false) {
  const { jy, jm, jd } = toJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const base = `${faNum(jd)} ${MONTHS[jm - 1]} ${faNum(jy)}`;
  if (!withWeekday) return base;
  const idx = (date.getDay() + 1) % 7;
  return `${WEEKDAYS[idx]}، ${base}`;
}

export function monthName(m) { return MONTHS[(Number(m) - 1 + 12) % 12] || '—'; }

/** Days until next Jalali month/day (approx ±2 days). */
export function daysUntil(month, day, now = new Date()) {
  if (!month || !day) return null;
  const anchor = new Date(now.getFullYear(), 2, 21);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let target = new Date(anchor.getTime() + ((month - 1) * 30.44 + (day - 1)) * 86400000);
  let diff = Math.round((target - today) / 86400000);
  if (diff < -3) {
    target = new Date(anchor.getTime() + 365 * 86400000 + ((month - 1) * 30.44 + (day - 1)) * 86400000);
    diff = Math.round((target - today) / 86400000);
  }
  return Math.max(0, diff);
}

export function todayKey(date = new Date()) {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/** Normalize Persian/Arabic letters for fuzzy name matching. */
export function normalizeName(value) {
  return String(value || '').trim()
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u064B-\u0652]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[.,،!?؟«»"'؛;:]/g, '')
    .toLowerCase();
}

export function truncate(value, n = 40) {
  const s = String(value ?? '');
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
}

export function parseBirthday(raw) {
  const cleaned = enNum(String(raw || '')).replace(/[^\d/،,.\s-]/g, '').replace(/[،,.\s-]+/g, '/');
  const m = /^(\d{1,2})\s*\/\s*(\d{1,2})$/.exec(cleaned);
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  if (month < 1 || month > 12) return null;
  const maxDay = month <= 6 ? 31 : 30;
  if (day < 1 || day > maxDay) return null;
  return { month, day, label: `${faNum(day)} ${MONTHS[month - 1]}` };
}

export function isPositiveId(value) {
  return /^\d{3,}$/.test(String(value || '').trim());
}

export const PHONE_RE = /^0?9\d{9}$/;
