// تخصيص مشروع أندرويد المولَّد: أيقونة التطبيق + سلوك لوحة المفاتيح. أي فشل هنا لا يوقف البناء.
import fs from 'node:fs'
import path from 'node:path'

const res = 'android/app/src/main/res'
try {
  const sizes = { 'mipmap-mdpi': 48, 'mipmap-hdpi': 72, 'mipmap-xhdpi': 96, 'mipmap-xxhdpi': 144, 'mipmap-xxxhdpi': 192 }
  for (const [dir, size] of Object.entries(sizes)) {
    for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
      const dest = path.join(res, dir, name)
      if (fs.existsSync(path.dirname(dest))) fs.copyFileSync(`icon-${size}.png`, dest)
    }
  }
  fs.rmSync(path.join(res, 'mipmap-anydpi-v26'), { recursive: true, force: true })
  console.log('icon: done')
} catch (e) {
  console.log('icon step skipped:', e.message)
}

try {
  const f = 'android/app/src/main/AndroidManifest.xml'
  let m = fs.readFileSync(f, 'utf8')
  if (!m.includes('windowSoftInputMode')) {
    m = m.replace(/<activity(\s)/, '<activity android:windowSoftInputMode="adjustResize"$1')
    fs.writeFileSync(f, m)
  }
  console.log('manifest: done')
} catch (e) {
  console.log('manifest step skipped:', e.message)
}

// صلاحيات الموقع (لزر "تحديد موقعي")
try {
  const f = 'android/app/src/main/AndroidManifest.xml'
  let m = fs.readFileSync(f, 'utf8')
  if (!m.includes('ACCESS_FINE_LOCATION')) {
    const perms =
      '\n    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />' +
      '\n    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />' +
      '\n    <uses-feature android:name="android.hardware.location.gps" android:required="false" />'
    const re = /(<uses-permission[^>]*android\.permission\.INTERNET[^>]*\/>)/
    m = re.test(m) ? m.replace(re, `$1${perms}`) : m.replace('</manifest>', `${perms}\n</manifest>`)
    fs.writeFileSync(f, m)
  }
  console.log('location permissions: done')
} catch (e) {
  console.log('location permissions skipped:', e.message)
}
