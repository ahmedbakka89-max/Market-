import { useEffect, useState } from 'react'
import { CheckCircle2, Copy, Check, ExternalLink, RefreshCw, Share2, AlertTriangle } from 'lucide-react'
import { openWhatsApp, copyText, canShare, IS_WEBVIEW } from './external'

const REASONS = {
  NO_URL: 'رابط نظام المتجر غير متاح لهذا التطبيق',
  NETWORK: 'لا يوجد اتصال بالإنترنت',
  TIMEOUT: 'انتهت مهلة الاتصال',
  BAD_RESPONSE: 'ردّ غير متوقع من نظام المتجر',
  ERROR: 'خطأ مؤقت في نظام المتجر',
  RATE: 'عدد كبير من الطلبات، حاول بعد قليل',
  STOCK: 'الكمية لم تعد متوفرة',
  UNAVAILABLE: 'منتج لم يعد متوفراً',
  PRICE_CHANGED: 'تغيّرت الأسعار',
  MIN_ORDER: 'أقل من الحد الأدنى للطلب',
  PAYMENT: 'طريقة الدفع غير متاحة',
  INVALID: 'بيانات الطلب غير مقبولة',
}

export default function SentScreen({ message, whatsapp, method, orderId: orderIdProp = '', reg = null, openFailed = false, onDone }) {
  const [copiedKey, setCopiedKey] = useState('')
  const [orderId, setOrderId] = useState(orderIdProp)
  const [state, setState] = useState(reg ? reg.state : orderIdProp ? 'ok' : 'none')
  const [reason, setReason] = useState(reg ? reg.reason : '')

  // عند نجاح إعادة التسجيل التلقائي (أو سقوطه) نحدّث الشاشة
  useEffect(() => {
    const onReg = (e) => {
      const d = e.detail || {}
      if (!reg || d.clientId !== reg.clientId) return
      if (d.orderId) { setOrderId(d.orderId); setState('ok') }
      else if (d.failed) { setState('failed'); setReason(d.failed) }
    }
    window.addEventListener('khodra-order-registered', onReg)
    return () => window.removeEventListener('khodra-order-registered', onReg)
  }, [reg])
  const flash = (k) => { setCopiedKey(k); setTimeout(() => setCopiedKey(''), 1800) }
  const copy = async (text, key) => { if (await copyText(text)) flash(key) }

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-md mx-auto px-5 pt-[calc(env(safe-area-inset-top)+3rem)] pb-[calc(env(safe-area-inset-bottom,0px)+2rem)] text-center rise">
        <div className="w-24 h-24 mx-auto rounded-full bg-primary/10 text-primary flex items-center justify-center mb-5">
          <CheckCircle2 size={48} />
        </div>
        <h2 className="font-display font-bold text-2xl text-stone-800">تم تجهيز طلبك</h2>
        {orderId && (
          <p className="mt-2 inline-flex items-center gap-2 px-4 h-9 rounded-full bg-primary/10 text-primary font-display font-bold">
            رقم طلبك: <span dir="ltr">{orderId}</span>
          </p>
        )}
        {!orderId && (state === 'queued' || state === 'nourl' || state === 'failed') && (
          <div className="mt-3 text-right rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm p-3 leading-relaxed">
            <p className="font-semibold">
              {state === 'queued' && 'تعذّر تسجيل طلبك بالنظام الآن، وسنعيد المحاولة تلقائياً. طلبك وصل عبر واتساب.'}
              {state === 'nourl' && 'طلبك سيصل عبر واتساب. (لم يُسجَّل بلوحة المتجر لأن رابط النظام غير متاح في هذا التطبيق.)'}
              {state === 'failed' && 'لم يُسجَّل طلبك بلوحة المتجر، لكن رسالة واتساب هي المعتمدة.'}
            </p>
            {reason && <p className="mt-1 text-xs text-amber-800/80">السبب: {REASONS[reason] || reason} <span dir="ltr">({reason})</span></p>}
          </div>
        )}
        <p className="text-stone-600 mt-2 leading-relaxed">
          اضغط "إرسال" داخل محادثة واتساب لإيصال الطلب للمتجر.
          {method === 'shamcash' && ' ولا تنسَ إرفاق صورة إيصال الدفع.'}
        </p>

        <div className={`mt-6 text-right rounded-3xl p-4 border-2 ${openFailed ? 'border-red-200 bg-red-50' : 'border-stone-200 bg-white'}`}>
          <p className={`font-semibold text-sm mb-2 flex items-center gap-1.5 ${openFailed ? 'text-red-700' : 'text-stone-700'}`}>
            {openFailed && <AlertTriangle size={16} />}
            {openFailed ? 'تعذّر فتح واتساب تلقائياً' : 'لم يُفتح واتساب؟'} — افتحه من الزر أو انسخ الرسالة:
          </p>
          <textarea
            readOnly
            value={message}
            rows={8}
            className="select-text w-full rounded-2xl bg-stone-50 border border-stone-200 p-3 text-sm leading-relaxed text-stone-700 resize-none outline-none"
          />
          <div className="grid grid-cols-2 gap-2 mt-3">
            <button
              onClick={() => copy(message, 'msg')}
              className="h-12 rounded-2xl bg-white border-2 border-primary text-primary font-semibold flex items-center justify-center gap-2 hover:bg-primary/5 active:scale-[0.98] transition"
            >
              {copiedKey === 'msg' ? <><Check size={18} /> تم النسخ</> : <><Copy size={18} /> نسخ الرسالة</>}
            </button>
            <button
              onClick={() => openWhatsApp(whatsapp, message)}
              className="h-12 rounded-2xl bg-[#25D366] text-white font-semibold flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition"
            >
              <ExternalLink size={18} /> فتح واتساب
            </button>
          </div>

          {IS_WEBVIEW && (
            <button
              onClick={() => openWhatsApp(whatsapp, message, true)}
              className="w-full h-11 mt-2 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition"
            >
              <RefreshCw size={16} /> لم يفتح؟ جرّب طريقة أخرى
            </button>
          )}

          {canShare() && (
            <button
              onClick={() => { try { navigator.share({ text: message }).catch(() => {}) } catch { /* ignore */ } }}
              className="w-full h-11 mt-2 rounded-2xl bg-stone-100 text-stone-700 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-stone-200 active:scale-[0.98] transition"
            >
              <Share2 size={16} /> مشاركة الرسالة (اختر واتساب)
            </button>
          )}

          {whatsapp && (
            <button
              onClick={() => copy(whatsapp, 'num')}
              className="w-full h-11 mt-2 rounded-2xl bg-stone-100 text-stone-700 text-sm font-semibold flex items-center justify-center gap-2 hover:bg-stone-200 active:scale-[0.98] transition"
            >
              {copiedKey === 'num' ? <><Check size={16} /> تم نسخ الرقم</> : <><Copy size={16} /> نسخ رقم المتجر: <span dir="ltr">{whatsapp}</span></>}
            </button>
          )}
        </div>

        <button
          onClick={onDone}
          className="w-full h-14 mt-5 rounded-2xl bg-primary text-white font-display font-semibold text-lg active:scale-[0.98] hover:brightness-110 transition"
        >
          طلب جديد
        </button>
      </div>
    </div>
  )
}
