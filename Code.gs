/**
 * أيلول للتسوق — الواجهة الخلفية (Google Apps Script) — الإصدار 1.0
 *
 * التركيب (مرة واحدة لكل متجر، بحساب Google الخاص بصاحب المتجر):
 *  1) أنشئ Google Sheets جديداً (أو افتح جدول المتجر الحالي).
 *  2) الإضافات ← Apps Script ← الصق هذا الملف كاملاً ← احفظ.
 *  3) أعد تحميل الجدول ← قائمة "أيلول" ← "تعيين كلمة المرور".
 *  4) نشر ← عملية نشر جديدة ← النوع: تطبيق ويب
 *       التنفيذ كـ: أنا   |   من لديه حق الوصول: أي شخص   ← نشر ← انسخ الرابط.
 *  5) في التطبيق: المطور ← لوحة التحكم ← الصق الرابط ← ادخل ← "إعداد المتجر تلقائياً".
 *
 * الأمان: كلمة المرور لا تُخزَّن إلا كبصمة (SHA-256 مع ملح) في خصائص السكربت،
 * ولا توجد أي كلمة مرور أو مفتاح داخل التطبيق. كل عملية كتابة تتطلب جلسة صالحة.
 */

var APP_VERSION = '1.1.0';

var SHEET_PRODUCTS = 'المنتجات';
var SHEET_SETTINGS = 'الإعدادات';
var PRODUCT_HEADERS = ['الرقم', 'الاسم', 'القسم', 'السعر', 'الوحدة', 'الوصف', 'رابط الصورة', 'متوفر'];
var SETTINGS_HEADERS = ['الإعداد', 'القيمة', 'الشرح'];
var DEFAULT_FOLDER_NAME = 'صور المتجر';

var TOKEN_TTL_MS = 30 * 24 * 3600 * 1000;
var MAX_TOKENS = 10;
var MAX_IMAGE_BYTES = 1500000;
var MAX_FAILS = 5;
var LOCK_SECONDS = 900;
var MIN_PASSWORD_LEN = 6;

var DEFAULT_CATEGORIES = [
  'المواد الغذائية', 'الألبان', 'الخضار والفواكه', 'اللحوم والدجاج', 'المشروبات',
  'الحلويات والسناكس', 'المخبوزات', 'المنظفات', 'العناية الشخصية', 'المجمدات',
  'التوابل', 'مستلزمات الأطفال'
];

// [المفتاح، القيمة الافتراضية، الشرح] — المفاتيح المسموح كتابتها من لوحة التحكم
var SETTING_DEFS = [
  ['store_name', '', 'اسم المتجر (فارغ = أيلول للتسوق)'],
  ['store_desc', '', 'وصف قصير للمتجر'],
  ['store_phone', '', 'هاتف المتجر'],
  ['shop_whatsapp', '', 'واتساب المتجر لاستلام الطلبات (بالصيغة الدولية)'],
  ['store_address', '', 'عنوان المتجر'],
  ['store_logo', '', 'رابط شعار المتجر'],
  ['primary_color', '', 'اللون الرئيسي مثل #2E6E48 (فارغ = الأخضر الافتراضي)'],
  ['currency', 'ل.س', 'العملة التي تظهر بجانب الأسعار'],
  ['delivery_fee', '0', 'أجرة التوصيل (0 = مجاني)'],
  ['min_order', '0', 'الحد الأدنى للطلب (0 = بدون حد أدنى)'],
  ['shamcash_qr', '', 'رابط حساب شام كاش'],
  ['shamcash_holder', '', 'اسم صاحب حساب شام كاش'],
  ['pay_shamcash', '1', 'تفعيل الدفع عبر شام كاش (1 = مفعّل، 0 = معطّل)'],
  ['pay_cod', '1', 'تفعيل الدفع عند الاستلام (1 = مفعّل، 0 = معطّل)'],
  ['categories', DEFAULT_CATEGORIES.join('، '), 'التصنيفات مفصولة بفاصلة'],
  ['store_id', '', 'معرّف المتجر (يُنشأ تلقائياً)']
];
// مفاتيح لا يكتبها التطبيق مباشرة
var READONLY_SETTINGS = { store_id: 1 };
var SETTING_MAX_LEN = { store_desc: 500, store_address: 200, categories: 2000, store_logo: 2000, shamcash_qr: 300, currency: 12, shop_whatsapp: 120, store_phone: 40 };

