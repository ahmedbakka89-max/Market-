import { SHEET_ID, CACHE_KEY, DEFAULT_CATEGORIES, BRAND_CFG } from './config'
import { isScriptUrl } from './scriptApi'

export const BRAND = { name: BRAND_CFG.brandName, tag: BRAND_CFG.brandTag }
export const DEFAULT_SHOP_NAME = BRAND.tag ? `${BRAND.name} ${BRAND.tag}` : BRAND.name

const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g

// Robust CSV parser (quoted fields, escaped quotes, newlines inside quotes)
export function parseCSV(text) {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  const s = String(text || '').replace(/^\uFEFF/, '')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++ } else inQuotes = false
      } else field += c
    } else if (c === '"') inQuotes = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(field); rows.push(row); row = []; field = ''
    } else field += c
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row) }
  return rows.filter((r) => r.some((v) => String(v).trim() !== ''))
}

export function toLatinDigits(v) {
  return String(v ?? '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
}

function clean(v) {
  return String(v ?? '').replace(INVISIBLE, '').trim()
}

// Clean a price/number: Arabic digits, commas, Arabic separators, spaces
export function cleanNumber(v) {
  if (v === null || v === undefined) return 0
  const s = toLatinDigits(v)
    .replace(/٫/g, '.')
    .replace(/[,،٬\s\u00A0\u202F]/g, '')
    .replace(/[^\d.\-]/g, '')
  const n = parseFloat(s)
  return Number.isFinite(n) ? n : 0
}

// ---------- WhatsApp ----------
// يقبل: https://wa.me/963..., 00963..., +963 ...  ← يعيد الأرقام فقط
export function extractWhatsappNumber(value) {
  let s = toLatinDigits(clean(value))
  const m = s.match(/wa\.me\/\+?([\d\s\-]+)/i) || s.match(/[?&]phone=\+?([\d\s\-]+)/i)
  if (m) s = m[1]
  let digits = s.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  return digits
}

export function buildWhatsappLink(number, text) {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`
}

// ---------- Images (from the sheet column only) ----------
export function driveId(url) {
  const u = String(url || '').trim()
  if (!/google\.com|googleusercontent\.com/.test(u)) return ''
  let m = u.match(/\/file\/d\/([^/?#]+)/)
  if (!m) m = u.match(/[?&]id=([^&#]+)/)
  if (!m) m = u.match(/googleusercontent\.com\/d\/([^/?#=]+)/)
  return m ? m[1] : ''
}

// drive.google.com/file/d/ID/view → https://drive.google.com/uc?export=view&id=ID
export function driveToDirect(url) {
  const u = clean(url)
  if (!u) return ''
  const id = driveId(u)
  if (id) return `https://drive.google.com/uc?export=view&id=${id}`
  return u
}

// Same file, display-friendly variants tried in order before the fallback icon
export function imageCandidates(url) {
  const u = String(url || '').trim()
  if (!u) return []
  const id = driveId(u)
  if (!id) return [u]
  return [
    `https://drive.google.com/thumbnail?id=${id}&sz=w1000`,
    `https://lh3.googleusercontent.com/d/${id}=w1000`,
    `https://drive.google.com/uc?export=view&id=${id}`,
  ]
}

// ---------- الجدول الحالي ----------
const LS_SHEET = 'khodra_sheet_override'

// يقبل رابط جدول كاملاً أو المعرّف وحده
export function parseSheetId(v) {
  const s = String(v || '').trim()
  const m = s.match(/\/d\/([a-zA-Z0-9_-]{20,})/)
  if (m) return m[1]
  return /^[a-zA-Z0-9_-]{20,}$/.test(s) ? s : ''
}

export function getSheetId() {
  try { return localStorage.getItem(LS_SHEET) || SHEET_ID } catch { return SHEET_ID }
}

export function hasSheetOverride() {
  try { return !!localStorage.getItem(LS_SHEET) } catch { return false }
}

export function setSheetOverride(id) {
  try { if (id) localStorage.setItem(LS_SHEET, id); else localStorage.removeItem(LS_SHEET) } catch { /* ignore */ }
}

export const sheetCsvUrl = (name) =>
  `https://docs.google.com/spreadsheets/d/${getSheetId()}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(name)}`

export const sheetEditUrl = () => `https://docs.google.com/spreadsheets/d/${getSheetId()}/edit`

// ---------- Fetch ----------
async function getText(url) {
  // headers=1: الصف الأول فقط عناوين (يمنع دمج صفوف البيانات في العنوان)
  const res = await fetch(url + '&headers=1&_ts=' + Date.now(), { cache: 'no-store' })
  if (!res.ok) {
    const e = new Error('HTTP ' + res.status); e.status = res.status; throw e
  }
  const t = await res.text()
  if (/^\s*<(!doctype|html)/i.test(t)) {
    const e = new Error('NOT_PUBLIC'); e.code = 'NOT_PUBLIC'; throw e
  }
  return t
}

// نهاية يوم التاريخ YYYY-MM-DD بتوقيت الجهاز
export function offerExpired(until) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(until || '').trim())
  if (!m) return false
  return Date.now() > new Date(+m[1], +m[2] - 1, +m[3], 23, 59, 59).getTime()
}

