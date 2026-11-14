import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw, X, Phone, MapPin, MessageCircle, ExternalLink, Loader2, AlertTriangle, ClipboardList, Copy, Check } from 'lucide-react'
import { api, errMessage } from './scriptApi'
import { fmt, fmtTime } from './store'
import { openExternal, openWhatsApp, waNumberFrom, copyText } from './external'

export const STATUSES = ['جديد', 'مؤكد', 'قيد التجهيز', 'خرج للتوصيل', 'تم التسليم', 'ملغي']

const STATUS_STYLE = {
  'جديد': 'bg-amber-100 text-amber-800 border-amber-200',
  'مؤكد': 'bg-sky-100 text-sky-800 border-sky-200',
  'قيد التجهيز': 'bg-indigo-100 text-indigo-800 border-indigo-200',
  'خرج للتوصيل': 'bg-violet-100 text-violet-800 border-violet-200',
  'تم التسليم': 'bg-emerald-100 text-emerald-800 border-emerald-200',
  'ملغي': 'bg-stone-200 text-stone-600 border-stone-300',
}

const NEXT = { 'جديد': 'مؤكد', 'مؤكد': 'قيد التجهيز', 'قيد التجهيز': 'خرج للتوصيل', 'خرج للتوصيل': 'تم التسليم' }
const NEXT_LABEL = { 'جديد': 'تأكيد الطلب', 'مؤكد': 'بدء التجهيز', 'قيد التجهيز': 'خرج للتوصيل', 'خرج للتوصيل': 'تم التسليم' }

function StatusPill({ status }) {
  return <span className={`px-2.5 h-7 rounded-full border text-xs font-bold flex items-center shrink-0 ${STATUS_STYLE[status] || STATUS_STYLE['ملغي']}`}>{status}</span>
}

// رقم الزبون بصيغة واتساب: إذا بدأ بصفر نستعمل رمز دولة رقم المتجر (مثل 963)
function customerWa(phone, shopWa) {
  let d = waNumberFrom(phone)
  if (!d) return ''
  if (phone.trim().startsWith('+') || phone.trim().startsWith('00')) return d
  if (d.startsWith('0')) {
    const shop = waNumberFrom(shopWa)
    const cc = shop.startsWith('963') ? '963' : shop.slice(0, 3)
    d = cc + d.slice(1)
  }
  return d
}

