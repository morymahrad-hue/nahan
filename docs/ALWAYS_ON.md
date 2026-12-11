# اجرای ۲۴/۷ — ربات خانوادهٔ مرادپور

> **خلاصه در یک خط:** پنل روی GitHub Pages یک صفحهٔ استاتیک است و اگر تب مرورگر بسته شود می‌خوابد.
> برای اینکه ربات واقعاً همیشه روشن باشد، کد `server/` را روی یک میزبان همیشه‌روشن اجرا می‌کنیم و
> فقط یک **توکن** و یک **آیدی عددی** به آن می‌دهیم.

| گزینه | هزینه | نیاز به کارت بانکی | مناسب برای | وضعیت کد |
|---|---|---|---|---|
| ① GitHub Actions | رایگان (مخزن Public) | ❌ | شروع سریع، بدون سرور | ✅ آماده |
| ② Cloudflare Workers | رایگان | ❌ | پایدارترین ۲۴/۷ (وب‌هوک) | ✅ آماده |
| ③ Render / Fly / Docker | رایگان محدود یا کم‌هزینه | ✅ برای پلن دائمی | کنترل کامل، لاگ زنده | ✅ آماده |

هر سه مسیر با **همان کد** داخل `server/` و `worker/` کار می‌کنند و همه با تست خودکار تأیید شده‌اند.

---

## ⓪ چیزهایی که لازم دارید (۵ دقیقه)

1. **توکن ربات** — در بله به `@BotFather` پیام بدهید، ربات بسازید و توکن را بگیرید.
   توکن شکل `123456789:AAH...` دارد.
2. **آیدی عددی خودتان** — در ربات به محض روشن‌شدن `/id` بفرستید، یا از پروفایل بله بردارید.
   این همان `OWNER_ID` است و ادمین اصلی خانواده می‌شود.
3. یک **کلید دلخواه** برای اتصال پنل، مثلاً `PANEL_KEY=khanevade-moradpour-1405`.

> 🔐 **توکن را هرگز در چت، ایمیل یا فایل مخزن نگذارید.** فقط در بخش «اسرار/Secrets» میزبان.
> در این پروژه هیچ‌جا توکن hardcode نشده و تست‌ها هم بررسی می‌کنند که در لاگ‌ها چاپ نشود.

---

## ① GitHub Actions — رایگان‌ترین راه

فایل آماده: `.github/workflows/bot.yml` + سرپرست `tools/bot-actions.mjs`.

### چرا به cron نیاز دارد؟
هر جاب GitHub حداکثر **۶ ساعت** عمر دارد (`timeout-minutes: 360`) و رانر بعد از آن خاموش می‌شود.
یک `cron: '*/5 * * * *'` نوبت بعدی را زودتر از پایان جاب فعلی می‌فرستد و
`concurrency` تضمین می‌کند که در هر لحظه فقط **یک** نمونه در حال اجرا باشد.

### داده‌ها کجا می‌مانند؟
رانر گیت‌هاب موقتی است؛ پس `tools/bot-actions.mjs`:

1. وضعیت را از شاخهٔ **`bot-state`** (شاخهٔ یتیم، از نوع داده‌فقط) بازیابی می‌کند؛
2. `server/index.js` را اجرا و در صورت crash دوباره راه‌اندازی می‌کند؛
3. هر `SNAPSHOT_MIN` دقیقه (و هنگام خاموشی) وضعیت را روی همان شاخه ذخیره می‌کند.

بنابراین اعضا، درخواست‌های تأیید، امتیاز بازی‌ها و پیام‌های دفترچه بین اجراها **گم نمی‌شوند**.

### مراحل

```text
1) مخزن را Public کنید   (Actions برای مخزن عمومی رایگان و نامحدود است)
2) Settings → Secrets and variables → Actions → New repository secret
     BOT_TOKEN  = 123456789:AAH...
     OWNER_ID   = 700000001
     PANEL_KEY  = khanevade-moradpour-1405      ← اختیاری ولی برای اتصال پنل لازم
3) Actions → bot-always-on → Run workflow
4) Actions → جاب «ربات همیشه‌روشن» باید سبز شود (هر ~۶ ساعت جایگزین می‌شود)
```

سپس در پنل → **اتصال سرور**، آدرس میزبان را وارد کنید. برای Actions آدرسی «همیشه روشن» وجود ندارد؛
برای اتصال پنل از گزینهٔ ② یا ③ استفاده کنید (که آدرس HTTPS ثابت دارند) یا از خود پنل برای
دیدن وضعیت GitHub Actions استفاده کنید.

