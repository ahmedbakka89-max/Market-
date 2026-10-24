// ============================================================
//  روابط جدول Google Sheets — غيّرها هنا فقط
// ============================================================
export const PRODUCTS_CSV_URL =
  'https://docs.google.com/spreadsheets/d/1s8N1y24XeWXnXhEewnMhpP5Gq5pa5rc5J3e1fNh7WGI/gviz/tq?tqx=out:csv&sheet=%D8%A7%D9%84%D9%85%D9%86%D8%AA%D8%AC%D8%A7%D8%AA'

export const SETTINGS_CSV_URL =
  'https://docs.google.com/spreadsheets/d/1s8N1y24XeWXnXhEewnMhpP5Gq5pa5rc5J3e1fNh7WGI/gviz/tq?tqx=out:csv&sheet=%D8%A7%D9%84%D8%A5%D8%B9%D8%AF%D8%A7%D8%AF%D8%A7%D8%AA'

// معلومات المطور (تبويب "المطور")
export const DEVELOPER = {
  name: 'أبو المجد',
  whatsapp: 'https://wa.me/963962653413',
  email: 'ahmed.bakka89@gmail.com',
}

// مفتاح حفظ آخر بيانات ناجحة على الجهاز (للعرض عند انقطاع الإنترنت)
export const CACHE_KEY = 'khodra_sheet_cache_v1'

// تُستخدم فقط إذا لم يوجد المفتاح categories في ورقة الإعدادات
export const DEFAULT_CATEGORIES = [
  'المواد الغذائية', 'الألبان', 'الخضار والفواكه', 'اللحوم والدجاج', 'المشروبات',
  'الحلويات والسناكس', 'المخبوزات', 'المنظفات', 'العناية الشخصية', 'المجمدات',
  'التوابل', 'مستلزمات الأطفال',
]
