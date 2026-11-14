import { useMemo, useState } from 'react'
import { Search, Minus, Plus, Loader2, AlertTriangle, X, Save, BadgePercent, Check } from 'lucide-react'
import ProductImage from './ProductImage'
import { api, errMessage } from './scriptApi'
import { fmt, matchProduct, offerExpired } from './store'

const inputCls = 'w-full h-12 rounded-2xl border-2 border-stone-200 bg-white px-4 text-base outline-none focus:border-primary transition'

export const isLow = (p, threshold) => p.stock !== null && p.stock !== undefined && p.stock > 0 && p.stock <= threshold
export const isOut = (p) => p.stock !== null && p.stock !== undefined && p.stock <= 0

export function StockOffersTab({ data, patchData, toast, onChanged }) {
  const [mode, setMode] = useState('stock')
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-stone-100">
        {[['stock', 'المخزون'], ['offers', 'العروض والتخفيضات']].map(([k, l]) => (
          <button key={k} onClick={() => setMode(k)} className={`h-10 rounded-xl text-sm font-semibold ${mode === k ? 'bg-white text-primary shadow' : 'text-stone-500'}`}>{l}</button>
        ))}
      </div>
      <div className="mt-3">
        {mode === 'stock' ? <StockPanel {...{ data, patchData, toast, onChanged }} /> : <OffersPanel {...{ data, patchData, toast, onChanged }} />}
      </div>
    </div>
  )
}

/* ---------------------------- المخزون ---------------------------- */
function StockPanel({ data, patchData, toast, onChanged }) {
  const threshold = data.lowStock ?? 5
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [thr, setThr] = useState(String(threshold))
  const [thrBusy, setThrBusy] = useState(false)

  const counts = useMemo(() => ({
    low: data.products.filter((p) => isLow(p, threshold)).length,
    out: data.products.filter(isOut).length,
    free: data.products.filter((p) => p.stock === null || p.stock === undefined).length,
  }), [data.products, threshold])

  const list = useMemo(() => data.products.filter((p) => {
    if (!matchProduct(p, q)) return false
    if (filter === 'low') return isLow(p, threshold)
    if (filter === 'out') return isOut(p)
    if (filter === 'free') return p.stock === null || p.stock === undefined
    return true
  }), [data.products, q, filter, threshold])

  const saveThreshold = async () => {
    setThrBusy(true)
    try {
      const r = await api('settings.save', { values: { low_stock: String(Math.max(0, Math.floor(Number(thr) || 0))) } })
      patchData((d) => ({ ...d, settings: r.settings, lowStock: Number(r.settings.low_stock) }))
      toast('تم حفظ حد التنبيه')
    } catch (e) { toast(errMessage(e), 'err') } finally { setThrBusy(false) }
  }

  return (
    <div>
      {(counts.low > 0 || counts.out > 0) && (
        <div className="mb-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm p-3 flex items-start gap-2">
          <AlertTriangle size={17} className="shrink-0 mt-0.5" />
          <span>{counts.out > 0 && <b>{counts.out} منتج نفد</b>}{counts.out > 0 && counts.low > 0 && ' · '}{counts.low > 0 && <b>{counts.low} منتج قارب على النفاد</b>} — حدّث الكميات.</span>
        </div>
      )}

      <div className="relative">
        <Search size={18} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث في المنتجات" className={`${inputCls} pr-11`} />
      </div>

      <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">
        {[['all', 'الكل'], ['low', `منخفض (${counts.low})`], ['out', `نافد (${counts.out})`], ['free', `غير محدود (${counts.free})`]].map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={`shrink-0 h-9 px-3.5 rounded-full text-sm font-semibold whitespace-nowrap ${filter === k ? 'bg-primary text-white' : 'bg-white border border-stone-200 text-stone-600'}`}>{l}</button>
        ))}
      </div>

      <div className="mt-3 rounded-2xl bg-white border border-stone-200 p-3 flex items-center gap-2">
        <span className="text-sm text-stone-600 flex-1">نبّهني عندما تصل الكمية إلى</span>
        <input value={thr} onChange={(e) => setThr(e.target.value)} inputMode="numeric" dir="ltr" className="w-16 h-10 rounded-xl border-2 border-stone-200 text-center outline-none focus:border-primary" />
        <button onClick={saveThreshold} disabled={thrBusy} className="h-10 px-3.5 rounded-xl bg-stone-100 text-stone-700 font-semibold text-sm flex items-center gap-1.5 disabled:opacity-50">
          {thrBusy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} حفظ
        </button>
      </div>

      <div className="mt-3 space-y-2">
        {list.length === 0 && <p className="text-center text-stone-400 py-8">لا منتجات.</p>}
        {list.map((p) => <StockRow key={p.id} p={p} threshold={threshold} patchData={patchData} toast={toast} onChanged={onChanged} />)}
      </div>
    </div>
  )
}

