import { useRef, useState } from 'react'
import {
  ImagePlus, Loader2, Save, AlertTriangle, Check, Copy, ExternalLink, Activity, Wrench, CheckCircle2, XCircle, KeyRound, Store, CloudRain, MessageCircle, Wallet, Banknote, Truck,
} from 'lucide-react'
import ProductImage from './ProductImage'
import { api, compressImage, errMessage, getScriptUrl, setScriptUrl, isScriptUrl, setToken } from './scriptApi'
import { isHexColor, luminance, parseSheetId, hasSheetOverride, setSheetOverride, sheetEditUrl, readCache, fmtTime } from './store'
import { openExternal, openWhatsApp, waNumberFrom, copyText } from './external'
import { DEFAULT_SHOP_NAME } from './store'
import { BRAND_CFG } from './config'

const inputCls = 'w-full h-12 rounded-2xl border-2 border-stone-200 bg-white px-4 text-base outline-none focus:border-primary transition'
const SWATCHES = ['#2E6E48', '#1B5E20', '#00695C', '#0D47A1', '#4A148C', '#B71C1C', '#BF360C', '#37474F']

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="text-sm text-stone-600 mb-1 block">{label}</span>
      {children}
      {hint && <span className="text-xs text-stone-400 mt-1 block">{hint}</span>}
    </label>
  )
}

