# أدوات تطوير
- `gen-icons.py` — يولّد أيقونات التطبيق (mipmap + adaptive foreground) باستخدام PIL.
- `qa-screens.js` — يفتح الواجهة في Chromium (Playwright)، يحقن بيانات تجريبية، ويأخذ لقطات لكل شاشة + يرصد أخطاء الكونسول. الاستخدام:
  ```bash
  cd app/src/main/assets/www && python3 -m http.server 8080 &
  npm i playwright && npx playwright install chromium
  node tools/qa-screens.js
  ```
