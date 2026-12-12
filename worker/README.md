# Захищений сервер адмінки (Cloudflare Worker)

Після ввімкнення вхід в адмінку стає двофакторним:

1. **Код на пошту** — Cloudflare Access надсилає одноразовий код на дозволену пошту. Без нього не відкриються ні `/admin/`, ні `/api/`.
2. **Пароль** — перевіряє цей сервер. Хеш пароля зберігається як секрет Cloudflare, а не в публічному репозиторії.

Ключ GitHub (а згодом ключі CRM, календаря, бронювань, соцмереж) зберігається **лише тут**, як секрет Worker. У браузер він не потрапляє ніколи. Адмінка сама визначає, що сервер увімкнено (`/api/me`), і переходить у захищений режим.

Що ще робить сервер: блокує вхід на 15 хв після 5 неправильних паролів, сесія живе 8 год у cookie `HttpOnly; Secure; SameSite=Strict`, приймає зміни тільки зі сторінки адмінки (захист від CSRF), пропускає до GitHub лише ті запити, які потрібні адмінці, і записує журнал входів та публікацій (Cloudflare → Workers → Logs).

## Увімкнення (один раз, ~1 година)

1. **Домен у Cloudflare.** Cloudflare → Add a site → `linasmusicgroup.org` (план Free). Перевірити, що DNS-записи перенеслися (4 A-записи 185.199.108–111.153 і `www` → `lana234555.github.io`, «помаранчева хмарка» увімкнена). В Openprovider замінити nameservers на ті два, що покаже Cloudflare. SSL/TLS → режим **Full**.
2. **Способи входу** (Zero Trust → Integrations → Identity providers):
   - **One-time PIN** (код на пошту) — для тих, у кого немає Google.
   - **Google** — вхід однією кнопкою, без окремого пароля. Один раз:
     1. [console.cloud.google.com](https://console.cloud.google.com) → новий проєкт → APIs & Services → Credentials → **Configure Consent Screen** → Get started → назва «Lina's Studio», Audience **External**.
     2. **Create OAuth client** → Web application. Authorized JavaScript origins: `https://<команда>.cloudflareaccess.com`. Authorized redirect URIs: `https://<команда>.cloudflareaccess.com/cdn-cgi/access/callback`.
     3. Скопіювати Client ID і Client secret → у Cloudflare: Add new identity provider → **Google** → вставити → Save → **Test**.
   Робочі пошти на Google Workspace теж входять через «Google».
3. **Zero Trust → Access → Applications → Add → Self-hosted:** домен `linasmusicgroup.org`, шляхи `admin/*` і `api/*`, тривалість сесії 24 год. Policy: **Allow**, Include → **Everyone**; у вкладці Login methods увімкнути **Google** і **One-time PIN**. Так код на пошту може отримати будь-хто, хто хоче подати заявку, але в адмінку пускає тільки сервер: схвалення адміністратора (див. «Реєстрація» нижче). Якщо реєстрація не потрібна, замість Everyone вкажіть **Emails** → пошти команди. Скопіювати **Application Audience (AUD) Tag** і назву команди (`<назва>.cloudflareaccess.com`).
4. **KV:** Workers → KV → Create namespace `LOGIN_LIMIT`, вставити його id у `wrangler.jsonc`; там же замінити `CHANGE-ME.cloudflareaccess.com`.
5. **Новий ключ GitHub:** fine-grained, лише репозиторій `linas-studio`, лише **Contents: Read and write**, термін 90 днів.
6. **Секрети** (у папці `worker/`):
   ```
   npm i -D wrangler
   npx wrangler login
   node tools/make-user.mjs пошта@адміна   # пароль вводиться з клавіатури; результат — один рядок JSON
   npx wrangler secret put ADMIN_USERS     # вставити [ ...рядки JSON через кому... ]
   npx wrangler secret put ACCESS_AUD
   npx wrangler secret put SESSION_SECRET  # 48+ випадкових символів, напр. openssl rand -base64 48
   npx wrangler secret put GITHUB_TOKEN
   npx wrangler deploy
   ```
7. **Перевірка:** відкрити `https://linasmusicgroup.org/admin/` → код на пошту → пароль → адмінка працює.
8. **Прибрати старий вхід:** видалити старі ключі GitHub (Settings → Developer settings → Personal access tokens) і видалити `admin/users.json` з репозиторію. Без старих ключів записи в users.json (і в історії git) більше нічого не відкривають.

## Реєстрація і команда

1. Нова людина відкриває `https://linasmusicgroup.org/admin/` і натискає **Google** (або вводить пошту й код з листа). Це доводить, що пошта її.
2. Адмінка бачить, що людини ще немає в команді, і показує заявку: ім'я. Хто увійшов кодом з пошти, ще придумує пароль (мінімум 12 символів), щоб вхід був двофакторним. Через Google пароль не потрібен: акаунт захищає Google.
3. Адміністратор бачить заявку у вкладці **«Команда»** (жовта цифра біля вкладки) і натискає **«Схвалити»** (роль «Редактор» або «Адміністратор») чи **«Відхилити»**.
4. Після схвалення: через Google — одразу в адмінці; через код — код + свій пароль.

- **Редактор** змінює й публікує сайт. **Адміністратор** — те саме плюс вкладка «Команда».
- Спосіб входу сервер дізнається в самого Cloudflare (`/cdn-cgi/access/get-identity`), підробити його з браузера не можна.
- «Прибрати» забирає доступ одразу, навіть посеред сесії. Після цього людина може подати нову заявку. Відхилені не можуть подати заявку знову, поки адміністратор не натисне «Дозволити нову заявку».
- Одночасно може чекати не більше 20 заявок (захист від засмічення).
- Заявки й хеші паролів зберігаються в KV `LOGIN_LIMIT` (ключ `users:v1`), не в репозиторії. Паролі ніде не зберігаються відкрито.
- **Головний адміністратор** (👑) — один. Його не можна прибрати чи понизити. Він може **передати роль головного** будь-кому з команди (вкладка «Команда» → своя картка → «Передати роль головного»), після цього стає звичайним адміністратором і може натиснути «Вийти з команди». Так у команді завжди лишається хоча б один адміністратор.
- Будь-хто, крім головного, може сам «Вийти з команди».
- Як задати першого головного: `ADMIN_USERS` = `[]`, а в KV `LOGIN_LIMIT` ключ `users:v1` = `[{"email":"…","name":"…","role":"admin","status":"active","main":true,"via":"google"}]` (без пароля — вхід лише через Google; для входу кодом додати salt/hash/iter з `tools/make-user.mjs`). Якщо в `ADMIN_USERS` хтось є, головним вважається він, і змінити його можна лише в налаштуваннях сервера (аварійний доступ).
- Безкоштовний план Cloudflare Zero Trust — до 50 людей, які входили через Access. Зайвих можна прибрати в Zero Trust → Users.

## Головний адміністратор / зміна його пароля

`node tools/make-user.mjs пошта` → оновити `ADMIN_USERS`. Якщо Access policy не «Everyone», додати пошту й туди.

## Тести

```
cd worker && npm test                          # сервер: підробні токени, CSRF, блокування, обмеження GitHub
node tests/admin-protected.test.mjs .          # адмінка + сервер разом у браузері
```
