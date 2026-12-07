# Перевірки безпеки

Запуск (потрібні Node.js і Playwright з Chromium):

    node tests/site-xss.test.js .      # сайт: шкідливий текст у content.js не виконується → "pwn":0
    node tests/admin-smoke.test.js .   # адмінка: вхід, усі вкладки, CSP, ключ лише у вкладці, захист від iframe

GitHub API в адмін-тесті підмінено — справжній репозиторій не змінюється.
