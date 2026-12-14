import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import { resolve } from 'node:path'

// Rust embeds source locations for panics even after stripping debug symbols.
// Do not put the builder's home directory or checkout path in the installer.
const flags = process.env.CARGO_ENCODED_RUSTFLAGS?.split('\x1f') ??
  process.env.RUSTFLAGS?.split(/\s+/).filter(Boolean) ?? []
for (const [path, name] of [[homedir(), 'home'], [resolve('.'), 'orca-board']]) {
  flags.push('--remap-path-prefix=' + path + '=' + name)
}
const result = spawnSync(process.execPath, [
  resolve('node_modules/@tauri-apps/cli/tauri.js'), 'build', '--ci', ...process.argv.slice(2),
], {
  stdio: 'inherit',
  env: { ...process.env, CARGO_ENCODED_RUSTFLAGS: flags.join('\x1f') },
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