/* ============================ القائمة داخل الجدول ============================ */

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('أيلول')
      .addItem('تعيين كلمة المرور', 'menuSetPassword')
      .addItem('تهيئة المتجر', 'menuSetup')
      .addToUi();
  } catch (e) { /* خارج الجدول */ }
}

function menuSetPassword() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('كلمة مرور لوحة التحكم', 'اكتب كلمة المرور (' + MIN_PASSWORD_LEN + ' أحرف على الأقل):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var pw = String(r.getResponseText() || '');
  if (pw.length < MIN_PASSWORD_LEN) { ui.alert('كلمة المرور قصيرة. اكتب ' + MIN_PASSWORD_LEN + ' أحرف على الأقل.'); return; }
  setPassword_(pw);
  ui.alert('تم حفظ كلمة المرور. الخطوة التالية: نشر ← عملية نشر جديدة ← تطبيق ويب.');
}

function menuSetup() {
  var res = setup_();
  var lines = res.checks.map(function (c) { return (c.ok ? '✓ ' : '✗ ') + c.label + (c.detail ? ' — ' + c.detail : ''); });
  SpreadsheetApp.getUi().alert('تهيئة المتجر\n\n' + lines.join('\n'));
}

/* ============================ نقاط الدخول ============================ */

// فحص عام بدون أسرار: هل السكربت منشور وهل عُيّنت كلمة المرور
function doGet() {
  return json_({ ok: true, app: 'aylul', version: APP_VERSION, configured: hasPassword_() });
}

function doPost(e) {
  var out;
  try {
    var raw = (e && e.postData && e.postData.contents) || '';
    if (raw.length > 4000000) fail_('TOO_BIG', 'الطلب كبير جداً');
    var req = JSON.parse(raw || '{}');
    out = route_(req);
  } catch (err) {
    out = { ok: false, code: (err && err.code) || 'ERROR', error: String((err && err.message) || err) };
  }
  return json_(out);
}

function route_(req) {
  var action = String(req.action || '');
  if (action === 'ping') return { ok: true, app: 'aylul', version: APP_VERSION, configured: hasPassword_() };
  if (action === 'login') return login_(req.password);

  requireAuth_(req.token);

  switch (action) {
    case 'check': return { ok: true };
    case 'logout': return logout_(req.token);
    case 'bootstrap': return bootstrap_();
    case 'diagnose': return diagnose_();
    case 'setup': return withLock_(function () { return setup_(); });
    case 'product.save': return withLock_(function () { return productSave_(req.product || {}); });
    case 'product.delete': return withLock_(function () { return productDelete_(req.id); });
    case 'categories.save': return withLock_(function () { return categoriesSave_(req.list, req.renames); });
    case 'settings.save': return withLock_(function () { return settingsSave_(req.values || {}); });
    case 'image.upload': return withLock_(function () { return imageUpload_(req); });
    case 'password.change': return passwordChange_(req.oldPassword, req.newPassword, req.token);
    default: fail_('UNKNOWN_ACTION', 'عملية غير معروفة');
  }
}

/* ============================ الجلسات وكلمة المرور ============================ */

function props_() { return PropertiesService.getScriptProperties(); }

function sha_(text) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ((b & 0xff) + 0x100).toString(16).slice(1); }).join('');
}

function hasPassword_() { return !!props_().getProperty('PW_HASH'); }

function setPassword_(pw) {
  var salt = Utilities.getUuid();
  props_().setProperty('PW_SALT', salt);
  props_().setProperty('PW_HASH', sha_(salt + ':' + pw));
  props_().deleteProperty('TOKENS'); // إنهاء كل الجلسات القديمة
}

