import { build } from 'esbuild'
import { mkdir, readFile, copyFile, writeFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { nativePlan, stages, stageNames } from '../web/plan.js'
const dir = 'dist/'
await mkdir(dir, { recursive: true })
await Promise.all(['index.html', 'assets/pm.svg'].map((f) => copyFile('web/' + f, dir + f.split('/').pop())))
const styles = await Promise.all(
  ['styles', 'craft', 'craft-map', 'compare', 'hud'].map((name) => readFile('web/' + name + '.css', 'utf8')),
)
await writeFile(dir + 'styles.css', styles.join('\n'))
await build({
  entryPoints: ['web/app.js'],
  bundle: true,
  minify: true,
  legalComments: 'none',
  outfile: dir + 'app.js',
  target: 'chrome110',
})
for (const name of ['oracle', 'abilities']) {
  await sharp('web/assets/' + name + '.png')
    .webp({ quality: 89 })
    .toFile(dir + name + '.webp')
}
for (const size of [192, 512])
  await sharp('web/assets/pm.svg', { density: 720 })
    .resize(size)
    .png()
    .toFile(dir + 'pm-' + size + '.png')
for (const [pkg, name, variant] of [
  ['@fontsource-variable/inter', 'inter', 'wght'],
  ['@fontsource/cinzel', 'cinzel', '600'],
]) {
  for (const chars of ['latin', 'latin-ext'])
    await copyFile(
      'node_modules/' + pkg + '/files/' + name + '-' + chars + '-' + variant + '-normal.woff2',
      dir + name + '-' + chars + '.woff2',
    )
  await copyFile('node_modules/' + pkg + '/LICENSE', dir + name + '-license.txt')
}
await copyFile('node_modules/lucide/LICENSE', dir + 'icons-license.txt')
await writeFile(
  dir + 'manifest.webmanifest',
  JSON.stringify({
    name: 'PoeMatic',
    short_name: 'PoeMatic',
    start_url: './',
    display: 'standalone',
    background_color: '#14120f',
    theme_color: '#14120f',
    icons: [192, 512].map((n) => ({ src: 'pm-' + n + '.png', sizes: n + 'x' + n, type: 'image/png' })),
  }),
)
await writeFile(dir + '.nojekyll', '')
const assets = (await readdir(dir, { withFileTypes: true }))
  .filter((p) => p.isFile())
  .map((p) => p.name)
  .filter((p) => p !== 'sw.js' && !p.startsWith('.'))
  .sort()
const hash = createHash('sha256')
for (const p of assets) hash.update(await readFile(dir + p))
const cacheId = 'poematic-' + hash.digest('hex').slice(0, 14)
await writeFile(
  dir + 'sw.js',
  'const CACHE=' +
    JSON.stringify(cacheId) +
    ', ASSETS=' +
    JSON.stringify(assets) +
    ';\n' +
    (await readFile('web/sw.js', 'utf8')),
)
await mkdir('out/Plans', { recursive: true })
for (const [i] of stages.entries())
  await writeFile('out/Plans/PM ' + (i + 1) + ' - ' + stageNames[i] + '.build', JSON.stringify(nativePlan(i)))
console.log(cacheId, 'built with', assets.length, 'assets')

// Local Windows packaging is opt-in. The dev server and browser tests import
// this module for a web bundle only and must never deploy it.
const localPublish = 'desktop/Publish.local.proj.user'
if (
  process.platform === 'win32' &&
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url &&
  existsSync(localPublish)
) {
  execFileSync('dotnet', ['msbuild', localPublish, '-nologo'], { stdio: 'inherit', windowsHide: true })
}
