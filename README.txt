ainxsi man - files aur update ka tareeka
=========================================
SITE KI FILES (ye sab GitHub ke upar wale folder mein, ek saath):
  index.html   style.css   app.js   lib.js   config.js   watch.js
  privacy.html 404.html    robots.txt favicon.svg

KIS FILE MEIN KYA BADALNA HAI
  watch.js    -> Watch ke videos (ek video = ek line)
  config.js   -> GoatCounter ka naam
  privacy.html-> YOUR-EMAIL@example.com ki jagah apna email

UPDATE KARNE KA SAFE TAREEKA
  1. Badli hui file GitHub par daalo (Commit changes).
  2. index.html kholo aur jo file badli uske aage ?v=1 ko ?v=2 karo (agli baar ?v=3).
     Isse purani file browser mein atki nahi rehti aur naya + purana code mix nahi hota.
  3. Commit ke baad GitHub ke Actions tab mein hara tick dekho (tests pass).
     Laal X aaye to naya badlav rok do aur purani file wapas daalo.
  4. 1-2 minute baad site refresh karo.

TESTS (optional, Node 18+ chahiye, koi package install nahi karna)
  node tests/check.js          files, ids, syntax, safety
  node --test tests/lib.test.js  chhote functions
  node tests/smoke.js          poori site nakli browser mein
  node tests/loadtest.js https://SITE-LINK/ 12000 200   load test (sirf apni site par)
tests/ aur .github/ folder sirf developer ke liye hain; site ke liye zaroori nahi.
