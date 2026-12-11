/* ============================================================================
 * Members — full CRUD, roles, statuses, profiles
 * ========================================================================== */
import { h, faNum, timeAgo, jalaliDateString, enNum, initials, uid } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState, mutate, addLog } from '../../core/store.js';
import { ctx, navigate, isAdmin } from '../context.js';
import {
  pageHead, card, dataTable, avatar, statusPill, empty, modal, field, textInput, select,
  textarea, confirmDialog, toast, toastSuccess, toastError, sectionTitle, download, iconButton, searchInput,
  kvList, tabs,
} from '../ui.js';
import { RELATION_OPTIONS, ROLE_LABELS, STATUS_LABELS, MEDALS } from '../../config.js';
import { isPositiveId } from '../../core/rbac.js';

let filter = { q: '', status: 'all', role: 'all', relation: 'all' };

export function membersView() {
  const s = getState();
  const wrap = h('div.stack');
  const actives = s.members.filter((m) => m.status === 'active').length;
  const pending = s.requests.filter((r) => r.status === 'pending').length;

  wrap.appendChild(pageHead('اعضای خانواده', `${faNum(s.members.length)} عضو ثبت شده • ${faNum(actives)} فعال`, [
    h('button.btn.btn-ghost', { onclick: () => openImport() }, [icon('upload', 16), 'ورود گروهی']),
    h('button.btn.btn-ghost', { onclick: () => exportMembers(s) }, [icon('download', 16), 'خروجی CSV']),
    h('button.btn.btn-primary', { onclick: () => openMemberForm() }, [icon('plus', 16), 'افزودن عضو']),
  ]));

  wrap.appendChild(h('div.stat-strip', [
    h('div', [h('b', faNum(actives)), h('span', 'فعال')]),
    h('div', [h('b', faNum(s.members.filter((m) => m.status === 'blocked').length)), h('span', 'مسدود')]),
    h('div', [h('b', faNum(s.members.filter((m) => m.role === 'admin' && m.status === 'active').length)), h('span', 'مدیر فعال')]),
    h('div', [h('b', faNum(pending)), h('span', 'در انتظار تأیید')]),
    h('div', [h('b', faNum(s.members.filter((m) => (m.medals || []).length).length)), h('span', 'نشان‌دار')]),
  ]));

  if (pending) {
    wrap.appendChild(h('div.banner.warn', [
      icon('userCheck', 16),
      h('span', [h('b', `${faNum(pending)} درخواست عضویت`), ' منتظر تأیید شماست.']),
      h('button.btn.btn-sm.btn-dark', { onclick: () => navigate('approvals') }, 'بررسی درخواست‌ها'),
    ]));
  }

  const grid = h('div.grid.g4');
  for (const m of s.members.slice(0, 8)) {
    grid.appendChild(memberMiniCard(m));
  }
  if (s.members.length) wrap.appendChild(sectionTitle('نمای سریع', 'layers'));
  if (s.members.length) wrap.appendChild(grid);

  // filters + table
  const bar = h('div.toolbar');
  bar.append(
    searchInput('جستجوی نام، نام کاربری یا آیدی…', (v) => { filter.q = v; ctx.refresh && ctx.refresh(); }),
    select({ value: filter.status, options: [{ value: 'all', label: 'همه وضعیت‌ها' }, ...Object.entries(STATUS_LABELS).map(([v, l]) => ({ value: v, label: l }))], onchange: (e) => { filter.status = e.target.value; ctx.refresh && ctx.refresh(); } }),
    select({ value: filter.role, options: [{ value: 'all', label: 'همه نقش‌ها' }, ...Object.entries(ROLE_LABELS).map(([v, l]) => ({ value: v, label: l }))], onchange: (e) => { filter.role = e.target.value; ctx.refresh && ctx.refresh(); } }),
    select({ value: filter.relation, options: [{ value: 'all', label: 'همه نسبت‌ها' }, ...[...new Set(s.members.map((m) => m.relation).filter(Boolean))].map((r) => ({ value: r, label: r }))], onchange: (e) => { filter.relation = e.target.value; ctx.refresh && ctx.refresh(); } }),
    h('div.grow'),
    h('span.pill', [icon('filter', 12), `${faNum(filtered(s).length)} نتیجه`]),
  );
  wrap.appendChild(bar);

  const rows = filtered(s);
  const table = dataTable({
    columns: [
      { label: 'عضو', render: (m) => h('div.cell-main', [avatar(m.name, 'sm'), h('div', [h('b', m.name || '—'), h('small', m.username ? '@' + m.username : m.id)])]) },
      { label: 'نسبت', render: (m) => m.relation || '—' },
      { label: 'نقش', render: (m) => h('span.pill' + (m.role === 'owner' ? '.gold' : m.role === 'admin' ? '.brand' : m.role === 'moderator' ? '.info' : ''), ROLE_LABELS[m.role] || 'عضو') },
      { label: 'وضعیت', render: (m) => statusPill(m.status) },
      { label: 'تماس', render: (m) => m.phone || '—' },
      { label: 'عضویت', render: (m) => h('span.tiny.faint', m.joinedAt ? timeAgo(m.joinedAt) : '—') },
      {
        label: 'عملیات',
        render: (m) => h('div.actions-cell', [
          iconButton('eye', 'پروفایل', () => openProfile(m), 'btn-ghost'),
          iconButton('edit', 'ویرایش', () => openMemberForm(m), 'btn-ghost'),
          iconButton(m.status === 'blocked' ? 'unlock' : 'lock', m.status === 'blocked' ? 'رفع مسدودی' : 'مسدودکردن', () => toggleBlock(m), 'btn-ghost'),
          iconButton('trash', 'حذف', () => removeMember(m), 'btn-danger'),
        ]),
      },
    ],
    rows,
    emptyText: 'عضوی مطابق فیلترها پیدا نشد',
  });
  wrap.appendChild(table);

  wrap.appendChild(h('div.card.tight', [
    h('div.row.between.wrap', [
      h('div.small.muted', 'عضوی که /start بزند به‌صورت خودکار در صف تأیید قرار می‌گیرد. شما می‌توانید اعضا را دستی هم اضافه کنید.'),
      h('button.btn.btn-sm.btn-soft', { onclick: () => openMemberForm() }, [icon('plus', 14), 'عضوی تازه']),
    ]),
  ]));
  return wrap;
}