> ✅ اگر `BOT_TOKEN` را تنظیم نکرده باشید، جاب **سبز** تمام می‌شود و در Summary هشدار می‌دهد —
> نه شکست قرمز. پس فراموش‌کردن توکن باعث نمی‌شود Actions پر از خطا شود.

---

## ② Cloudflare Workers — پایدارترین و واقعاً ۲۴/۷

فایل‌ها: `worker/index.js` و `wrangler.toml`. روی لبه اجرا می‌شود، **سرور لازم نیست** و
با وب‌هوک کار می‌کند؛ cron هر ۱۵ دقیقه یادآورها را می‌فرستد.

```bash
npm i -g wrangler
wrangler login

# 1) استوریج
wrangler kv namespace create BOT_DATA      # id را در wrangler.toml بگذارید
wrangler kv namespace create PANEL_DATA    # id را در wrangler.toml بگذارید

# 2) اسرار
wrangler secret put BOT_TOKEN
wrangler secret put OWNER_ID
wrangler secret put PANEL_KEY
wrangler secret put WEBHOOK_SECRET

# 3) انتشار
wrangler deploy
# → https://moradpour-bot.<account>.workers.dev

# 4) در مرورگر باز کنید و «ثبت وب‌هوک» را بزنید:
#    https://moradpour-bot.<account>.workers.dev/setup
```

آدرس Worker را در پنل → **اتصال سرور** وارد کنید و با `PANEL_KEY` تست کنید.

بررسی سلامت:

```bash
curl -s https://moradpour-bot.<account>.workers.dev/health
```

---

## ③ Render / Fly / هر میزبان Docker

### Render (Blueprint)
`render.yaml` آماده است: New → **Blueprint** → مخزن را انتخاب کنید →
مقادیر `BOT_TOKEN` و `OWNER_ID` را در فرم بگذارید → Deploy.
`PANEL_KEY` به‌صورت خودکار تولید می‌شود.

> پلن Free Render بعد از ۱۵ دقیقه بی‌کاری می‌خوابد؛ برای ۲۴/۷ واقعی پلن **Starter** یا گزینهٔ ②.

### Fly.io
```bash
fly launch --no-deploy --name moradpour-bot
fly secrets set BOT_TOKEN=... OWNER_ID=... PANEL_KEY=...
fly volumes create moradpour_data --size 1
fly deploy
```

### Docker (هر جا)
```bash
docker build -t moradpour-bot .
docker run -d --restart=always -p 8080:8080 \
  -e BOT_TOKEN=123456789:AAH... \
  -e OWNER_ID=700000001 \
  -e PANEL_KEY=khanevade-moradpour-1405 \
  -v moradpour-data:/app/data \
  moradpour-bot
curl -s localhost:8080/health
```

---

## اجرای محلی (برای آزمون روی کامپیوتر خودتان)

```bash
BOT_TOKEN=123456789:AAH... OWNER_ID=700000001 PANEL_KEY=test node server/index.js
# → http://localhost:8080            داشبورد
# → http://localhost:8080/health     سلامت (برای uptime robot)
```

اگر پشت NAT/فایروال هستید، سرور خودکار روی حالت **polling** می‌رود (به `PUBLIC_URL` نیازی نیست).
اگر دامنهٔ عمومی دارید: `PUBLIC_URL=https://my.host node server/index.js` → وب‌هوک خودکار ثبت می‌شود.

---

## متغیرهای محیطی (همهٔ میزبان‌ها)

| نام | الزامی | توضیح |
|---|---|---|
| `BOT_TOKEN` | ✅ | توکن ربات بله (یا تلگرام اگر `PLATFORM=telegram`) |
| `OWNER_ID` | ✅ | آیدی عددی مالک — ادمین اصلی و دریافت‌کنندهٔ درخواست‌های تأیید |
| `PANEL_KEY` | برای پنل | کلید اتصال پنل؛ در هدر `x-api-key` فرستاده می‌شود |
| `ADMIN_IDS` | ❌ | آیدی ادمین‌های بیشتر، جداشده با کاما |
| `WEBHOOK_SECRET` | ❌ | راز وب‌هوک (به‌شدت توصیه می‌شود) |
| `PUBLIC_URL` | ❌ | اگر بدهید، حالت وب‌هوک فعال می‌شود |
| `PLATFORM` | ❌ | `bale` (پیش‌فرض) یا `telegram` |
| `PORT` | ❌ | پیش‌فرض 8080 |
| `DATA_DIR` | ❌ | مسیر ذخیرهٔ JSON (پیش‌فرض `./data`) |
| `SNAPSHOT_MIN` | ❌ | فقط Actions — هر چند دقیقه وضعیت ذخیره شود (پیش‌فرض ۱۰) |