export const MAX_QTY = 99
export const maxQty = (p) => (p && p.stock !== null && p.stock !== undefined ? Math.min(p.stock, MAX_QTY) : MAX_QTY)

export async function loadProducts() {
  const rows = parseCSV(await getText(sheetCsvUrl('المنتجات')))
  const list = []
  rows.forEach((r, idx) => {
    const name = clean(r[1])
    if (!name) return
    if (name === 'الاسم' || clean(r[7]) === 'متوفر') return // header row
    if (clean(r[7]) !== 'نعم') return
    // الكمية (عمود 9): فارغ = غير محدودة. العرض: السعر الحالي (3) أقل من السعر قبل الخصم (10) حتى تاريخ الانتهاء (11)
    const stockRaw = clean(r[8])
    const stock = stockRaw === '' ? null : Math.max(0, Math.floor(cleanNumber(stockRaw)))
    let price = cleanNumber(r[3])
    const oldRaw = clean(r[9]) === '' ? 0 : cleanNumber(r[9])
    let oldPrice = 0
    if (oldRaw > price) {
      if (offerExpired(clean(r[10]))) price = oldRaw // انتهى العرض: يعود السعر الأصلي
      else oldPrice = oldRaw
    }
    list.push({
      id: clean(r[0]) || `p${idx}`,
      name,
      category: clean(r[2]) || 'أخرى',
      price,
      oldPrice,
      stock,
      soldOut: stock !== null && stock <= 0,
      unit: clean(r[4]),
      description: clean(r[5]),
      image: driveToDirect(r[6]),
    })
  })
  return list
}

export async function loadSettings() {
  const rows = parseCSV(await getText(sheetCsvUrl('الإعدادات')))
  const out = {}
  rows.forEach((r) => {
    const k = clean(r[0]).toLowerCase().replace(/\s+/g, '_')
    if (!k || k === 'الإعداد' || k === 'الاعداد') return
    out[k] = clean(r[1])
  })
  return out
}

// المطلوب فعلاً لعمل الطلبات: رقم واتساب المتجر. باقي الإعدادات لها قيم افتراضية أو تُضبط من لوحة التحكم
export const REQUIRED_SETTINGS = ['shop_whatsapp']

export function missingSettings(raw = {}) {
  return REQUIRED_SETTINGS.filter((k) => !clean(raw[k]))
}

export function parseCategories(value) {
  const v = clean(value)
  if (!v) return null
  const list = v.split(/[,،]/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean)
  return list.length ? list : null
}

// ---------- ألوان ----------
export function isHexColor(v) {
  return /^#[0-9a-fA-F]{6}$/.test(String(v || '').trim())
}

export function hexToTriplet(hex) {
  const h = String(hex).trim().slice(1)
  return `${parseInt(h.slice(0, 2), 16)} ${parseInt(h.slice(2, 4), 16)} ${parseInt(h.slice(4, 6), 16)}`
}

