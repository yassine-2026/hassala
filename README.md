# 🏺 حصّالة · Hassala

**تطبيق ادخار وتحديات مالية بواجهة من الطراز الأول — يعمل 100% بدون إنترنت، بياناتك على جهازك فقط.**

<p align="center">
  <img src="docs/screens/home.png" width="200" alt="الرئيسية">
  <img src="docs/screens/goals.png" width="200" alt="الأهداف">
  <img src="docs/screens/challenges.png" width="200" alt="التحديات">
  <img src="docs/screens/stats.png" width="200" alt="الإحصائيات">
</p>

<p align="center">
  <a href="../../releases/latest"><img alt="Release" src="https://img.shields.io/badge/APK-1.0.0-37e6a8?style=for-the-badge&logo=android&logoColor=white"></a>
  <img alt="minSdk" src="https://img.shields.io/badge/Android-6.0%2B-3ddc84?style=for-the-badge&logo=android&logoColor=white">
  <img alt="Offline" src="https://img.shields.io/badge/Offline-100%25-f5c86b?style=for-the-badge">
  <img alt="License" src="https://img.shields.io/badge/License-MIT-8b7cff?style=for-the-badge">
</p>

---

## ✨ ما هو؟

**حصّالة** تطبيق عربي/فرنسي/إنجليزي لتحديات الادخار: حصّالة متحركة، أهداف متعددة، تحديات 52 أسبوعًا، سلاسل إنجاز يومية، إحصاءات، وبطاقات مشاركة تُولّد صورًا جاهزة للمشاركة على واتساب — بلا إنترنت ولا حساب ولا سيرفر.

### المميزات الأساسية
| الميزة | الوصف |
|---|---|
| 🏺 حصّالة متحركة | سائل يتموّج ويصعد مع تقدّمك + عملات ذهبية تسقط عند كل إيداع |
| 🎯 أهداف ذكية | لكل حلم حصّالة مستقلة، مع حساب **المبلغ اليومي المطلوب** تلقائيًا حسب الموعد النهائي |
| 🏆 تحديات | 52 أسبوعًا (كل أسبوع يُسجّل إيداعًا حقيقيًا)، 30 يوم بلا صرف، 100 يوم |
| 🔥 سلاسل إنجاز | streak يومي + احتفالات confetti واهتزاز ونبرات صوتية مُولّدة رقميًا |
| 📊 إحصاءات | رسم بياني أسبوعي، توزيع الأهداف (donut)، متوسط أسبوعي، توقّع سنوي |
| 🖼️ بطاقة مشاركة | تُولّد صورة 1080×1350 جاهزة للمشاركة (نمو فيروسي مجاني) |
| 🔐 خصوصية كاملة | قفل PIN · تصدير/استيراد JSON · بدون أي اتصال بالشبكة (لا توجد صلاحية INTERNET أصلًا) |
| 🌍 3 لغات + 12 عملة | عربي (RTL) · English · Français — د.ج، ر.س، د.إ، ج.م، د.م، د.ت، د.ك، ر.ق، د.أ، د.ل، $، € |
| 🎨 مظاهر | Aurora (افتراضي) · Gold · Daylight |

---

## 📥 التحميل والتثبيت

1. اذهب إلى صفحة **[Releases](../../releases/latest)**.
2. حمّل `hassala-v1.0.0.apk`.
3. من الهاتف: **الإعدادات → الأمان → تثبيت من مصادر غير معروفة** (مرة واحدة فقط).
4. ثبّت وافتح — التطبيق جاهز فورًا بدون أي إعداد.

> الحزمة: `com.hassala.app` · الحجم ≈ 2.5 MB · يعمل من Android 6.0 (API 23) حتى Android 15.

---

## 🛠️ البناء من المصدر

```bash
git clone https://github.com/<your-user>/hassala.git
cd hassala
# ضع مسار Android SDK في local.properties
echo "sdk.dir=/path/to/Android/Sdk" > local.properties
./gradlew assembleRelease
# الناتج: app/build/outputs/apk/release/app-release.apk
```

