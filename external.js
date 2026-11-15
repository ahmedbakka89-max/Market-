// ============================================================
//  كل فتح لرابط خارجي (واتساب، شام كاش...) يمر عبر هذه الدالة.
//  عند التحويل إلى APK بدّل محتواها فقط.
//  تُستدعى مباشرة داخل حدث الضغط، بشكل متزامن.
// ============================================================
const UA = (typeof navigator !== 'undefined' && navigator.userAgent) || ''
// داخل APK (Android WebView) فتح رابط https يحمّله داخل التطبيق نفسه ويفشل، لذلك نسلّمه لتطبيق واتساب
export const IS_WEBVIEW =
  /; wv\)/.test(UA) || (/Android/.test(UA) && /Version\/\d+\.\d+/.test(UA) && /Chrome\//.test(UA))

// https://wa.me/963...?text=... ← whatsapp://send?phone=963...&text=...
function toNativeWhatsapp(url) {
  const m = String(url).match(/^https?:\/\/wa\.me\/\+?(\d+)(?:\?text=(.*))?$/i)
  return m ? `whatsapp://send?phone=${m[1]}&text=${m[2] || ''}` : ''
}

// إن وُجد جسر Cordova / Capacitor في غلاف التطبيق نستخدمه
function viaBridge(url) {
  try {
    const w = window
    if (w.cordova && w.cordova.InAppBrowser && w.cordova.InAppBrowser.open) {
      w.cordova.InAppBrowser.open(url, '_system')
      return true
    }
    if (w.Capacitor && w.Capacitor.Plugins && w.Capacitor.Plugins.Browser && w.Capacitor.Plugins.Browser.open) {
      w.Capacitor.Plugins.Browser.open({ url })
      return true
    }
  } catch { /* نجرب الطريقة التالية */ }
  return false
}

// iframe مخفي: إن لم يُعالَج الرابط يظهر الخطأ داخل الـ iframe المخفي فقط ويبقى التطبيق كما هو
function viaIframe(url) {
  try {
    const f = document.createElement('iframe')
    f.style.display = 'none'
    f.src = url
    document.body.appendChild(f)
    setTimeout(() => { try { document.body.removeChild(f) } catch { /* تم حذفه */ } }, 5000)
    return true
  } catch {
    return false
  }
}

export function openExternal(url) {
  if (!url) return false
  if (IS_WEBVIEW) {
    if (viaBridge(url)) return true
    return viaIframe(toNativeWhatsapp(url) || url)
  }
  try {
    const a = document.createElement('a')
    a.href = url
    a.rel = 'noopener noreferrer'
    a.style.display = 'none'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    return true
  } catch {
    try {
      window.location.href = url
      return true
    } catch {
      return false
    }
  }
}

// ============================================================
//  واتساب داخل APK: عدة طرق للفتح، يجرّبها التطبيق بالتتابع ويتذكر التي تنجح
// ============================================================
const K_OK = 'khodra_wa_ok'       // الطريقة التي ثبت نجاحها على هذا الجهاز
const K_NEXT = 'khodra_wa_next'   // مؤشر التدوير بين الطرق عند الفشل
const K_PENDING = 'khodra_pending_order'
const WA_METHODS = ['native', 'intent', 'share', 'web']

function lsGet(k) { try { return localStorage.getItem(k) } catch { return null } }
function lsSet(k, v) { try { localStorage.setItem(k, v) } catch { /* ignore */ } }
function lsDel(k) { try { localStorage.removeItem(k) } catch { /* ignore */ } }

export function canShare() {
  try { return typeof navigator.share === 'function' } catch { return false }
}

function waList() {
  return WA_METHODS.filter((m) => m !== 'share' || canShare())
}

export function waNumberFrom(value) {
  let d = String(value || '').replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  return d
}

function waUrls(number, text) {
  const q = encodeURIComponent(text || '')
  return {
    native: `whatsapp://send?phone=${number}&text=${q}`,
    intent: `intent://send?phone=${number}&text=${q}#Intent;scheme=whatsapp;package=com.whatsapp;end`,
    web: `https://wa.me/${number}?text=${q}`,
  }
}

// إذا ذهب التطبيق للخلفية بعد الضغط ثم عاد، فالطريقة نجحت ونتذكرها
function watchSuccess(method) {
  let hidden = false
  const t = setTimeout(() => { if (!hidden) cleanup() }, 4000)
  function onVis() {
    if (document.visibilityState === 'hidden') hidden = true
    else if (hidden) { lsSet(K_OK, method); cleanup() }
  }
  function cleanup() {
    clearTimeout(t)
    document.removeEventListener('visibilitychange', onVis)
  }
  document.addEventListener('visibilitychange', onVis)
}

function runMethod(method, number, text) {
  const u = waUrls(number, text)
  watchSuccess(method)
  if (method === 'share') {
    try { navigator.share({ text }).catch(() => {}) ; return true } catch { return false }
  }
  try {
    window.location.href = u[method]
    return true
  } catch {
    return false
  }
}

// forceNext = true ← جرّب طريقة مختلفة عن السابقة (زر "جرّب طريقة أخرى")
export function openWhatsApp(number, text, forceNext = false) {
  const n = waNumberFrom(number)
  if (!n) return false
  if (!IS_WEBVIEW) return openExternal(waUrls(n, text).web)
  if (viaBridge(waUrls(n, text).web)) return true

  const list = waList()
  let method
  if (forceNext) {
    lsDel(K_OK)
    const next = Number(lsGet(K_NEXT)) || 0
    method = list[next % list.length]
    lsSet(K_NEXT, String(next + 1))
  } else {
    const ok = lsGet(K_OK)
    if (ok && list.includes(ok)) {
      method = ok
    } else {
      const next = Number(lsGet(K_NEXT)) || 0
      method = list[next % list.length]
      lsSet(K_NEXT, String(next + 1))
    }
  }
  return runMethod(method, n, text)
}

// ---- حفظ آخر طلب حتى لا يضيع إذا استبدلت صفحة خطأ التطبيق ----
export function savePending(order) {
  lsSet(K_PENDING, JSON.stringify({ ...order, ts: Date.now() }))
}
export function readPending() {
  try {
    const v = JSON.parse(lsGet(K_PENDING) || 'null')
    if (!v || typeof v.message !== 'string') return null
    if (Date.now() - (v.ts || 0) > 2 * 60 * 60 * 1000) { lsDel(K_PENDING); return null }
    return v
  } catch { return null }
}
export function clearPending() { lsDel(K_PENDING) }
export function patchPending(clientId, patch) {
  try {
    const v = JSON.parse(lsGet(K_PENDING) || 'null')
    if (v && v.clientId === clientId) lsSet(K_PENDING, JSON.stringify({ ...v, ...patch }))
  } catch { /* ignore */ }
}

// نسخ نص إلى الحافظة (مع بديل للمتصفحات القديمة)
export async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch { /* نجرب البديل */ }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

export function canReadClipboard() {
  try {
    return !!(navigator.clipboard && typeof navigator.clipboard.readText === 'function')
  } catch {
    return false
  }
}

export async function readClipboard() {
  try {
    return await navigator.clipboard.readText()
  } catch {
    return null
  }
}
