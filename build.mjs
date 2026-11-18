// يبني واجهة التطبيق إلى مجلد www، ويطبّق هوية المتجر (brand.json) ثم الأيقونات.
// المتجر الافتراضي: brand.json في الجذر. لمتجر آخر: STORE=اسم_المجلد (مجلد stores/اسم_المجلد/)
import { build } from 'esbuild'
import { mkdirSync, rmSync, copyFileSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

const fail = (msg) => { console.error('\n❌ ' + msg + '\n'); process.exit(1) }

// ---------- قراءة الهوية ----------
const store = (process.env.STORE || '').trim()
if (store && !/^[A-Za-z0-9_-]{1,40}$/.test(store)) fail(`اسم المتجر "${store}" غير صالح. استخدم أحرفاً إنجليزية وأرقاماً وشرطة فقط.`)
if (store && !existsSync(`stores/${store}`)) fail(`المجلد stores/${store} غير موجود. أنشئه وضع فيه brand.json (انظر stores/example).`)

const readJson = (file) => {
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch (e) { fail(`تعذّرت قراءة ${file}: ${e.message}\nتأكد من علامات الاقتباس والفواصل في الملف.`) }
}
const base = readJson('brand.json')
const over = store && existsSync(`stores/${store}/brand.json`) ? readJson(`stores/${store}/brand.json`) : {}
const brand = { ...base, ...over }

// ---------- التحقق ----------
const str = (k, max) => { if (typeof brand[k] !== 'string' || brand[k].length > max) fail(`الحقل ${k} يجب أن يكون نصاً (حتى ${max} حرفاً).`) }
str('appName', 40); str('brandName', 40); str('brandTag', 40)
if (!brand.appName.trim()) fail('الحقل appName (اسم التطبيق على الموبايل) فارغ.')
if (!brand.brandName.trim()) fail('الحقل brandName (الاسم الظاهر داخل التطبيق) فارغ.')
if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(String(brand.appId))) fail(`الحقل appId غير صالح: "${brand.appId}". مثال صحيح: com.noor.market (أحرف إنجليزية صغيرة وأرقام ونقاط).`)
if (!/^[a-zA-Z0-9_-]{20,}$/.test(String(brand.sheetId))) fail('الحقل sheetId غير صالح. هو الجزء الطويل بين /d/ و /edit في رابط الجدول.')
if (brand.scriptUrl && !/^https:\/\/script\.google\.com\/(?:a\/macros\/[^/]+\/|macros\/)s\/[\w-]+\/exec$/.test(brand.scriptUrl)) fail('الحقل scriptUrl غير صالح (اتركه فارغاً، فيُنشر تلقائياً من لوحة التحكم).')
if (brand.primaryColor && !/^#[0-9a-fA-F]{6}$/.test(brand.primaryColor)) fail('الحقل primaryColor يجب أن يكون #RRGGBB أو فارغاً.')
if (typeof brand.rain !== 'boolean') fail('الحقل rain يجب أن يكون true أو false (بدون علامات اقتباس).')

console.log(`المتجر: ${store || '(الافتراضي)'} | الاسم: ${brand.appName} | الحزمة: ${brand.appId} | المطر: ${brand.rain ? 'يعمل' : 'متوقف'}`)

// ---------- بناء الواجهة ----------
rmSync('www', { recursive: true, force: true })
mkdirSync('www/assets', { recursive: true })

await build({
  entryPoints: ['main.jsx'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['chrome80'],
  outfile: 'www/assets/app.js',
  jsx: 'automatic',
  loader: { '.css': 'empty', '.js': 'jsx' },
  alias: { 'lucide-react': resolve('lucide-shim.js') },
  define: { 'process.env.NODE_ENV': '"production"', __BRAND__: JSON.stringify(brand) },
  logLevel: 'info',
})

// صفحة البداية: عنوان التطبيق ولون شريط الحالة
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
let html = readFileSync('index.html', 'utf8').replace(/<title>[^<]*<\/title>/, `<title>${esc(brand.appName)}</title>`)
if (brand.primaryColor) html = html.replace(/(<meta name="theme-color" content=")[^"]*(")/, `$1${brand.primaryColor}$2`)
writeFileSync('www/index.html', html)

// ---------- إعدادات Capacitor (اسم التطبيق ومعرّفه) ----------
writeFileSync('capacitor.config.json', JSON.stringify({ appId: brand.appId, appName: brand.appName, webDir: 'www', server: { androidScheme: 'https' } }, null, 2) + '\n')

// ---------- الأيقونات ----------
const storeIcon = store ? `stores/${store}/icon.png` : ''
const useStoreIcon = !!storeIcon && existsSync(storeIcon)
const iconSrc = useStoreIcon ? storeIcon : 'brand-icon.png'
try {
  execFileSync('python3', ['make-icons.py', iconSrc], { stdio: 'inherit' })
} catch (e) {
  if (useStoreIcon) fail(`تعذّر توليد الأيقونات من ${iconSrc}: ${e.message}\nتأكد أن الملف صورة PNG صالحة (يفضّل 1024x1024).`)
  console.warn('تنبيه: تعذّر توليد الأيقونات، تُستخدم الأيقونات الموجودة.')
}
