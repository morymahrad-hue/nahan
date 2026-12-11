/* ============================================================================
 * Demo mode — a rich, believable family dataset so the panel can be explored
 * without a real bot token. Nothing here is ever sent to Bale.
 * ========================================================================== */
import { mutate, getState } from './store.js';
import { defaultSettings } from '../config.js';
import { uid } from './util.js';

const NAMES = [
  ['مراد مرادپور', 'پدربزرگ', 'بزرگ خانواده، حافظ خاطره‌های قدیمی'],
  ['فاطمه مرادپور', 'مادربزرگ', 'دست‌پخت بی‌نظیر و قلب مهربان'],
  ['علی مرادپور', 'پدر', 'اهل کوهنوردی و چای دم‌کش'],
  ['زهرا مرادپور', 'مادر', 'مدیر بی‌سروصدای همهٔ مهمانی‌ها'],
  ['محمد مرادپور', 'پسر', 'عکاس خانواده — قاب‌هایش را نمی‌شود از دست داد'],
  ['سارا مرادپور', 'دختر', 'شعر و کتاب و شب‌های حافظ‌خوانی'],
  ['رضا مرادپور', 'عمو', 'قصه‌گوی ماهر و شوخ‌طبع'],
  ['سمیرا مرادپور', 'عمه', 'باغبان خانه و عاشق گل‌های محمدی'],
  ['حسین مرادپور', 'دایی', 'اهل موسیقی و ساز'],
  ['مریم مرادپور', 'خاله', 'آشپز کیک‌های تولد'],
  ['امیر مرادپور', 'پسرعمو', 'فوتبال و شوخی با همه'],
  ['نگین مرادپور', 'دخترخاله', 'دانشجوی معماری و نقاش'],
  ['کیان مرادپور', 'نوه', 'بازیگوش‌ترین عضو خانواده'],
  ['آوا مرادپور', 'نوه', 'ستارهٔ کوچک جمع‌های خانوادگی'],
  ['مهرداد مرادپور', 'داماد', 'همیشه با یک خنده آماده'],
  ['شیرین مرادپور', 'عروس', 'آشپز لازانیای معروف'],
];

