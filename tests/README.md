# Перевірки безпеки

Потрібні Node.js 20+ і Playwright з Chromium.

    node tests/site-xss.test.js .             # сайт: шкідливий текст у content.js не виконується → "pwn":0
    node tests/admin-smoke.test.js .          # адмінка (старий вхід): вхід, усі вкладки, CSP, ключ лише у вкладці, захист від iframe
    node tests/admin-protected.test.mjs .     # адмінка + захищений сервер: код на пошту (імітація) + пароль, ключ GitHub лише на сервері, реєстрація → схвалення у «Команді»
    cd worker && npm test                     # сервер адмінки окремо (15 перевірок, з них 5 про реєстрацію і вхід через Google)

GitHub API у тестах підмінено — справжній репозиторій не змінюється.
