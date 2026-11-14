import { Plus } from 'lucide-react'
import ProductImage from './ProductImage'
import QtyControl from './QtyControl'
import { fmt, maxQty } from './store'

const LOW = 5

export default function ProductCard({ product, qty, currency, onAdd, onDec, delay = 0 }) {
  const offer = product.oldPrice > product.price
  const pct = offer ? Math.max(1, Math.round((1 - product.price / product.oldPrice) * 100)) : 0
  const sold = !!product.soldOut
  const max = maxQty(product)
  const low = product.stock !== null && product.stock !== undefined && product.stock > 0 && product.stock <= LOW
  return (
    <div
      className="rise bg-white rounded-3xl p-2.5 shadow-[0_2px_14px_-6px_rgba(30,80,50,0.25)] flex flex-col hover:shadow-[0_8px_24px_-10px_rgba(30,80,50,0.35)] transition-shadow"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="relative">
        <ProductImage src={product.image} alt={product.name} className={`aspect-square rounded-2xl ${sold ? 'grayscale opacity-60' : ''}`} />
        {offer && !sold && (
          <span className="absolute top-2 right-2 h-7 px-2.5 rounded-full bg-red-600 text-white text-xs font-bold flex items-center shadow">عرض -{pct}%</span>
        )}
        {sold && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="px-4 h-9 rounded-full bg-stone-800/85 text-white font-display font-semibold flex items-center">نفد</span>
          </span>
        )}
      </div>
      <div className="px-1 pt-2.5 flex-1 flex flex-col">
        <h3 className="font-display font-semibold text-[15px] leading-snug text-stone-800 line-clamp-2">{product.name}</h3>
        {product.description && (
          <p className="text-xs text-stone-500 mt-0.5 line-clamp-1">{product.description}</p>
        )}
        <div className="mt-auto pt-2 flex items-end justify-between gap-2">
          <div className="leading-tight">
            <div className={`font-display font-bold text-lg ${sold ? 'text-stone-400' : offer ? 'text-red-600' : 'text-primary'}`}>
              {fmt(product.price)} <span className="text-xs font-medium">{currency}</span>
            </div>
            {offer && <div className="text-xs text-stone-400 line-through">{fmt(product.oldPrice)} {currency}</div>}
            {product.unit && <div className="text-[11px] text-stone-500">لكل {product.unit}</div>}
          </div>
        </div>
        {low && !sold && <p className="mt-1 text-[11px] font-semibold text-amber-700">متبقي {product.stock} فقط</p>}
        <div className="pt-2">
          {sold ? (
            <button disabled className="w-full h-11 rounded-2xl bg-stone-200 text-stone-500 font-semibold">غير متوفر حالياً</button>
          ) : qty > 0 ? (
            <div className="flex justify-center">
              <QtyControl qty={qty} onInc={onAdd} onDec={onDec} size="sm" max={max} />
            </div>
          ) : (
            <button
              onClick={onAdd}
              className="w-full h-11 rounded-2xl bg-primary text-white font-semibold flex items-center justify-center gap-1.5 active:scale-[0.97] hover:brightness-110 transition"
            >
              <Plus size={18} /> إضافة
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
