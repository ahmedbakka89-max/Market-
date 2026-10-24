import { useEffect, useMemo, useState } from 'react'
import { ShoppingBasket } from 'lucide-react'
import { imageCandidates } from './store'

export default function ProductImage({ src, alt, className = '', iconSize = 36, contain = false }) {
  const candidates = useMemo(() => imageCandidates(src), [src])
  const [idx, setIdx] = useState(0)
  const [state, setState] = useState(candidates.length ? 'loading' : 'error')

  useEffect(() => {
    setIdx(0)
    setState(candidates.length ? 'loading' : 'error')
  }, [candidates])

  const handleError = () => {
    if (idx + 1 < candidates.length) {
      setIdx(idx + 1)
      setState('loading')
    } else {
      setState('error')
    }
  }

  const current = candidates[idx]

  return (
    <div className={`relative overflow-hidden ${contain ? 'bg-white' : 'bg-gradient-to-br from-emerald-50 to-lime-100'} ${className}`}>
      {state !== 'error' && current && (
        <img
          key={current}
          src={current}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            // Drive sometimes returns a tiny placeholder instead of failing
            if (e.currentTarget.naturalWidth < 2) handleError()
            else setState('ok')
          }}
          onError={handleError}
          className={`w-full h-full ${contain ? 'object-contain' : 'object-cover'} transition-opacity duration-300 ${state === 'ok' ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
      {state === 'loading' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-7 h-7 rounded-full border-2 border-primary/20 border-t-primary animate-spin" />
        </div>
      )}
      {state === 'error' && (
        <div className="absolute inset-0 flex items-center justify-center text-primary/40">
          <ShoppingBasket size={iconSize} strokeWidth={1.5} />
        </div>
      )}
    </div>
  )
}
