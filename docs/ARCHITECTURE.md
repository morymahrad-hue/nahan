# معماری پنل خانوادهٔ مرادپور

```
┌────────────────────────────── مرورگر (GitHub Pages) ──────────────────────────────┐
│  index.html ──► app.js (bundle)                                                    │
│                    │                                                               │
│   ┌────────────────┼─────────────────┬──────────────────┬──────────────────────┐  │
│   │                │                 │                  │                      │  │
│  gate           panel shell       bot router        runtime              storage │  │
│ (token+id)     (views/nav/css)   (auth, menu,     (polling, watchdog,   (localStorage│
│                                   commands,        queue, scheduler)     + AES backup)│
│                                   games)                                            │
│                    │                 │                  │                          │
│                    └──────── core store (single source of truth, persisted) ────────┘
└───────────────────────────────────────┬───────────────────────────────────────────┘
                                        │  HTTPS (CORS proxy)
                                        ▼
                             https://tapi.bale.ai/bot<TOKEN>/*
```

## لایه‌ها

| لایه | مسیر | مسئولیت |
|---|---|---|
| ورودی | `src/app.js` | بوت، گیت ورود، روتر hash، چرخهٔ رندر |
| وضعیت | `src/core/store.js` | state واحد، ذخیره در localStorage، رویدادها |
| ارتباط | `src/core/bale.js` | کلاینت Bot API (بله/تلگرام)، پراکسی CORS، کیبورد |
| موتور | `src/core/runtime.js` | polling، backoff، watchdog، صف ارسال |
| زمان‌بند | `src/core/scheduler.js` | گزارش شبانه، یادآور مناسبت، نظرسنجی و پیام زمان‌بندی‌شده |
| امنیت | `src/core/auth.js` + `rbac.js` | ورود مالک، نشست، نقش‌ها |
| ربات | `src/bot/*` | router، ثبت‌نام/تأیید، دستورها، بازی‌ها |
| رابط | `src/panel/*` | shell، UI kit، ۲۴ صفحه، طراحی RTL/دارک |

## تصمیم‌های کلیدی

1. **بدون سرور** — همهٔ منطق در مرورگر؛ GitHub Pages فقط فایل استاتیک می‌دهد.
2. **پراکسی CORS** — `api.allorigins.win` درخواست را به بله می‌رساند و پارامترها هم در query هستند
   تا پراکسی‌های GET-only هم کار کنند.
3. **موتور قابل بازیابی** — offset ذخیره می‌شود، watchdog هر ۴۵ ثانیه بررسی می‌کند، خطاها با
   backoff نمایی تلاش می‌کنند.
4. **تولید کد** — `configExport.js` از state زنده، یک ربات کامل Node.js یا Worker می‌سازد
   (برای ۲۴/۷ مستقل از مرورگر). خروجی در تست‌ها با `node --check` اعتبارسنجی می‌شود.
5. **امنیت کلید** — توکن هرگز در مخزن نیست؛ فقط localStorage + پشتیبان AES-256.