/* =============================== هوية المتجر =============================== */
export function IdentityTab({ data, patchData, toast, onChanged }) {
  const s = data.settings
  const [f, setF] = useState({
    store_name: s.store_name || '',
    store_desc: s.store_desc || '',
    store_phone: s.store_phone || '',
    store_address: s.store_address || '',
    store_logo: s.store_logo || '',
    primary_color: s.primary_color || '',
  })
  const [newLogo, setNewLogo] = useState(null)
  const [busy, setBusy] = useState('')
  const [errMsg, setErrMsg] = useState('')
  const fileRef = useRef(null)
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))

  const colorValid = f.primary_color === '' || isHexColor(f.primary_color)
  const tooLight = isHexColor(f.primary_color) && luminance(f.primary_color) >= 0.55
  const previewColor = isHexColor(f.primary_color) && !tooLight ? f.primary_color : '#2E6E48'
  const logoSrc = newLogo ? newLogo.dataUrl : f.store_logo

  const pickLogo = async (e) => {
    const file = e.target.files && e.target.files[0]
    e.target.value = ''
    if (!file) return
    setErrMsg('')
    setBusy('compress')
    try { setNewLogo(await compressImage(file, { maxSide: 512, maxBytes: 300000 })) }
    catch (err) { setErrMsg(errMessage(err)) }
    finally { setBusy('') }
  }

  const save = async () => {
    setErrMsg('')
    if (!colorValid) { setErrMsg('اللون يجب أن يكون بصيغة #RRGGBB مثل #2E6E48.'); return }
    if (tooLight) { setErrMsg('اللون فاتح جداً والكتابة البيضاء لن تُقرأ. اختر لوناً أغمق.'); return }
    try {
      let logo = f.store_logo
      if (newLogo) {
        setBusy('upload')
        const up = await api('image.upload', { data: newLogo.base64, mime: newLogo.mime, kind: 'logo' })
        logo = up.url
      }
      setBusy('save')
      const r = await api('settings.save', { values: { ...f, store_logo: logo } })
      patchData((d) => ({ ...d, settings: r.settings }))
      setF((x) => ({ ...x, store_logo: logo }))
      setNewLogo(null)
      onChanged?.()
      toast('تم حفظ هوية المتجر — تظهر للعملاء عند المزامنة')
    } catch (err) {
      setErrMsg(errMessage(err))
    } finally {
      setBusy('')
    }
  }

  const working = !!busy

  return (
    <div className="space-y-4">
      {/* معاينة */}
      <div className="rounded-3xl p-4 text-white shadow-md" style={{ background: previewColor }}>
        <p className="text-xs text-white/70 mb-2">معاينة</p>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white flex items-center justify-center overflow-hidden shrink-0" style={{ color: previewColor }}>
            {logoSrc
              ? (newLogo ? <img src={logoSrc} alt="" className="w-full h-full object-contain" /> : <ProductImage src={logoSrc} alt="" contain className="w-full h-full" iconSize={22} />)
              : BRAND_CFG.rain ? <CloudRain size={26} /> : <Store size={24} />}
          </div>
          <div className="min-w-0">
            <p className="font-brand text-3xl leading-none truncate">{f.store_name.trim() || DEFAULT_SHOP_NAME}</p>
            {f.store_desc.trim() && <p className="text-white/80 text-xs mt-1 truncate">{f.store_desc}</p>}
          </div>
        </div>
      </div>

      <div className="rounded-3xl bg-white border border-stone-200 p-4 space-y-3">
        <Field label="اسم المتجر" hint={`فارغ = ${DEFAULT_SHOP_NAME}`}>
          <input value={f.store_name} onChange={(e) => set('store_name', e.target.value)} maxLength={60} placeholder={DEFAULT_SHOP_NAME} className={inputCls} />
        </Field>

        <div>
          <span className="text-sm text-stone-600 mb-1 block">شعار المتجر</span>
          <div className="flex items-center gap-3">
            <div className="w-16 h-16 rounded-2xl bg-stone-100 overflow-hidden flex items-center justify-center shrink-0">
              {logoSrc
                ? (newLogo ? <img src={logoSrc} alt="" className="w-full h-full object-contain bg-white" /> : <ProductImage src={logoSrc} alt="" contain className="w-full h-full" iconSize={22} />)
                : <Store size={26} className="text-stone-300" />}
            </div>
            <div className="flex-1 min-w-0">
              <input ref={fileRef} type="file" accept="image/*" onChange={pickLogo} className="hidden" />
              <button onClick={() => fileRef.current?.click()} disabled={working} className="w-full h-11 rounded-xl bg-primary/10 text-primary font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50">
                {busy === 'compress' ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={17} />} {logoSrc ? 'تغيير الشعار' : 'رفع شعار من الهاتف'}
              </button>
              {logoSrc && <button onClick={() => { setNewLogo(null); set('store_logo', '') }} disabled={working} className="mt-1 text-xs text-stone-500 hover:text-red-600">إزالة الشعار</button>}
            </div>
          </div>
        </div>

        <Field label="وصف المتجر">
          <textarea value={f.store_desc} onChange={(e) => set('store_desc', e.target.value)} maxLength={500} rows={2} className="w-full rounded-2xl border-2 border-stone-200 px-4 py-3 text-base outline-none focus:border-primary resize-none" />
        </Field>
        <Field label="رقم هاتف المتجر" hint="واتساب استلام الطلبات يُضبط من تبويب الدفع والتوصيل.">
          <input value={f.store_phone} onChange={(e) => set('store_phone', e.target.value)} inputMode="tel" dir="ltr" className={`${inputCls} text-right`} />
        </Field>
        <Field label="عنوان المتجر">
          <input value={f.store_address} onChange={(e) => set('store_address', e.target.value)} maxLength={200} className={inputCls} />
        </Field>

        <div>
          <span className="text-sm text-stone-600 mb-1.5 block">لون واجهة المتجر</span>
          <div className="flex flex-wrap gap-2 items-center">
            {SWATCHES.map((c) => (
              <button
                key={c}
                onClick={() => set('primary_color', c)}
                aria-label={c}
                className={`w-10 h-10 rounded-full border-2 flex items-center justify-center ${f.primary_color.toLowerCase() === c.toLowerCase() ? 'border-stone-800' : 'border-white shadow'}`}
                style={{ background: c }}
              >
                {f.primary_color.toLowerCase() === c.toLowerCase() && <Check size={16} className="text-white" />}
              </button>
            ))}
            <input
              value={f.primary_color}
              onChange={(e) => set('primary_color', e.target.value.trim())}
              placeholder="#2E6E48"
              dir="ltr"
              maxLength={7}
              className="w-28 h-10 rounded-xl border-2 border-stone-200 px-3 text-sm outline-none focus:border-primary"
            />
            {f.primary_color && <button onClick={() => set('primary_color', '')} className="text-xs text-stone-500 hover:text-primary">الافتراضي</button>}
          </div>
          {!colorValid && <p className="text-xs text-red-600 mt-1">الصيغة: #RRGGBB</p>}
          {tooLight && <p className="text-xs text-red-600 mt-1">اللون فاتح جداً، اختر لوناً أغمق.</p>}
        </div>
      </div>

      {errMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm p-3 flex items-start gap-2">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" /> {errMsg}
        </div>
      )}

      <button onClick={save} disabled={working} className="w-full h-14 rounded-2xl bg-primary text-white font-display font-semibold text-lg flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.98]">
        {busy === 'upload' ? <><Loader2 size={20} className="animate-spin" /> جاري رفع الشعار...</>
          : busy === 'save' ? <><Loader2 size={20} className="animate-spin" /> جاري الحفظ...</>
          : <><Save size={20} /> حفظ الهوية</>}
      </button>
    </div>
  )
}


