# CRM · Lina's Music Studio

Окрема CRM для студії: заявки, клієнти, листування, календар занять, нагадування,
автоматичні повідомлення. Працює на Cloudflare (Worker + база D1), адреса —
`crm.linasmusicgroup.org`, вхід лише через Cloudflare Access (код на пошту).

## Що вже є (версія 0.3)
- **Чати як у Kommo**: зліва список розмов (Instagram, Telegram, сайт), посередині листування, справа картка клієнта, яку можна редагувати. Telegram ID, Instagram ID і нікнейм підтягуються самі.
- **ШІ-помічник (Claude)**: «Що хоче клієнт» + чернетка ввічливої відповіді. Нічого не надсилається без кнопки «Надіслати». Чернетки зберігаються.
- **Запис з чату**: кнопка «Записати» відкриває бронювання з уже вибраним клієнтом, предметом і форматом.
- **Самостійний запис клієнтів** (`/book/`): предмет → викладач → день і година. Є вільний відповідний зал — «у студії», немає — тільки онлайн. Запис чекає підтвердження; клієнт отримує посилання «Додати в Google Календар» і файл .ics. Працює на сайті, у Telegram-боті (Mini App) і за посиланням з Instagram.
- **Нагадування за добу**: через Telegram (або Instagram, якщо діє 24-годинне вікно). До 3 спроб; якщо не вийшло або немає месенджера — завдання команді «надіслати вручну». На головній: «Нагадування на завтра X з Y» і тривога, якщо автоматика не запускалась 15 хв.
- **Постійні учні**: той самий день і час щотижня, CRM ставить уроки на 8 тижнів уперед, при зайнятому залі бере інший, при конфлікті — завдання команді.
- **Гарячі вікна**: скасований урок, а викладач вільний → світиться на головній; «Копіювати оголошення», «Розіслати учням», «Записати».
- **Розсилки**: фільтри (усім, постійним, за предметом, викладачем, джерелом, тегом), перевірка кількості, «Покращити текст (ШІ)», підтвердження галочкою.
- **Google Таблиця**: кожні 10 хв розклад на 14 днів пишеться у вкладку «CRM Розклад», а рядки з вкладки «Записи з таблиці» стають записами в CRM (у рядок пишеться номер або що не так). «Особисте» = особистий час викладача.
- Заявки, клієнти, розклад по залах, викладачі (з годинами роботи), зали, нагадування, ролі, журнал дій, захист (Access, CSP, CSRF, антиспам).

## Запуск на своєму комп'ютері
```bash
npm install
cp .dev.vars.example .dev.vars        # тут ваш email для локального входу
npm run db:migrate:local
npx wrangler dev --test-scheduled     # http://localhost:8787
npm test                              # перевірка входу (Access)
node test/e2e-smoke.mjs               # повна перевірка API на запущеному сервері
```

## Публікація на Cloudflare (робиться один раз)
1. `npx wrangler login`
2. `npx wrangler d1 create linas-crm` → вставити `database_id` у `wrangler.toml`.
3. `npm run db:migrate:remote`
4. Cloudflare → **Zero Trust → Access → Applications → Add → Self-hosted**:
   домен `crm.linasmusicgroup.org`, політика *Allow* для email співробітників, метод входу **One-time PIN**.
   Скопіювати **Application Audience (AUD) Tag** і назву команди (`xxx.cloudflareaccess.com`).
5. Друга Access-аплікація з дією **Bypass** (без входу) для шляхів:
   `crm.linasmusicgroup.org/book/*`, `crm.linasmusicgroup.org/api/public/*`, `crm.linasmusicgroup.org/api/hooks/*` —
   сторінка запису для клієнтів і вебхуки Telegram/Instagram. Усе інше залишається за входом.
6. У `wrangler.toml` заповнити `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `ADMIN_EMAILS`.
7. Секрети (лише через `npx wrangler secret put НАЗВА`, ніколи в код):
   - `TELEGRAM_BOT_TOKEN` — від @BotFather; `TELEGRAM_WEBHOOK_SECRET` — будь-який довгий випадковий рядок.
     Потім один раз: `https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://crm.linasmusicgroup.org/api/hooks/telegram&secret_token=<SECRET>`
     і в @BotFather → Bot Settings → Menu Button → `https://crm.linasmusicgroup.org/book/?src=telegram`.
   - `INSTAGRAM_TOKEN`, `INSTAGRAM_ACCOUNT_ID`, `INSTAGRAM_APP_SECRET`, `INSTAGRAM_VERIFY_TOKEN` — з Meta-аплікації (Instagram API with Instagram Login, дозвіл `instagram_business_manage_messages`). Вебхук: `https://crm.linasmusicgroup.org/api/hooks/instagram`, поле `messages`.
   - `ANTHROPIC_API_KEY` — ключ Claude API для ШІ-помічника (модель `claude-opus-5-5`, увімкнений автоматичний запасний варіант моделі на випадок відмови).
   - `GOOGLE_SERVICE_ACCOUNT` — JSON-ключ сервісного акаунта Google з увімкненим Google Sheets API; таблицю поділитися з email цього акаунта як «Редактор». Посилання на таблицю — в CRM → Налаштування.
   - `TURNSTILE_SECRET` (за бажанням, антиспам на сайті).
   - У `[vars]` додати `BOOKING_URL = "https://crm.linasmusicgroup.org/book/"`.
8. `npm run deploy`, потім у Worker → Settings → Domains додати `crm.linasmusicgroup.org`.

Ніколи не додавайте `DEV_AUTH_EMAIL` у продакшн.
