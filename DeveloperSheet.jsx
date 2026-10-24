import { useState } from 'react'
import { X, MessageCircle, Mail, Copy, Check, Code2 } from 'lucide-react'
import { DEVELOPER } from './config'
import { openExternal, openWhatsApp, copyText } from './external'

export default function DeveloperSheet({ onClose }) {
  const [copied, setCopied] = useState(false)

  const copyEmail = async () => {
    const ok = await copyText(DEVELOPER.email)
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    }
  }

  return (
    <div className="fixed inset-0 z-30 bg-black/40 flex items-end md:items-center justify-center" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="rise w-full md:max-w-md bg-white rounded-t-[2rem] md:rounded-[2rem] p-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)]"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
              <Code2 size={24} />
            </div>
            <div>
              <p className="text-xs text-stone-500">المطور</p>
              <h2 className="font-display font-bold text-xl text-stone-800">{DEVELOPER.name}</h2>
            </div>
          </div>
          <button onClick={onClose} aria-label="إغلاق" className="w-11 h-11 rounded-xl bg-stone-100 flex items-center justify-center hover:bg-stone-200">
            <X size={20} />
          </button>
        </div>

        <p className="text-sm text-stone-500 mb-3">للتواصل:</p>

        <button
          onClick={() => openWhatsApp(DEVELOPER.whatsapp, '')}
          className="w-full h-14 rounded-2xl bg-primary text-white font-display font-semibold text-lg flex items-center justify-center gap-2 hover:brightness-110 active:scale-[0.98] transition"
        >
          <MessageCircle size={22} /> واتساب
        </button>

        <div className="mt-3 flex gap-2">
          <button
            onClick={() => openExternal(`mailto:${DEVELOPER.email}`)}
            className="flex-1 min-w-0 h-14 rounded-2xl bg-primary/10 text-primary font-semibold px-3 flex items-center justify-center gap-2 hover:bg-primary/15 active:scale-[0.98] transition"
          >
            <Mail size={20} className="shrink-0" />
            <span dir="ltr" className="truncate text-sm select-text">{DEVELOPER.email}</span>
          </button>
          <button
            onClick={copyEmail}
            aria-label="نسخ البريد"
            className="w-14 h-14 shrink-0 rounded-2xl bg-stone-100 text-stone-700 flex items-center justify-center hover:bg-stone-200 active:scale-[0.97]"
          >
            {copied ? <Check size={20} className="text-primary" /> : <Copy size={20} />}
          </button>
        </div>
      </div>
    </div>
  )
}
