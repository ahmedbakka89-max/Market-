# المتجر – بناء APK عبر GitHub (Capacitor)

هذا المشروع يبني ملف APK تلقائياً على GitHub، ويفتح واتساب والروابط الخارجية بشكل صحيح.

## الخطوات

1. في GitHub أنشئ مستودعاً جديداً **Private** باسم `khodra-market`.
2. فك ضغط الملف، وارفع **محتوياته** (وليس المجلد نفسه) إلى المستودع: Add file ← Upload files ← Commit.
   يجب أن يظهر `package.json` في الصفحة الرئيسية للمستودع مباشرة.
3. تأكد من وجود الملف `.github/workflows/build-apk.yml` في المستودع.
   إذا لم يُرفع (لأن المجلد مخفي): Add file ← Create new file ← اكتب الاسم `.github/workflows/build-apk.yml` والصق محتوى الملف `build-apk.yml` المرفق ← Commit.
4. افتح تبويب **Actions** ← **Build APK** ← **Run workflow**. (يبدأ تلقائياً أيضاً عند كل رفع.)
5. انتظر 8 إلى 15 دقيقة حتى تظهر علامة ✅.
6. افتح عملية البناء الناجحة ← في الأسفل **Artifacts** ← `khodra-market-apk` ← نزّله ← فك الضغط ← ثبّت `app-debug.apk`.

## تعديل رابط الجدول أو بيانات المطور
عدّل الملف `config.js` من GitHub (أيقونة القلم) ثم Commit، فيُعاد بناء الـ APK تلقائياً.

## إذا فشل البناء
افتح الخطوة الحمراء في Actions، وانسخ آخر 30 سطراً من سجلها وأرسلها.

## ملاحظات
- الـ APK الناتج بتوقيع تجريبي (debug)، يصلح للتثبيت المباشر والبيع المباشر. النشر على Google Play يحتاج توقيع release.
- اسم التطبيق ومعرّفه في `capacitor.config.json` (appName و appId).
