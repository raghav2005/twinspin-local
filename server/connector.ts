import { demoPair } from '../src/demo'
import { apply, scan, type Provider, type Category } from '../src/sync'
import { verifyWrites } from '../src/reconcile'
import { exactOnly } from './engine'

// In-process contract. No extension loader, network endpoint for third parties or credentials.
export type DesktopSource = {
  version: number
  online: () => boolean
  library: Pick<Provider, 'read'> & Partial<Pick<Provider, 'search' | 'write'>>
  categories: readonly Category[]
}
export function desktopConnector(source: DesktopSource) {
  if (source.version !== 1 || typeof source.library.read !== 'function' || !source.categories.length)
    throw Error('Unsupported desktop connector.')
  const { library } = source
  const categories = new Set(source.categories)
  const capabilities = () => ({
    online: source.online(),
    read: true,
    search: typeof library.search === 'function',
    add: typeof library.write === 'function',
    categories: [...categories],
  })
  function check(scope: Category[]) {
    if (!source.online()) throw Error('Desktop connector offline. Reconnect and scan again.')
    if (scope.some((c) => !categories.has(c))) throw Error('Unsupported desktop collection.')
  }
  const provider: Provider = {
    async read(scope, report, signal) {
      signal.throwIfAborted()
      check(scope)
      const lib = await library.read(scope, report, signal)
      check(scope)
      return lib
    },
    async search(item, signal) {
      signal.throwIfAborted()
      check([])
      if (!capabilities().search) throw Error('Desktop catalog search unavailable.')
      const results = await library.search!(item, signal)
      check([])
      return results
    },
    async write(target, items, progress) {
      check([target.category])
      if (!capabilities().add || (target.listName && !categories.has('playlists')))
        throw Error('Desktop additions unavailable.')
      await library.write!(target, items, progress)
    },
  }
  return { provider, capabilities }
}

export async function simulateConnector(mode: unknown) {
  if (mode !== 'preview' && mode !== 'apply' && mode !== 'offline') throw Error('Choose a sample scenario.')
  // A fresh pair on each request prevents any connection to the user's demo or live accounts.
  const sample = demoPair()
  const desktop = desktopConnector({
    version: 1,
    online: () => mode !== 'offline',
    library: sample.spotify,
    categories: ['favorites'],
  })
  const capabilities = desktop.capabilities()
  if (!capabilities.online) return { capabilities, additions: [], held: 0, verified: 0, remaining: 0 }
  const pair = { ...sample, spotify: desktop.provider }
  const signal = AbortSignal.timeout(5000)
  const compare = () => scan(pair, { direction: 'both', categories: ['favorites'] }, () => {}, signal)
  const plan = await compare()
  const selected = exactOnly(plan)
  let verified = 0,
    remaining = selected.size
  if (mode === 'apply') {
    await apply(
      pair,
      plan,
      selected,
      () => {},
      () => {},
    )
    verified = await verifyWrites(pair, plan, selected, signal)
    remaining = exactOnly(await compare()).size
  }
  return {
    capabilities,
    additions: plan.changes
      .filter((c) => selected.has(c.key))
      .map((c) => ({ to: c.to, title: c.source.name, artist: c.source.artist })),
    held: plan.changes.length - selected.size,
    verified,
    remaining,
  }
}
export type Simulation = Awaited<ReturnType<typeof simulateConnector>>