function verifyPassword_(pw) {
  var salt = props_().getProperty('PW_SALT');
  var hash = props_().getProperty('PW_HASH');
  if (!salt || !hash) return false;
  return sha_(salt + ':' + String(pw || '')) === hash;
}

function readTokens_() {
  try { return JSON.parse(props_().getProperty('TOKENS') || '[]'); } catch (e) { return []; }
}
function writeTokens_(list) { props_().setProperty('TOKENS', JSON.stringify(list)); }

function login_(password) {
  if (!hasPassword_()) fail_('NO_PASSWORD', 'لم تُعيَّن كلمة المرور بعد. افتح الجدول ← قائمة "أيلول" ← تعيين كلمة المرور.');
  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get('fails') || 0);
  if (fails >= MAX_FAILS) fail_('LOCKED', 'محاولات كثيرة خاطئة. حاول بعد 15 دقيقة.');
  if (!verifyPassword_(password)) {
    cache.put('fails', String(fails + 1), LOCK_SECONDS);
    Utilities.sleep(700);
    fail_('BAD_PASSWORD', 'كلمة المرور غير صحيحة.');
  }
  cache.remove('fails');
  var token = Utilities.getUuid() + Utilities.getUuid();
  var now = Date.now();
  var list = readTokens_().filter(function (t) { return t.exp > now; });
  list.push({ h: sha_('t:' + token), exp: now + TOKEN_TTL_MS });
  if (list.length > MAX_TOKENS) list = list.slice(list.length - MAX_TOKENS);
  writeTokens_(list);
  return { ok: true, token: token, version: APP_VERSION, storeId: props_().getProperty('STORE_ID') || '' };
}

function requireAuth_(token) {
  if (!token) fail_('AUTH', 'سجّل الدخول من جديد.');
  var h = sha_('t:' + token);
  var now = Date.now();
  var ok = readTokens_().some(function (t) { return t.h === h && t.exp > now; });
  if (!ok) fail_('AUTH', 'انتهت الجلسة. سجّل الدخول من جديد.');
}

function logout_(token) {
  var h = sha_('t:' + token);
  writeTokens_(readTokens_().filter(function (t) { return t.h !== h; }));
  return { ok: true };
}

function passwordChange_(oldPw, newPw, token) {
  if (!verifyPassword_(oldPw)) fail_('BAD_PASSWORD', 'كلمة المرور الحالية غير صحيحة.');
  newPw = String(newPw || '');
  if (newPw.length < MIN_PASSWORD_LEN) fail_('WEAK_PASSWORD', 'كلمة المرور الجديدة قصيرة (' + MIN_PASSWORD_LEN + ' أحرف على الأقل).');
  setPassword_(newPw); // يلغي كل الجلسات
  var t = Utilities.getUuid() + Utilities.getUuid();
  writeTokens_([{ h: sha_('t:' + t), exp: Date.now() + TOKEN_TTL_MS }]);
  return { ok: true, token: t };
}

/* ============================ أدوات عامة ============================ */

