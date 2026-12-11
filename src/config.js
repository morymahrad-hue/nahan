/* ============================================================================
 * Moradpour Family Bot — Configuration & Seed Data
 * ----------------------------------------------------------------------------
 * Everything here is compiled into the client bundle, so the panel works
 * with ZERO backend (GitHub Pages). Secrets (bot token, API key) live only
 * in the browser's localStorage — never in this file.
 * ========================================================================== */

export const APP = {
  name: 'ربات خانواده مرادپور',
  short: 'مرادپور',
  version: '1.0.0',
  build: '1404-09-20',
  repo: 'morymahrad-hue/nahan',
  pagesUrl: 'https://morymahrad-hue.github.io/nahan/',
  storageKey: 'moradpour_family_bot_v1',
  sessionKey: 'moradpour_family_bot_session',
  devKey: 'moradpour_family_bot_secret',
};

/** Messaging platforms — both speak the same Bot API dialect. */
export const PLATFORMS = {
  bale: {
    id: 'bale',
    label: 'بله',
    api: 'https://tapi.bale.ai/bot',
    web: 'https://ble.ir/',
    color: 'var(--bale)',
    hint: 'توکن را از ربات @botfather در بله بگیرید.',
  },
  telegram: {
    id: 'telegram',
    label: 'تلگرام',
    api: 'https://api.telegram.org/bot',
    web: 'https://t.me/',
    color: '#229ED9',
    hint: 'توکن را از @BotFather در تلگرام بگیرید.',
  },
};

/** Default (Bale) Bot API base — kept for compatibility. */
export const BALE_API = PLATFORMS.bale.api;

/** All API calls travel through this proxy so the bot stays online 24/7
 *  even when GitHub Pages is blocked inside Iran. Allorigins mirrors all
 *  HTTP verbs (GET + POST) and reflects CORS. */
export const PROXY_BASE = 'https://api.allorigins.win/raw?url=';

export const LIMITS = {
  text: 4000,
  caption: 1000,
  buttonLabel: 60,
  rows: 9,
  rowButtons: 4,
  logEntries: 2500,
  messages: 800,
  broadcastChunk: 24,
  pollMs: 8000,
  sendGapMs: 110,
  draftsMax: 30,
};

export const ROLE_LABELS = {
  owner: 'مالک',
  admin: 'مدیر',
  moderator: 'ناظر',
  member: 'عضو',
  guest: 'مهمان',
};
export const ROLE_ORDER = ['owner', 'admin', 'moderator', 'member', 'guest'];

export const STATUS_LABELS = {
  pending: 'در انتظار تأیید',
  active: 'فعال',
  rejected: 'رد شده',
  blocked: 'مسدود',
  left: 'خروج از ربات',
};

export const RELATION_OPTIONS = [
  'پدربزرگ', 'مادربزرگ', 'پدر', 'مادر', 'پسر', 'دختر', 'برادر', 'خواهر',
  'عمو', 'دایی', 'عمه', 'خاله', 'پسرعمو', 'دخترعمو', 'پسرخاله', 'دخترخاله',
  'پسرعمه', 'دخترعمه', 'پسردایی', 'دختردایی', 'همسر', 'داماد', 'عروس', 'نوه', 'سایر',
];

export const OCCASIONS = [
  { id: 'birthday', label: 'تولد', emoji: '🎂' },
  { id: 'anniversary', label: 'سالگرد ازدواج', emoji: '💍' },
  { id: 'wedding', label: 'ازدواج', emoji: '💒' },
  { id: 'memorial', label: 'یادبود', emoji: '🕯️' },
  { id: 'custom', label: 'مناسبت دیگر', emoji: '🎗️' },
];

export const MEDALS = {
  gold: { label: 'طلایی', emoji: '🥇' },
  silver: { label: 'نقره‌ای', emoji: '🥈' },
  bronze: { label: 'برنزی', emoji: '🥉' },
  quiz: { label: 'چیره‌دست مسابقه', emoji: '🧠' },
  helper: { label: 'همراه خانواده', emoji: '🤝' },
  photographer: { label: 'قاب‌های ماندگار', emoji: '📸' },
  storyteller: { label: 'قصه‌گوی خانواده', emoji: '📖' },
  cook: { label: 'آشپز خانه', emoji: '🍲' },
  voice: { label: 'صدای گرم', emoji: '🎙️' },
  elder: { label: 'بزرگ خانواده', emoji: '🌳' },
  early: { label: 'از اولین نفرها', emoji: '✨' },
  streak: { label: 'پایداری', emoji: '🔥' },
};

/** Admin permission matrix used by the panel. */
export const CAPABILITIES = [
  { id: 'members', label: 'مدیریت اعضا (تأیید، نقش، ویرایش)' },
  { id: 'messages', label: 'ارسال پیام و پیام همگانی' },
  { id: 'content', label: 'مدیریت مناسبت‌ها و گالری' },
  { id: 'settings', label: 'تنظیمات ربات' },
  { id: 'admins', label: 'مدیریت ادمین‌ها' },
  { id: 'games', label: 'نظارت بر بازی‌ها' },
];

export const WEEKDAYS = ['شنبه', 'یک‌شنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه'];

