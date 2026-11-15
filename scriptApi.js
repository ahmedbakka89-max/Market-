// عميل الاتصال بسكربت المتجر (Google Apps Script) + ضغط الصور
import { DEFAULT_SCRIPT_URL } from './config'

const K_URL = 'khodra_script_url'
const K_TOKEN = 'khodra_admin_token'

const lsGet = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const lsSet = (k, v) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } }
const lsDel = (k) => { try { localStorage.removeItem(k) } catch { /* ignore */ } }

// https://script.google.com/macros/s/XXXX/exec  أو رابط حسابات Workspace
const SCRIPT_URL_RE = /^https:\/\/script\.google\.com\/(?:a\/macros\/[^/]+\/|macros\/)s\/[\w-]+\/exec$/

export const isScriptUrl = (u) => SCRIPT_URL_RE.test(String(u || '').trim())
export const getScriptUrl = () => lsGet(K_URL) || DEFAULT_SCRIPT_URL || ''

// رابط السكربت للعميل: المضبوط على الجهاز، ثم المنشور في إعدادات المتجر (الجدول)، ثم المضبوط عند البناء
export function resolveScriptUrl(fromSettings) {
  const local = lsGet(K_URL)
  if (local && isScriptUrl(local)) return local
  if (fromSettings && isScriptUrl(fromSettings)) return String(fromSettings).trim()
  return DEFAULT_SCRIPT_URL && isScriptUrl(DEFAULT_SCRIPT_URL) ? DEFAULT_SCRIPT_URL : ''
}
export const getToken = () => lsGet(K_TOKEN) || ''
export const setToken = (t) => lsSet(K_TOKEN, t)
export const clearToken = () => lsDel(K_TOKEN)

export function setScriptUrl(u) {
  const v = String(u || '').trim()
  if (v !== getScriptUrl()) clearToken() // رابط مختلف = متجر مختلف
  if (v) lsSet(K_URL, v); else lsDel(K_URL)
}

export class ApiError extends Error {
  constructor(code, message, data) { super(message); this.code = code; this.data = data || null }
}

export const errMessage = (e) => (e && e.message) || 'حدث خطأ غير متوقع.'

export async function api(action, payload = {}, { auth = true, timeoutMs = 45000, url: urlOverride } = {}) {
  const url = urlOverride || getScriptUrl()
  if (!url) throw new ApiError('NO_URL', 'لم يُضبط رابط السكربت بعد.')
  const body = JSON.stringify({ action, ...(auth ? { token: getToken() } : {}), ...payload })
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  let res
  try {
    // text/plain: يتجنب طلب preflight الذي لا يدعمه Google Apps Script
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body,
      redirect: 'follow',
      signal: ctl.signal,
    })
  } catch (e) {
    throw new ApiError(
      e && e.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK',
      e && e.name === 'AbortError' ? 'انتهت مهلة الاتصال. حاول مجدداً.' : 'لا يوجد اتصال بالإنترنت أو تعذّر الوصول للسكربت.',
    )
  } finally {
    clearTimeout(timer)
  }
  let data
  try {
    data = JSON.parse(await res.text())
  } catch {
    throw new ApiError('BAD_RESPONSE', 'ردّ غير متوقع. تأكد أن الرابط ينتهي بـ /exec وأن النشر "من لديه حق الوصول: أي شخص".')
  }
  if (!data || !data.ok) {
    if (data && data.code === 'AUTH') clearToken()
    throw new ApiError((data && data.code) || 'ERROR', (data && data.error) || 'حدث خطأ.', data)
  }
  return data
}

// ---------- ضغط الصور قبل الرفع ----------
function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(new Error('تعذّرت قراءة الصورة'))
    r.readAsDataURL(blob)
  })
}

function loadImageEl(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new window.Image()
    img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('تعذّر فتح الصورة')) }
    img.src = url
  })
}

// يصغّر الصورة (الضلع الأطول maxSide) ويحفظها JPEG بخلفية بيضاء، ويخفض الجودة حتى يصل للحجم المطلوب
export async function compressImage(file, { maxSide = 900, quality = 0.82, maxBytes = 900000 } = {}) {
  if (!file || !/^image\//.test(file.type || '')) throw new ApiError('INVALID', 'اختر ملف صورة.')
  let src
  try {
    src = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    src = await loadImageEl(file)
  }
  const sw = src.width || src.naturalWidth
  const sh = src.height || src.naturalHeight
  let scale = Math.min(1, maxSide / Math.max(sw, sh))
  let q = quality
  let blob = null
  for (let i = 0; i < 6; i++) {
    const w = Math.max(1, Math.round(sw * scale))
    const h = Math.max(1, Math.round(sh * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(src, 0, 0, w, h)
    blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q))
    if (blob && blob.size <= maxBytes) break
    q = Math.max(0.5, q - 0.1)
    scale *= 0.85
  }
  if (!blob) throw new ApiError('INVALID', 'تعذّر ضغط الصورة.')
  const dataUrl = await blobToDataUrl(blob)
  return { dataUrl, base64: dataUrl.split(',')[1], mime: 'image/jpeg', bytes: blob.size }
}