function fail_(code, message) {
  var e = new Error(message);
  e.code = code;
  throw e;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function ss_() { return SpreadsheetApp.getActive(); }

function sheet_(name, create) {
  var sh = ss_().getSheetByName(name);
  if (!sh && create) sh = ss_().insertSheet(name);
  if (!sh) fail_('NO_SHEET', 'الورقة "' + name + '" غير موجودة. اضغط "إعداد المتجر تلقائياً".');
  return sh;
}

function str_(v, max, label, required) {
  var s = String(v === null || v === undefined ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  if (required && !s) fail_('INVALID', label + ' مطلوب.');
  if (s.length > max) fail_('INVALID', label + ' طويل جداً (الحد ' + max + ' حرفاً).');
  return s;
}

function num_(v, label) {
  var n = Number(String(v === null || v === undefined ? '' : v).replace(/,/g, ''));
  if (!isFinite(n) || n < 0 || n > 1e12) fail_('INVALID', label + ' غير صحيح.');
  return n;
}

function url_(v) {
  var s = String(v || '').trim();
  if (!s) return '';
  if (s.length > 2000 || !/^https:\/\//i.test(s)) fail_('INVALID', 'رابط الصورة يجب أن يبدأ بـ https://');
  return s;
}

function colorOk_(v) { return v === '' || /^#[0-9a-fA-F]{6}$/.test(v); }

function normCat_(s) {
  return String(s || '').replace(/\s+/g, ' ').trim().replace(/[أإآ]/g, 'ا');
}

/* ============================ المنتجات ============================ */

function ensureHeaders_(sh, headers) {
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var first = sh.getLastRow() >= 1 ? sh.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  var empty = first.every(function (v) { return String(v).trim() === ''; });
  if (empty) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    try { sh.setFrozenRows(1); } catch (e) {}
  }
}

function productsSheet_() {
  var sh = sheet_(SHEET_PRODUCTS);
  return sh;
}

function readProducts_() {
  var sh = productsSheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  var vals = sh.getRange(2, 1, last - 1, PRODUCT_HEADERS.length).getValues();
  var out = [];
  vals.forEach(function (r, i) {
    var name = String(r[1] || '').trim();
    if (!name) return;
    out.push({
      row: i + 2,
      id: String(r[0] === '' ? ('r' + (i + 2)) : r[0]),
      name: name,
      category: String(r[2] || '').trim(),
      price: Number(r[3]) || 0,
      unit: String(r[4] || '').trim(),
      description: String(r[5] || '').trim(),
      image: String(r[6] || '').trim(),
      available: String(r[7] || '').trim() === 'نعم'
    });
  });
  return out;
}

function findProductRow_(sh, id) {
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) return i + 2;
  }
  return 0;
}

function nextId_(sh) {
  var last = sh.getLastRow();
  var max = 0;
  if (last >= 2) {
    sh.getRange(2, 1, last - 1, 1).getValues().forEach(function (r) {
      var n = Number(r[0]);
      if (isFinite(n) && n > max) max = n;
    });
  }
  return max + 1;
}

function writeRow_(sh, row, vals) {
  var rng = sh.getRange(row, 1, 1, PRODUCT_HEADERS.length);
  // أعمدة النص تُحفظ كنص حرفي (تمنع تحويل "=..." إلى معادلة)
  try { rng.setNumberFormats([['General', '@', '@', 'General', '@', '@', '@', '@']]); } catch (e) {}
  rng.setValues([vals]);
}

function productSave_(p) {
  var name = str_(p.name, 120, 'اسم المنتج', true);
  var category = str_(p.category, 60, 'القسم', false);
  var unit = str_(p.unit, 20, 'الوحدة', false);
  var desc = str_(p.description, 500, 'الوصف', false);
  var image = url_(p.image);
  var price = num_(p.price, 'السعر');
  var available = p.available === false ? 'لا' : 'نعم';
  if (/[,،]/.test(category)) fail_('INVALID', 'اسم القسم لا يحتوي فاصلة.');

  var sh = sheet_(SHEET_PRODUCTS);
  ensureHeaders_(sh, PRODUCT_HEADERS);
  var id = p.id;
  var row;
  if (id !== undefined && id !== null && String(id) !== '') {
    row = findProductRow_(sh, id);
    if (!row) fail_('NOT_FOUND', 'المنتج غير موجود (ربما حُذف).');
  } else {
    id = nextId_(sh);
    row = Math.max(sh.getLastRow(), 1) + 1;
  }
  writeRow_(sh, row, [id, name, category, price, unit, desc, image, available]);
  return {
    ok: true,
    product: { row: row, id: String(id), name: name, category: category, price: price, unit: unit, description: desc, image: image, available: available === 'نعم' }
  };
}

function productDelete_(id) {
  var sh = sheet_(SHEET_PRODUCTS);
  var row = findProductRow_(sh, id);
  if (!row) fail_('NOT_FOUND', 'المنتج غير موجود (ربما حُذف).');
  sh.deleteRow(row);
  return { ok: true, id: String(id) };
}

/* ============================ الإعدادات والتصنيفات ============================ */

function settingsRows_() {
  var sh = sheet_(SHEET_SETTINGS);
  var last = sh.getLastRow();
  var map = {};
  if (last < 1) return map;
  var vals = sh.getRange(1, 1, last, 3).getValues();
  vals.forEach(function (r, i) {
    var k = String(r[0] || '').trim().toLowerCase().replace(/\s+/g, '_');
    if (!k || k === 'الإعداد' || k === 'الاعداد') return;
    map[k] = { row: i + 1, value: String(r[1] === null || r[1] === undefined ? '' : r[1]) };
  });
  return map;
}

function settingsObject_() {
  var m = settingsRows_();
  var out = {};
  Object.keys(m).forEach(function (k) { out[k] = m[k].value; });
  return out;
}

function setSetting_(key, value, desc) {
  var sh = sheet_(SHEET_SETTINGS);
  var map = settingsRows_();
  var cell;
  if (map[key]) {
    cell = sh.getRange(map[key].row, 2, 1, 1);
  } else {
    var row = Math.max(sh.getLastRow(), 1) + 1;
    sh.getRange(row, 1, 1, 1).setValues([[key]]);
    if (desc) sh.getRange(row, 3, 1, 1).setValues([[desc]]);
    cell = sh.getRange(row, 2, 1, 1);
  }
  try { cell.setNumberFormat('@'); } catch (e) {}
  cell.setValues([[String(value)]]);
}

function descFor_(key) {
  for (var i = 0; i < SETTING_DEFS.length; i++) if (SETTING_DEFS[i][0] === key) return SETTING_DEFS[i][2];
  return '';
}

function settingsSave_(values) {
  var allowed = {};
  SETTING_DEFS.forEach(function (d) { if (!READONLY_SETTINGS[d[0]]) allowed[d[0]] = true; });
  var clean = {};
  Object.keys(values).forEach(function (k) {
    if (!allowed[k]) fail_('INVALID', 'إعداد غير مسموح: ' + k);
    var max = SETTING_MAX_LEN[k] || 200;
    var v = str_(values[k], max, k, false);
    if (k === 'primary_color' && !colorOk_(v)) fail_('INVALID', 'اللون يجب أن يكون بصيغة #RRGGBB.');
    if (k === 'store_logo') v = url_(v);
    if ((k === 'pay_shamcash' || k === 'pay_cod') && v !== '0' && v !== '1') fail_('INVALID', 'قيمة غير صحيحة لـ ' + k);
    if (k === 'shop_whatsapp' && v !== '') {
      var wd = v.replace(/\D/g, '');
      if (wd.length < 8 || wd.length > 15) fail_('INVALID', 'رقم الواتساب غير صحيح (من 8 إلى 15 رقماً بالصيغة الدولية).');
    }
    if (k === 'store_phone' && v !== '') {
      var pd = v.replace(/\D/g, '');
      if (pd.length < 6 || pd.length > 15) fail_('INVALID', 'رقم الهاتف غير صحيح.');
    }
    if (k === 'shamcash_qr' && v !== '' && /^[a-z][a-z0-9+.\-]*:/i.test(v) && !/^https:\/\//i.test(v)) fail_('INVALID', 'اكتب رابطاً يبدأ بـ https:// أو رقم الحساب فقط.');
    if ((k === 'delivery_fee' || k === 'min_order') && v !== '') v = String(num_(v, k));
    clean[k] = v;
  });
  Object.keys(clean).forEach(function (k) { setSetting_(k, clean[k], descFor_(k)); });
  return { ok: true, settings: settingsObject_() };
}

function categoriesFromSettings_() {
  var v = String((settingsObject_().categories) || '');
  var list = v.split(/[,،]/).map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  return list.length ? list : DEFAULT_CATEGORIES.slice();
}

function categoriesSave_(list, renames) {
  if (!Array.isArray(list)) fail_('INVALID', 'قائمة التصنيفات غير صحيحة.');
  var seen = {};
  var clean = [];
  list.forEach(function (n) {
    var name = str_(n, 40, 'اسم التصنيف', true);
    if (/[,،]/.test(name)) fail_('INVALID', 'اسم التصنيف لا يحتوي فاصلة: ' + name);
    var k = normCat_(name);
    if (seen[k]) fail_('INVALID', 'تصنيف مكرر: ' + name);
    seen[k] = true;
    clean.push(name);
  });
  if (clean.length > 60) fail_('INVALID', 'الحد الأقصى 60 تصنيفاً.');

  // التصنيفات المحذوفة = كانت في القائمة السابقة ولم تعد موجودة (بعد احتساب إعادة التسمية)
  var ren = {};
  Object.keys(renames || {}).forEach(function (oldName) {
    var nn = String(renames[oldName] || '').trim();
    if (nn && normCat_(oldName) !== normCat_(nn)) ren[normCat_(oldName)] = nn;
  });
  var removed = {};
  categoriesFromSettings_().forEach(function (c) {
    var k = normCat_(c);
    var target = ren[k] || c;
    if (!seen[normCat_(target)]) removed[normCat_(c)] = c;
  });

  var sh = sheet_(SHEET_PRODUCTS);
  var products = readProducts_();
  var blocked = {};
  products.forEach(function (p) {
    var key = normCat_(p.category);
    if (ren[key]) {
      sh.getRange(p.row, 3, 1, 1).setValues([[ren[key]]]);
    } else if (key && removed[key]) {
      blocked[removed[key]] = true;
    }
  });
  var blockedList = Object.keys(blocked);
  if (blockedList.length) {
    fail_('CATEGORY_IN_USE', 'لا يمكن حذف تصنيف فيه منتجات: ' + blockedList.join('، ') + '. انقل منتجاته أولاً.');
  }
  setSetting_('categories', clean.join('، '), descFor_('categories'));
  return { ok: true, categories: clean };
}

/* ============================ رفع الصور ============================ */

function folder_() {
  var id = props_().getProperty('FOLDER_ID');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* حُذف أو لا صلاحية */ }
  }
  var f = DriveApp.createFolder(DEFAULT_FOLDER_NAME);
  props_().setProperty('FOLDER_ID', f.getId());
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  return f;
}

