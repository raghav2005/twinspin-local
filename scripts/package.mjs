import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
if (!/^\d+\.\d+\.\d+$/.test(pkg.version)) throw Error('Use a stable semantic version for this release.')
const base = 'twinspin-local-v' + pkg.version
const out = resolve('release')
mkdirSync(out, { recursive: true })
const staging = mkdtempSync(join(tmpdir(), 'twinspin-release-'))
try {
  const folder = join(staging, base)
  mkdirSync(folder)
  for (const path of [
    'dist',
    'runtime/cli.js',
    'scripts/apple-token.mjs',
    'README.md',
    'LICENSE',
    'CHANGELOG.md',
    'docs/LOCAL.md',
    'docs/GUIDE.md',
    'docs/ARCHITECTURE.md',
    'docs/TESTING.md',
  ])
    cpSync(path, join(folder, path), { recursive: true })
  const notices = [
    'qrcode.react',
    'react',
    'react-dom',
    'scheduler',
    'lucide-react',
    '@fontsource-variable/manrope',
  ]
    .map((name) => name + '\n\n' + readFileSync('node_modules/' + name + '/LICENSE', 'utf8'))
    .join('\n\n')
  writeFileSync(join(folder, 'THIRD_PARTY_LICENSES.txt'), notices)
  const scripts = Object.fromEntries(
    ['start', 'pair', 'apple-token', 'service:install', 'service:remove'].map((name) => [
      name,
      pkg.scripts[name],
    ]),
  )
  const { dependencies, devDependencies, ...metadata } = pkg
  writeFileSync(join(folder, 'package.json'), JSON.stringify({ ...metadata, scripts }, null, 2) + '\n')
  const zip = base + '.zip'
  rmSync(join(out, zip), { force: true })
  execFileSync('zip', ['-X', '-q', '-r', join(out, zip), base], { cwd: staging })
  const fresh = join(staging, 'clean')
  execFileSync('unzip', ['-q', join(out, zip), '-d', fresh])
  execFileSync(process.execPath, ['scripts/smoke.mjs', join(fresh, base)], { stdio: 'inherit' })
  const sum = createHash('sha256')
    .update(readFileSync(join(out, zip)))
    .digest('hex')
  writeFileSync(join(out, zip + '.sha256'), sum + '  ' + zip + '\n')
  console.log('Verified ' + zip + ' · SHA-256 ' + sum)
} finally {
  rmSync(staging, { recursive: true, force: true })
}