/* =============================== الدفع والتوصيل =============================== */
const versionAtLeast = (v, major, minor) => {
  const [a, b] = String(v || '0').split('.').map((x) => Number(x) || 0)
  return a > major || (a === major && b >= minor)
}

function Toggle({ on, onChange, label, sub, icon: Icon }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      className={`w-full rounded-2xl border-2 p-3 flex items-center gap-3 text-right transition ${on ? 'border-primary/40 bg-primary/5' : 'border-stone-200 bg-stone-50'}`}
    >
      <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${on ? 'bg-primary text-white' : 'bg-stone-200 text-stone-500'}`}><Icon size={20} /></span>
      <span className="flex-1 min-w-0">
        <span className="block font-display font-semibold text-stone-800">{label}</span>
        {sub && <span className="block text-xs text-stone-500">{sub}</span>}
      </span>
      <span className={`w-12 h-7 rounded-full relative shrink-0 transition ${on ? 'bg-primary' : 'bg-stone-300'}`}>
        <span className={`absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-all ${on ? 'right-0.5' : 'right-[1.4rem]'}`} />
      </span>
    </button>
  )
}

export function PaymentTab({ data, patchData, toast, onChanged }) {
  const s = data.settings
  const [f, setF] = useState({
    shop_whatsapp: s.shop_whatsapp || '',
    shamcash_qr: s.shamcash_qr || '',
    shamcash_holder: s.shamcash_holder || '',
    pay_shamcash: s.pay_shamcash !== '0',
    pay_cod: s.pay_cod !== '0',
    delivery_fee: s.delivery_fee || '0',
    min_order: s.min_order || '0',
    currency: s.currency || '',
  })
  const [busy, setBusy] = useState(false)
  const [errMsg, setErrMsg] = useState('')
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))

  const waDigits = waNumberFrom(f.shop_whatsapp)
  const waValid = waDigits.length >= 8 && waDigits.length <= 15
  const oldScript = !versionAtLeast(data.version, 1, 1)

  const save = async () => {
    setErrMsg('')
    if (!waValid) { setErrMsg('اكتب رقم واتساب صحيحاً بالصيغة الدولية، مثل 963912345678.'); return }
    if (!f.pay_shamcash && !f.pay_cod) { setErrMsg('فعّل طريقة دفع واحدة على الأقل.'); return }
    if (f.pay_shamcash && !f.shamcash_qr.trim()) { setErrMsg('اكتب رابط أو رقم حساب شام كاش، أو عطّل الدفع عبر شام كاش.'); return }
    setBusy(true)
    try {
      const values = {
        shop_whatsapp: f.shop_whatsapp.trim(),
        shamcash_qr: f.shamcash_qr.trim(),
        shamcash_holder: f.shamcash_holder.trim(),
        pay_shamcash: f.pay_shamcash ? '1' : '0',
        pay_cod: f.pay_cod ? '1' : '0',
        delivery_fee: String(f.delivery_fee).trim() || '0',
        min_order: String(f.min_order).trim() || '0',
        currency: f.currency.trim(),
      }
      const r = await api('settings.save', { values })
      patchData((d) => ({ ...d, settings: r.settings }))
      onChanged?.()
      toast('تم حفظ إعدادات الدفع والتوصيل')
    } catch (e) {
      const m = errMessage(e)
      setErrMsg(/غير مسموح/.test(m) ? 'سكربت المتجر قديم. حدّث Code.gs وانشر إصداراً جديداً (التفاصيل في SETUP-AR.md).' : m)
    } finally { setBusy(false) }
  }

  return (
    <div className="space-y-4">
      {oldScript && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm p-3 flex items-start gap-2">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <span>سكربت متجرك بإصدار قديم ({data.version}). لحفظ هذه الإعدادات: الصق Code.gs الجديد بمحرر Apps Script، ثم نشر ← إدارة عمليات النشر ← تعديل ← إصدار جديد.</span>
        </div>
      )}

      <div className="rounded-3xl bg-white border border-stone-200 p-4 space-y-3">
        <h3 className="font-display font-bold text-stone-800 flex items-center gap-2"><MessageCircle size={18} className="text-primary" /> واتساب استلام الطلبات</h3>
        <Field label="رقم واتساب صاحب المتجر" hint="تصل عليه رسالة كل طلب مع الموقع. اكتبه بالصيغة الدولية بدون + أو 00.">
          <input value={f.shop_whatsapp} onChange={(e) => set('shop_whatsapp', e.target.value)} inputMode="tel" dir="ltr" placeholder="963912345678" className={`${inputCls} text-right`} />
        </Field>
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className={waValid ? 'text-primary font-semibold' : 'text-stone-400'} dir="ltr">{waDigits ? `wa.me/${waDigits}` : '—'}</span>
          <button
            type="button"
            onClick={() => openWhatsApp(f.shop_whatsapp, 'رسالة اختبار من لوحة التحكم')}
            disabled={!waValid}
            className="h-10 px-3.5 rounded-xl bg-primary/10 text-primary text-sm font-semibold disabled:opacity-40 flex items-center gap-1.5"
          >
            <MessageCircle size={15} /> اختبار الرقم
          </button>
        </div>
      </div>

      <div className="rounded-3xl bg-white border border-stone-200 p-4 space-y-3">
        <h3 className="font-display font-bold text-stone-800 flex items-center gap-2"><Wallet size={18} className="text-primary" /> طرق الدفع</h3>
        <Toggle on={f.pay_shamcash} onChange={(v) => set('pay_shamcash', v)} icon={Wallet} label="شام كاش" sub="يحوّل الزبون المبلغ ويكتب رقم العملية" />
        {f.pay_shamcash && (
          <div className="space-y-3 pr-1">
            <Field label="رابط أو رقم حساب شام كاش" hint="الرابط يُفتح من التطبيق بزر، والرقم يُنسخ.">
              <input value={f.shamcash_qr} onChange={(e) => set('shamcash_qr', e.target.value)} dir="ltr" maxLength={300} className={`${inputCls} text-sm`} />
            </Field>
            <Field label="اسم صاحب الحساب" hint="يظهر للزبون ليتأكد قبل التحويل.">
              <input value={f.shamcash_holder} onChange={(e) => set('shamcash_holder', e.target.value)} maxLength={80} className={inputCls} />
            </Field>
          </div>
        )}
        <Toggle on={f.pay_cod} onChange={(v) => set('pay_cod', v)} icon={Banknote} label="الدفع عند الاستلام" sub="بدون رقم عملية" />
      </div>

      <div className="rounded-3xl bg-white border border-stone-200 p-4 space-y-3">
        <h3 className="font-display font-bold text-stone-800 flex items-center gap-2"><Truck size={18} className="text-primary" /> التوصيل والعملة</h3>
        <div className="grid grid-cols-2 gap-3">
          <Field label="أجرة التوصيل" hint="0 = مجاني">
            <input value={f.delivery_fee} onChange={(e) => set('delivery_fee', e.target.value)} inputMode="decimal" dir="ltr" className={`${inputCls} text-right`} />
          </Field>
          <Field label="الحد الأدنى للطلب" hint="0 = بدون حد">
            <input value={f.min_order} onChange={(e) => set('min_order', e.target.value)} inputMode="decimal" dir="ltr" className={`${inputCls} text-right`} />
          </Field>
        </div>
        <Field label="العملة" hint="تظهر بجانب كل الأسعار، مثل ل.س أو $">
          <input value={f.currency} onChange={(e) => set('currency', e.target.value)} maxLength={12} className={inputCls} />
        </Field>
      </div>

      {errMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm p-3 flex items-start gap-2">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" /> {errMsg}
        </div>
      )}

      <button onClick={save} disabled={busy} className="w-full h-14 rounded-2xl bg-primary text-white font-display font-semibold text-lg flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.98]">
        {busy ? <><Loader2 size={20} className="animate-spin" /> جاري الحفظ...</> : <><Save size={20} /> حفظ</>}
      </button>
    </div>
  )
}

/* =============================== الربط والمزامنة =============================== */
function Checklist({ checks }) {
  return (
    <ul className="mt-3 space-y-1.5">
      {checks.map((c) => (
        <li key={c.key} className="flex items-start gap-2 text-sm">
          {c.ok ? <CheckCircle2 size={17} className="text-primary shrink-0 mt-0.5" /> : <XCircle size={17} className="text-red-500 shrink-0 mt-0.5" />}
          <span className={c.ok ? 'text-stone-700' : 'text-red-700'}>
            {c.label}
            {c.detail && !/^https?:/.test(c.detail) && <span className="block text-xs text-stone-500">{c.detail}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

export function SyncTab({ data, patchData, toast, onChanged, refresh, onUrlChanged }) {
  const [scriptUrl, setScriptUrlState] = useState(getScriptUrl())
  const [sheetLink, setSheetLink] = useState(sheetEditUrl())
  const [busy, setBusy] = useState('')
  const [report, setReport] = useState(null) // { title, ok, checks }
  const [status, setStatus] = useState({ state: 'ok', at: Date.now() })
  const [copied, setCopied] = useState('')
  const [pw, setPw] = useState({ old: '', next: '' })
  const [pwMsg, setPwMsg] = useState('')
  const cache = readCache() || {}

  const doCopy = async (text, key) => {
    if (await copyText(text)) { setCopied(key); setTimeout(() => setCopied(''), 1600) }
  }

  const test = async () => {
    setBusy('test'); setReport(null)
    try {
      const r = await api('diagnose')
      setReport({ title: 'اختبار الاتصال', ok: r.ok, checks: r.checks })
      setStatus({ state: r.ok ? 'ok' : 'warn', at: Date.now() })
    } catch (e) {
      setStatus({ state: 'err', at: Date.now() })
      setReport({ title: 'اختبار الاتصال', ok: false, checks: [{ key: 'net', label: 'فشل الاتصال', ok: false, detail: errMessage(e) }] })
    } finally { setBusy('') }
  }

  const setup = async () => {
    setBusy('setup'); setReport(null)
    try {
      const r = await api('setup')
      setReport({ title: 'إعداد المتجر', ok: r.ok, checks: r.checks })
      await refresh()
      onChanged?.()
      setStatus({ state: r.ok ? 'ok' : 'warn', at: Date.now() })
    } catch (e) {
      setReport({ title: 'إعداد المتجر', ok: false, checks: [{ key: 'net', label: 'فشل الإعداد', ok: false, detail: errMessage(e) }] })
    } finally { setBusy('') }
  }

  const published = !!data.settings.script_url && isScriptUrl(data.settings.script_url)
  const publishUrl = async () => {
    setBusy('publish')
    try {
      const r = await api('settings.save', { values: { script_url: getScriptUrl() } })
      patchData((d) => ({ ...d, settings: r.settings }))
      toast('تم نشر الرابط للعملاء')
    } catch (e) { toast(errMessage(e), 'err') } finally { setBusy('') }
  }

  const saveUrl = () => {
    const v = scriptUrl.trim()
    if (!isScriptUrl(v)) { toast('رابط السكربت غير صحيح', 'err'); return }
    if (v === getScriptUrl()) { toast('الرابط كما هو'); return }
    setScriptUrl(v)
    onUrlChanged()
  }

  const applySheet = () => {
    const id = parseSheetId(sheetLink)
    if (!id) { toast('رابط الجدول غير صحيح', 'err'); return }
    setSheetOverride(id)
    onChanged?.()
    toast('تم تغيير الجدول على هذا الجهاز')
  }

  const resetSheet = () => {
    setSheetOverride('')
    setSheetLink(sheetEditUrl())
    onChanged?.()
    toast('عاد الجدول الافتراضي للتطبيق')
  }

  const changePw = async () => {
    setPwMsg('')
    if (pw.next.length < 6) { setPwMsg('كلمة المرور الجديدة 6 أحرف على الأقل.'); return }
    setBusy('pw')
    try {
      const r = await api('password.change', { oldPassword: pw.old, newPassword: pw.next })
      setToken(r.token)
      setPw({ old: '', next: '' })
      toast('تم تغيير كلمة المرور وإنهاء الجلسات الأخرى')
    } catch (e) { setPwMsg(errMessage(e)) } finally { setBusy('') }
  }

  const st = { ok: ['bg-primary/10 text-primary', 'متصل'], warn: ['bg-amber-100 text-amber-800', 'متصل مع ملاحظات'], err: ['bg-red-100 text-red-700', 'غير متصل'] }[status.state]

  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-white border border-stone-200 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display font-bold text-lg text-stone-800">الربط والمزامنة السحابية</h2>
          <span className={`px-3 h-8 rounded-full text-xs font-bold flex items-center ${st[0]}`}>{st[1]}</span>
        </div>
        <dl className="mt-3 text-sm space-y-1.5">
          <div className="flex justify-between gap-3"><dt className="text-stone-500">آخر مزامنة للعملاء</dt><dd className="text-stone-800 font-semibold">{cache.productsAt ? fmtTime(cache.productsAt) : '—'}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-stone-500">آخر فحص من الإدارة</dt><dd className="text-stone-800 font-semibold">{fmtTime(status.at)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-stone-500">الإصدار</dt><dd className="text-stone-800 font-semibold" dir="ltr">{data.version}</dd></div>
        </dl>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={test} disabled={!!busy} className="h-12 rounded-2xl bg-primary/10 text-primary font-semibold flex items-center justify-center gap-2 disabled:opacity-50">
            {busy === 'test' ? <Loader2 size={17} className="animate-spin" /> : <Activity size={17} />} اختبار الاتصال
          </button>
          <button onClick={setup} disabled={!!busy} className="h-12 rounded-2xl bg-primary text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-50">
            {busy === 'setup' ? <Loader2 size={17} className="animate-spin" /> : <Wrench size={17} />} إعداد المتجر تلقائياً
          </button>
        </div>
        {report && (
          <div className={`mt-3 rounded-2xl p-3 border ${report.ok ? 'bg-primary/5 border-primary/20' : 'bg-red-50 border-red-200'}`}>
            <p className="font-display font-semibold text-sm">{report.title}: {report.ok ? 'تم بنجاح' : 'توجد ملاحظات'}</p>
            <Checklist checks={report.checks} />
          </div>
        )}
      </div>

      <div className="rounded-3xl bg-white border border-stone-200 p-4 space-y-3">
        <Field label="رابط السكربت (تطبيق الويب)">
          <div className="flex gap-2">
            <input value={scriptUrl} onChange={(e) => setScriptUrlState(e.target.value)} dir="ltr" className={`${inputCls} text-sm flex-1 min-w-0`} />
            <button onClick={saveUrl} className="shrink-0 h-12 px-4 rounded-2xl bg-stone-100 text-stone-700 font-semibold hover:bg-stone-200">حفظ</button>
          </div>
        </Field>

        <div className={`rounded-xl p-2.5 text-sm flex items-start gap-2 ${published ? 'bg-primary/5 text-primary' : 'bg-amber-50 text-amber-800'}`}>
          {published ? <CheckCircle2 size={17} className="shrink-0 mt-0.5" /> : <AlertTriangle size={17} className="shrink-0 mt-0.5" />}
          <span className="flex-1">
            {published ? 'الرابط منشور للعملاء: تطبيقاتهم تسجّل الطلبات بلوحة التحكم تلقائياً.' : 'الرابط غير منشور للعملاء: طلباتهم تصلك بواتساب فقط ولا تظهر هنا.'}
            {!published && (
              <button onClick={publishUrl} disabled={busy === 'publish'} className="mr-2 underline font-semibold">
                {busy === 'publish' ? 'جاري النشر...' : 'نشر الآن'}
              </button>
            )}
          </span>
        </div>

        <Field label="رابط Google Sheets المرجعي" hint="يقرأ منه هذا الجهاز. تطبيق العملاء مرتبط بجدول المتجر عند بناء التطبيق.">
          <div className="flex gap-2">
            <input value={sheetLink} onChange={(e) => setSheetLink(e.target.value)} dir="ltr" className={`${inputCls} text-sm flex-1 min-w-0`} />
            <button onClick={applySheet} className="shrink-0 h-12 px-4 rounded-2xl bg-stone-100 text-stone-700 font-semibold hover:bg-stone-200">تطبيق</button>
          </div>
          <div className="mt-2 flex gap-3 text-xs">
            <button onClick={() => openExternal(sheetEditUrl())} className="text-primary font-semibold flex items-center gap-1"><ExternalLink size={13} /> فتح الجدول</button>
            {hasSheetOverride() && <button onClick={resetSheet} className="text-stone-500 hover:text-primary">استعادة الجدول الافتراضي</button>}
          </div>
        </Field>

        <Field label="مجلد صور المنتجات على Google Drive" hint="يُنشأ تلقائياً ويُشارَك للعرض فقط، فتظهر الصور لجميع العملاء.">
          {data.folderUrl ? (
            <div className="flex gap-2">
              <div dir="ltr" className="flex-1 min-w-0 h-12 rounded-2xl bg-stone-50 border-2 border-stone-100 px-4 flex items-center text-xs text-stone-600 truncate">{data.folderUrl}</div>
              <button onClick={() => openExternal(data.folderUrl)} aria-label="فتح" className="shrink-0 w-12 h-12 rounded-2xl bg-stone-100 flex items-center justify-center hover:bg-stone-200"><ExternalLink size={17} /></button>
            </div>
          ) : (
            <p className="text-sm text-amber-700 bg-amber-50 rounded-xl p-2.5">لم يُنشأ المجلد بعد — اضغط "إعداد المتجر تلقائياً".</p>
          )}
        </Field>

        <Field label="معرّف المتجر (Store ID)">
          <div className="flex gap-2">
            <div dir="ltr" className="flex-1 min-w-0 h-12 rounded-2xl bg-stone-50 border-2 border-stone-100 px-4 flex items-center font-mono text-sm text-stone-700">{data.storeId || '—'}</div>
            {data.storeId && (
              <button onClick={() => doCopy(data.storeId, 'sid')} aria-label="نسخ" className="shrink-0 w-12 h-12 rounded-2xl bg-stone-100 flex items-center justify-center hover:bg-stone-200">
                {copied === 'sid' ? <Check size={17} className="text-primary" /> : <Copy size={17} />}
              </button>
            )}
          </div>
        </Field>
      </div>

      <div className="rounded-3xl bg-white border border-stone-200 p-4">
        <h3 className="font-display font-bold text-stone-800 flex items-center gap-2"><KeyRound size={18} /> تغيير كلمة المرور</h3>
        <div className="mt-3 space-y-2">
          <input type="password" value={pw.old} onChange={(e) => setPw((p) => ({ ...p, old: e.target.value }))} placeholder="كلمة المرور الحالية" autoComplete="current-password" className={inputCls} />
          <input type="password" value={pw.next} onChange={(e) => setPw((p) => ({ ...p, next: e.target.value }))} placeholder="كلمة المرور الجديدة (6 أحرف على الأقل)" autoComplete="new-password" className={inputCls} />
        </div>
        {pwMsg && <p className="mt-2 text-sm text-red-600">{pwMsg}</p>}
        <button onClick={changePw} disabled={!pw.old || !pw.next || busy === 'pw'} className="mt-3 w-full h-12 rounded-2xl bg-stone-800 text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-40">
          {busy === 'pw' && <Loader2 size={17} className="animate-spin" />} تغيير كلمة المرور
        </button>
      </div>
    </div>
  )
}
