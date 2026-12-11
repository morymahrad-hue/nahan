/* ============================================================================
 * Main menu — inline keyboard builders and menu texts
 * ========================================================================== */

import { toBaleKeyboard } from '../core/bale.js';
import { faNum, jalaliDateString } from '../core/util.js';

export const MENU_ITEMS = {
  events: { emoji: '🎉', label: 'مناسبت‌ها' },
  family: { emoji: '👪', label: 'اعضای خانواده' },
  games: { emoji: '🎮', label: 'بازی‌ها' },
  gallery: { emoji: '🖼', label: 'گالری' },
  help: { emoji: '🆘', label: 'راهنما' },
  settings: { emoji: '⚙️', label: 'تنظیمات' },
};

export function mainMenuRows(user) {
  const rows = [
    [{ text: '🎉 مناسبت‌ها', cb: 'menu:events' }, { text: '👪 اعضای خانواده', cb: 'menu:family' }],
    [{ text: '🎮 بازی‌ها', cb: 'menu:games' }, { text: '🖼 گالری', cb: 'menu:gallery' }],
    [{ text: '💬 دفترچه پیام', cb: 'menu:guestbook' }],
    [{ text: '💡 پیشنهاد و ایده', cb: 'menu:suggest' }, { text: '🎲 جایزه خانواده', cb: 'menu:fortune' }],
    [{ text: '🗳 نظرسنجی', cb: 'menu:polls' }, { text: '🌳 شجره‌نامه', cb: 'menu:tree' }],
    [{ text: '🆘 راهنما', cb: 'menu:help' }, { text: '⚙️ تنظیمات من', cb: 'menu:settings' }],
  ];
  if (['owner', 'admin', 'moderator'].includes(user?.role)) {
    rows.push([{ text: '🛡 پنل ادمین (داخل پنل وب)', cb: 'menu:admin' }]);
  }
  return rows;
}

export function mainMenuInline(user) {
  return toBaleKeyboard(mainMenuRows(user).map((row) => row.map((b) => ({ text: b.text, cb: b.cb }))));
}

export function mainMenuText(state, user) {
  const m = user?.member;
  const name = m?.name || 'دوست عزیز';
  const hour = new Date().getHours();
  const greet = hour < 6 ? 'شب بخیر' : hour < 12 ? 'صبح‌تان بخیر' : hour < 17 ? 'وقت‌تان بخیر' : hour < 20 ? 'عصر بخیر' : 'شب بخیر';
  const active = state.members.filter((x) => x.status === 'active').length;
  const pending = state.requests.filter((x) => x.status === 'pending').length;
  return (
    `🌿 <b>${state.settings.botName}</b>\n` +
    `${greet} <b>${name}</b> عزیز 🌱\n` +
    `📅 امروز: ${jalaliDateString()}\n` +
    `━━━━━━━━━━━━━━━\n` +
    `👪 اعضای فعال خانواده: <b>${faNum(active)}</b>\n` +
    (pending && ['owner', 'admin', 'moderator'].includes(user?.role) ? `⏳ در انتظار تأیید: <b>${faNum(pending)}</b>\n` : '') +
    `🎯 از منوی زیر یکی را انتخاب کنید:`
  );
}

export function backKeyboard(extraRow) {
  const rows = extraRow ? [extraRow, [{ text: '⬅️ بازگشت', cb: 'menu:home' }]] : [[{ text: '⬅️ بازگشت', cb: 'menu:home' }]];
  return toBaleKeyboard(rows);
}
