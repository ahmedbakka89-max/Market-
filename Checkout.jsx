import { useRef, useState } from 'react'
import {
  ArrowRight, User, Phone, MapPin, Wallet, Banknote,
  Copy, Check, Send, Info, ClipboardPaste, StickyNote, Hash, LocateFixed, Loader2, RefreshCw, AlertTriangle,
} from 'lucide-react'
import ProductImage from './ProductImage'
import { fmt, toLatinDigits } from './store'
import { api, resolveScriptUrl } from './scriptApi'
import { enqueue, newClientId } from './outbox'
import SentScreen from './SentScreen'
import { openWhatsApp, copyText, canReadClipboard, readClipboard, savePending, clearPending } from './external'

export default function Checkout({ items, settings, subtotal, onBack, onDone, onRefresh }) {
  const { currency, deliveryFee, shopName, whatsapp, shamCode, shamHolder } = settings
  const total = subtotal + deliveryFee

  // طرق الدفع المتاحة (يضبطها صاحب المتجر من لوحة التحكم). إذا لم تتوفر أي طريقة يبقى الدفع عند الاستلام
  const methodsAvail = []
  if (settings.payShamcashOn && shamCode) methodsAvail.push('shamcash')
  if (settings.payCodOn || methodsAvail.length === 0) methodsAvail.push('cod')

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [notes, setNotes] = useState('')
  const [method, setMethod] = useState(methodsAvail[0])
  const [txn, setTxn] = useState('')
  const [copiedKey, setCopiedKey] = useState('')
  const [tried, setTried] = useState(false)
  const [sent, setSent] = useState(false)
  const [openFailed, setOpenFailed] = useState(false)
  const [pasteOk, setPasteOk] = useState(canReadClipboard)
  const clientIdRef = useRef(newClientId())
  const [reg, setReg] = useState({ state: 'none', reason: '' })
  const [sending, setSending] = useState(false)
  const [orderErr, setOrderErr] = useState(null)
  const [orderId, setOrderId] = useState('')
  const [sentMsg, setSentMsg] = useState('')
  const [gps, setGps] = useState(null) // { lat, lng, acc }
  const [locBusy, setLocBusy] = useState(false)
  const [locError, setLocError] = useState('')

  const flashCopied = (key) => { setCopiedKey(key); setTimeout(() => setCopiedKey(''), 1800) }

  const copy = async (text, key) => {
    if (await copyText(text)) flashCopied(key)
  }

  const pasteAddress = async () => {
    const t = await readClipboard()
    if (t === null) { setPasteOk(false); return } // not allowed here — hide quietly
    if (t.trim()) setAddress(t.trim())
  }

  const gpsLink = gps ? `https://maps.google.com/?q=${gps.lat.toFixed(6)},${gps.lng.toFixed(6)}` : ''

  const locate = () => {
    setLocError('')
    if (!navigator.geolocation) { setLocError('unsupported'); return }
    setLocBusy(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGps({ lat: pos.coords.latitude, lng: pos.coords.longitude, acc: Math.round(pos.coords.accuracy || 0) })
        setLocBusy(false)
      },
      (err) => {
        setLocBusy(false)
        setLocError(err && err.code === 1 ? 'denied' : err && err.code === 3 ? 'timeout' : 'unavailable')
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    )
  }

  const LOC_MSG = {
    denied: 'لم يُسمح بالوصول للموقع. فعّل إذن الموقع للتطبيق من إعدادات الهاتف، أو اكتب عنوانك بالأسفل.',
    timeout: 'استغرق تحديد الموقع وقتاً طويلاً. تأكد من تشغيل GPS وحاول مجدداً، أو اكتب عنوانك بالأسفل.',
    unavailable: 'تعذّر تحديد موقعك. تأكد من تشغيل الموقع (GPS) وحاول مجدداً، أو اكتب عنوانك بالأسفل.',
    unsupported: 'جهازك لا يدعم تحديد الموقع. اكتب عنوانك بالأسفل.',
  }

  const errors = {
    name: !name.trim(),
    phone: phone.replace(/[^\d٠-٩]/g, '').length < 7,
    address: !gps && !address.trim(),
    txn: method === 'shamcash' && !txn.trim(),
    whatsapp: !whatsapp,
  }
  const valid = !Object.values(errors).some(Boolean)

  const buildMessage = (oid = '') => {
    const lines = []
    lines.push(`طلب جديد${oid ? ' ' + oid : ''}${shopName ? ' - ' + shopName : ''}`)
    lines.push('')
    lines.push(`الاسم: ${name.trim()}`)
    lines.push(`الهاتف: ${phone.trim()}`)
    lines.push('')
    lines.push('المنتجات:')
    items.forEach(({ product, qty }) => {
      lines.push(`- ${product.name} × ${qty}${product.unit ? ' ' + product.unit : ''} × ${fmt(product.price)} = ${fmt(product.price * qty)} ${currency}`)
    })
    lines.push('')
    lines.push(`المجموع: ${fmt(subtotal)} ${currency}`)
    lines.push(`أجرة التوصيل: ${fmt(deliveryFee)} ${currency}`)
    lines.push(`الإجمالي مع التوصيل: ${fmt(total)} ${currency}`)
    lines.push('')
    lines.push(`طريقة الدفع: ${method === 'shamcash' ? 'شام كاش' : 'الدفع عند الاستلام'}`)
    if (method === 'shamcash') lines.push(`رقم العملية: ${txn.trim()}`)
    lines.push('')
    if (gps) lines.push(`الموقع على الخريطة: ${gpsLink}`)
    if (address.trim()) lines.push(`${gps ? 'العنوان' : 'الموقع / العنوان'}: ${address.trim()}`)
    if (notes.trim()) lines.push(`ملاحظات للعنوان: ${notes.trim()}`)
    return lines.join('\n')
  }

  // أخطاء يعيدها المتجر ويجب أن يراجعها الزبون (لا نكمل بواتساب فقط)
  const BUSINESS = ['STOCK', 'UNAVAILABLE', 'PRICE_CHANGED', 'MIN_ORDER', 'PAYMENT', 'RATE', 'INVALID']

  // 1) نسجّل الطلب في جدول المتجر (إن كان رابط السكربت مضبوطاً) فيصل لصاحب المتجر ويخصم المخزون
  // 2) ثم نفتح واتساب برسالة تحوي رقم الطلب. إذا تعذّر الاتصال نكمل بواتساب فقط.
  const send = async () => {
    setTried(true)
    if (!valid || sending) return
    setOrderErr(null)
    let oid = ''
    let regState = 'nourl'
    let regReason = 'NO_URL'
    const url = resolveScriptUrl(settings.scriptUrl)
    if (url) {
      const order = {
        name: name.trim(),
        phone: toLatinDigits(phone.trim()),
        address: address.trim(),
        notes: notes.trim(),
        lat: gps ? gps.lat : undefined,
        lng: gps ? gps.lng : undefined,
        payment: method,
        txn: method === 'shamcash' ? toLatinDigits(txn.trim()) : '',
        items: items.map((i) => ({ id: i.product.id, qty: i.qty })),
        expectedSubtotal: subtotal,
        expectedFee: deliveryFee,
        clientId: clientIdRef.current,
      }
      setSending(true)
      try {
        const r = await api('order.create', { order }, { auth: false, timeoutMs: 20000, url })
        oid = r.orderId
        regState = 'ok'
        regReason = ''
      } catch (e) {
        if (BUSINESS.includes(e.code)) {
          setSending(false)
          setOrderErr({ code: e.code, text: e.message, items: (e.data && e.data.items) || [] })
          if (onRefresh) onRefresh()
          return
        }
        // مشكلة اتصال أو مهلة: نكمل عبر واتساب، ونعيد تسجيل الطلب تلقائياً لاحقاً بنفس المعرّف (بلا تكرار)
        regState = 'queued'
        regReason = e.code || 'ERROR'
        enqueue({ clientId: clientIdRef.current, url, order })
      }
      setSending(false)
    }
    const msg = buildMessage(oid)
    savePending({ message: msg, whatsapp, method, orderId: oid, clientId: clientIdRef.current, regState, regReason })
    setReg({ state: regState, reason: regReason })
    const ok = openWhatsApp(whatsapp, msg)
    setOrderId(oid)
    setSentMsg(msg)
    setOpenFailed(!ok)
    setSent(true)
  }

  if (sent) {
    return <SentScreen message={sentMsg} whatsapp={whatsapp} method={method} orderId={orderId} reg={{ ...reg, clientId: clientIdRef.current }} openFailed={openFailed} onDone={() => { clearPending(); onDone() }} />
  }

  const fieldCls = (bad) =>
    `w-full h-14 rounded-2xl bg-white border-2 px-4 text-base outline-none transition focus:border-primary ${
      tried && bad ? 'border-red-300' : 'border-stone-200'
    }`

  return (
    <div className="h-full flex flex-col">
      <header className="shrink-0 bg-white/80 backdrop-blur border-b border-stone-200 pt-[env(safe-area-inset-top)]">
        <div className="max-w-2xl mx-auto w-full px-4 h-16 flex items-center gap-3">
          <button onClick={onBack} aria-label="رجوع" className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/15">
            <ArrowRight size={22} />
          </button>
          <h1 className="font-display font-bold text-lg text-stone-800">إتمام الطلب</h1>
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-2xl mx-auto w-full px-4 py-5 pb-[calc(env(safe-area-inset-bottom,0px)+2rem)] space-y-5">
          {/* Summary */}
          <Section title="ملخص الطلب" step="1">
            <ul className="space-y-2">
              {items.map(({ product, qty }) => (
                <li key={product.id} className="flex items-center gap-3 text-sm">
                  <ProductImage src={product.image} alt={product.name} className="w-10 h-10 rounded-lg shrink-0" iconSize={16} />
                  <span className="flex-1 truncate text-stone-700">{product.name} <span className="text-stone-400">× {qty}</span></span>
                  <span className="font-medium text-stone-800">{fmt(product.price * qty)} {currency}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 pt-3 border-t border-dashed border-stone-200 space-y-1 text-sm">
              <div className="flex justify-between text-stone-600"><span>المجموع</span><span>{fmt(subtotal)} {currency}</span></div>
              <div className="flex justify-between text-stone-600"><span>أجرة التوصيل</span><span>{fmt(deliveryFee)} {currency}</span></div>
              <div className="flex justify-between font-display font-bold text-primary text-lg pt-1"><span>الإجمالي</span><span>{fmt(total)} {currency}</span></div>
            </div>
          </Section>

          {/* Customer */}
          <Section title="بياناتك" step="2">
            <div className="space-y-3">
              <label className="block">
                <span className="flex items-center gap-1.5 text-sm text-stone-600 mb-1.5"><User size={15} /> الاسم <span className="text-red-500">*</span></span>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="اسمك الكامل" className={fieldCls(errors.name)} />
              </label>
              <label className="block">
                <span className="flex items-center gap-1.5 text-sm text-stone-600 mb-1.5"><Phone size={15} /> رقم الهاتف <span className="text-red-500">*</span></span>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" dir="ltr" placeholder="09xx xxx xxx" className={`${fieldCls(errors.phone)} text-right`} />
              </label>

              <div>
                <span className="flex items-center gap-1.5 text-sm text-stone-600 mb-1.5"><MapPin size={15} /> موقعك <span className="text-red-500">*</span></span>

                {gps ? (
                  <div className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-3.5">
                    <div className="flex items-center gap-2 text-primary font-display font-semibold">
                      <Check size={18} /> تم تحديد موقعك
                      {gps.acc > 0 && <span className="text-xs font-medium text-stone-500">(دقة ≈ {gps.acc} م)</span>}
                    </div>
                    <p dir="ltr" className="mt-1.5 text-xs text-stone-500 truncate text-right">{gpsLink}</p>
                    <button
                      type="button"
                      onClick={locate}
                      disabled={locBusy}
                      className="mt-2.5 h-10 px-3.5 rounded-xl bg-white border border-primary/30 text-primary text-sm font-semibold flex items-center gap-1.5 hover:bg-primary/5 active:scale-[0.97] disabled:opacity-60"
                    >
                      {locBusy ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={15} />} إعادة التحديد
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={locate}
                    disabled={locBusy}
                    className={`w-full h-14 rounded-2xl bg-primary text-white font-display font-semibold text-base flex items-center justify-center gap-2.5 hover:brightness-110 active:scale-[0.98] transition disabled:opacity-70 ${
                      tried && errors.address ? 'ring-2 ring-red-300' : ''
                    }`}
                  >
                    {locBusy ? <><Loader2 size={20} className="animate-spin" /> جاري تحديد موقعك...</> : <><LocateFixed size={20} /> تحديد موقعي</>}
                  </button>
                )}

                {locError && (
                  <div className="mt-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed p-2.5 flex items-start gap-2">
                    <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                    <span>{LOC_MSG[locError]}</span>
                  </div>
                )}

                <div className="flex items-center justify-between mt-3 mb-1.5">
                  <span className="text-sm text-stone-600">{gps ? 'العنوان بالتفصيل (اختياري)' : 'أو اكتب عنوانك / الصق رابط موقعك'}</span>
                  {pasteOk && (
                    <button
                      type="button"
                      onClick={pasteAddress}
                      className="h-9 px-3 rounded-xl bg-primary/10 text-primary text-sm font-semibold flex items-center gap-1.5 hover:bg-primary/15 active:scale-[0.97]"
                    >
                      <ClipboardPaste size={16} /> لصق
                    </button>
                  )}
                </div>
                <textarea
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  rows={2}
                  placeholder={gps ? 'مثال: حي المزة، شارع ...' : 'اكتب عنوانك بالتفصيل أو الصق رابط خرائط جوجل'}
                  className={`w-full rounded-2xl bg-white border-2 px-4 py-3 text-base outline-none transition focus:border-primary resize-none ${
                    tried && errors.address ? 'border-red-300' : 'border-stone-200'
                  }`}
                />
                {tried && errors.address && (
                  <p className="text-xs text-red-600 mt-1.5">اضغط "تحديد موقعي" أو اكتب عنوانك.</p>
                )}
              </div>

              <label className="block">
                <span className="flex items-center gap-1.5 text-sm text-stone-600 mb-1.5"><StickyNote size={15} /> ملاحظات للعنوان <span className="text-stone-400">(اختياري)</span></span>
                <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="مثال: الطابق الثاني، بجانب الصيدلية" className={fieldCls(false)} />
              </label>
            </div>
          </Section>

          {/* Payment */}
          <Section title="طريقة الدفع" step="3">
            {methodsAvail.length > 1 && (
              <div className="grid grid-cols-2 gap-2.5">
                <MethodBtn active={method === 'shamcash'} onClick={() => setMethod('shamcash')} icon={<Wallet size={22} />} label="شام كاش" />
                <MethodBtn active={method === 'cod'} onClick={() => setMethod('cod')} icon={<Banknote size={22} />} label="الدفع عند الاستلام" />
              </div>
            )}

            {method === 'shamcash' ? (
              <div className="mt-4 rise">
                <div className="rounded-3xl leaf-bg text-white p-5 text-center">
                  <div className="text-sm text-white/80">المبلغ المطلوب تحويله</div>
                  <div className="font-display font-bold text-4xl mt-1">{fmt(total)} <span className="text-xl">{currency}</span></div>
                  {shamHolder && (
                    <div className="mt-3 text-white/90">
                      <span className="text-sm text-white/70">باسم: </span>
                      <span className="font-semibold text-lg">{shamHolder}</span>
                    </div>
                  )}

                  {shamCode ? (
                    <div className="mt-5 bg-white rounded-2xl p-3 text-right">
                      <div className="flex items-center gap-1.5 text-xs text-stone-500 mb-2">
                        <Hash size={14} /> رمز حساب شام كاش — انسخه والصقه في تطبيق شام كاش
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div
                          dir="ltr"
                          className="select-text flex-1 min-h-[56px] rounded-xl bg-primary/5 border border-primary/20 px-3 py-2 flex items-center justify-center font-mono text-[15px] font-semibold text-stone-800 break-all text-center"
                        >
                          {shamCode}
                        </div>
                        <button
                          onClick={() => copy(shamCode, 'sham')}
                          className="sm:w-36 h-14 rounded-xl bg-primary text-white font-display font-bold flex items-center justify-center gap-2 hover:brightness-110 active:scale-[0.98] transition"
                        >
                          {copiedKey === 'sham' ? <><Check size={18} /> تم النسخ</> : <><Copy size={18} /> نسخ الرمز</>}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-4 text-sm bg-white/15 rounded-xl p-3">رمز حساب شام كاش غير متوفر حالياً.</p>
                  )}
                </div>

                <label className="block mt-4">
                  <span className="text-sm text-stone-600 mb-1.5 block">رقم العملية <span className="text-red-500">*</span></span>
                  <input value={txn} onChange={(e) => setTxn(e.target.value)} dir="ltr" placeholder="أدخل رقم عملية التحويل" className={`${fieldCls(errors.txn)} text-right`} />
                  {tried && errors.txn && <span className="text-xs text-red-500 mt-1 block">رقم العملية مطلوب للدفع عبر شام كاش</span>}
                </label>
              </div>
            ) : (
              <p className="mt-4 text-sm text-stone-600 bg-primary/5 rounded-2xl p-4 rise">
                ستدفع مبلغ <b className="text-primary">{fmt(total)} {currency}</b> نقداً عند استلام طلبك.
              </p>
            )}
          </Section>

          {/* Send */}
          {method === 'shamcash' && (
            <div className="flex gap-3 items-start bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-4">
              <Info size={20} className="shrink-0 mt-0.5" />
              <p className="font-semibold">بعد فتح واتساب، أرفق صورة إيصال الدفع في المحادثة</p>
            </div>
          )}

          {tried && !valid && (
            <div className="text-sm text-red-600 bg-red-50 rounded-2xl p-3">
              {errors.whatsapp ? 'رقم واتساب المتجر غير متوفر حالياً.' : 'يرجى إكمال الحقول المطلوبة: '}
              {!errors.whatsapp && [
                errors.name && 'الاسم', errors.phone && 'رقم الهاتف', errors.address && 'رابط الموقع أو العنوان', errors.txn && 'رقم العملية',
              ].filter(Boolean).join('، ')}
            </div>
          )}

          {orderErr && (
            <div className="mb-3 rounded-2xl bg-red-50 border border-red-200 text-red-800 p-3.5 text-sm leading-relaxed">
              <p className="font-semibold flex items-start gap-2"><AlertTriangle size={17} className="shrink-0 mt-0.5" /> {orderErr.text}</p>
              {orderErr.items.length > 0 && (
                <ul className="mt-1.5 pr-6 list-disc">
                  {orderErr.items.map((i) => (
                    <li key={i.id}>{i.name || 'منتج'}: {i.available > 0 ? `المتاح ${i.available} فقط` : 'غير متوفر'}</li>
                  ))}
                </ul>
              )}
              <p className="mt-1.5 text-red-700/80">حدّثنا السلة تلقائياً، راجعها ثم أعد الإرسال.</p>
              <button onClick={onBack} className="mt-2 h-10 px-4 rounded-xl bg-white border border-red-200 text-red-800 font-semibold">العودة للسلة</button>
            </div>
          )}
          <button
            onClick={send}
            disabled={sending}
            className="w-full h-16 rounded-2xl bg-[#25D366] text-white font-display font-bold text-lg flex items-center justify-center gap-2 shadow-lg shadow-green-600/20 active:scale-[0.98] hover:brightness-105 transition disabled:opacity-70"
          >
            {sending ? <><Loader2 size={20} className="animate-spin" /> جاري تسجيل طلبك...</> : <><Send size={20} className="-scale-x-100" /> إرسال الطلب</>}
          </button>
        </div>
      </main>
    </div>
  )
}

function Section({ title, step, children }) {
  return (
    <section className="bg-white rounded-3xl p-4 md:p-5 shadow-[0_2px_14px_-8px_rgba(30,80,50,0.25)]">
      <h2 className="font-display font-semibold text-stone-800 mb-3 flex items-center gap-2">
        <span className="w-7 h-7 rounded-full bg-primary text-white text-sm flex items-center justify-center">{step}</span>
        {title}
      </h2>
      {children}
    </section>
  )
}

function MethodBtn({ active, onClick, icon, label }) {
  return (
    <button
      onClick={onClick}
      className={`min-h-[64px] rounded-2xl border-2 px-3 py-2 flex flex-col items-center justify-center gap-1 font-semibold text-sm transition active:scale-[0.97] ${
        active ? 'border-primary bg-primary/10 text-primary' : 'border-stone-200 bg-white text-stone-600 hover:border-primary/40'
      }`}
    >
      {icon}
      {label}
    </button>
  )
}
