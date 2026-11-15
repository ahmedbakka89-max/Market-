import { useCallback, useEffect, useRef, useState } from 'react'
import {
  X, Lock, Eye, EyeOff, LogOut, Package, Tags, Palette, Cloud, Wallet, ClipboardList, Boxes, Loader2, AlertTriangle, Link2, Check, RefreshCw,
} from 'lucide-react'
import { api, errMessage, getScriptUrl, getToken, setScriptUrl, setToken, clearToken, isScriptUrl } from './scriptApi'
import { ProductsTab, CategoriesTab } from './AdminProducts'
import { OrdersTab } from './AdminOrders'
import { StockOffersTab, isLow, isOut } from './AdminStock'
import { IdentityTab, PaymentTab, SyncTab } from './AdminStore'

const TABS = [
  { key: 'orders', label: 'الطلبات', icon: ClipboardList },
  { key: 'products', label: 'المنتجات', icon: Package },
  { key: 'categories', label: 'التصنيفات', icon: Tags },
  { key: 'stock', label: 'المخزون والعروض', icon: Boxes },
  { key: 'identity', label: 'هوية المتجر', icon: Palette },
  { key: 'payment', label: 'الدفع والتوصيل', icon: Wallet },
  { key: 'sync', label: 'الربط والمزامنة', icon: Cloud },
]