export function seedDemo() {
  const s = getState();
  if (s.meta.demoSeeded) return s;
  const now = Date.now();
  mutate((st) => {
    st.meta.demoSeeded = true;
    st.meta.installedAt = st.meta.installedAt || now;
    st.settings = { ...defaultSettings(), ...st.settings };
    st.settings.platform = st.settings.platform || 'bale';
    st.settings.botName = 'ربات خانوادهٔ مرادپور';
    st.settings.botUsername = 'moradpour_demo';
    st.secrets.ownerId = st.secrets.ownerId || '1000000001';
    st.secrets.apiKey = st.secrets.apiKey || 'mfb_demo_key';

    const members = NAMES.map(([name, relation, bio], i) => ({
      id: String(2000000000 + i * 137),
      name, relation, bio,
      username: '',
      phone: i % 3 === 0 ? '0912' + String(1000000 + i * 7919).slice(0, 7) : '',
      birthday: null,
      birthdayLabel: '',
      role: i === 0 ? 'owner' : i === 2 ? 'admin' : i === 6 ? 'moderator' : 'member',
      status: i === 13 ? 'blocked' : 'active',
      joinedAt: now - (30 - i) * 86400000,
      approvedAt: now - (30 - i) * 86400000,
      approvedBy: 'مالک',
      medals: i < 3 ? [{ id: 'elder', at: now, by: 'system' }] : i % 4 === 0 ? [{ id: 'photographer', at: now, by: 'games' }] : [],
      notes: '',
      lastSeen: now - i * 3600000,
    }));
    // owner account
    members.unshift({ id: '1000000001', name: 'مالک خانواده', relation: 'مالک', bio: 'مدیر این پنل', role: 'owner', status: 'active', joinedAt: now - 60 * 86400000, approvedAt: now - 60 * 86400000, approvedBy: 'system', medals: [{ id: 'early', at: now, by: 'system' }], notes: 'حساب مالک پنل' });
    st.members = members;
    st.admins = [
      { id: '1000000001', name: 'مالک خانواده', role: 'owner', caps: ['members', 'messages', 'content', 'settings', 'admins', 'games'], active: true, createdAt: now, addedBy: 'system' },
      { id: members[3].id, name: members[3].name, role: 'admin', caps: ['members', 'messages', 'content', 'games'], active: true, createdAt: now - 20 * 86400000, addedBy: 'مالک' },
      { id: members[7].id, name: members[7].name, role: 'moderator', caps: ['members'], active: true, createdAt: now - 12 * 86400000, addedBy: 'مالک' },
    ];

    st.requests = [
      { id: uid('req'), userId: '3100000001', username: 'mehrsa', displayName: 'مهرسا مرادپور', relation: 'دخترعمو', phone: '09121112233', birthday: null, birthdayLabel: '', status: 'pending', createdAt: now - 2 * 3600000, updatedAt: now, note: '', reviewedBy: '', reviewedAt: null },
      { id: uid('req'), userId: '3100000002', username: '', displayName: 'بهرام مرادپور', relation: 'پسرخاله', phone: '', birthday: null, birthdayLabel: '', status: 'pending', createdAt: now - 26 * 3600000, updatedAt: now, note: '', reviewedBy: '', reviewedAt: null },
      { id: uid('req'), userId: '3100000003', username: 'nazi', displayName: 'نازنین مرادپور', relation: 'عروس', phone: '09351119988', birthday: null, birthdayLabel: '', status: 'pending', createdAt: now - 52 * 3600000, updatedAt: now, note: '', reviewedBy: '', reviewedAt: null },
      { id: uid('req'), userId: members[4].id, displayName: members[4].name, relation: members[4].relation, phone: '', birthday: null, birthdayLabel: '', status: 'approved', createdAt: now - 30 * 86400000, updatedAt: now, note: '', reviewedBy: 'مالک', reviewedAt: now - 29 * 86400000 },
    ];

    const events = [
      ['birthday', 'تولد مادربزرگ', 1, 15, '🎂', 'کیک خانگی و چای عصرانه', members[2].id],
      ['birthday', 'تولد سارا', 4, 12, '🎁', 'شب شعر و حافظ‌خوانی', members[6].id],
      ['anniversary', 'سالگرد ازدواج علی و زهرا', 5, 3, '💍', '۲۵ سال کنار هم بودن', members[3].id],
      ['birthday', 'تولد محمد', 7, 22, '📸', 'آلبوم عکس خانوادگی', members[5].id],
      ['memorial', 'یادبود پدربزرگ بزرگ', 9, 9, '🕯️', 'فاتحه و شیرینی', ''],
      ['birthday', 'تولد آوا', 11, 2, '🎈', 'جشن کوچک با بستنی', members[14].id],
      ['wedding', 'ازدواج مهرداد و شیرین', 8, 18, '💒', 'سالگرد سال اول', members[15].id],
    ];
    st.events = events.map(([type, title, month, day, emoji, note, memberId], i) => ({
      id: uid('ev'), type, title, month, day, emoji, note, memberId,
      year: null, reminderDays: [3, 1, 0], createdAt: now - i * 86400000, updatedAt: now, createdBy: 'system',
    }));

    st.gallery = [
      { id: uid('gal'), title: 'شب یلدا در خانهٔ پدربزرگ', note: 'هندوانه، انار و قصه‌های قدیمی تا نیمه‌شب.', author: 'محمد', createdAt: now - 4 * 86400000, published: true },
      { id: uid('gal'), title: 'عروسی دخترخاله', note: 'رقص و خنده و اشک شوق.', author: 'نگین', createdAt: now - 20 * 86400000, published: true },
      { id: uid('gal'), title: 'کوهنوردی خانوادگی', note: 'صبح زود، قلهٔ توچال و چای دم‌کش علی.', author: 'علی', createdAt: now - 35 * 86400000, published: true },
      { id: uid('gal'), title: 'کیک تولد آوا', note: 'دست‌پخت خاله مریم.', author: 'مریم', createdAt: now - 50 * 86400000, published: false },
    ];

    st.polls = [
      { id: uid('poll'), question: 'مقصد پیک‌نیک خانوادگی این بهار کجا باشد؟', options: [
        { text: 'پارک لاله', votes: [members[3].id, members[5].id, members[9].id] },
        { text: 'دربند', votes: [members[2].id, members[6].id] },
        { text: 'خانهٔ پدربزرگ', votes: [members[1].id, members[4].id, members[8].id, members[10].id] },
      ], status: 'open', createdAt: now - 2 * 86400000, createdBy: 'مالک خانواده' },
      { id: uid('poll'), question: 'موضوع شب شعر خانوادگی؟', options: [
        { text: 'حافظ', votes: [members[5].id, members[6].id] },
        { text: 'سعدی', votes: [members[2].id] },
        { text: 'شعر آزاد', votes: [members[4].id, members[11].id, members[12].id] },
      ], status: 'open', createdAt: now - 5 * 86400000, createdBy: 'سارا' },
      { id: uid('poll'), question: 'زمان جشن تولد مادربزرگ', options: [
        { text: 'پنجشنبه شب', votes: [members[2].id, members[3].id] },
        { text: 'جمعه ظهر', votes: [members[1].id] },
      ], status: 'closed', createdAt: now - 20 * 86400000, createdBy: 'مالک خانواده' },
    ];

    st.guestbook = [
      { id: uid('gb'), name: 'سارا', text: 'خدا را شکر که همه کنار همیم 🌿', at: now - 3600000 },
      { id: uid('gb'), name: 'رضا', text: 'یادش بخیر شب‌های قصه‌گویی پدربزرگ…', at: now - 5 * 3600000 },
      { id: uid('gb'), name: 'مریم', text: 'برای همهٔ عزیزانم سلامتی آرزو می‌کنم 💐', at: now - 26 * 3600000 },
      { id: uid('gb'), name: 'کیان', text: 'کی دوباره بریم پارک؟ 🎈', at: now - 50 * 3600000 },
    ];

    st.suggestions = [
      { id: uid('sg'), by: 'سارا', memberId: members[6].id, text: 'یک شب شعری خانوادگی برگزار کنیم و هرکس یک شعر بخواند.', status: 'new', at: now - 4000000 },
      { id: uid('sg'), by: 'امیر', memberId: members[11].id, text: 'تور یک‌روزهٔ کوهنوردی با همهٔ پسرها.', status: 'review', at: now - 2 * 86400000 },
      { id: uid('sg'), by: 'سمیرا', memberId: members[8].id, text: 'مسابقهٔ آشپزی خانوادگی با داوری مادربزرگ!', status: 'done', at: now - 6 * 86400000 },
    ];

    st.games = {
      quiz: [
        { id: uid('q'), question: 'پدربزرگ در جوانی اهل چه کاری بود؟', options: ['باغبانی', 'ماهیگیری', 'شعرخوانی', 'خوشنویسی'], correctIndex: 0, points: 10, explanation: 'باغ گل‌های محمدی همیشه نمونه بود.', active: true },
        { id: uid('q'), question: 'غذای اصلی مهمانی‌های خانواده چیست؟', options: ['قورمه‌سبزی', 'پیتزا', 'سوشی', 'پاستا'], correctIndex: 0, points: 10, active: true },
        { id: uid('q'), question: 'کدام عضو خانواده بیشتر عکس می‌گیرد؟', options: ['محمد', 'سارا', 'علی', 'زهرا'], correctIndex: 0, points: 10, active: true },
        { id: uid('q'), question: 'شاعر محبوب شب‌های خانوادگی کیست؟', options: ['حافظ', 'سعدی', 'مولانا', 'فردوسی'], correctIndex: 0, points: 15, active: true },
        { id: uid('q'), question: 'خانهٔ پدربزرگ کجاست؟', options: ['تهران', 'شیراز', 'رشت', 'همدان'], correctIndex: 0, points: 5, active: true },
      ],
      scores: [],
      sessions: [],
      awards: [],
      stories: [{ id: uid('story'), seed: 'یک شب زمستانی در خانهٔ پدربزرگ، همه دور کرسی جمع شده بودند که…', parts: [{ by: 'رضا', text: 'یک صدای خنده از حیاط آمد و همه ساکت شدند.', at: now - 3 * 3600000 }, { by: 'سارا', text: 'محمد با دوربینش زیر برف ایستاده بود و عکس می‌گرفت.', at: now - 2 * 3600000 }], active: true, createdAt: now - 4 * 3600000 }],
    };
    const scoreSeed = [[2, 120], [3, 95], [6, 180], [7, 75], [11, 60], [12, 45], [5, 210], [4, 30]];
    for (const [i, points] of scoreSeed) {
      st.games.scores.push({ memberId: members[i].id, points, plays: Math.floor(points / 12), updatedAt: now - i * 3600000, history: [] });
    }

    st.chat.messages = [
      { id: uid('m'), memberId: members[6].id, direction: 'out', text: 'سلام سارا جان، فردا شب دور هم جمع می‌شویم. هستی؟', at: now - 6 * 3600000, status: 'sent' },
      { id: uid('m'), memberId: members[6].id, direction: 'in', text: 'سلام! حتماً می‌آیم 🌿', at: now - 5.5 * 3600000, status: 'received' },
      { id: uid('m'), memberId: members[6].id, direction: 'out', text: 'عالی! کیک رو خاله مریم می‌آورد.', at: now - 5 * 3600000, status: 'sent' },
    ];
    st.chat.selected = members[6].id;

    st.broadcast.history = [
      { id: uid('b'), text: 'یادآوری: فردا شب مهمانی در خانهٔ پدربزرگ 🌿', count: 16, ok: 15, failed: 1, at: now - 3 * 86400000 },
    ];

    st.ui.botChat = [
      { id: uid('bc'), at: now - 3 * 3600000, chatId: '3100000001', name: 'مهرسا', direction: 'in', text: '/start' },
      { id: uid('bc'), at: now - 3 * 3600000 + 2000, chatId: '3100000001', name: 'ربات', direction: 'out', text: 'سلام مهرسا عزیز! 🌿 به جمع خانوادهٔ مرادپور خوش آمدی…' },
      { id: uid('bc'), at: now - 2 * 3600000, chatId: '3100000001', name: 'مهرسا', direction: 'in', text: 'مهرسا مرادپور' },
      { id: uid('bc'), at: now - 2 * 3600000 + 1000, chatId: '3100000001', name: 'ربات', direction: 'out', text: 'گام ۲ از ۴ — نسبت شما با خانواده؟' },
      { id: uid('bc'), at: now - 90 * 60000, chatId: '2000000000', name: 'محمد', direction: 'in', text: '🎮 بازی‌ها' },
      { id: uid('bc'), at: now - 80 * 60000, chatId: '2000000000', name: 'ربات', direction: 'out', text: '🎮 بازی‌های خانواده — 🏆 قهرمان: محمد (۲۱۰ امتیاز)' },
    ];

    st.logs.lines = [
      { id: uid('log'), at: now - 30000, level: 'success', source: 'runtime', message: 'اتصال برقرار شد — ربات خانوادهٔ مرادپور (نمایشی)' },
      { id: uid('log'), at: now - 45000, level: 'info', source: 'approvals', message: 'تأیید هویت: محمد مرادپور' },
      { id: uid('log'), at: now - 60000, level: 'info', source: 'events', message: 'مناسبت جدید: تولد سارا' },
      { id: uid('log'), at: now - 120000, level: 'warn', source: 'runtime', message: 'خطای موقت (timeout): پاسخی از بله دریافت نشد — تلاش دوباره' },
      { id: uid('log'), at: now - 200000, level: 'info', source: 'games', message: 'محمد +10 (پاسخ درست: شاعر محبوب…)' },
      { id: uid('log'), at: now - 300000, level: 'success', source: 'auth', message: 'ورود مالک با آیدی 1000000001' },
      { id: uid('log'), at: now - 400000, level: 'info', source: 'members', message: 'عضو جدید افزوده شد: آوا مرادپور' },
      { id: uid('log'), at: now - 500000, level: 'error', source: 'send', message: 'ارسال به 3100000009 ناموفق: chat not found' },
    ];

    st.runtime = { ...st.runtime, online: false, sent: 412, received: 587, updates: 587, errors: 3, lastPollAt: now - 5000, startedAt: now - 86400000, me: { id: 999000111, first_name: 'ربات خانوادهٔ مرادپور', username: 'moradpour_demo', is_bot: true }, cursor: 587 };

    st.broadcast.scheduled = [
      { id: uid('sch'), text: 'یادآوری: تولد مادربزرگ نزدیک است 🎂', audience: 'active', at: now + 2 * 86400000, createdAt: now },
    ];
  }, 'demo');
  return s;
}
