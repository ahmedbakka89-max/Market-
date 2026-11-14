import { useMemo, useRef, useState } from 'react'
import {
  Plus, Pencil, Trash2, Search, X, Eye, EyeOff, ImagePlus, Loader2, ChevronUp, ChevronDown, Check, AlertTriangle, Save, Camera,
} from 'lucide-react'
import ProductImage from './ProductImage'
import { api, compressImage, errMessage } from './scriptApi'
import { fmt, normCat, matchProduct } from './store'

const inputCls = 'w-full h-12 rounded-2xl border-2 border-stone-200 bg-white px-4 text-base outline-none focus:border-primary transition'

/* =============================== المنتجات =============================== */
export function ProductsTab({ data, patchData, toast, onChanged }) {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [editing, setEditing] = useState(null) // null | {} (جديد) | منتج
  const currency = data.settings.currency || ''

  const list = useMemo(() => {
    return data.products.filter((p) => {
      if (cat !== 'all' && normCat(p.category) !== cat) return false
      return matchProduct(p, q)
    })
  }, [data.products, q, cat])

  const cats = useMemo(() => {
    const seen = new Map()
    data.categories.forEach((c) => seen.set(normCat(c), c))
    data.products.forEach((p) => { if (p.category && !seen.has(normCat(p.category))) seen.set(normCat(p.category), p.category) })
    return [...seen.entries()]
  }, [data.categories, data.products])

  const upsert = (product) => {
    patchData((d) => {
      const exists = d.products.some((p) => p.id === product.id)
      return { ...d, products: exists ? d.products.map((p) => (p.id === product.id ? product : p)) : [...d.products, product] }
    })
  }

  const toggle = async (p) => {
    try {
      const r = await api('product.save', { product: { ...p, available: !p.available } })
      upsert(r.product)
      onChanged?.()
      toast(r.product.available ? 'المنتج متوفر الآن' : 'تم إخفاء المنتج عن العملاء')
    } catch (e) { toast(errMessage(e), 'err') }
  }

  return (
    <div>
      <div className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <Search size={18} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث في المنتجات" className={`${inputCls} pr-11`} />
        </div>
        <button
          onClick={() => setEditing({})}
          className="shrink-0 h-12 px-4 rounded-2xl bg-primary text-white font-display font-semibold flex items-center gap-1.5 active:scale-[0.97]"
        >
          <Plus size={18} /> منتج
        </button>
      </div>

      <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">
        {[['all', 'الكل'], ...cats].map(([key, label]) => (
          <button
            key={key}
            onClick={() => setCat(key)}
            className={`shrink-0 h-9 px-3.5 rounded-full text-sm font-semibold whitespace-nowrap ${cat === key ? 'bg-primary text-white' : 'bg-white border border-stone-200 text-stone-600'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <p className="mt-3 text-xs text-stone-500">
        {list.length} من {data.products.length} منتج · المخفية: {data.products.filter((p) => !p.available).length}
      </p>

      <div className="mt-2 space-y-2.5">
        {list.length === 0 && (
          <div className="rounded-3xl bg-white border-2 border-dashed border-stone-200 py-10 px-4 text-center text-stone-500">
            {data.products.length === 0 ? 'لا توجد منتجات بعد. اضغط "+ منتج" لإضافة أول منتج.' : 'لا نتائج.'}
          </div>
        )}
        {list.map((p) => (
          <div key={p.id} className={`rounded-2xl bg-white border border-stone-200 p-2.5 flex items-center gap-3 ${p.available ? '' : 'opacity-60'}`}>
            <ProductImage src={p.image} alt={p.name} iconSize={22} className="w-16 h-16 rounded-xl shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-display font-semibold text-stone-800 truncate">{p.name}</p>
              <p className="text-sm text-primary font-bold">{fmt(p.price)} <span className="text-xs font-medium">{currency}</span>{p.unit && <span className="text-xs text-stone-400 font-medium"> / {p.unit}</span>}</p>
              <p className="text-xs text-stone-400 truncate">{p.category || 'بدون تصنيف'}
                {p.oldPrice > p.price && <span className="mr-1.5 px-1.5 py-0.5 rounded bg-red-50 text-red-600 font-bold">عرض</span>}
                {p.stock !== null && p.stock !== undefined && <span className={`mr-1.5 px-1.5 py-0.5 rounded font-bold ${p.stock <= 0 ? 'bg-red-50 text-red-600' : p.stock <= (data.lowStock ?? 5) ? 'bg-amber-50 text-amber-700' : 'bg-stone-100 text-stone-500'}`}>{p.stock <= 0 ? 'نفد' : `متبقي ${p.stock}`}</span>}
              </p>
            </div>
            <button
              onClick={() => toggle(p)}
              aria-label={p.available ? 'إخفاء' : 'إظهار'}
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${p.available ? 'bg-primary/10 text-primary' : 'bg-stone-100 text-stone-400'}`}
            >
              {p.available ? <Eye size={18} /> : <EyeOff size={18} />}
            </button>
            <button onClick={() => setEditing(p)} aria-label="تعديل" className="w-10 h-10 rounded-xl bg-stone-100 text-stone-700 hover:bg-stone-200 flex items-center justify-center shrink-0">
              <Pencil size={17} />
            </button>
          </div>
        ))}
      </div>

      {editing && (
        <ProductForm
          product={editing}
          categories={data.categories}
          onClose={() => setEditing(null)}
          onSaved={(p) => { upsert(p); setEditing(null); onChanged?.(); toast('تم الحفظ — يظهر للعملاء عند المزامنة') }}
          onDeleted={(id) => {
            patchData((d) => ({ ...d, products: d.products.filter((x) => x.id !== id) }))
            setEditing(null); onChanged?.(); toast('تم حذف المنتج')
          }}
          toast={toast}
        />
      )}
    </div>
  )
}