export default function Admin({ onClose, onChanged }) {
  const [stage, setStage] = useState('boot') // boot | url | login | panel | error
  const [data, setData] = useState(null)
  const [tab, setTab] = useState('products')
  const [newOrders, setNewOrders] = useState(0)
  const [err, setErr] = useState('')
  const [toastMsg, setToastMsg] = useState(null)
  const toastTimer = useRef(0)

  const toast = useCallback((text, type = 'ok') => {
    setToastMsg({ text, type })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToastMsg(null), type === 'ok' ? 2200 : 4200)
  }, [])

  const refresh = useCallback(async () => {
    const d = await api('bootstrap')
    setData(d)
    setNewOrders(d.newOrders || 0)
    return d
  }, [])

  const enter = useCallback(async () => {
    setErr('')
    if (!getScriptUrl()) { setStage('url'); return }
    if (!getToken()) { setStage('login'); return }
    setStage('boot')
    try {
      const d = await refresh()
      // ننشر رابط السكربت بالإعدادات (علناً) ليسجّل تطبيق كل عميل طلباته دون ضبط يدوي
      const mine = getScriptUrl()
      if (mine && d.settings.script_url !== mine) {
        api('settings.save', { values: { script_url: mine } })
          .then((r) => setData((x) => (x ? { ...x, settings: r.settings } : x)))
          .catch(() => { /* سكربت قديم: يُحدَّث لاحقاً */ })
      }
      if (d.newOrders > 0) setTab('orders')
      setStage('panel')
    } catch (e) {
      if (e.code === 'AUTH' || e.code === 'NO_URL') setStage(e.code === 'AUTH' ? 'login' : 'url')
      else { setErr(errMessage(e)); setStage('error') }
    }
  }, [refresh])

  useEffect(() => { enter() }, [enter])

  const logout = async () => {
    try { await api('logout') } catch { /* حتى لو فشل نحذف الجلسة محلياً */ }
    clearToken()
    setData(null)
    setStage('login')
  }

  const patchData = useCallback((fn) => setData((d) => (d ? fn(d) : d)), [])

  const badge = (key) => {
    if (!data) return 0
    if (key === 'orders') return newOrders
    if (key === 'stock') return data.products.filter((p) => isOut(p) || isLow(p, data.lowStock ?? 5)).length
    return 0
  }

  return (
    <div className="h-full flex flex-col bg-[rgb(var(--color-bg))]">
      <header className="shrink-0 bg-white border-b border-stone-200 pt-[env(safe-area-inset-top)]">
        <div className="max-w-3xl mx-auto w-full px-4 h-16 flex items-center gap-3">
          <button onClick={onClose} aria-label="إغلاق" className="w-11 h-11 rounded-xl bg-stone-100 hover:bg-stone-200 flex items-center justify-center shrink-0">
            <X size={20} />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="font-display font-bold text-lg text-stone-800 leading-tight">لوحة التحكم</h1>
            {stage === 'panel' && data && (
              <p className="text-xs text-stone-500 truncate">
                {data.settings.store_name || 'أيلول للتسوق'}{data.storeId ? ` · ${data.storeId}` : ''}
              </p>
            )}
          </div>
          {stage === 'panel' && (
            <button onClick={logout} className="h-10 px-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-sm font-semibold flex items-center gap-1.5 shrink-0">
              <LogOut size={16} /> خروج
            </button>
          )}
        </div>
        {stage === 'panel' && (
          <nav className="max-w-3xl mx-auto w-full px-4 pb-3 flex gap-2 overflow-x-auto no-scrollbar">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`shrink-0 h-10 px-4 rounded-full text-sm font-semibold flex items-center gap-1.5 transition ${
                  tab === t.key ? 'bg-primary text-white shadow' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                <t.icon size={16} /> {t.label}
                {badge(t.key) > 0 && <span className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center ${tab === t.key ? 'bg-white/25 text-white' : t.key === 'orders' ? 'bg-amber-500 text-white' : 'bg-red-500 text-white'}`}>{badge(t.key)}</span>}
              </button>
            ))}
          </nav>
        )}
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-3xl mx-auto w-full px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))]">
          {stage === 'boot' && (
            <div className="py-20 flex flex-col items-center gap-3 text-stone-500">
              <Loader2 size={30} className="animate-spin text-primary" /> جاري التحميل...
            </div>
          )}

          {stage === 'error' && (
            <div className="rounded-3xl bg-white border border-red-200 p-5 text-center">
              <AlertTriangle size={30} className="mx-auto text-red-500" />
              <p className="mt-2 text-stone-700">{err}</p>
              <div className="mt-4 flex gap-2 justify-center">
                <button onClick={enter} className="h-11 px-5 rounded-2xl bg-primary text-white font-semibold flex items-center gap-2"><RefreshCw size={16} /> إعادة المحاولة</button>
                <button onClick={() => setStage('url')} className="h-11 px-5 rounded-2xl bg-stone-100 text-stone-700 font-semibold">تغيير الرابط</button>
              </div>
            </div>
          )}

          {stage === 'url' && <UrlStep onDone={() => setStage('login')} />}

          {stage === 'login' && <LoginStep onDone={enter} onChangeUrl={() => setStage('url')} />}

          {stage === 'panel' && data && (
            <>
              {tab === 'orders' && <OrdersTab data={data} toast={toast} onCounts={setNewOrders} />}
              {tab === 'products' && <ProductsTab data={data} patchData={patchData} toast={toast} onChanged={onChanged} />}
              {tab === 'categories' && <CategoriesTab data={data} patchData={patchData} toast={toast} onChanged={onChanged} />}
              {tab === 'stock' && <StockOffersTab data={data} patchData={patchData} toast={toast} onChanged={onChanged} />}
              {tab === 'identity' && <IdentityTab data={data} patchData={patchData} toast={toast} onChanged={onChanged} />}
              {tab === 'payment' && <PaymentTab data={data} patchData={patchData} toast={toast} onChanged={onChanged} />}
              {tab === 'sync' && (
                <SyncTab
                  data={data}
                  patchData={patchData}
                  toast={toast}
                  onChanged={onChanged}
                  refresh={refresh}
                  onUrlChanged={() => { setData(null); setStage('login') }}
                />
              )}
            </>
          )}
        </div>
      </main>

      {toastMsg && (
        <div
          role="status"
          className={`fixed z-50 left-1/2 -translate-x-1/2 bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] max-w-[90vw] px-4 py-3 rounded-2xl shadow-lg text-sm font-semibold flex items-center gap-2 rise ${
            toastMsg.type === 'ok' ? 'bg-stone-900 text-white' : 'bg-red-600 text-white'
          }`}
        >
          {toastMsg.type === 'ok' ? <Check size={16} /> : <AlertTriangle size={16} />}
          {toastMsg.text}
        </div>
      )}
    </div>
  )
}

