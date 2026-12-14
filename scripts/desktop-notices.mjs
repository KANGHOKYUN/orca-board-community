import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

// Collect local distribution notices from the locked packages. Do not include
// manifests, source paths, environment variables or local Orca data.
const notices = []
const text = (file) => readFileSync(file, 'utf8').trim()

// Crates that publish their license only at the upstream workspace root.
// Pin the exceptions so an upgrade requires checking the upstream terms again.
const supplements = new Map([
  ['alloc-stdlib@0.3.0', 'alloc-stdlib.txt'],
  ['selectors@0.41.0', 'MPL-2.0.txt'],
  ['webview2-com@0.39.1', 'webview2-rs.txt'],
  ['webview2-com-macros@0.8.1', 'webview2-rs.txt'],
  ['webview2-com-sys@0.39.1', 'webview2-rs.txt'],
  ['block2@0.6.2', 'objc2.txt'],
  ['dispatch2@0.3.1', 'objc2.txt'],
  ['objc2@0.6.5', 'objc2.txt'],
  ['objc2-encode@4.1.0', 'objc2.txt'],
  ['objc2-exception-helper@0.1.1', 'objc2.txt'],
  ...['app-kit', 'core-foundation', 'core-graphics', 'foundation', 'io-surface',
    'quartz-core', 'web-kit'].map(name => ['objc2-' + name + '@0.3.2', 'objc2.txt']),
])

function collect(folder, name, version, license, source = '') {
  const files = readdirSync(folder, { withFileTypes: true })
    .filter((f) => f.isFile() && /^(licen[cs]e|copying|notice)([.-].*)?$/i.test(f.name))
    .map((file) => join(folder, file.name))
  if (name === 'pretendard') files.push(join(folder, 'dist/LICENSE.txt'))
  const supplemental = supplements.get(name + '@' + version)
  if (supplemental) files.push(join('scripts/licenses', supplemental))
  const bodies = files.sort().map(text)
  if (!bodies.length || bodies.some(body => !body)) {
    throw new Error('Missing distribution notice for ' + name + '@' + version)
  }
  const sections = [name + ' ' + version + ' · ' + (license ?? ''), ...bodies]
  if (source) sections.push(source)
  notices.push(sections.join('\n\n'))
}

for (const [folder, dep] of Object.entries(JSON.parse(text('package-lock.json')).packages)) {
  if (!folder || dep.dev || (dep.optional && !existsSync(folder))) continue
  const { name } = JSON.parse(text(join(folder, 'package.json')))
  collect(folder, name, dep.version, dep.license)
}

const host = execFileSync('rustc', ['-vV'], { encoding: 'utf8' }).match(/^host: (.+)$/m)[1].trim()
// A Tauri universal app combines two Rust targets. Include notices for both.
const target = process.env.TAURI_ENV_TARGET_TRIPLE || host
const platforms = target === 'universal-apple-darwin' ? ['aarch64-apple-darwin', 'x86_64-apple-darwin'] : [target]
const { packages, resolve } = JSON.parse(execFileSync('cargo', [
  'metadata', '--manifest-path', 'src-tauri/Cargo.toml', '--format-version', '1', '--locked',
  '--features', 'tauri/custom-protocol', ...platforms.flatMap(t => ['--filter-platform', t]),
], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }))
const nodes = new Map(resolve.nodes.map((node) => [node.id, node]))
const included = new Set([resolve.root])
for (const id of included) {
  for (const dep of nodes.get(id).deps) {
    if (dep.dep_kinds.some((k) => k.kind === null)) included.add(dep.pkg)
  }
}
for (const pkg of packages) {
  if (!pkg.source || !included.has(pkg.id)) continue
  const { name, version, license } = pkg
  const source = license === 'MPL-2.0'
    ? `Unmodified source (MPL 2.0): https://static.crates.io/crates/${name}/${name}-${version}.crate`
    : ''
  collect(dirname(pkg.manifest_path), name, version, license, source)
  if (name === 'webview2-com-sys') {
    if (version !== '0.39.1') throw new Error('Review the bundled WebView2 loader notices')
    notices.push([
      'Microsoft.Web.WebView2 1.0.3800.47 · WebView2LoaderStatic',
      text('scripts/licenses/WebView2-LICENSE.txt'),
      text('scripts/licenses/WebView2-NOTICE.txt'),
    ].join('\n\n'))
  }
}
mkdirSync('src-tauri/gen', { recursive: true })
writeFileSync('src-tauri/gen/THIRD-PARTY.txt', notices.sort().join('\n\n' + '='.repeat(72) + '\n\n') + '\n')
