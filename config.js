// ============================================================
//  إعدادات المتجر — غيّرها هنا فقط عند بناء نسخة لمتجر جديد
// ============================================================

// هوية المتجر تأتي من brand.json (أو stores/<متجر>/brand.json) وقت البناء. لا تعدّلها هنا.
// القيم الافتراضية أدناه تُستخدم فقط عند التشغيل خارج عملية البناء.
const B = typeof __BRAND__ !== 'undefined' ? __BRAND__ : {}
export const BRAND_CFG = {
  appName: 'أيلول للتسوق',
  appId: 'com.khodra.market',
  sheetId: '110Ke8DvIviW_kxmtve-PrICAcRiRC2XYKzPDKhDO5xc',
  scriptUrl: '',
  brandName: 'أيلول',
  brandTag: 'للتسوق',
  rain: true,
  primaryColor: '',
  ...B,
}

// معرّف جدول Google Sheets الذي يقرأ منه العملاء
export const SHEET_ID = BRAND_CFG.sheetId

// رابط السكربت (اختياري: يُنشر تلقائياً من لوحة التحكم)
export const DEFAULT_SCRIPT_URL = BRAND_CFG.scriptUrl

// معلومات المطور (قسم "عن التطبيق والمطور")
export const DEVELOPER = {
  name: 'أحمد محمد فريد بكا',
  whatsapp: 'https://wa.me/963962653413',
  email: 'ahmed.bakka89@gmail.com',
}

// مفتاح حفظ آخر بيانات ناجحة على الجهاز (يُضاف له معرّف الجدول حتى لا تختلط بيانات المتاجر)
export const CACHE_KEY = 'khodra_sheet_cache_v2'

// تُستخدم فقط إذا لم يوجد المفتاح categories في ورقة الإعدادات
export const DEFAULT_CATEGORIES = [
  'المواد الغذائية', 'الألبان', 'الخضار والفواكه', 'اللحوم والدجاج', 'المشروبات',
  'الحلويات والسناكس', 'المخبوزات', 'المنظفات', 'العناية الشخصية', 'المجمدات',
  'التوابل', 'مستلزمات الأطفال',
]
