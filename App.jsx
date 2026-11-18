import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ShoppingCart, RefreshCw, WifiOff, X, AlertTriangle, Clock, Code2, Search, CloudRain, Droplet, Store } from 'lucide-react'
import DeveloperSheet from './DeveloperSheet'
import Admin from './Admin'
import { BRAND_CFG } from './config'
import { getToken } from './scriptApi'
import { flushOutbox } from './outbox'
import ProductImage from './ProductImage'
import { DEVELOPER } from './config'
import ProductCard from './ProductCard'
import CartPanel from './CartPanel'
import Checkout from './Checkout'
import SentScreen from './SentScreen'
import { readPending, clearPending } from './external'
import {
  loadProducts, loadSettings, normalizeSettings, missingSettings, buildCategories,
  readCache, writeCache, DEMO_PRODUCTS, fmt, fmtTime, matchProduct, BRAND, hexToTriplet, maxQty,
} from './store'

export default function App() {
  const [products, setProducts] = useState([])
  const [rawSettings, setRawSettings] = useState({})
  const [status, setStatus] = useState('loading') // loading | ready
  const [prodSource, setProdSource] = useState('') // live | cache | demo
  const [setSource, setSetSource] = useState('') // live | cache | none
  const [cacheTime, setCacheTime] = useState(0)
  const [errCode, setErrCode] = useState('')
  const [cart, setCart] = useState({})
  const [view, setView] = useState('shop')
  const [cartOpen, setCartOpen] = useState(false)
  const [activeCat, setActiveCat] = useState('')
  const [bump, setBump] = useState(0)
  const [devOpen, setDevOpen] = useState(false)
  const [adminOpen, setAdminOpen] = useState(false)
  const [pending, setPending] = useState(readPending)
  const [query, setQuery] = useState('')

  const scrollRef = useRef(null)
  const sectionRefs = useRef({})
  const chipRefs = useRef({})

  useEffect(() => {
    document.documentElement.dir = 'rtl'
    document.documentElement.lang = 'ar'
  }, [])

  const lastLoad = useRef(0)
  const load = useCallback(async (silent = false) => {
    if (silent !== true) setStatus('loading')
    setErrCode('')
    lastLoad.current = Date.now()
    const [p, s] = await Promise.allSettled([loadProducts(), loadSettings()])
    const cache = readCache()

    if (p.status === 'fulfilled') {
      setProducts(p.value)
      setProdSource('live')
      writeCache({ products: p.value, productsAt: Date.now() })
    } else if (cache && Array.isArray(cache.products)) {
      setProducts(cache.products)
      setProdSource('cache')
      setCacheTime(cache.productsAt || 0)
    } else {
      setProducts(DEMO_PRODUCTS)
      setProdSource('demo')
    }

    if (s.status === 'fulfilled') {
      setRawSettings(s.value)
      setSetSource('live')
      writeCache({ settings: s.value, settingsAt: Date.now() })
    } else if (cache && cache.settings && typeof cache.settings === 'object') {
      setRawSettings(cache.settings)
      setSetSource('cache')
    } else {
      setRawSettings({})
      setSetSource('none')
    }

    const err = p.status === 'rejected' ? p.reason : s.status === 'rejected' ? s.reason : null
    setErrCode(err?.code || '')
    setStatus('ready')
  }, [])

  useEffect(() => { load() }, [load])

  // إعادة تسجيل الطلبات المعلّقة (انقطاع سابق): عند الفتح وعودة الإنترنت وكل دقيقة
  useEffect(() => {
    const run = () => { flushOutbox() }
    run()
    const id = setInterval(run, 60000)
    window.addEventListener('online', run)
    return () => { clearInterval(id); window.removeEventListener('online', run) }
  }, [])

  // مزامنة تلقائية: عند عودة الإنترنت، وعند العودة للتطبيق بعد أكثر من دقيقة
  useEffect(() => {
    const onOnline = () => load(true)
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLoad.current > 60000) load(true)
    }
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])

  const settings = useMemo(() => normalizeSettings(rawSettings), [rawSettings])
  // اسم البرنامج من shop_name في الجدول
  useEffect(() => {
    if (settings.shopName) document.title = settings.shopName
  }, [settings.shopName])

  useEffect(() => {
    const root = document.documentElement
    if (settings.primaryColor) root.style.setProperty('--color-primary', hexToTriplet(settings.primaryColor))
    else root.style.removeProperty('--color-primary')
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', settings.primaryColor || '#2E6E48')
  }, [settings.primaryColor])

  const missing = useMemo(() => (setSource === 'none' ? [] : missingSettings(rawSettings)), [rawSettings, setSource])
  const demo = prodSource === 'demo'

  const categories = useMemo(() => buildCategories(products, settings.categories), [products, settings.categories])

  useEffect(() => {
    if (categories.length && !categories.find((c) => c.key === activeCat)) setActiveCat(categories[0].key)
  }, [categories, activeCat])

  const searching = query.trim().length > 0
  const results = useMemo(() => {
    if (!searching) return []
    const seen = new Set()
    const out = []
    for (const c of categories) {
      for (const p of c.items) {
        if (!seen.has(p.id) && matchProduct(p, query)) { seen.add(p.id); out.push(p) }
      }
    }
    return out
  }, [categories, query, searching])

  useEffect(() => { scrollRef.current?.scrollTo({ top: 0 }) }, [searching])

  useEffect(() => {
    if (!products.length) return
    const byId = new Map(products.map((p) => [p.id, p]))
    setCart((c) => {
      let changed = false
      const next = {}
      Object.keys(c).forEach((id) => {
        const p = byId.get(id)
        if (!p || p.soldOut) { changed = true; return }
        const q = Math.min(c[id], maxQty(p))
        if (q !== c[id]) changed = true
        next[id] = q
      })
      return changed ? next : c
    })
  }, [products])

  const items = useMemo(
    () => products.filter((p) => cart[p.id] > 0).map((p) => ({ product: p, qty: cart[p.id] })),
    [products, cart],
  )
  const count = items.reduce((a, i) => a + i.qty, 0)
  const subtotal = items.reduce((a, i) => a + i.qty * i.product.price, 0)

  const inc = (p) => {
    setCart((c) => {
      const cur = c[p.id] || 0
      if (p.soldOut || cur >= maxQty(p)) return c // لا يتجاوز المخزون المتوفر
      return { ...c, [p.id]: cur + 1 }
    })
    setBump((b) => b + 1)
  }
  const dec = (p) => setCart((c) => {
    const n = (c[p.id] || 0) - 1
    const next = { ...c }
    if (n <= 0) delete next[p.id]; else next[p.id] = n
    return next
  })

  const jumpTo = (key) => {
    const el = sectionRefs.current[key]
    const sc = scrollRef.current
    if (el && sc) sc.scrollTo({ top: el.offsetTop - 8, behavior: 'smooth' })
    setActiveCat(key)
  }

  const onScroll = () => {
    const sc = scrollRef.current
    if (!sc) return
    let current = categories[0]?.key
    for (const c of categories) {
      const el = sectionRefs.current[c.key]
      if (el && el.offsetTop - 40 <= sc.scrollTop) current = c.key
    }
    if (current && current !== activeCat) setActiveCat(current)
  }

  useEffect(() => {
    chipRefs.current[activeCat]?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [activeCat])

  if (pending) {
    return (
      <SentScreen
        message={pending.message}
        whatsapp={pending.whatsapp}
        method={pending.method}
        orderId={pending.orderId}
        reg={pending.clientId ? { state: pending.regState || (pending.orderId ? 'ok' : 'none'), reason: pending.regReason || '', clientId: pending.clientId } : null}
        onDone={() => { clearPending(); setPending(null) }}
      />
    )
  }

  if (adminOpen) {
    return <Admin onClose={() => setAdminOpen(false)} onChanged={() => load(true)} />
  }

  const goCheckout = () => { setCartOpen(false); setView('checkout') }

  if (view === 'checkout' && items.length) {
    return (
      <Checkout
        items={items}
        settings={settings}
        subtotal={subtotal}
        onBack={() => setView('shop')}
        onRefresh={() => load(true)}
        onDone={() => { setCart({}); setView('shop') }}
      />
    )
  }

  const cartProps = { items, settings, subtotal, onInc: inc, onDec: dec, onContinue: goCheckout, demo }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <header className="shrink-0 leaf-bg text-white pt-[env(safe-area-inset-top)] rounded-b-[2rem] shadow-lg shadow-primary/20 relative z-20 overflow-hidden">
        {BRAND_CFG.rain && <div className="rain" aria-hidden="true" />}
        <div className="relative max-w-6xl mx-auto w-full px-4 md:px-8 pt-4 pb-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-white text-primary shadow-sm flex items-center justify-center shrink-0 overflow-hidden">
                {settings.storeLogo
                  ? <ProductImage src={settings.storeLogo} alt="" contain iconSize={22} className="w-full h-full" />
                  : BRAND_CFG.rain ? <CloudRain size={27} /> : <Store size={26} />}
              </div>
              <div className="min-w-0">
                {settings.storeName ? (
                  <h1 className="font-brand text-[1.9rem] md:text-5xl text-white leading-none pt-1 drop-shadow-sm truncate">{settings.storeName}</h1>
                ) : (
                  <div className="flex items-end gap-2 leading-none">
                    <h1 className="font-brand text-[2.1rem] md:text-5xl text-white leading-none pt-1 drop-shadow-sm">{BRAND.name}</h1>
                    {BRAND.tag && (
                      <span className="font-display font-semibold text-sm md:text-base text-white/95 pb-1 flex items-center gap-1">
                        {BRAND_CFG.rain && <Droplet size={11} className="drop-bob fill-white" />}
                        {BRAND.tag}
                      </span>
                    )}
                  </div>
                )}
                <p className="text-white/80 text-xs md:text-sm mt-1 truncate">
                  {settings.storeDesc ? settings.storeDesc : (
                    <>
                      {settings.minOrder > 0 && `الحد الأدنى ${fmt(settings.minOrder)} ${settings.currency}`}
                      {settings.minOrder > 0 && settings.deliveryFee > 0 && ' · '}
                      {settings.deliveryFee > 0 && `التوصيل ${fmt(settings.deliveryFee)} ${settings.currency}`}
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setDevOpen(true)}
              className="h-10 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white/90 text-xs font-semibold flex items-center gap-1.5"
            >
              <Code2 size={15} /> المطور
            </button>
            <button
              onClick={() => setCartOpen(true)}
              aria-label="السلة"
              className="lg:hidden relative w-12 h-12 rounded-2xl bg-white/15 hover:bg-white/25 flex items-center justify-center"
            >
              <ShoppingCart size={22} />
              {count > 0 && (
                <span key={bump} className="pop absolute -top-1 -left-1 min-w-[22px] h-[22px] px-1 rounded-full bg-white text-primary shadow text-xs font-bold flex items-center justify-center">{count}</span>
              )}
            </button>
            </div>
          </div>

          {/* Search */}
          <div className="mt-4 relative">
            <Search size={20} className="absolute right-4 top-1/2 -translate-y-1/2 text-primary/60 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
              enterKeyHint="search"
              placeholder="ابحث عن منتج..."
              aria-label="بحث"
              className="w-full h-12 rounded-2xl bg-white text-stone-800 placeholder:text-stone-400 text-base pr-12 pl-12 shadow-sm outline-none focus:ring-2 focus:ring-white/70 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                aria-label="مسح البحث"
                className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20"
              >
                <X size={18} />
              </button>
            )}
          </div>

          {/* Category bar */}
          {status !== 'loading' && !searching && categories.length > 0 && (
            <nav className="mt-4 -mx-4 md:mx-0 px-4 md:px-0 flex gap-2 overflow-x-auto no-scrollbar">
              {categories.map((c) => (
                <button
                  key={c.key}
                  ref={(el) => { chipRefs.current[c.key] = el }}
                  onClick={() => jumpTo(c.key)}
                  className={`shrink-0 h-11 px-5 rounded-full font-semibold text-sm transition whitespace-nowrap ${
                    activeCat === c.key ? 'bg-white text-primary shadow' : 'text-white hover:bg-white/20 bg-white/10'
                  }`}
                >
                  {c.name}
                  {c.items.length > 0 && (
                    <span className={`mr-1.5 text-xs ${activeCat === c.key ? 'text-primary/60' : 'text-white/60'}`}>{c.items.length}</span>
                  )}
                </button>
              ))}
            </nav>
          )}
        </div>
      </header>

      <div className="flex-1 min-h-0 flex max-w-6xl mx-auto w-full">
        <main ref={scrollRef} onScroll={onScroll} className="flex-1 min-w-0 overflow-y-auto relative">
          <div className="px-4 md:px-8 pt-4 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] lg:pb-10">
            {status === 'ready' && prodSource === 'cache' && (
              <div className="rise mb-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-3 flex items-center gap-3">
                <WifiOff size={20} className="shrink-0" />
                <p className="flex-1 text-sm">
                  لا يوجد اتصال بالجدول — نعرض آخر بيانات محفوظة{cacheTime ? ` (${fmtTime(cacheTime)})` : ''}.
                </p>
                <button onClick={() => load()} className="h-10 px-3 rounded-xl bg-white border border-amber-200 text-sm font-semibold flex items-center gap-1.5 hover:bg-amber-100">
                  <RefreshCw size={15} /> تحديث
                </button>
              </div>
            )}

            {status === 'ready' && setSource === 'none' && (
              <div className="rise mb-4 bg-red-50 border border-red-200 text-red-800 rounded-2xl p-3 flex items-center gap-3">
                <AlertTriangle size={20} className="shrink-0" />
                <p className="flex-1 text-sm">تعذّرت قراءة ورقة الإعدادات — اسم المتجر والعملة والتوصيل ورقم واتساب غير متوفرة حالياً.</p>
                <button onClick={() => load()} className="h-10 px-3 rounded-xl bg-white border border-red-200 text-sm font-semibold flex items-center gap-1.5 hover:bg-red-100">
                  <RefreshCw size={15} /> إعادة
                </button>
              </div>
            )}

            {status === 'ready' && setSource === 'cache' && prodSource !== 'cache' && (
              <div className="rise mb-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-3 text-sm flex items-center gap-2">
                <AlertTriangle size={18} className="shrink-0" />
                تعذّرت قراءة ورقة الإعدادات الآن — نستخدم آخر إعدادات محفوظة.
              </div>
            )}

            {status === 'ready' && setSource !== 'none' && missing.length > 0 && !!getToken() && (
              <div className="rise mb-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-3 text-sm flex items-start gap-2">
                <AlertTriangle size={18} className="shrink-0 mt-0.5" />
                <span>
                  إعدادات فارغة أو غير موجودة في الجدول: <b dir="ltr">{missing.join(', ')}</b>
                </span>
              </div>
            )}

            {status === 'ready' && demo && (
              <div className="rise mb-5 bg-white border-2 border-red-100 rounded-3xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-start gap-3 flex-1">
                  <div className="w-11 h-11 rounded-2xl bg-red-50 text-red-500 flex items-center justify-center shrink-0"><WifiOff size={22} /></div>
                  <div>
                    <p className="font-display font-semibold text-stone-800">تعذّر تحميل المنتجات، حاول مجدداً</p>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {errCode === 'NOT_PUBLIC'
                        ? 'جدول البيانات غير متاح للعامة. المعروض أدناه بيانات تجريبية فقط.'
                        : 'المعروض أدناه بيانات تجريبية فقط.'}
                    </p>
                  </div>
                </div>
                <button onClick={() => load()} className="h-12 px-5 rounded-2xl bg-primary text-white font-semibold flex items-center justify-center gap-2 hover:brightness-110 active:scale-[0.97]">
                  <RefreshCw size={18} /> إعادة المحاولة
                </button>
              </div>
            )}

            {status === 'loading' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="bg-white rounded-3xl p-2.5">
                    <div className="aspect-square rounded-2xl bg-primary/10 animate-pulse" />
                    <div className="h-4 bg-stone-100 rounded mt-3 w-3/4 animate-pulse" />
                    <div className="h-5 bg-stone-100 rounded mt-2 w-1/2 animate-pulse" />
                    <div className="h-11 bg-primary/10 rounded-2xl mt-3 animate-pulse" />
                  </div>
                ))}
              </div>
            )}

            {status !== 'loading' && searching && (
              <section className={`mb-7 ${demo ? 'opacity-60' : ''}`}>
                <h2 className="font-display font-bold text-xl text-stone-800 mb-3 flex items-center gap-2">
                  <span className="w-1.5 h-6 rounded-full bg-primary" />
                  نتائج البحث
                  <span className="text-sm font-medium text-stone-400">({results.length})</span>
                </h2>
                {results.length === 0 ? (
                  <div className="rounded-3xl bg-white border-2 border-dashed border-primary/20 py-10 px-4 flex flex-col items-center gap-3 text-center">
                    <Search size={30} className="text-primary/50" />
                    <p className="font-display font-semibold text-stone-700">لا توجد نتائج لـ «{query.trim()}»</p>
                    <button onClick={() => setQuery('')} className="h-11 px-5 rounded-2xl bg-primary text-white font-semibold hover:brightness-110 active:scale-[0.97]">
                      مسح البحث
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-4">
                    {results.map((p, i) => (
                      <ProductCard
                        key={p.id}
                        product={p}
                        qty={cart[p.id] || 0}
                        currency={settings.currency}
                        onAdd={() => inc(p)}
                        onDec={() => dec(p)}
                        delay={Math.min(i, 8) * 40}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {status !== 'loading' && !searching && categories.map((c, ci) => (
              <section
                key={c.key}
                ref={(el) => { sectionRefs.current[c.key] = el }}
                className={`mb-7 ${demo ? 'opacity-60' : ''}`}
              >
                <h2 className="font-display font-bold text-xl text-stone-800 mb-3 flex items-center gap-2">
                  <span className="w-1.5 h-6 rounded-full bg-primary" />
                  {c.name}
                </h2>
                {c.items.length === 0 ? (
                  <div className="rounded-3xl border-2 border-dashed border-primary/20 bg-primary/5 py-7 px-4 flex items-center justify-center gap-3 text-primary">
                    <Clock size={22} className="shrink-0 opacity-70" />
                    <span className="font-display font-semibold text-lg">انتظرونا قريباً</span>
                  </div>
                ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-4">
                  {c.items.map((p, i) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      qty={cart[p.id] || 0}
                      currency={settings.currency}
                      onAdd={() => inc(p)}
                      onDec={() => dec(p)}
                      delay={ci === 0 ? Math.min(i, 8) * 50 : 0}
                    />
                  ))}
                </div>
                )}
              </section>
            ))}

            {status !== 'loading' && (
              <button
                onClick={() => setDevOpen(true)}
                className="mx-auto mt-2 h-11 px-4 rounded-full bg-primary/5 hover:bg-primary/10 text-primary/80 text-sm flex items-center gap-2"
              >
                <Code2 size={16} /> المطور: <span className="font-semibold">{DEVELOPER.name}</span>
              </button>
            )}
          </div>
        </main>

        {/* Desktop cart sidebar */}
        <aside className="hidden lg:flex w-96 shrink-0 p-6 pr-0 pl-8">
          <div className="w-full bg-white rounded-3xl p-5 shadow-[0_4px_24px_-12px_rgba(30,80,50,0.3)] flex flex-col max-h-full">
            <h2 className="font-display font-bold text-lg text-stone-800 mb-2 flex items-center gap-2">
              <ShoppingCart size={20} className="text-primary" /> السلة
              {count > 0 && <span className="text-sm font-medium text-stone-400">({count})</span>}
            </h2>
            <div className="flex-1 min-h-0"><CartPanel {...cartProps} /></div>
          </div>
        </aside>
      </div>

      {/* Mobile bottom cart bar */}
      {count > 0 && !cartOpen && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-20 px-4 pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] bg-gradient-to-t from-[rgb(var(--color-bg))] via-[rgb(var(--color-bg))]/90 to-transparent">
          <button
            onClick={() => setCartOpen(true)}
            className="rise w-full max-w-xl mx-auto h-16 rounded-2xl bg-primary text-white px-4 flex items-center justify-between shadow-xl shadow-primary/30 active:scale-[0.98] transition"
          >
            <span className="flex items-center gap-3">
              <span key={bump} className="pop w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center font-display font-bold">{count}</span>
              <span className="font-display font-semibold text-lg">عرض السلة</span>
            </span>
            <span className="font-display font-bold text-lg">{fmt(subtotal)} <span className="text-sm font-medium">{settings.currency}</span></span>
          </button>
        </div>
      )}

      {devOpen && <DeveloperSheet settings={settings} onClose={() => setDevOpen(false)} onOpenAdmin={() => { setDevOpen(false); setAdminOpen(true) }} />}

      {/* Mobile cart sheet */}
      {cartOpen && (
        <div className="lg:hidden fixed inset-0 z-30 bg-black/40 flex items-end md:items-center justify-center" onClick={() => setCartOpen(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="rise w-full md:max-w-lg bg-white rounded-t-[2rem] md:rounded-[2rem] p-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] flex flex-col max-h-[88%]"
          >
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-display font-bold text-xl text-stone-800">السلة</h2>
              <button onClick={() => setCartOpen(false)} aria-label="إغلاق" className="w-11 h-11 rounded-xl bg-stone-100 flex items-center justify-center hover:bg-stone-200">
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 min-h-0 flex flex-col"><CartPanel {...cartProps} /></div>
          </div>
        </div>
      )}
    </div>
  )
}