function StockRow({ p, threshold, patchData, toast, onChanged }) {
  const [val, setVal] = useState(p.stock === null || p.stock === undefined ? '' : String(p.stock))
  const [busy, setBusy] = useState(false)
  const dirty = val !== (p.stock === null || p.stock === undefined ? '' : String(p.stock))

  const commit = async (v) => {
    setBusy(true)
    try {
      const r = await api('stock.set', { id: p.id, stock: v })
      patchData((d) => ({ ...d, products: d.products.map((x) => (x.id === p.id ? { ...x, stock: r.stock } : x)) }))
      setVal(r.stock === null ? '' : String(r.stock))
      onChanged?.()
    } catch (e) { toast(errMessage(e), 'err') } finally { setBusy(false) }
  }

  const step = (d) => {
    const cur = val === '' ? 0 : Number(val) || 0
    const n = Math.max(0, cur + d)
    setVal(String(n))
    commit(String(n))
  }

  const low = isLow(p, threshold)
  const out = isOut(p)

  return (
    <div className={`rounded-2xl bg-white border p-2.5 flex items-center gap-2.5 ${out ? 'border-red-200' : low ? 'border-amber-300' : 'border-stone-200'}`}>
      <ProductImage src={p.image} alt={p.name} iconSize={20} className="w-14 h-14 rounded-xl shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-display font-semibold text-stone-800 truncate">{p.name}</p>
        <p className={`text-xs font-semibold ${out ? 'text-red-600' : low ? 'text-amber-700' : 'text-stone-400'}`}>{out ? 'نفد' : low ? 'قارب على النفاد' : p.stock === null || p.stock === undefined ? 'غير محدود' : 'متوفر'}</p>
      </div>
      <button onClick={() => step(-1)} disabled={busy || val === ''} aria-label="إنقاص" className="w-9 h-9 rounded-xl bg-stone-100 flex items-center justify-center disabled:opacity-40"><Minus size={16} /></button>
      <input
        value={val}
        onChange={(e) => setVal(e.target.value.replace(/[^\d]/g, ''))}
        onKeyDown={(e) => { if (e.key === 'Enter') commit(val) }}
        placeholder="∞"
        inputMode="numeric"
        dir="ltr"
        aria-label={`كمية ${p.name}`}
        className="w-14 h-10 rounded-xl border-2 border-stone-200 text-center font-bold outline-none focus:border-primary"
      />
      <button onClick={() => step(1)} disabled={busy} aria-label="زيادة" className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center disabled:opacity-40"><Plus size={16} /></button>
      {dirty && (
        <button onClick={() => commit(val)} disabled={busy} aria-label="حفظ الكمية" className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center">
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
        </button>
      )}
    </div>
  )
}

/* ---------------------------- العروض ---------------------------- */
const offerState = (p) => (p.oldPrice && p.oldPrice > p.price ? (offerExpiredLocal(p) ? 'expired' : 'active') : 'none')
const offerExpiredLocal = (p) => !!p.offerUntil && offerExpired(p.offerUntil)

