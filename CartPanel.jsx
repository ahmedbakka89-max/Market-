import { ShoppingCart, AlertCircle, ArrowLeft } from 'lucide-react'
import ProductImage from './ProductImage'
import QtyControl from './QtyControl'
import { fmt } from './store'

export default function CartPanel({ items, settings, subtotal, onInc, onDec, onContinue, demo }) {
  const { currency, deliveryFee, minOrder } = settings
  const total = subtotal + (items.length ? deliveryFee : 0)
  const belowMin = minOrder > 0 && subtotal < minOrder
  const canContinue = items.length > 0 && !belowMin && !demo

  if (!items.length) {
    return (
      <div className="flex flex-col items-center justify-center text-center py-14 px-6">
        <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-4">
          <ShoppingCart size={34} />
        </div>
        <p className="font-display font-semibold text-stone-700">سلتك فارغة</p>
        <p className="text-sm text-stone-500 mt-1">أضف منتجات لتبدأ طلبك</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col min-h-0 h-full">
      <ul className="flex-1 min-h-0 overflow-y-auto divide-y divide-stone-100 px-1">
        {items.map(({ product, qty }) => (
          <li key={product.id} className="flex items-center gap-3 py-3">
            <ProductImage src={product.image} alt={product.name} className="w-14 h-14 rounded-xl shrink-0" iconSize={22} />
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-stone-800 truncate">{product.name}</div>
              <div className="text-xs text-stone-500">
                {fmt(product.price)} {currency}{product.unit ? ` / ${product.unit}` : ''}
              </div>
              <div className="text-sm font-display font-semibold text-primary mt-0.5">
                {fmt(product.price * qty)} {currency}
              </div>
            </div>
            <QtyControl qty={qty} onInc={() => onInc(product)} onDec={() => onDec(product)} size="sm" />
          </li>
        ))}
      </ul>

      <div className="shrink-0 border-t border-stone-100 pt-3 mt-1 space-y-1.5 text-sm">
        <Row label="المجموع" value={`${fmt(subtotal)} ${currency}`} />
        <Row label="أجرة التوصيل" value={`${fmt(deliveryFee)} ${currency}`} />
        <div className="flex justify-between items-center pt-1.5 border-t border-dashed border-stone-200">
          <span className="font-display font-semibold text-stone-800">الإجمالي</span>
          <span className="font-display font-bold text-xl text-primary">{fmt(total)} {currency}</span>
        </div>

        {belowMin && (
          <div className="flex gap-2 items-start bg-amber-50 text-amber-800 rounded-2xl p-3 mt-2">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <span>
              الحد الأدنى للطلب {fmt(minOrder)} {currency}. أضف منتجات بقيمة {fmt(minOrder - subtotal)} {currency} للمتابعة.
            </span>
          </div>
        )}
        {demo && (
          <div className="flex gap-2 items-start bg-red-50 text-red-700 rounded-2xl p-3 mt-2">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <span>هذه بيانات تجريبية — أعد تحميل المنتجات لإتمام الطلب.</span>
          </div>
        )}

        <button
          disabled={!canContinue}
          onClick={onContinue}
          className="w-full h-14 mt-2 rounded-2xl bg-primary text-white font-display font-semibold text-lg flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] hover:brightness-110 transition"
        >
          متابعة الطلب <ArrowLeft size={20} />
        </button>
      </div>
    </div>
  )
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between text-stone-600">
      <span>{label}</span>
      <span className="font-medium text-stone-800">{value}</span>
    </div>
  )
}