**المتطلبات:** JDK 17 · Android SDK Platform 34 · Build-Tools 34.0.0.

### التوقيع
شهادة التوقيع في `app/keystore/hassala-release.jks` (كلمة السر: `hassala2026`, alias: `hassala`).
> ⚠️ **مهم:** غيّر الشهادة قبل النشر على Google Play، واحتفظ بها — مفتاح التحديث يعني كل التحديثات المستقبلية.

```bash
KS_PASS="كلمة_سر_جديدة" ./gradlew assembleRelease
```

---

## 🏗️ المعمارية

```
app/src/main/
├── java/com/hassala/app/MainActivity.java   # WebView + جسر JS↔Java (اهتزاز، مشاركة، حفظ)
├── assets/www/
│   ├── index.html      # الهيكل + أيقونات SVG مدمجة
│   ├── css/app.css     # نظام تصميم "Aurora Glass" (~550 سطر)
│   ├── js/i18n.js      # ar/en/fr + العملات
│   ├── js/app.js       # محرك التطبيق (~1160 سطر، Vanilla JS بلا أي مكتبات)
│   └── fonts/          # Cairo + Outfit (OFL) — مضمّنة، لا تحتاج إنترنت
└── res/                # أيقونات مُولّدة، السبلاش، المظهر
```

**لماذا WebView؟** حجم صغير (~2.5MB بدل 15-25MB مع Flutter)، سرعة تطوير، نفس الكود يعمل كموقع ويب، وتوافق كامل مع كل أجهزة أندرويد — مع وصول أصلي للاهتزاز والمشاركة.

**الأداء:** لا مكتبات خارجية (0 dependency في الواجهة)، تحريك بـ CSS transforms + requestAnimationFrame، و`backdrop-filter` مع بدائل.

---

## 💰 كيف تربح فعلًا من التطبيق

الترتيب الموصى به (من الأسرع للأبطأ):

1. **الإعلانات (AdMob)** — أضف `play-services-ads` في `app/build.gradle`، ثم أضف بانر أسفل شاشة الرئيسية لغير مشتركي Pro، وإعلان بيني (interstitial) بعد كل 5 إيداعات. متوسط eCPM في MENA: 0.4–2.5$ للألف ظهور. **لا تُظهر إعلانًا قبل أول إيداع** (تحافظ على تجربة أولى ممتازة).
2. **حصّالة برو** — الكود يحتوي مفتاح الترقية عبر رمز تنشيط (`js/app.js` → `CODES`) + شاشة بيع جاهزة. اربطها بـ **Google Play Billing** (`BillingClient`, منتج non-consumable بسعر 2.99–4.99$) وأزل الإعلانات + افتح الأهداف غير المحدودة والإحصاءات المتقدمة.
3. **النمو المجاني** — بطاقة المشاركة (1080×1350) هي محرك النمو: كل مشاركة = إعلان مجاني على واتساب/إنستغرام.

**نصائح ASO عربية:** العنوان: «حصّالة — تحدي الادخار وتوفير المال»، كلمات: ادخار، توفير، مصاريف، تحديات مالية، حصالة، ميزانية، عادات. انشر أولًا في الجزائر/المغرب/تونس/مصر (منافسة أقل ونسبة تحويل جيدة).

---

## 🤝 المساهمة

الطلبات والملاحظات مرحّب بها. افتح Issue أو Pull Request. الكود بـ MIT — استخدمه وطوّره تجاريًا بحرية.

## 📄 الترخيص

MIT © 2026 — راجع [LICENSE](LICENSE).

---

<details>
<summary><b>English summary</b></summary>

**Hassala** is an offline-first savings-challenge app built with a native Android shell + a zero-dependency web UI: animated jar, goal tracking with daily-target math, 52-week / 30-day / 100-day challenges, streaks, stats, shareable achievement cards, PIN lock, JSON backup, 3 languages and 12 currencies. ~2.5 MB APK, minSdk 23, no INTERNET permission at all.
</details>