---

## API پل پنل (قرارداد ثابت — برای هر میزبان یکسان است)

| متد | مسیر | کلید | کار |
|---|---|---|---|
| `GET` | `/health` | ❌ | سلامت برای uptime robot |
| `GET` | `/api/status` | ❌ | شمارش اعضا/در انتظار/ارسال (بدون دادهٔ حساس) |
| `GET` | `/api/state` | ✅ | همهٔ دادهٔ ربات برای همگام‌سازی پنل |
| `POST` | `/api/send` | ✅ | `{chatId, text}` |
| `POST` | `/api/broadcast` | ✅ | `{text}` با پشتیبانی از `{name}` |
| `POST` | `/api/approve` | ✅ | `{id}` — شناسهٔ درخواست یا آیدی کاربر |
| `POST` | `/api/reject` | ✅ | `{id}` |
| `POST` | `/api/sync` | ✅ | `{settings?, texts?, events?, polls?, quiz?}` |

نمونه:
```bash
curl -s -H "x-api-key: $PANEL_KEY" https://my.host/api/state | head -c 400
curl -s -X POST https://my.host/api/broadcast \
  -H "x-api-key: $PANEL_KEY" -H 'content-type: application/json' \
  -d '{"text":"سلام خانواده 🌿 {name} جان"}'
```

---

## امنیت — چه چیز کجا نگه داشته می‌شود؟

| داده | محل | دلیل |
|---|---|---|
| `BOT_TOKEN` | فقط Secrets میزبان | اگر لو برود، ربات در اختیار غریبه است |
| `OWNER_ID` | Secrets (آیدی عددی حساس نیست ولی توصیه می‌شود) | تعیین ادمین اصلی |
| `PANEL_KEY` | Secrets + localStorage مرورگر شما | فقط برای API مدیریتی |
| دادهٔ اعضا/بازی‌ها | دیسک میزبان یا KV | پنل فقط یک کپی برای نمایش دارد |

* پنل **هرگز** توکن ربات را از سرور دریافت نمی‌کند (`/api/state` آن را برنمی‌گرداند).
* لاگ‌ها توکن را ماسک می‌کنند: `123456••••••0000`.
* `/health` بدون کلید هم قابل استفاده است و توکن را ماسک‌شده نشان می‌دهد.

---

## پرسش‌های رایج

**بات بعد از بستن مرورگر خاموش می‌شود؟**
پنل بله؛ ولی سرور خیر. سرور روی میزبان اجرا می‌شود و به مرورگر شما کاری ندارد.

**اگر روزها کسی به پنل سر نزند چه می‌شود؟**
ربات‌ها مستقل کار می‌کنند. پنل فقط برای مشاهده/ویرایش است.

**داده‌ها با پنل قاطی نمی‌شوند؟**
نه. سرور منبع اصلی اعضا/درخواست‌هاست؛ پنل با «دریافت وضعیت اعضا» و «ارسال تنظیمات پنل»
همگام می‌شود. هیچ ادغام کورکی انجام نمی‌شود (بر اساس `userId` ادغام می‌شود).

**توکن را عوض کردم، اعضا گم می‌شوند؟**
نه. فایل وضعیت می‌ماند. فقط نشانگر `offset` و پنجرهٔ تکراری‌ها بازنشانی می‌شود
(تست خودکار همین سناریو را پوشش می‌دهد).

**چطور مطمئن شوم همه‌چیز سالم است؟**
```bash
npm run test:all
# 139 منطق پنل + 26 مسیر Worker + 54 اجرای واقعی سرور + 14 رفتار ۲۴/۷ سرپرست
```

---

## فایل‌های مرتبط

```
server/index.js              سرور Node (polling یا webhook) + API پل
server/bot/engine.js         مغز ربات: ثبت‌نام، تأیید، بازی، نظرسنجی، یادآور
server/bot/bridge.js         قرارداد پل سرور ↔ پنل
server/lib/baleApi.js        کلاینت Bot API + ماسک توکن + تکه‌کردن متن
server/lib/platform.js       لایه‌بندی Node/KV
worker/index.js              نسخهٔ Cloudflare Workers + cron
tools/bot-actions.mjs        سرپرست ۲۴/۷ برای GitHub Actions
.github/workflows/bot.yml    اجرای خودکار (cron ۵ دقیقه + سقف ۶ ساعت)
Dockerfile / render.yaml / fly.toml / wrangler.toml
server/test/*.mjs            سه مجموعهٔ تست انتها-به-انتها با API شبیه‌سازی‌شده
```
