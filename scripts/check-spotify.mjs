import { readFileSync } from 'node:fs'
import { checkRelease } from '../server/spotify-login.ts'
import { scopes } from '../src/spotifyAccess.ts'
const config = JSON.parse(readFileSync(new URL('../server/spotify-release.json', import.meta.url), 'utf8'))
const ready = checkRelease(config)
console.log(
  'Standard sign-in ' +
    (ready ? 'configured for operator review' : 'disabled. No shared client is distributed.'),
)
console.log('Callback http://127.0.0.1:4783/')
console.log('Core scopes ' + scopes({ artists: false, covers: false }).join(' '))
console.log('Configuration checks do not verify Spotify approval. See docs/spotify/README.md.')
if (process.argv.includes('--ready') && !ready) {
  console.error(
    'Activation blocked. Obtain Spotify approval and complete the public release configuration first.',
  )
  process.exitCode = 1
}
