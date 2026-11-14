import { Minus, Plus, Trash2 } from 'lucide-react'

export default function QtyControl({ qty, onInc, onDec, size = 'md', max = 99 }) {
  const maxed = qty >= max
  const btn = size === 'sm' ? 'w-9 h-9' : 'w-11 h-11'
  return (
    <div className="flex items-center gap-1 bg-primary/10 rounded-2xl p-1">
      <button
        onClick={onInc}
        disabled={maxed}
        aria-label="زيادة"
        className={`${btn} rounded-xl bg-primary text-white flex items-center justify-center active:scale-95 hover:brightness-110 transition disabled:opacity-35 disabled:active:scale-100`}
      >
        <Plus size={18} />
      </button>
      <span className="min-w-[2rem] text-center font-display font-semibold text-primary">{qty}</span>
      <button
        onClick={onDec}
        aria-label="إنقاص"
        className={`${btn} rounded-xl bg-white text-primary flex items-center justify-center active:scale-95 hover:bg-white/70 transition`}
      >
        {qty <= 1 ? <Trash2 size={17} /> : <Minus size={18} />}
      </button>
    </div>
  )
}