/* -------------------------------------------------------------------------- */
/*                            Default panel settings                          */
/* -------------------------------------------------------------------------- */
export function defaultSettings() {
  return {
    botName: 'ربات خانواده مرادپور',
    platform: 'bale',
    botUsername: '',            // از getMe پر می‌شود
    ownerId: '',                // آیدی عددی مالک (بدون @)
    requireApproval: true,
    welcomeText:
      'سلام {name} عزیز! 🌿\n' +
      'به جمع خانوادهٔ مرادپور خوش آمدی.\n' +
      'اینجا جای خاطره‌ها، بازی‌ها و خبرهای خانواده است.\n\n' +
      'برای شروع، هویتت را ثبت کن تا ادمین‌ها تأییدت کنند. 🕊️',
    pendingText:
      'درخواستت با موفقیت ثبت شد ✅\n' +
      'به‌زودی یکی از ادمین‌ها هویتت را تأیید می‌کند و خبرت می‌کنیم.\n' +
      'تا آن موقع می‌توانی چای بخوری و منتظر بمانی 🌱',
    approvedText:
      'تبریک {name} جان! 🎉\n' +
      'عضویتت تأیید شد و از همین حالا همهٔ امکانات خانواده در اختیار توست.\n' +
      'منوی اصلی را باز کن و بگرد! 🏡',
    rejectedText:
      'سلام {name} عزیز،\n' +
      'متأسفانه درخواست عضویت شما تأیید نشد.\n' +
      'اگر فکر می‌کنی اشتباهی رخ داده، با یکی از ادمین‌ها تماس بگیر. 🙏',
    blockedText: 'دسترسی شما به ربات توسط مدیران محدود شده است.',
    authFooter: 'ورود به ربات فقط با تأیید ادمین خانواده امکان‌پذیر است.',
    requireRelation: true,
    publicRefresh: true,
    notifyAdminNew: true,
    dailyDigest: true,
    dailyDigestHour: 20,
    quietHours: { from: 23, to: 7 },
    lock: { enabled: false, text: '⛔️ استفاده از ربات موقتاً توسط مدیران متوقف شده است.' },
    menuLayout: [
      { key: 'events', enabled: true },
      { key: 'family', enabled: true },
      { key: 'games', enabled: true },
      { key: 'gallery', enabled: true },
      { key: 'help', enabled: true },
      { key: 'settings', enabled: true },
    ],
    branding: { accent: '#16a34a', emoji: '🌿' },
  };
}

/* -------------------------------------------------------------------------- */
/*                               Seed settings                                */
/* -------------------------------------------------------------------------- */
export function seedSettings() {
  const s = defaultSettings();
  return s;
}

/* -------------------------------------------------------------------------- */
/*                                  Samples                                   */
/* -------------------------------------------------------------------------- */
export const SAMPLE_MEMBERS = [
  { name: 'مراد مرادپور', relation: 'پدربزرگ', bio: 'بزرگ خانواده، حافظ خاطره‌ها' },
  { name: 'فاطمه مرادپور', relation: 'مادربزرگ', bio: 'قلب گرم خانه' },
  { name: 'علی مرادپور', relation: 'پدر', bio: 'دست‌به‌کار و اهل کوه' },
  { name: 'زهرا مرادپور', relation: 'مادر', bio: 'آشپز اصلی مهمانی‌ها' },
  { name: 'محمد مرادپور', relation: 'پسر', bio: 'عکاس خانواده' },
  { name: 'سارا مرادپور', relation: 'دختر', bio: 'اهل کتاب و شعر' },
];

/** Menu factory — used by the bot handler and the panel simulator. */
export function defaultEvents() {
  const now = Date.now();
  const y = new Date().getFullYear();
  return [
    {
      id: 'ev_seed_birthday',
      type: 'birthday',
      title: 'تولد مادربزرگ',
      month: 1,
      day: 15,
      year: 1948,
      remindDaysBefore: [3, 1, 0],
      emoji: '🎂',
      note: 'با کیک و چای خانوادگی 🍰',
      members: [],
    },
  ].map((e) => ({ ...e, createdAt: now, updatedAt: now, createdBy: 'system', yearFrom: y - 80 }));
}

export const SEED_FACTS = [
  { q: 'بزرگ خانوادهٔ مرادپور از چند نسل است؟', a: 'سه نسل پر از خاطره', tag: 'خانواده' },
  { q: 'کدام رسم خانواده بیشتر دوست داشته می‌شود؟', a: 'شب‌نشینی و چای دور هم', tag: 'خانواده' },
  { q: 'دیوان شاعر محبوب مادربزرگ چه بود؟', a: 'حافظ', tag: 'خاطره' },
  { q: 'خانواده هر سال کجا دور هم جمع می‌شود؟', a: 'خانهٔ پدربزرگ', tag: 'خانواده' },
];

export const SEED_TIPS = [
  'هر روز به یک عضو خانواده یک پیام گرم بفرست 💌',
  'یک عکس قدیمی پیدا کن و قصه‌اش را در گالری بگذار 📸',
  'با پدربزرگ و مادربزرگ یک تماس کوتاه بگیر ☎️',
  'فردا یک عضو جدید را به ربات دعوت کن 🌱',
];

export const USERNAME_RE = /^[a-zA-Z0-9_.]{3,32}$/;
export const PHONE_RE = /^0?9\d{9}$/;