function OffersPanel({ data, patchData, toast, onChanged }) {
  const currency = data.settings.currency || ''
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState(null)
  const withOffer = data.products.filter((p) => offerState(p) !== 'none')
  const others = useMemo(() => data.products.filter((p) => offerState(p) === 'none' && matchProduct(p, q)), [data.products, q])

  const save = async (p, price, oldPrice, until) => {
    const r = await api('product.save', { product: { ...p, price, oldPrice: oldPrice ?? '', offerUntil: until || '' } })
    patchData((d) => ({ ...d, products: d.products.map((x) => (x.id === r.product.id ? r.product : x)) }))
    onChanged?.()
    return r.product
  }

  const endOffer = async (p) => {
    try { await save(p, p.oldPrice, '', ''); toast('انتهى العرض وعاد السعر الأصلي') } catch (e) { toast(errMessage(e), 'err') }
  }

  return (
    <div>
      <p className="text-sm text-stone-500 mb-3">العرض يظهر للعملاء بالسعر الجديد مع السعر القديم مشطوباً وشارة نسبة الخصم. بعد تاريخ الانتهاء يعود السعر الأصلي تلقائياً.</p>

      {withOffer.length > 0 && (
        <div className="space-y-2 mb-4">
          <h3 className="font-display font-bold text-stone-800 flex items-center gap-2"><BadgePercent size={18} className="text-red-600" /> عروض حالية</h3>
          {withOffer.map((p) => {
            const st = offerState(p)
            const pct = Math.round((1 - p.price / p.oldPrice) * 100)
            return (
              <div key={p.id} className="rounded-2xl bg-white border border-stone-200 p-2.5 flex items-center gap-2.5">
                <ProductImage src={p.image} alt={p.name} iconSize={20} className="w-14 h-14 rounded-xl shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="font-display font-semibold text-stone-800 truncate">{p.name}</p>
                  <p className="text-sm"><b className="text-red-600">{fmt(p.price)}</b> <span className="line-through text-stone-400 text-xs">{fmt(p.oldPrice)}</span> <span className="text-xs text-stone-500">{currency}</span></p>
                  <p className="text-xs text-stone-500">{st === 'expired' ? <b className="text-amber-700">انتهى بتاريخ {p.offerUntil}</b> : <>خصم {pct}%{p.offerUntil ? ` · حتى ${p.offerUntil}` : ' · بدون تاريخ انتهاء'}</>}</p>
                </div>
                <div className="flex flex-col gap-1.5 shrink-0">
                  <button onClick={() => setEditing(p)} className="h-8 px-3 rounded-lg bg-stone-100 text-stone-700 text-xs font-semibold">تعديل</button>
                  <button onClick={() => endOffer(p)} className="h-8 px-3 rounded-lg bg-red-50 text-red-700 text-xs font-semibold">إنهاء</button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <h3 className="font-display font-bold text-stone-800 mb-2">إضافة عرض لمنتج</h3>
      <div className="relative">
        <Search size={18} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث عن المنتج" className={`${inputCls} pr-11`} />
      </div>
      <div className="mt-2 space-y-2">
        {others.slice(0, 30).map((p) => (
          <button key={p.id} onClick={() => setEditing(p)} className="w-full text-right rounded-2xl bg-white border border-stone-200 p-2.5 flex items-center gap-2.5 hover:bg-stone-50">
            <ProductImage src={p.image} alt={p.name} iconSize={20} className="w-12 h-12 rounded-xl shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-stone-800 truncate">{p.name}</span>
              <span className="block text-sm text-primary font-bold">{fmt(p.price)} <span className="text-xs font-medium">{currency}</span></span>
            </span>
            <span className="h-8 px-3 rounded-lg bg-red-50 text-red-700 text-xs font-bold flex items-center shrink-0">+ عرض</span>
          </button>
        ))}
        {others.length === 0 && <p className="text-center text-stone-400 py-6">لا منتجات.</p>}
      </div>

      {editing && <OfferForm product={editing} currency={currency} onClose={() => setEditing(null)} onSave={save} toast={toast} />}
    </div>
  )
}

function OfferForm({ product, currency, onClose, onSave, toast }) {
  const hasOffer = product.oldPrice && product.oldPrice > product.price
  const original = hasOffer ? product.oldPrice : product.price
  const [price, setPrice] = useState(hasOffer ? String(product.price) : '')
  const [until, setUntil] = useState(product.offerUntil || '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const n = Number(String(price).replace(/,/g, ''))
  const valid = isFinite(n) && n > 0 && n < original
  const pct = valid ? Math.round((1 - n / original) * 100) : 0

  const submit = async () => {
    setErr('')
    if (!valid) { setErr(`سعر العرض يجب أن يكون أقل من ${fmt(original)}.`); return }
    setBusy(true)
    try {
      await onSave({ ...product }, n, original, until)
      toast('تم حفظ العرض')
      onClose()
    } catch (e) { setErr(errMessage(e)); setBusy(false) }
  }

  return (
    <div className="fixed inset-0 z-40 bg-black/40 flex items-end md:items-center justify-center" onClick={busy ? undefined : onClose}>
      <div onClick={(e) => e.stopPropagation()} className="rise w-full md:max-w-md bg-white rounded-t-[2rem] md:rounded-[2rem] p-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)]">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display font-bold text-xl text-stone-800">{hasOffer ? 'تعديل العرض' : 'عرض جديد'}</h2>
          <button onClick={onClose} disabled={busy} aria-label="إغلاق" className="w-11 h-11 rounded-xl bg-stone-100 flex items-center justify-center"><X size={20} /></button>
        </div>
        <p className="font-semibold text-stone-800">{product.name}</p>
        <p className="text-sm text-stone-500">السعر الأصلي: <b>{fmt(original)} {currency}</b></p>

        <label className="block mt-3">
          <span className="text-sm text-stone-600 mb-1 block">سعر العرض</span>
          <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" dir="ltr" className={`${inputCls} text-right`} />
        </label>
        {valid && <p className="mt-1.5 text-sm font-bold text-red-600">خصم {pct}%</p>}

        <label className="block mt-3">
          <span className="text-sm text-stone-600 mb-1 block">ينتهي العرض في (اختياري)</span>
          <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} dir="ltr" className={`${inputCls} text-right`} />
        </label>
        {until && <button onClick={() => setUntil('')} className="mt-1 text-xs text-stone-500 hover:text-primary">بدون تاريخ انتهاء</button>}

        {err && <div className="mt-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm p-3 flex items-start gap-2"><AlertTriangle size={16} className="shrink-0 mt-0.5" /> {err}</div>}

        <button onClick={submit} disabled={busy} className="mt-4 w-full h-14 rounded-2xl bg-primary text-white font-display font-semibold text-lg flex items-center justify-center gap-2 disabled:opacity-60">
          {busy ? <><Loader2 size={18} className="animate-spin" /> جاري الحفظ...</> : <><Save size={19} /> حفظ العرض</>}
        </button>
      </div>
    </div>
  )
}
