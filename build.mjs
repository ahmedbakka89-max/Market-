// يبني واجهة التطبيق إلى مجلد www (JS مجمّع). التنسيق (CSS) يُبنى بعده بأمر tailwindcss في package.json
import { build } from 'esbuild'
import { mkdirSync, rmSync, copyFileSync } from 'node:fs'
import { resolve } from 'node:path'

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
  // الأيقونات: نفس أسماء lucide لكن من حزمة react-icons
  alias: { 'lucide-react': resolve('lucide-shim.js') },
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'info',
})

copyFileSync('index.html', 'www/index.html')
