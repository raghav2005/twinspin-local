import { readFileSync } from 'node:fs'
import { createPrivateKey, sign } from 'node:crypto'
import { execFileSync } from 'node:child_process'

const [team, kid, file, origin] = process.argv.slice(2)
if (!/^[A-Z0-9]{10}$/.test(team) || !/^[A-Z0-9]{10}$/.test(kid) || !file || !origin) {
  throw Error('Usage: npm run apple-token -- TEAM_ID KEY_ID /path/to/AuthKey.p8 https://your-app-origin')
}
const url = new URL(origin)
if (
  url.origin !== origin ||
  (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === '127.0.0.1'))
) {
  throw Error('Use an HTTPS origin without a path or trailing slash, or a local http://127.0.0.1 port.')
}
const key = createPrivateKey(readFileSync(file))
if (key.asymmetricKeyDetails?.namedCurve !== 'prime256v1')
  throw Error('Expected an Apple P-256 Media Services key.')
const encode = (x) => Buffer.from(JSON.stringify(x)).toString('base64url')
const iat = Math.floor(Date.now() / 1000) - 60
const data =
  encode({ alg: 'ES256', kid }) + '.' + encode({ iss: team, iat, exp: iat + 86400 * 90, origin: [origin] })
const jwt =
  data + '.' + sign('sha256', Buffer.from(data), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')
if (process.platform === 'darwin' && !process.argv.includes('--stdout')) {
  execFileSync('/usr/bin/pbcopy', [], { input: jwt })
  console.log(
    'A 90-day developer token was copied to your clipboard. Paste it into Twinspin on the specified origin.',
  )
} else process.stdout.write(jwt + '\n')