function ProductForm({ product, categories, onClose, onSaved, onDeleted, toast }) {
  const isNew = !product.id
  const [f, setF] = useState({
    name: product.name || '',
    category: product.category || '',
    price: product.price ?? '',
    unit: product.unit || '',
    description: product.description || '',
    image: product.image || '',
    available: product.available !== false,
    stock: product.stock === null || product.stock === undefined ? '' : String(product.stock),
    oldPrice: product.oldPrice ? String(product.oldPrice) : '',
    offerUntil: product.offerUntil || '',
  })
  const [newImg, setNewImg] = useState(null) // { dataUrl, base64, mime, bytes }
  const [busy, setBusy] = useState('')
  const [errMsg, setErrMsg] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)
  const fileRef = useRef(null)
  const camRef = useRef(null)
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))

  const catOptions = useMemo(() => {
    const list = [...categories]
    if (f.category && !list.some((c) => normCat(c) === normCat(f.category))) list.push(f.category)
    return list
  }, [categories, f.category])

  const pickImage = async (e) => {
    const file = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!file) return
    setErrMsg('')
    setBusy('compress')
    try {
      setNewImg(await compressImage(file, { maxSide: 900 }))
    } catch (err) {
      setErrMsg(errMessage(err))
    } finally {
      setBusy('')
    }
  }

  const save = async () => {
    setErrMsg('')
    if (!f.name.trim()) { setErrMsg('اكتب اسم المنتج.'); return }
    const price = Number(String(f.price).replace(/,/g, ''))
    if (!isFinite(price) || price < 0 || String(f.price).trim() === '') { setErrMsg('اكتب سعراً صحيحاً.'); return }
    const stockTxt = String(f.stock).trim()
    if (stockTxt !== '' && (!/^\d+$/.test(stockTxt))) { setErrMsg('الكمية عدد صحيح (اتركها فارغة لتكون غير محدودة).'); return }
    const oldTxt = String(f.oldPrice).trim()
    const oldN = oldTxt === '' ? null : Number(oldTxt.replace(/,/g, ''))
    if (oldTxt !== '' && (!isFinite(oldN) || oldN <= price)) { setErrMsg('السعر قبل الخصم يجب أن يكون أكبر من السعر الحالي.'); return }
    try {
      let image = f.image
      if (newImg) {
        setBusy('upload')
        const up = await api('image.upload', { data: newImg.base64, mime: newImg.mime, kind: 'p' })
        image = up.url
      }
      setBusy('save')
      const r = await api('product.save', {
        product: {
          id: product.id, name: f.name, category: f.category, price, unit: f.unit, description: f.description, image, available: f.available,
          stock: stockTxt, oldPrice: oldTxt, offerUntil: oldTxt ? f.offerUntil : '',
        },
      })
      onSaved(r.product)
    } catch (err) {
      setErrMsg(errMessage(err))
      setBusy('')
    }
  }

  const remove = async () => {
    setBusy('delete')
    try {
      await api('product.delete', { id: product.id })
      onDeleted(product.id)
    } catch (err) {
      setErrMsg(errMessage(err))
      setBusy('')
      setConfirmDel(false)
    }
  }

  const preview = newImg ? newImg.dataUrl : f.image
  const working = !!busy

  return (
    <div className="fixed inset-0 z-40 bg-black/40 flex items-end md:items-center justify-center" onClick={working ? undefined : onClose}>
      <div onClick={(e) => e.stopPropagation()} className="rise w-full md:max-w-lg max-h-[94vh] overflow-y-auto bg-white rounded-t-[2rem] md:rounded-[2rem] p-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)]">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold text-xl text-stone-800">{isNew ? 'منتج جديد' : 'تعديل المنتج'}</h2>
          <button onClick={onClose} disabled={working} aria-label="إغلاق" className="w-11 h-11 rounded-xl bg-stone-100 hover:bg-stone-200 flex items-center justify-center disabled:opacity-40"><X size={20} /></button>
        </div>

        <div className="flex items-center gap-3">
          <div className="w-24 h-24 rounded-2xl bg-stone-100 overflow-hidden shrink-0 flex items-center justify-center">
            {preview ? (
              newImg
                ? <img src={preview} alt="" className="w-full h-full object-cover" />
                : <ProductImage src={preview} alt="" className="w-full h-full" iconSize={28} />
            ) : <ImagePlus size={30} className="text-stone-300" />}
          </div>
          <div className="flex-1 min-w-0">
            <input ref={fileRef} type="file" accept="image/*" onChange={pickImage} className="hidden" />
            <input ref={camRef} type="file" accept="image/*" capture="environment" onChange={pickImage} className="hidden" />
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => fileRef.current?.click()}
                disabled={working}
                className="h-11 rounded-xl bg-primary/10 text-primary font-semibold text-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {busy === 'compress' ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={17} />}
                {preview ? 'تغيير' : 'المعرض'}
              </button>
              <button
                onClick={() => camRef.current?.click()}
                disabled={working}
                className="h-11 rounded-xl bg-stone-100 text-stone-700 font-semibold text-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Camera size={17} /> الكاميرا
              </button>
            </div>
            {preview && (
              <button onClick={() => { setNewImg(null); set('image', '') }} disabled={working} className="mt-1.5 text-xs text-stone-500 hover:text-red-600">إزالة الصورة</button>
            )}
            {newImg && <p className="mt-1 text-xs text-stone-400">ستُضغط وتُرفع عند الحفظ ({Math.round(newImg.bytes / 1024)} ك.ب)</p>}
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="text-sm text-stone-600 mb-1 block">الاسم <span className="text-red-500">*</span></span>
            <input value={f.name} onChange={(e) => set('name', e.target.value)} maxLength={120} className={inputCls} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-sm text-stone-600 mb-1 block">السعر <span className="text-red-500">*</span></span>
              <input value={f.price} onChange={(e) => set('price', e.target.value)} inputMode="decimal" dir="ltr" className={`${inputCls} text-right`} />
            </label>
            <label className="block">
              <span className="text-sm text-stone-600 mb-1 block">الوحدة</span>
              <input value={f.unit} onChange={(e) => set('unit', e.target.value)} maxLength={20} placeholder="كغ، علبة، لتر" className={inputCls} />
            </label>
          </div>
          <label className="block">
            <span className="text-sm text-stone-600 mb-1 block">التصنيف</span>
            <select value={f.category} onChange={(e) => set('category', e.target.value)} className={`${inputCls} appearance-none`}>
              <option value="">— بدون تصنيف —</option>
              {catOptions.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-sm text-stone-600 mb-1 block">الوصف</span>
            <textarea value={f.description} onChange={(e) => set('description', e.target.value)} maxLength={500} rows={2} className="w-full rounded-2xl border-2 border-stone-200 px-4 py-3 text-base outline-none focus:border-primary resize-none" />
          </label>
          <div className="rounded-2xl bg-stone-50 border border-stone-200 p-3 space-y-3">
            <p className="text-xs font-semibold text-stone-500">المخزون والعروض (اختياري)</p>
            <label className="block">
              <span className="text-sm text-stone-600 mb-1 block">الكمية المتوفرة</span>
              <input value={f.stock} onChange={(e) => set('stock', e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" dir="ltr" placeholder="فارغ = غير محدودة" className={`${inputCls} text-right`} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-sm text-stone-600 mb-1 block">السعر قبل الخصم</span>
                <input value={f.oldPrice} onChange={(e) => set('oldPrice', e.target.value)} inputMode="decimal" dir="ltr" placeholder="للعروض فقط" className={`${inputCls} text-right`} />
              </label>
              <label className="block">
                <span className="text-sm text-stone-600 mb-1 block">ينتهي العرض</span>
                <input type="date" value={f.offerUntil} onChange={(e) => set('offerUntil', e.target.value)} disabled={!String(f.oldPrice).trim()} dir="ltr" className={`${inputCls} text-right disabled:opacity-40`} />
              </label>
            </div>
          </div>
          <button
            type="button"
            onClick={() => set('available', !f.available)}
            className={`w-full h-12 rounded-2xl border-2 font-semibold flex items-center justify-center gap-2 ${f.available ? 'border-primary/30 bg-primary/5 text-primary' : 'border-stone-200 bg-stone-50 text-stone-500'}`}
          >
            {f.available ? <><Eye size={18} /> متوفر — يظهر للعملاء</> : <><EyeOff size={18} /> مخفي عن العملاء</>}
          </button>
        </div>

        {errMsg && (
          <div className="mt-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm p-3 flex items-start gap-2">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" /> {errMsg}
          </div>
        )}

        <button
          onClick={save}
          disabled={working}
          className="mt-4 w-full h-14 rounded-2xl bg-primary text-white font-display font-semibold text-lg flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.98]"
        >
          {busy === 'upload' ? <><Loader2 size={20} className="animate-spin" /> جاري رفع الصورة...</>
            : busy === 'save' ? <><Loader2 size={20} className="animate-spin" /> جاري الحفظ...</>
            : <><Save size={20} /> حفظ</>}
        </button>

        {!isNew && (
          confirmDel ? (
            <div className="mt-3 flex gap-2">
              <button onClick={remove} disabled={working} className="flex-1 h-12 rounded-2xl bg-red-600 text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
                {busy === 'delete' ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} تأكيد الحذف
              </button>
              <button onClick={() => setConfirmDel(false)} disabled={working} className="h-12 px-5 rounded-2xl bg-stone-100 text-stone-700 font-semibold">إلغاء</button>
            </div>
          ) : (
            <button onClick={() => setConfirmDel(true)} disabled={working} className="mt-3 w-full h-11 rounded-2xl text-red-600 text-sm font-semibold hover:bg-red-50 flex items-center justify-center gap-1.5">
              <Trash2 size={16} /> حذف المنتج
            </button>
          )
        )}
      </div>
    </div>
  )
}

/* =============================== التصنيفات =============================== */
export function CategoriesTab({ data, patchData, toast, onChanged }) {
  const [items, setItems] = useState(() => data.categories.map((name) => ({ name, orig: name })))
  const [newName, setNewName] = useState('')
  const [busy, setBusy] = useState(false)
  const [errMsg, setErrMsg] = useState('')

  const counts = useMemo(() => {
    const m = {}
    data.products.forEach((p) => { const k = normCat(p.category); if (k) m[k] = (m[k] || 0) + 1 })
    return m
  }, [data.products])

  const dirty = useMemo(() => {
    if (items.length !== data.categories.length) return true
    return items.some((it, i) => it.name !== data.categories[i])
  }, [items, data.categories])

  const countOf = (it) => (it.orig ? counts[normCat(it.orig)] || 0 : 0)
  const move = (i, d) => setItems((a) => { const b = [...a]; const j = i + d; if (j < 0 || j >= b.length) return a; [b[i], b[j]] = [b[j], b[i]]; return b })
  const rename = (i, name) => setItems((a) => a.map((it, k) => (k === i ? { ...it, name } : it)))
  const remove = (i) => setItems((a) => a.filter((_, k) => k !== i))
  const add = () => {
    const n = newName.replace(/\s+/g, ' ').trim()
    if (!n) return
    if (/[,،]/.test(n)) { setErrMsg('اسم التصنيف لا يحتوي فاصلة.'); return }
    if (items.some((it) => normCat(it.name) === normCat(n))) { setErrMsg('هذا التصنيف موجود.'); return }
    setErrMsg('')
    setItems((a) => [...a, { name: n, orig: null }])
    setNewName('')
  }

  const save = async () => {
    setErrMsg('')
    const renames = {}
    items.forEach((it) => { if (it.orig && it.name.trim() && it.name.trim() !== it.orig) renames[it.orig] = it.name.trim() })
    setBusy(true)
    try {
      const r = await api('categories.save', { list: items.map((it) => it.name.trim()), renames })
      patchData((d) => ({
        ...d,
        categories: r.categories,
        products: d.products.map((p) => {
          const hit = Object.keys(renames).find((o) => normCat(o) === normCat(p.category))
          return hit ? { ...p, category: renames[hit] } : p
        }),
      }))
      setItems(r.categories.map((name) => ({ name, orig: name })))
      onChanged?.()
      toast('تم حفظ التصنيفات')
    } catch (e) {
      setErrMsg(errMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <p className="text-sm text-stone-500 mb-3">رتّب التصنيفات بالأسهم، وغيّر الاسم مباشرة (تتحدث منتجاته تلقائياً). لا يمكن حذف تصنيف فيه منتجات.</p>
      <div className="space-y-2">
        {items.map((it, i) => {
          const n = countOf(it)
          return (
            <div key={it.orig || `new-${i}-${it.name}`} className="rounded-2xl bg-white border border-stone-200 p-2 flex items-center gap-2">
              <div className="flex flex-col">
                <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="أعلى" className="w-8 h-6 text-stone-400 hover:text-primary disabled:opacity-25 flex items-center justify-center"><ChevronUp size={18} /></button>
                <button onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="أسفل" className="w-8 h-6 text-stone-400 hover:text-primary disabled:opacity-25 flex items-center justify-center"><ChevronDown size={18} /></button>
              </div>
              <input
                value={it.name}
                onChange={(e) => rename(i, e.target.value)}
                maxLength={40}
                className="flex-1 min-w-0 h-11 rounded-xl border border-transparent bg-stone-50 px-3 font-semibold text-stone-800 outline-none focus:border-primary focus:bg-white"
              />
              <span className="text-xs text-stone-400 shrink-0 w-14 text-center">{n} منتج</span>
              <button
                onClick={() => remove(i)}
                disabled={n > 0}
                aria-label="حذف"
                title={n > 0 ? 'فيه منتجات' : 'حذف'}
                className="w-10 h-10 rounded-xl flex items-center justify-center text-red-500 hover:bg-red-50 disabled:opacity-25 disabled:hover:bg-transparent shrink-0"
              >
                <Trash2 size={17} />
              </button>
            </div>
          )
        })}
      </div>

      <div className="mt-3 flex gap-2">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') add() }}
          placeholder="تصنيف جديد"
          maxLength={40}
          className={`${inputCls} flex-1 min-w-0`}
        />
        <button onClick={add} className="h-12 px-4 rounded-2xl bg-primary/10 text-primary font-semibold flex items-center gap-1.5"><Plus size={18} /> إضافة</button>
      </div>

      {errMsg && (
        <div className="mt-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm p-3 flex items-start gap-2">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" /> {errMsg}
        </div>
      )}

      <button
        onClick={save}
        disabled={!dirty || busy}
        className="mt-4 w-full h-14 rounded-2xl bg-primary text-white font-display font-semibold text-lg flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.98]"
      >
        {busy ? <><Loader2 size={20} className="animate-spin" /> جاري الحفظ...</> : <><Check size={20} /> حفظ التصنيفات</>}
      </button>
    </div>
  )
}
