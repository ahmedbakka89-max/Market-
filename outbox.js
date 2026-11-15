// طابور الطلبات: إذا تعذّر تسجيل الطلب بالنظام (انقطاع/مهلة) يُعاد إرساله تلقائياً بنفس المعرّف
// والخادم يمنع التكرار، فلا يضيع طلب ولا يتكرر.
import { api } from './scriptApi'
import { patchPending } from './external'

const K = 'khodra_outbox'
const MAX_AGE = 24 * 3600 * 1000
// أخطاء لا تنجح بإعادة المحاولة: نُسقط الطلب من الطابور
const FINAL = ['STOCK', 'UNAVAILABLE', 'PRICE_CHANGED', 'MIN_ORDER', 'PAYMENT', 'INVALID']

const load = () => { try { return JSON.parse(localStorage.getItem(K) || '[]') } catch { return [] } }
const save = (l) => { try { localStorage.setItem(K, JSON.stringify(l)) } catch { /* ignore */ } }
const remove = (cid) => save(load().filter((e) => e.clientId !== cid))

export function newClientId() {
  try { if (crypto && crypto.randomUUID) return crypto.randomUUID() } catch { /* ignore */ }
  const a = new Uint8Array(16)
  try { crypto.getRandomValues(a) } catch { for (let i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256) }
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function enqueue(entry) {
  const l = load().filter((e) => e.clientId !== entry.clientId)
  l.push({ ...entry, ts: Date.now(), tries: 0 })
  save(l.slice(-20))
}

export const outboxCount = () => load().length
export const isQueued = (cid) => load().some((e) => e.clientId === cid)

const emit = (detail) => { try { window.dispatchEvent(new CustomEvent('khodra-order-registered', { detail })) } catch { /* ignore */ } }

let flushing = false
export async function flushOutbox() {
  if (flushing) return
  flushing = true
  try {
    for (const e of load()) {
      if (Date.now() - e.ts > MAX_AGE) { remove(e.clientId); continue }
      try {
        const r = await api('order.create', { order: e.order }, { auth: false, url: e.url, timeoutMs: 20000 })
        remove(e.clientId)
        patchPending(e.clientId, { orderId: r.orderId, regState: 'ok' })
        emit({ clientId: e.clientId, orderId: r.orderId })
      } catch (err) {
        if (FINAL.includes(err.code)) {
          remove(e.clientId)
          patchPending(e.clientId, { regState: 'failed', regReason: err.code })
          emit({ clientId: e.clientId, failed: err.code, message: err.message })
        } else {
          save(load().map((x) => (x.clientId === e.clientId ? { ...x, tries: (x.tries || 0) + 1 } : x)))
        }
      }
    }
  } finally {
    flushing = false
  }
}