function imageUpload_(req) {
  var mime = String(req.mime || '').toLowerCase();
  if (['image/jpeg', 'image/png', 'image/webp'].indexOf(mime) < 0) fail_('INVALID', 'نوع الصورة غير مدعوم.');
  var b64 = String(req.data || '');
  if (!b64) fail_('INVALID', 'لا توجد صورة.');
  var bytes = Utilities.base64Decode(b64);
  if (bytes.length > MAX_IMAGE_BYTES) fail_('TOO_BIG', 'حجم الصورة كبير (الحد 1.5 ميغابايت). ستُضغط تلقائياً من التطبيق.');
  var ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  var kind = req.kind === 'logo' ? 'logo' : 'p';
  var name = kind + '_' + Date.now() + '_' + Math.floor(Math.random() * 100000) + '.' + ext;
  var blob = Utilities.newBlob(bytes, mime, name);
  var file = folder_().createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  var id = file.getId();
  return { ok: true, id: id, url: 'https://drive.google.com/uc?export=view&id=' + id };
}

/* ============================ الإعداد والاختبار ============================ */

function randomId_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
}

function setup_() {
  var checks = [];
  function add(key, label, ok, detail) { checks.push({ key: key, label: label, ok: !!ok, detail: detail || '' }); }

  try {
    var p = sheet_(SHEET_PRODUCTS, true);
    ensureHeaders_(p, PRODUCT_HEADERS);
    add('products', 'ورقة المنتجات جاهزة', true);
  } catch (e) { add('products', 'ورقة المنتجات', false, e.message); }

  try {
    var s = sheet_(SHEET_SETTINGS, true);
    ensureHeaders_(s, SETTINGS_HEADERS);
    var existing = settingsRows_();
    SETTING_DEFS.forEach(function (d) {
      if (!existing[d[0]]) setSetting_(d[0], d[1], d[2]);
    });
    add('settings', 'ورقة الإعدادات جاهزة', true);
  } catch (e) { add('settings', 'ورقة الإعدادات', false, e.message); }

  var storeId = '';
  try {
    var cur = (settingsObject_().store_id || '').trim() || props_().getProperty('STORE_ID') || '';
    storeId = cur || randomId_();
    props_().setProperty('STORE_ID', storeId);
    setSetting_('store_id', storeId, descFor_('store_id'));
    add('storeId', 'معرّف المتجر', true, storeId);
  } catch (e) { add('storeId', 'معرّف المتجر', false, e.message); }

  var folderUrl = '';
  try {
    var f = folder_();
    f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    folderUrl = f.getUrl();
    add('folder', 'مجلد الصور جاهز ومشارَك للعرض', true, folderUrl);
  } catch (e) { add('folder', 'مجلد الصور', false, e.message); }

  try {
    DriveApp.getFileById(ss_().getId()).setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    add('sheetShare', 'الجدول مشارَك للقراءة فقط (يقرأه العملاء ولا يعدّلونه)', true);
  } catch (e) { add('sheetShare', 'مشاركة الجدول', false, 'ضع مشاركة الجدول "أي شخص لديه الرابط - مشاهد" يدوياً. ' + e.message); }

  try {
    setSetting_('last_setup', new Date().toISOString(), 'آخر تهيئة (تلقائي)');
    var back = settingsObject_().last_setup;
    add('write', 'اختبار الكتابة والقراءة', !!back);
  } catch (e) { add('write', 'اختبار الكتابة والقراءة', false, e.message); }

  return {
    ok: checks.every(function (c) { return c.ok; }),
    checks: checks,
    storeId: storeId,
    folderUrl: folderUrl,
    sheetId: ss_().getId(),
    sheetUrl: ss_().getUrl()
  };
}