/* ---------------- الخطوة 1: رابط السكربت ---------------- */
function UrlStep({ onDone }) {
  const [url, setUrl] = useState(getScriptUrl())
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const save = async () => {
    setMsg('')
    const v = url.trim()
    if (!isScriptUrl(v)) { setMsg('الرابط غير صحيح. يجب أن يبدأ بـ https://script.google.com/macros/s/ وينتهي بـ /exec'); return }
    setBusy(true)
    const prev = getScriptUrl()
    setScriptUrl(v)
    try {
      const r = await api('ping', {}, { auth: false, timeoutMs: 25000 })
      if (r.app !== 'aylul') throw new Error('هذا الرابط ليس سكربت المتجر.')
      onDone()
    } catch (e) {
      setScriptUrl(prev)
      setMsg(errMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-3xl bg-white border border-stone-200 p-5 rise">
      <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center"><Link2 size={26} /></div>
      <h2 className="mt-3 font-display font-bold text-xl text-stone-800">ربط المتجر بحسابك</h2>
      <p className="mt-1 text-sm text-stone-600 leading-relaxed">
        الصق رابط السكربت الذي حصلت عليه عند نشر تطبيق الويب (مرة واحدة فقط).
      </p>
      <ol className="mt-3 text-sm text-stone-600 leading-relaxed list-decimal pr-5 space-y-1">
        <li>افتح جدول Google Sheets الخاص بالمتجر ← الإضافات ← Apps Script.</li>
        <li>الصق ملف <span dir="ltr">Code.gs</span> واحفظ، ثم من قائمة "أيلول" في الجدول اختر "تعيين كلمة المرور".</li>
        <li>نشر ← عملية نشر جديدة ← تطبيق ويب (التنفيذ كـ: أنا، الوصول: أي شخص) ← انسخ الرابط.</li>
      </ol>
      <input
        dir="ltr"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://script.google.com/macros/s/.../exec"
        className="mt-4 w-full h-12 rounded-2xl border-2 border-stone-200 px-4 text-sm outline-none focus:border-primary"
      />
      {msg && <p className="mt-2 text-sm text-red-600">{msg}</p>}
      <button
        onClick={save}
        disabled={busy || !url.trim()}
        className="mt-4 w-full py-3.5 rounded-2xl bg-primary text-white font-display font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
      >
        {busy ? <><Loader2 size={18} className="animate-spin" /> جاري الاتصال...</> : 'متابعة'}
      </button>
    </div>
  )
}

/* ---------------- الخطوة 2: كلمة المرور ---------------- */
function LoginStep({ onDone, onChangeUrl }) {
  const [pw, setPw] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const submit = async (e) => {
    e?.preventDefault?.()
    if (!pw) return
    setBusy(true)
    setMsg('')
    try {
      const r = await api('login', { password: pw }, { auth: false })
      setToken(r.token)
      setPw('')
      onDone()
    } catch (err) {
      setMsg(errMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-3xl bg-white border border-stone-200 p-5 rise">
      <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center"><Lock size={26} /></div>
      <h2 className="mt-3 font-display font-bold text-xl text-stone-800">دخول صاحب المتجر</h2>
      <p className="mt-1 text-sm text-stone-600">اكتب كلمة المرور التي عيّنتها من قائمة "أيلول" في الجدول.</p>
      <div className="mt-4 relative">
        <input
          type={show ? 'text' : 'password'}
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') submit() }}
          autoComplete="current-password"
          placeholder="كلمة المرور"
          className="w-full py-3.5 rounded-2xl border-2 border-stone-200 pr-4 pl-12 text-base outline-none focus:border-primary"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? 'إخفاء' : 'إظهار'}
          className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-xl text-stone-500 hover:bg-stone-100 flex items-center justify-center"
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {msg && <p className="mt-2 text-sm text-red-600">{msg}</p>}
      <button
        onClick={submit}
        disabled={busy || !pw}
        className="mt-4 w-full py-3.5 rounded-2xl bg-primary text-white font-display font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
      >
        {busy ? <><Loader2 size={18} className="animate-spin" /> جاري الدخول...</> : 'دخول'}
      </button>
      <button onClick={onChangeUrl} className="mt-3 w-full text-sm text-stone-500 hover:text-primary">تغيير رابط السكربت</button>
    </div>
  )
}
