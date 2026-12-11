/* ============================================================================
 * Backup & data — encrypted export/import, storage usage, CSV
 * ========================================================================== */
import { h, faNum, bytes, timeAgo, jalaliDateString } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState, mutate, replaceState, applyBackup } from '../../core/store.js';
import { ctx } from '../context.js';
import { pageHead, card, field, textInput, textarea, toast, toastSuccess, toastError, confirmDialog, modal, sectionTitle, empty, download, kvList } from '../ui.js';
import { encryptBackup, decryptBackup, exportPlain, storageUsage } from '../../core/storage.js';
import { APP } from '../../config.js';

export function backupView() {
  const s = getState();
  const wrap = h('div.stack');
  wrap.appendChild(pageHead('پشتیبان‌گیری و داده‌ها', 'داده‌های خانواده را ایمن نگه دارید و بین دستگاه‌ها منتقل کنید.', []));

  const usage = storageUsage();
  wrap.appendChild(h('div.stat-strip', [
    h('div', [h('b', faNum(s.members.length)), h('span', 'عضو')]),
    h('div', [h('b', faNum(s.events.length)), h('span', 'مناسبت')]),
    h('div', [h('b', faNum((s.gallery || []).length)), h('span', 'خاطره')]),
    h('div', [h('b', bytes(usage.ourBytes)), h('span', 'حجم داده')]),
    h('div', [h('b', s.meta.lastBackup ? timeAgo(s.meta.lastBackup) : '—'), h('span', 'آخرین پشتیبان')]),
  ]));

  const enc = card({ title: 'پشتیبان رمزنگاری‌شده', iconName: 'lock' });
  enc.appendChild(h('p.small.muted', 'یک فایل رمزگذاری‌شده (AES-256) بسازید که شامل همهٔ داده‌ها، از جمله توکن ربات است. برای انتقال بین دستگاه‌ها ایده‌آل است.'));
  const passI = textInput({ placeholder: 'یک گذرواژهٔ قوی انتخاب کنید', type: 'password' });
  const pass2I = textInput({ placeholder: 'تکرار گذرواژه', type: 'password' });
  enc.appendChild(h('div.two-col-form', [field({ label: 'گذرواژه', input: passI }), field({ label: 'تکرار', input: pass2I })]));
  enc.appendChild(h('div.row.gap8', [
    h('button.btn.btn-primary', {
      onclick: async () => {
        const p = passI.value;
        if (p.length < 8) return toast('گذرواژه حداقل ۸ نویسه باشد.', { type: 'error' });
        if (p !== pass2I.value) return toast('تکرار گذرواژه یکسان نیست.', { type: 'error' });
        try {
          const text = await encryptBackup(p, { includeSecrets: true });
          download(`moradpour-backup-${jalaliFileDate()}.json`, text);
          mutate((st) => { st.meta.lastBackup = Date.now(); }, 'meta');
          toastSuccess('فایل رمزگذاری‌شده ساخته شد.');
          ctx.refresh && ctx.refresh();
        } catch (e) { toastError(e.message); }
      },
    }, [icon('download', 16), 'ساخت پشتیبان رمزگذاری‌شده']),
    passI,
  ]));

  const plain = card({ title: 'پشتیبان ساده (JSON)', iconName: 'file' });
  plain.appendChild(h('p.small.muted', 'برای بازبینی یا انتقال بدون گذرواژه. توکن به‌صورت ماسک‌شده ذخیره می‌شود.'));
  plain.appendChild(h('div.row.gap8', [
    h('button.btn.btn-soft', { onclick: () => { download(`moradpour-backup-${jalaliFileDate()}.json`, exportPlain({ includeSecrets: false })); toastSuccess('فایل JSON ساخته شد.'); } }, [icon('download', 15), 'دانلود JSON']),
    h('button.btn.btn-ghost', { onclick: () => { const csv = toCsv(getState()); download(`members-${jalaliFileDate()}.csv`, '\ufeff' + csv, 'text/csv'); } }, [icon('download', 15), 'CSV اعضا']),
  ]));

  const restoreCard = card({ title: 'بازیابی داده‌ها', iconName: 'upload' });
  const fileI = h('input', { type: 'file', accept: '.json,application/json', style: { fontSize: '12px' } });
  const passR = textInput({ placeholder: 'اگر فایل رمزنگاری‌شده است، گذرواژه را وارد کنید', type: 'password' });
  fileI.addEventListener('change', () => { fileI._text = null; const f = fileI.files[0]; if (f) f.text().then((t) => { fileI._text = t; }); });
  restoreCard.appendChild(h('div.field', [h('label', 'فایل پشتیبان'), fileI]));
  restoreCard.appendChild(field({ label: 'گذرواژه (در صورت رمزنگاری)', input: passR }));
  restoreCard.appendChild(h('button.btn.btn-gold', {
    onclick: async () => {
      const text = fileI._text;
      if (!text) return toast('ابتدا یک فایل انتخاب کنید.', { type: 'error' });
      const ok = await confirmDialog({ title: 'بازیابی داده‌ها', message: 'داده‌های فعلی با محتوای فایل پشتیبان جایگزین می‌شوند. ادامه می‌دهید؟', danger: true, confirmText: 'بازیابی' });
      if (!ok) return;
      try {
        let obj;
        if (text.includes('moradpour-encrypted-v1')) {
          if (!passR.value) return toast('گذرواژه لازم است.', { type: 'error' });
          obj = await decryptBackup(passR.value, text);
        } else {
          obj = JSON.parse(text);
        }
        applyBackup(obj.data || obj);
        toastSuccess('داده‌ها بازیابی شد.');
        setTimeout(() => location.reload(), 700);
      } catch (e) { toastError(e.message, 'بازیابی ناموفق'); }
    },
  }, [icon('upload', 16), 'بازیابی']));

  const info = card({ title: 'اطلاعات داده', iconName: 'database' });
  info.appendChild(kvList([
    ['کلید ذخیره‌سازی', APP.storageKey],
    ['حجم دادهٔ پنل', bytes(usage.ourBytes)],
    ['ایجاد', s.meta.createdAt ? jalaliDateString(s.meta.createdAt) : '—'],
    ['آخرین تغییر', s.meta.updatedAt ? timeAgo(s.meta.updatedAt) : '—'],
    ['نسخه', APP.version],
  ]));

  wrap.appendChild(h('div.grid.g2', [enc, restoreCard]));
  wrap.appendChild(h('div.grid.g2', [plain, info]));
  return wrap;
}

function toCsv(s) {
  const header = ['name', 'id', 'relation', 'role', 'status', 'phone', 'birthday'];
  const rows = s.members.map((m) => header.map((k) => `"${String(k === 'birthday' ? m.birthdayLabel || '' : (m[k] ?? '')).replace(/"/g, '""')}"`).join(','));
  return [header.join(','), ...rows].join('\n');
}

function jalaliFileDate() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}
