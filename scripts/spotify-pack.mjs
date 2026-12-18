import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve, dirname, posix } from 'node:path'
import { tmpdir } from 'node:os'
import { reviewDocs, sharedDocs } from './spotify-files.mjs'

const files = [...sharedDocs, ...reviewDocs]
const version = JSON.parse(readFileSync('package.json', 'utf8')).version
assert.match(version, /^\d+\.\d+\.\d+$/)
const base = 'twinspin-spotify-review-v' + version
const out = resolve('release')
mkdirSync(out, { recursive: true })
const stage = mkdtempSync(join(tmpdir(), 'twinspin-application-'))
const digest = (buf) => createHash('sha256').update(buf).digest('hex')
try {
  const root = join(stage, base)
  const sums = []
  for (const path of files) {
    assert.ok(lstatSync(path).isFile(), path + ' must be a regular file')
    const bytes = readFileSync(path)
    assert.ok(bytes.length > 100, 'Empty evidence ' + path)
    if (path.endsWith('.md')) {
      const body = bytes.toString()
      for (const [, target] of body.matchAll(/\]\(([^)]+)\)/g)) {
        if (/^https?:|^#|^mailto:/.test(target)) continue
        const file = posix.normalize(posix.join(posix.dirname(path), target.split('#')[0]))
        assert.ok(files.includes(file), path + ' refers to absent ' + target)
      }
      assert.doesNotMatch(
        body,
        /-----BEGIN [A-Z ]*PRIVATE KEY-----|Bearer [a-zA-Z0-9_.-]{25,}|\/Users\/|#pair=[A-F0-9-]{12,}/,
      )
    }
    if (path.endsWith('.png')) assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a')
    if (path.endsWith('.webm')) assert.equal(bytes.toString('hex', 0, 4), '1a45dfa3')
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), bytes)
    sums.push(digest(bytes) + '  ' + path)
  }
  writeFileSync(
    join(root, 'START-HERE.txt'),
    'Twinspin Local ' +
      version +
      ' | Spotify Business application preparation\n\nStart with docs/spotify/README.md. Read docs/spotify/REVIEW.md for the demo. See docs/spotify/SPICETIFY-REQUEST.md for a separate unsent inquiry.\nNo form has been submitted. Keep completed worksheets outside the public folder.\n',
  )
  writeFileSync(join(root, 'SHA256SUMS'), sums.join('\n') + '\n')
  const zip = join(out, base + '.zip')
  rmSync(zip, { force: true })
  execFileSync('zip', ['-X', '-q', '-r', zip, base], { cwd: stage })
  const clean = join(stage, 'verify')
  execFileSync('unzip', ['-q', zip, '-d', clean])
  for (const path of files) assert.deepEqual(readFileSync(join(clean, base, path)), readFileSync(path))
  writeFileSync(zip + '.sha256', digest(readFileSync(zip)) + '  ' + base + '.zip\n')
  console.log(
    'Verified ' +
      base +
      '.zip with ' +
      files.length +
      ' allowlisted files, a start guide and an internal checksum manifest.',
  )
} finally {
  rmSync(stage, { recursive: true, force: true })
}