function filtered(s) {
  const q = filter.q.toLowerCase();
  return s.members.filter((m) => {
    if (filter.status !== 'all' && m.status !== filter.status) return false;
    if (filter.role !== 'all' && m.role !== filter.role) return false;
    if (filter.relation !== 'all' && m.relation !== filter.relation) return false;
    if (q) {
      const hay = [m.name, m.username, m.id, m.phone, m.relation, m.bio].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function memberMiniCard(m) {
  const c = h('div.card.hover.tight', { style: { cursor: 'pointer' }, onclick: () => openProfile(m) });
  c.append(
    h('div.row', { style: { gap: '10px' } }, [
      avatar(m.name, 'lg'),
      h('div.grow', { style: { minWidth: 0 } }, [
        h('b', { style: { fontSize: '13px', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, m.name || '—'),
        h('div.tiny.faint', m.relation || ROLE_LABELS[m.role] || 'عضو'),
        h('div.row.gap4.mt8', [statusPill(m.status), h('span.pill.sm', ROLE_LABELS[m.role] || 'عضو')]),
      ]),
    ])
  );
  return c;
}

export function openProfile(m) {
  const s = getState();
  const score = (s.games.scores || []).find((x) => String(x.memberId) === String(m.id));
  const body = h('div.stack');
  body.appendChild(h('div.row', { style: { gap: '14px' } }, [
    avatar(m.name, 'xl'),
    h('div.grow', [
      h('h2', { style: { margin: '0 0 2px', fontSize: '19px' } }, m.name),
      h('div.small.muted', m.relation || '—'),
      h('div.row.gap8.mt8', [statusPill(m.status), h('span.pill.brand', ROLE_LABELS[m.role] || 'عضو'), m.username ? h('span.pill.bale', '@' + m.username) : null]),
    ]),
  ]));
  body.appendChild(h('div.divider'));
  body.appendChild(kvList([
    ['آیدی عددی', m.id],
    ['نام کاربری', m.username ? '@' + m.username : '—'],
    ['شماره تماس', m.phone || '—'],
    ['تولد', m.birthdayLabel || '—'],
    ['تاریخ عضویت', m.joinedAt ? jalaliDateString(m.joinedAt) : '—'],
    ['تأیید توسط', m.approvedBy || '—'],
    ['امتیاز بازی', score ? faNum(score.points) : '۰'],
    ['بیوگرافی', m.bio || '—'],
    ['یادداشت مدیر', m.notes || '—'],
  ]));
  const medals = (m.medals || []).map((x) => MEDALS[x.id]?.emoji || '🏅').join(' ') || '—';
  body.appendChild(h('div.divider'));
  body.appendChild(h('div.row.gap8', [h('span.small.muted', 'نشان‌ها:'), h('span', { style: { fontSize: '18px' } }, medals)]));

  const mo = modal({
    title: 'پروفایل عضو',
    wide: true,
    body,
    footer: [
      h('button.btn.btn-ghost', { onclick: () => { mo.close(); openMemberForm(m); } }, [icon('edit', 15), 'ویرایش']),
      m.id ? h('button.btn.btn-soft', { onclick: () => { openChatWith(m); } }, [icon('message', 15), 'پیام']) : null,
      h('button.btn.btn-danger', { onclick: () => { mo.close(); removeMember(m); } }, [icon('trash', 15), 'حذف عضو']),
    ],
  });
}

export function openMemberForm(existing) {
  const s = getState();
  const m = existing || {};
  const isNew = !existing;
  const form = h('div.form-grid');
  const nameI = textInput({ value: m.name || '', placeholder: 'مثلاً سارا مرادپور', name: 'name' });
  const idI = textInput({ value: m.id || '', placeholder: 'آیدی عددی بله', ltr: true, name: 'id' });
  const userI = textInput({ value: m.username || '', placeholder: 'بدون @', ltr: true, name: 'username' });
  const phoneI = textInput({ value: m.phone || '', placeholder: '09121234567', ltr: true, name: 'phone' });
  const relSel = select({ value: m.relation || 'سایر', options: RELATION_OPTIONS.map((r) => ({ value: r, label: r })), name: 'relation' });
  const roleSel = select({ value: m.role || 'member', options: Object.entries(ROLE_LABELS).map(([v, l]) => ({ value: v, label: l })), name: 'role' });
  const statusSel = select({ value: m.status || 'active', options: Object.entries(STATUS_LABELS).map(([v, l]) => ({ value: v, label: l })), name: 'status' });
  const birthI = textInput({ value: m.birthdayLabel || '', placeholder: 'مثلاً ۱۲ تیر', name: 'birthdayLabel' });
  const bioI = textarea({ value: m.bio || '', placeholder: 'یک جمله دربارهٔ او…', rows: 2, name: 'bio' });
  const noteI = textarea({ value: m.notes || '', placeholder: 'فقط برای مدیران دیده می‌شود', rows: 2, name: 'notes' });
  const err = h('div.err');

  form.append(
    field({ label: 'نام کامل', input: nameI, full: false }),
    field({ label: 'آیدی عددی', input: idI, hint: 'با /id در ربات قابل مشاهده است' }),
    field({ label: 'نام کاربری', input: userI }),
    field({ label: 'شماره تماس', input: phoneI }),
    field({ label: 'نسبت با خانواده', input: relSel }),
    field({ label: 'نقش', input: roleSel, hint: 'نقش تعیین‌کنندهٔ دسترسی در ربات است.' }),
    field({ label: 'وضعیت', input: statusSel }),
    field({ label: 'تاریخ تولد', input: birthI }),
    field({ label: 'بیوگرافی', input: bioI, full: true }),
    field({ label: 'یادداشت مدیر', input: noteI, full: true }),
    h('div.full', [err]),
  );

  const mo = modal({
    title: isNew ? 'افزودن عضو خانواده' : 'ویرایش عضو',
    wide: true,
    body: form,
    footer: [
      h('button.btn.btn-ghost', { onclick: () => mo.close() }, 'انصراف'),
      h('button.btn.btn-primary', {
        onclick: () => {
          const name = nameI.value.trim();
          const id = enNum(idI.value.trim());
          const username = userI.value.trim().replace(/^@/, '');
          const phone = enNum(phoneI.value.trim());
          err.textContent = '';
          if (name.length < 3) { err.textContent = 'نام باید حداقل ۳ نویسه باشد.'; nameI.classList.add('invalid'); return; }
          if (id && !isPositiveId(id)) { err.textContent = 'آیدی عددی باید فقط شامل ارقام (۳ رقم یا بیشتر) باشد.'; idI.classList.add('invalid'); return; }
          if (id && getState().members.some((x) => x.id === id && x !== existing)) { err.textContent = 'عضوی با این آیدی عددی از قبل ثبت شده است.'; return; }
          const data = { name, id, username, phone, relation: relSel.value, role: roleSel.value, status: statusSel.value, birthdayLabel: birthI.value.trim(), bio: bioI.value.trim(), notes: noteI.value.trim() };
          mutate((st) => {
            if (isNew) {
              st.members.push({
                ...data, joinedAt: Date.now(), approvedAt: data.status === 'active' ? Date.now() : null,
                approvedBy: ctx.user?.name || 'panel', medals: [], lastSeen: null,
              });
              addLog('info', 'members', `عضو جدید افزوده شد: ${name}`);
            } else {
              Object.assign(m, data, { updatedAt: Date.now() });
              addLog('info', 'members', `عضو ویرایش شد: ${name}`);
            }
          }, 'members');
          toastSuccess(isNew ? 'عضو جدید افزوده شد.' : 'تغییرات ذخیره شد.');
          mo.close(); ctx.refresh && ctx.refresh();
        },
      }, [icon('check', 16), isNew ? 'افزودن' : 'ذخیره']),
    ],
  });
}

async function toggleBlock(m) {
  const blocking = m.status !== 'blocked';
  if (blocking) {
    const ok = await confirmDialog({ title: 'مسدودکردن دسترسی؟', message: `${m.name} دیگر نمی‌تواند از ربات استفاده کند.`, danger: true, confirmText: 'مسدود کن' });
    if (!ok) return;
  }
  mutate((s) => { const x = s.members.find((y) => y.id === m.id); if (x) x.status = blocking ? 'blocked' : 'active'; }, 'members');
  addLog('warn', 'members', `${blocking ? 'مسدود' : 'رفع مسدودی'}: ${m.name}`);
  toast(blocking ? 'دسترسی مسدود شد.' : 'دسترسی باز شد.', { type: blocking ? 'warn' : 'success' });
  ctx.refresh && ctx.refresh();
}

async function removeMember(m) {
  const ok = await confirmDialog({ title: 'حذف عضو', message: `«${m.name}» برای همیشه از فهرست خانواده حذف می‌شود. این کار قابل بازگشت نیست.`, danger: true, confirmText: 'حذف کن' });
  if (!ok) return;
  mutate((s) => { s.members = s.members.filter((x) => x.id !== m.id); s.games.scores = (s.games.scores || []).filter((x) => x.memberId !== m.id); }, 'members');
  addLog('warn', 'members', `عضو حذف شد: ${m.name}`);
  toastSuccess('عضو حذف شد.');
  ctx.refresh && ctx.refresh();
}

function openChatWith(m) {
  if (!m.id) return toast('این عضو آیدی عددی ندارد. اول آیدی را ثبت کنید.', { type: 'warn' });
  ctx.route = { name: 'messages', params: { to: m.id } };
  navigate('messages', { to: m.id });
}

function exportMembers(s) {
  const header = ['id', 'name', 'username', 'relation', 'role', 'status', 'phone', 'birthday', 'joinedAt'];
  const lines = [header.join(',')];
  for (const m of s.members) {
    const row = header.map((k) => {
      let v = m[k];
      if (k === 'birthday') v = m.birthdayLabel || '';
      if (k === 'joinedAt') v = m.joinedAt ? new Date(m.joinedAt).toISOString() : '';
      return `"${String(v ?? '').replace(/"/g, '""')}"`;
    });
    lines.push(row.join(','));
  }
  download(`moradpour-members-${Date.now()}.csv`, '\ufeff' + lines.join('\n'), 'text/csv;charset=utf-8');
  toastSuccess('فایل CSV اعضا ساخته شد.');
}

function openImport() {
  const ta = h('textarea.textarea.ltr', { rows: 7, placeholder: 'نام,آیدی,نسبت\nسارا مرادپور,123456789,دختر\nعلی مرادپور,987654321,پسر' });
  const mo = modal({
    title: 'ورود گروهی اعضا',
    wide: true,
    body: h('div', [
      h('p.small.muted', 'هر خط یک عضو: نام، آیدی عددی، نسبت (با کاما یا تب جدا کنید).'),
      ta,
    ]),
    footer: [
      h('button.btn.btn-ghost', { onclick: () => mo.close() }, 'انصراف'),
      h('button.btn.btn-primary', {
        onclick: () => {
          const lines = ta.value.split('\n').map((l) => l.trim()).filter(Boolean);
          let added = 0;
          mutate((s) => {
            for (const line of lines) {
              const [name, id, relation] = line.split(/[,\t]/).map((x) => (x || '').trim());
              if (!name || !id || !isPositiveId(enNum(id))) continue;
              if (s.members.some((m) => m.id === enNum(id))) continue;
              s.members.push({ id: enNum(id), name, relation: relation || 'سایر', role: 'member', status: 'active', joinedAt: Date.now(), approvedAt: Date.now(), approvedBy: 'import', medals: [] });
              added++;
            }
          }, 'members');
          toastSuccess(`${faNum(added)} عضو اضافه شد.`);
          mo.close(); ctx.refresh && ctx.refresh();
        },
      }, [icon('upload', 15), 'ورود']),
    ],
  });
}
