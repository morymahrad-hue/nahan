/* ============================================================================
 * Messages — private 1:1 chat with a member (talks to Bale via runtime)
 * ========================================================================== */
import { h, faNum, clock, timeAgo, truncate } from '../../core/util.js';
import { icon } from '../icons.js';
import { getState, mutate } from '../../core/store.js';
import { ctx } from '../context.js';
import { pageHead, card, avatar, empty, toast, toastError, toastSuccess, modal, field, textInput } from '../ui.js';
import { sendDirect } from '../../core/runtime.js';
import { normalizeId } from '../../core/rbac.js';

export function messagesView() {
  const s = getState();
  const wrap = h('div.stack');
  const target = ctx.route.params?.to ? String(ctx.route.params.to) : (s.chat.selected || s.members.find((m) => m.status === 'active')?.id || '');
  wrap.appendChild(pageHead('ارسال پیام', 'پیام خصوصی به یک عضو خانواده — مستقیم از طریق ربات بله.', [
    h('span.pill' + (s.secrets.botToken ? '.bale' : '.danger'), s.secrets.botToken ? 'پل بله متصل' : 'توکن ثبت نشده'),
  ]));

  const members = s.members.filter((m) => normalizeId(m.id)).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'fa'));
  if (!members.length) {
    wrap.appendChild(empty({ emoji: '👪', title: 'عضوی برای پیام دادن نیست', text: 'ابتدا اعضای خانواده را اضافه کنید.' }));
    return wrap;
  }

  const layout = h('div.split');
  const listCol = card({ title: 'گفتگوها', iconName: 'message', action: h('span.pill.sm', faNum(members.length)) });
  const listBox = h('div', { style: { maxHeight: '520px', overflow: 'auto' } });
  for (const m of members) {
    const msgs = s.chat.messages.filter((x) => x.memberId === m.id);
    const last = msgs[msgs.length - 1];
    const active = normalizeId(m.id) === normalizeId(target);
    const row = h('div', { style: { padding: '9px 8px', borderRadius: '11px', cursor: 'pointer', background: active ? 'var(--brand-soft)' : 'transparent', transition: '.2s' }, onclick: () => openThread(m.id) }, [
      h('div.row.gap8', [
        avatar(m.name, 'sm'),
        h('div.grow', { style: { minWidth: 0 } }, [
          h('b', { style: { fontSize: '12.5px', display: 'block' } }, m.name),
          h('div.tiny.faint.ellipsis', last ? truncate(last.text, 34) : 'شروع گفتگو'),
        ]),
        last ? h('span.tiny.faint.nowrap', clock(last.at)) : null,
      ]),
    ]);
    listBox.appendChild(row);
  }
  listCol.appendChild(listBox);
  listCol.appendChild(h('button.btn.btn-ghost.btn-block.mt8', { onclick: () => openNewChat() }, [icon('plus', 14), 'چت با آیدی دلخواه']));

  const thread = target ? buildThread(target) : empty({ emoji: '💬', title: 'یک گفتگو را انتخاب کنید' });
  layout.append(listCol, thread);
  wrap.appendChild(layout);
  return wrap;
}

function buildThread(id) {
  const s = getState();
  const m = s.members.find((x) => normalizeId(x.id) === normalizeId(id)) || { name: 'کاربر ' + id, id };
  const msgs = s.chat.messages.filter((x) => normalizeId(x.memberId) === normalizeId(id));

  const box = h('div.chat-box');
  const header = h('div.row.between', { style: { padding: '11px 13px', borderBottom: '1px solid var(--line)', background: 'var(--surface)' } }, [
    h('div.row.gap8', [avatar(m.name, 'sm'), h('div', [h('b', { style: { fontSize: '13px' } }, m.name), h('div.tiny.faint', m.relation || ('ID ' + id))])]),
    h('span.pill' + (m.status === 'active' ? '.ok' : '.warn'), m.status === 'active' ? 'مجاز' : 'غیرفعال'),
  ]);
  const body = h('div.chat.grow');
  if (!msgs.length) {
    body.appendChild(h('div.center', { style: { margin: 'auto', color: 'var(--text-3)' } }, [
      h('div', { style: { fontSize: '30px' } }, '🌿'),
      h('div.small', 'هنوز پیامی رد و بدل نشده'),
      h('div.tiny', 'اولین پیام گرم را بفرستید'),
    ]));
  }
  for (const msg of msgs) {
    const b = h(`div.bubble.${msg.direction === 'out' ? 'us' : 'them'}`, [
      msg.text,
      h('div.meta', [clock(msg.at), msg.direction === 'out' ? (msg.status === 'error' ? '⚠️' : '✓✓') : '']),
    ]);
    body.appendChild(b);
  }
  setTimeout(() => { body.scrollTop = body.scrollHeight; }, 30);

  const input = h('textarea.textarea', { rows: 1, placeholder: 'پیام خود را بنویسید… (Enter برای ارسال)', style: { minHeight: '38px', maxHeight: '110px', padding: '8px 11px' } });
  const sendBtn = h('button.btn.btn-primary.btn-icon', { title: 'ارسال' }, [icon('send', 17)]);
  const doSend = async () => {
    const text = input.value.trim();
    if (!text) return;
    if (!getState().secrets.botToken) return toast('ابتدا توکن ربات را در «اتصال ربات» ثبت کنید.', { type: 'warn' });
    const rec = { id: 'msg_' + Date.now(), memberId: id, direction: 'out', text, at: Date.now(), status: 'sending' };
    mutate((st) => { st.chat.messages.push(rec); st.chat.selected = id; }, 'chat');
    input.value = '';
    ctx.refresh && ctx.refresh();
    try {
      await sendDirect(id, text);
      mutate((st) => { const r = st.chat.messages.find((x) => x.id === rec.id); if (r) { r.status = 'sent'; r.sentAt = Date.now(); } }, 'chat');
    } catch (e) {
      mutate((st) => { const r = st.chat.messages.find((x) => x.id === rec.id); if (r) { r.status = 'error'; } }, 'chat');
      toastError(e.message, 'ارسال ناموفق');
    }
    ctx.refresh && ctx.refresh();
  };
  sendBtn.addEventListener('click', doSend);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doSend(); } });

  box.append(header, body, h('div.chat-input', [input, sendBtn]));
  return box;
}

function openThread(id) {
  ctx.route.params = { to: id };
  mutate((s) => { s.chat.selected = id; }, 'chat');
  ctx.refresh && ctx.refresh();
}

function openNewChat() {
  const idI = textInput({ placeholder: 'آیدی عددی مقصد', ltr: true });
  const mo = modal({
    title: 'گفتگوی جدید',
    narrow: true,
    body: h('div', [h('div.field', [h('label', 'آیدی عددی'), idI, h('div.hint', 'عددی که کاربر با /id می‌بیند.')])]),
    footer: [
      h('button.btn.btn-ghost', { onclick: () => mo.close() }, 'انصراف'),
      h('button.btn.btn-primary', { onclick: () => { const id = idI.value.trim(); if (!/^\d{3,}$/.test(id)) return toast('آیدی معتبر وارد کنید.', { type: 'error' }); mo.close(); openThread(id); } }, 'بازکردن'),
    ],
  });
}
