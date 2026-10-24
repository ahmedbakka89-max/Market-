import { Plus } from 'lucide-react'
import ProductImage from './ProductImage'
import QtyControl from './QtyControl'
import { fmt } from './store'

export default function ProductCard({ product, qty, currency, onAdd, onDec, delay = 0 }) {
  return (
    <div
      className="rise bg-white rounded-3xl p-2.5 shadow-[0_2px_14px_-6px_rgba(30,80,50,0.25)] flex flex-col hover:shadow-[0_8px_24px_-10px_rgba(30,80,50,0.35)] transition-shadow"
      style={{ animationDelay: `${delay}ms` }}
    >
      <ProductImage src={product.image} alt={product.name} className="aspect-square rounded-2xl" />
      <div className="px-1 pt-2.5 flex-1 flex flex-col">
        <h3 className="font-display font-semibold text-[15px] leading-snug text-stone-800 line-clamp-2">{product.name}</h3>
        {product.description && (
          <p className="text-xs text-stone-500 mt-0.5 line-clamp-1">{product.description}</p>
        )}
        <div className="mt-auto pt-2 flex items-end justify-between gap-2">
          <div className="leading-tight">
            <div className="font-display font-bold text-primary text-lg">
              {fmt(product.price)} <span className="text-xs font-medium">{currency}</span>
            </div>
            {product.unit && <div className="text-[11px] text-stone-500">لكل {product.unit}</div>}
          </div>
        </div>
        <div className="pt-2">
          {qty > 0 ? (
            <div className="flex justify-center">
              <QtyControl qty={qty} onInc={onAdd} onDec={onDec} size="sm" />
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
