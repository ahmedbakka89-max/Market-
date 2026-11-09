import { useState } from 'react'
import { X, MessageCircle, Mail, Copy, Check, Code2, Phone, MapPin, Lock, Store } from 'lucide-react'
import { DEVELOPER } from './config'
import { openExternal, openWhatsApp, copyText } from './external'

export default function DeveloperSheet({ onClose, onOpenAdmin, settings = {} }) {
  const [copied, setCopied] = useState(false)

  const copyEmail = async () => {
    const ok = await copyText(DEVELOPER.email)
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    }
  }

  const hasStoreInfo = settings.storeDesc || settings.storeAddress || settings.storePhone

  return (
    <div className="fixed inset-0 z-30 bg-black/40 flex items-end md:items-center justify-center" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="rise w-full md:max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-t-[2rem] md:rounded-[2rem] p-5 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)]"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-bold text-xl text-stone-800">عن التطبيق والمطور</h2>
          <button onClick={onClose} aria-label="إغلاق" className="w-11 h-11 rounded-xl bg-stone-100 flex items-center justify-center hover:bg-stone-200">
            <X size={20} />
          </button>
        </div>

        {hasStoreInfo && (
          <div className="mb-4 rounded-2xl bg-primary/5 border border-primary/15 p-4">
            <p className="flex items-center gap-2 font-display font-bold text-stone-800"><Store size={18} className="text-primary" /> {settings.shopName}</p>
            {settings.storeDesc && <p className="mt-1.5 text-sm text-stone-600 leading-relaxed">{settings.storeDesc}</p>}
            {settings.storeAddress && <p className="mt-2 text-sm text-stone-600 flex items-start gap-2"><MapPin size={16} className="shrink-0 mt-0.5 text-primary" /> {settings.storeAddress}</p>}
            {settings.storePhone && (
              <button onClick={() => openExternal(`tel:${settings.storePhone.replace(/[^\d+]/g, '')}`)} className="mt-2 text-sm text-primary font-semibold flex items-center gap-2">
                <Phone size={16} /> <span dir="ltr">{settings.storePhone}</span>
              </button>
            )}
          </div>
        )}

        <div className="flex items-center gap-3 mb-3">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Code2 size={24} />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-stone-500">المطور</p>
            <h3 className="font-display font-bold text-lg text-stone-800">{DEVELOPER.name}</h3>
          </div>
        </div>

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

        {onOpenAdmin && (
          <button
            onClick={onOpenAdmin}
            className="mt-5 w-full h-12 rounded-2xl border-2 border-stone-200 text-stone-700 font-semibold flex items-center justify-center gap-2 hover:border-primary hover:text-primary active:scale-[0.98] transition"
          >
            <Lock size={17} /> لوحة تحكم صاحب المتجر
          </button>
        )}
      </div>
    </div>
  )
}