// سطوع نسبي 0..1 — الألوان الفاتحة جداً تجعل الكتابة البيضاء غير مقروءة
export function luminance(hex) {
  const h = String(hex).trim().slice(1)
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function normalizeSettings(raw = {}) {
  const storeName = clean(raw.store_name)
  const color = clean(raw.primary_color)
  return {
    // الافتراضي: هوية أيلول للتسوق. إذا حدّد صاحب المتجر اسماً من لوحة التحكم يُستخدم بدلاً منه
    shopName: storeName || DEFAULT_SHOP_NAME,
    storeName,
    storeDesc: clean(raw.store_desc),
    storePhone: clean(raw.store_phone),
    storeAddress: clean(raw.store_address),
    storeLogo: clean(raw.store_logo),
    // لون المتجر من لوحة التحكم، وإلا اللون الافتراضي المضبوط عند البناء (brand.json)، وإلا الأخضر
    primaryColor: isHexColor(color) && luminance(color) < 0.55 ? color : (isHexColor(BRAND_CFG.primaryColor) && luminance(BRAND_CFG.primaryColor) < 0.55 ? BRAND_CFG.primaryColor : ''),
    storeId: clean(raw.store_id),
    scriptUrl: isScriptUrl(clean(raw.script_url)) ? clean(raw.script_url) : '',
    whatsapp: extractWhatsappNumber(raw.shop_whatsapp),
    shamCode: clean(raw.shamcash_qr),
    shamHolder: clean(raw.shamcash_holder),
    payShamcashOn: clean(raw.pay_shamcash) !== '0',
    payCodOn: clean(raw.pay_cod) !== '0',
    currency: clean(raw.currency),
    deliveryFee: cleanNumber(raw.delivery_fee),
    minOrder: cleanNumber(raw.min_order),
    categories: parseCategories(raw.categories),
  }
}

// ---------- Categories ----------
export function normCat(s) {
  return String(s || '').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim().replace(/[أإآ]/g, 'ا')
}

// Settings order first (even empty ones), then any extra category found in products
export function buildCategories(products, list) {
  const base = list && list.length ? list : DEFAULT_CATEGORIES
  const order = []
  const map = new Map()
  const add = (name) => {
    const key = normCat(name)
    if (!key) return null
    if (!map.has(key)) {
      map.set(key, { key, name: String(name).replace(/\s+/g, ' ').trim(), items: [] })
      order.push(key)
    }
    return map.get(key)
  }
  base.forEach(add)
  products.forEach((p) => {
    const c = add(p.category || 'أخرى')
    if (c) c.items.push(p)
  })
  return order.map((k) => map.get(k))
}

// ---------- Device cache (last successful sheet data) ----------
const cacheKey = () => `${CACHE_KEY}_${getSheetId()}`

export function readCache() {
  try {
    const v = JSON.parse(localStorage.getItem(cacheKey()) || 'null')
    return v && typeof v === 'object' ? v : null
  } catch {
    return null
  }
}

export function writeCache(patch) {
  try {
    const cur = readCache() || {}
    localStorage.setItem(cacheKey(), JSON.stringify({ ...cur, ...patch }))
  } catch { /* storage full or blocked — ignore */ }
}

export const DEMO_PRODUCTS = [
  { id: 'd1', name: 'طماطم', category: 'الخضار والفواكه', price: 0, unit: 'كغ', description: '', image: '' },
  { id: 'd2', name: 'خيار', category: 'الخضار والفواكه', price: 0, unit: 'كغ', description: '', image: '' },
  { id: 'd3', name: 'تفاح', category: 'الخضار والفواكه', price: 0, unit: 'كغ', description: '', image: '' },
  { id: 'd4', name: 'خبز', category: 'المخبوزات', price: 0, unit: 'ربطة', description: '', image: '' },
]

export function fmt(n) {
  return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })
}

export function fmtTime(ts) {
  if (!ts) return ''
  try {
    const d = new Date(ts)
    return d.toLocaleString('ar', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

// ---------- البحث ----------
// توحيد الحروف العربية: حذف التشكيل والتطويل، أ إ آ ← ا، ى ← ي، ة ← ه
export function normSearch(v) {
  return toLatinDigits(clean(v))
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
}

// يطابق إذا وُجدت كل كلمات البحث في اسم المنتج أو وصفه أو قسمه
export function matchProduct(p, query) {
  const q = normSearch(query)
  if (!q) return true
  const hay = normSearch(`${p.name} ${p.description || ''} ${p.category || ''}`)
  return q.split(' ').every((t) => hay.includes(t))
}