function diagnose_() {
  var checks = [];
  function add(key, label, ok, detail) { checks.push({ key: key, label: label, ok: !!ok, detail: detail || '' }); }
  var products = [];
  try { products = readProducts_(); add('products', 'قراءة المنتجات (' + products.length + ')', true); } catch (e) { add('products', 'قراءة المنتجات', false, e.message); }
  var settings = {};
  try { settings = settingsObject_(); add('settings', 'قراءة الإعدادات', true); } catch (e) { add('settings', 'قراءة الإعدادات', false, e.message); }
  try {
    var acc = DriveApp.getFileById(ss_().getId()).getSharingAccess();
    var shared = acc === DriveApp.Access.ANYONE_WITH_LINK || acc === DriveApp.Access.ANYONE;
    add('sheetShare', 'مشاركة الجدول للعملاء (قراءة)', shared, shared ? '' : 'اضغط "إعداد المتجر تلقائياً"');
  } catch (e) { add('sheetShare', 'مشاركة الجدول', false, e.message); }
  try {
    var f = folder_();
    add('folder', 'مجلد الصور', true, f.getUrl());
  } catch (e) { add('folder', 'مجلد الصور', false, e.message); }
  return {
    ok: checks.every(function (c) { return c.ok; }),
    checks: checks,
    version: APP_VERSION,
    storeId: settings.store_id || props_().getProperty('STORE_ID') || '',
    sheetId: ss_().getId(),
    time: new Date().toISOString()
  };
}

function bootstrap_() {
  var settings = {};
  var products = [];
  var cats = [];
  try { settings = settingsObject_(); } catch (e) {}
  try { products = readProducts_(); } catch (e) {}
  cats = settings.categories ? categoriesFromSettings_() : DEFAULT_CATEGORIES.slice();
  var folderUrl = '';
  try { var fid = props_().getProperty('FOLDER_ID'); if (fid) folderUrl = DriveApp.getFolderById(fid).getUrl(); } catch (e) {}
  return {
    ok: true,
    version: APP_VERSION,
    storeId: settings.store_id || props_().getProperty('STORE_ID') || '',
    products: products,
    categories: cats,
    settings: settings,
    folderUrl: folderUrl,
    sheetId: ss_().getId(),
    sheetUrl: ss_().getUrl(),
    time: new Date().toISOString()
  };
}