export function OrdersTab({ data, toast, onCounts }) {
  const currency = data.settings.currency || ''
  const [orders, setOrders] = useState(null)
  const [counts, setCounts] = useState({})
  const [url, setUrl] = useState(data.ordersUrl || '')
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [openId, setOpenId] = useState(null)
  const timer = useRef(0)

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const r = await api('orders.list')
      setOrders(r.orders)
      setCounts(r.counts || {})
      if (r.url) setUrl(r.url)
      setErr('')
      onCounts?.((r.counts && r.counts['جديد']) || 0)
    } catch (e) {
      setErr(errMessage(e))
    } finally {
      setLoading(false)
    }
  }, [onCounts])

  useEffect(() => { load() }, [load])

  // تحديث تلقائي كل 45 ثانية أثناء فتح التبويب
  useEffect(() => {
    timer.current = setInterval(() => { if (document.visibilityState === 'visible') load(true) }, 45000)
    return () => clearInterval(timer.current)
  }, [load])

  const shown = (orders || []).filter((o) => filter === 'all' || o.status === filter)
  const open = (orders || []).find((o) => o.id === openId)

  const applyStatus = (id, status) => {
    setOrders((list) => list.map((o) => (o.id === id ? { ...o, status } : o)))
    setCounts((c) => {
      const prev = (orders || []).find((o) => o.id === id)
      const next = { ...c }
      if (prev) next[prev.status] = Math.max(0, (next[prev.status] || 0) - 1)
      next[status] = (next[status] || 0) + 1
      onCounts?.(next['جديد'] || 0)
      return next
    })
  }

  return (
    <div>
      <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0 flex gap-2 overflow-x-auto no-scrollbar">
          {[['all', 'الكل', (orders || []).length], ...STATUSES.map((s) => [s, s, counts[s] || 0])].map(([key, label, n]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`shrink-0 h-9 px-3.5 rounded-full text-sm font-semibold whitespace-nowrap flex items-center gap-1.5 ${filter === key ? 'bg-primary text-white' : 'bg-white border border-stone-200 text-stone-600'}`}
            >
              {label}
              {n > 0 && <span className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] flex items-center justify-center ${filter === key ? 'bg-white/25' : key === 'جديد' ? 'bg-amber-500 text-white' : 'bg-stone-100'}`}>{n}</span>}
            </button>
          ))}
        </div>
        <button onClick={() => load()} aria-label="تحديث" className="shrink-0 w-10 h-10 rounded-xl bg-white border border-stone-200 flex items-center justify-center hover:bg-stone-50">
          {loading ? <Loader2 size={17} className="animate-spin" /> : <RefreshCw size={17} />}
        </button>
      </div>

      {err && (
        <div className="mt-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm p-3 flex items-start gap-2">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" /> {err}
        </div>
      )}

      {orders && orders.length === 0 && !err && (
        <div className="mt-4 rounded-3xl bg-white border-2 border-dashed border-stone-200 p-6 text-center text-stone-500">
          <ClipboardList size={34} className="mx-auto text-stone-300" />
          <p className="mt-2 font-display font-semibold text-stone-700">لا توجد طلبات بعد</p>
          <p className="mt-1 text-sm leading-relaxed">
            تظهر هنا الطلبات التي يسجّلها العملاء من التطبيق. إذا لم تصل طلبات، تأكد من وضع رابط السكربت في
            {' '}<span dir="ltr" className="font-mono text-xs">DEFAULT_SCRIPT_URL</span> داخل <span dir="ltr" className="font-mono text-xs">config.js</span> قبل بناء التطبيق.
          </p>
        </div>
      )}

      <div className="mt-3 space-y-2.5">
        {shown.map((o) => (
          <button key={o.id} onClick={() => setOpenId(o.id)} className={`w-full text-right rounded-2xl bg-white border p-3.5 flex items-center gap-3 hover:bg-stone-50 active:scale-[0.99] transition ${o.status === 'جديد' ? 'border-amber-300 shadow-sm' : 'border-stone-200'}`}>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span dir="ltr" className="font-display font-bold text-stone-800">{o.id}</span>
                <span className="text-xs text-stone-400">{fmtTime(Date.parse(o.date) || 0)}</span>
              </div>
              <p className="font-semibold text-stone-700 truncate">{o.name}</p>
              <p className="text-sm text-primary font-bold">{fmt(o.total)} <span className="text-xs font-medium">{currency}</span>
                <span className="text-xs text-stone-400 font-medium"> · {o.payment}</span></p>
            </div>
            <StatusPill status={o.status} />
          </button>
        ))}
        {orders && orders.length > 0 && shown.length === 0 && <p className="text-center text-stone-400 py-8">لا طلبات بهذه الحالة.</p>}
      </div>

      {url && (
        <button onClick={() => openExternal(url)} className="mt-4 text-sm text-primary font-semibold flex items-center gap-1.5">
          <ExternalLink size={14} /> فتح ملف الطلبات في Google Sheets
        </button>
      )}

      {open && (
        <OrderSheet
          order={open}
          currency={currency}
          shopWa={data.settings.shop_whatsapp}
          toast={toast}
          onClose={() => setOpenId(null)}
          onStatus={applyStatus}
          reload={() => load(true)}
        />
      )}
    </div>
  )
}

function OrderSheet({ order, currency, shopWa, toast, onClose, onStatus, reload }) {
  const [busy, setBusy] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [copied, setCopied] = useState(false)
  const final = order.status === 'ملغي'
  const waNum = customerWa(order.phone, shopWa)

  const setStatus = async (status) => {
    if (status === order.status || busy) return
    setBusy(status)
    try {
      const r = await api('order.status', { id: order.id, status })
      onStatus(order.id, status)
      toast(status === 'ملغي' && r.restored && r.restored.length ? 'أُلغي الطلب وأُعيدت الكميات للمخزون' : `الحالة: ${status}`)
      if (status === 'ملغي') reload()
    } catch (e) {
      toast(errMessage(e), 'err')
    } finally {
      setBusy('')
      setConfirmCancel(false)
    }
  }

  const next = NEXT[order.status]

  return (
    <div className="fixed inset-0 z-40 bg-black/40 flex items-end md:items-center justify-center" onClick={busy ? undefined : onClose}>
      <div onClick={(e) => e.stopPropagation()} className="rise w-full md:max-w-lg max-h-[94vh] overflow-y-auto bg-white rounded-t-[2rem] md:rounded-[2rem] p-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)]">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="min-w-0">
            <h2 className="font-display font-bold text-xl text-stone-800 flex items-center gap-2">طلب <span dir="ltr">{order.id}</span></h2>
            <p className="text-xs text-stone-400">{fmtTime(Date.parse(order.date) || 0)}</p>
          </div>
          <div className="flex items-center gap-2">
            <StatusPill status={order.status} />
            <button onClick={onClose} aria-label="إغلاق" className="w-11 h-11 rounded-xl bg-stone-100 hover:bg-stone-200 flex items-center justify-center"><X size={20} /></button>
          </div>
        </div>

        <div className="rounded-2xl bg-stone-50 border border-stone-200 p-3.5">
          <p className="font-display font-bold text-stone-800">{order.name}</p>
          <p dir="ltr" className="text-sm text-stone-600 text-right mt-0.5">{order.phone}</p>
          <div className="mt-3 flex gap-2">
            <button onClick={() => openExternal(`tel:${order.phone.replace(/[^\d+]/g, '')}`)} className="flex-1 h-11 rounded-xl bg-white border border-stone-200 text-stone-700 font-semibold text-sm flex items-center justify-center gap-1.5"><Phone size={16} /> اتصال</button>
            <button
              onClick={() => openWhatsApp(waNum, `مرحباً ${order.name}، بخصوص طلبك ${order.id}`)}
              disabled={!waNum}
              className="flex-1 h-11 rounded-xl bg-[#25D366] text-white font-semibold text-sm flex items-center justify-center gap-1.5 disabled:opacity-40"
            ><MessageCircle size={16} /> واتساب</button>
          </div>
        </div>

        {(order.mapLink || order.address) && (
          <div className="mt-3 rounded-2xl bg-stone-50 border border-stone-200 p-3.5">
            {order.address && <p className="text-sm text-stone-700 flex items-start gap-2"><MapPin size={16} className="shrink-0 mt-0.5 text-primary" /> {order.address}</p>}
            {order.mapLink && (
              <button onClick={() => openExternal(order.mapLink)} className="mt-2 h-10 px-3.5 rounded-xl bg-primary/10 text-primary font-semibold text-sm flex items-center gap-1.5">
                <MapPin size={15} /> فتح الموقع على الخريطة
              </button>
            )}
          </div>
        )}

        <div className="mt-3 rounded-2xl border border-stone-200 overflow-hidden">
          {order.items.map((it, i) => (
            <div key={`${it.id}-${i}`} className="px-3.5 py-2.5 flex items-center justify-between gap-3 border-b border-stone-100 last:border-0">
              <span className="text-stone-800 min-w-0 truncate">{it.name} <span className="text-stone-400">× {it.qty}</span></span>
              <span className="text-sm text-stone-600 shrink-0">{fmt(it.price * it.qty)} {currency}</span>
            </div>
          ))}
          <div className="px-3.5 py-2.5 bg-stone-50 text-sm space-y-1">
            <div className="flex justify-between text-stone-500"><span>المجموع</span><span>{fmt(order.subtotal)} {currency}</span></div>
            <div className="flex justify-between text-stone-500"><span>التوصيل</span><span>{fmt(order.deliveryFee)} {currency}</span></div>
            <div className="flex justify-between font-display font-bold text-primary text-base"><span>الإجمالي</span><span>{fmt(order.total)} {currency}</span></div>
          </div>
        </div>

        <div className="mt-3 text-sm text-stone-600 space-y-1.5">
          <p>طريقة الدفع: <b className="text-stone-800">{order.payment}</b></p>
          {order.txn && (
            <p className="flex items-center gap-2">رقم العملية: <b dir="ltr" className="text-stone-800">{order.txn}</b>
              <button onClick={async () => { if (await copyText(order.txn)) { setCopied(true); setTimeout(() => setCopied(false), 1500) } }} aria-label="نسخ" className="w-8 h-8 rounded-lg bg-stone-100 flex items-center justify-center">
                {copied ? <Check size={14} className="text-primary" /> : <Copy size={14} />}
              </button>
            </p>
          )}
          {order.notes && <p>ملاحظات: <span className="text-stone-800">{order.notes}</span></p>}
        </div>

        {!final && (
          <div className="mt-4">
            {next && (
              <button onClick={() => setStatus(next)} disabled={!!busy} className="w-full h-14 rounded-2xl bg-primary text-white font-display font-semibold text-lg flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.98]">
                {busy === next && <Loader2 size={18} className="animate-spin" />} {NEXT_LABEL[order.status]}
              </button>
            )}
            <p className="mt-3 mb-1.5 text-xs text-stone-500">أو اختر الحالة مباشرة:</p>
            <div className="flex flex-wrap gap-2">
              {STATUSES.filter((s) => s !== 'ملغي').map((s) => (
                <button key={s} onClick={() => setStatus(s)} disabled={!!busy} className={`h-9 px-3.5 rounded-full text-sm font-semibold border ${s === order.status ? 'bg-primary text-white border-primary' : 'bg-white text-stone-600 border-stone-200'}`}>{s}</button>
              ))}
            </div>
            {confirmCancel ? (
              <div className="mt-3 rounded-2xl bg-red-50 border border-red-200 p-3">
                <p className="text-sm text-red-800">إلغاء الطلب نهائي ويُعيد الكميات للمخزون. متأكد؟</p>
                <div className="mt-2 flex gap-2">
                  <button onClick={() => setStatus('ملغي')} disabled={!!busy} className="flex-1 h-11 rounded-xl bg-red-600 text-white font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60">
                    {busy === 'ملغي' && <Loader2 size={15} className="animate-spin" />} تأكيد الإلغاء
                  </button>
                  <button onClick={() => setConfirmCancel(false)} className="h-11 px-4 rounded-xl bg-white border border-stone-200 text-stone-700 font-semibold">تراجع</button>
                </div>
              </div>
            ) : (
              <button onClick={() => setConfirmCancel(true)} className="mt-3 w-full h-11 rounded-2xl text-red-600 text-sm font-semibold hover:bg-red-50">إلغاء الطلب</button>
            )}
          </div>
        )}
        {final && <p className="mt-4 text-center text-sm text-stone-400">الطلب ملغي ولا يمكن تغيير حالته.</p>}
      </div>
    </div>
  )
}
