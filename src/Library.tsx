import { useState, useEffect } from 'react'
import { call } from './local'
import {
  flatten,
  difference,
  duplicates,
  csv,
  importRows,
  download,
  type Snapshot,
  type Row,
} from './archive'
import { categories, norm, services, type Category, type Service, type Media } from './sync'
import { Studio } from './StudioPanel'
import type { Mix } from './studio'
import { spotifySearch } from './free'
import { Offline } from './Offline'
import { Recap } from './Year'
function CatalogLink({
  snap,
  category,
  source,
  m,
  listId,
}: {
  snap: Snapshot
  category: Category
  source: Service
  m: Media
  listId?: string
}) {
  const [state, setState] = useState(''),
    [url, setUrl] = useState('')
  const target = services[source === 'spotify' ? 'apple' : 'spotify']
  async function check() {
    setState('Searching…')
    try {
      const r = await call<{ status: string; candidates: Media[] }>('availability', {
        demo: snap.demo,
        when: snap.when,
        service: source,
        category,
        mediaId: m.id,
        listId,
      })
      setState(
        r.status === 'ready'
          ? 'Matched on ' + target
          : r.status === 'review'
            ? 'Possible match'
            : 'No match found',
      )
      setUrl(r.candidates[0]?.url || '')
    } catch {
      setState('Unavailable. Refresh to retry.')
    }
  }
  if (!state)
    return (
      <button className="text-btn" onClick={check}>
        Check {target}
      </button>
    )
  return url ? (
    <a href={url} rel="noreferrer" target="_blank">
      {state} ↗
    </a>
  ) : (
    <span className="sub">{state}</span>
  )
}
export function RunDetails({ when }: { when: number }) {
  const [rows, setRows] = useState<string[]>([])
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open)
          call<string[]>('details', { when })
            .then(setRows)
            .catch((e) => setRows([String(e)]))
      }}
    >
      <summary>View items</summary>
      <div className="scrollbox">
        {rows.map((x, i) => (
          <p key={i}>{x}</p>
        ))}
      </div>
    </details>
  )
}
export function LibraryPage({
  demo,
  restore,
  compose,
  mobile,
  mac,
  free,
  imported,
}: {
  free: boolean
  imported: boolean
  demo: boolean
  restore: (rows: Row[]) => void
  compose: (m: Mix) => void
  mobile: boolean
  mac: boolean
}) {
  const [snap, setSnap] = useState<Snapshot>(),
    [backups, setBackups] = useState<Snapshot[]>([]),
    [error, setError] = useState(''),
    [working, setWorking] = useState(false),
    [query, setQuery] = useState(''),
    [category, setCategory] = useState<Category>('favorites'),
    [list, setList] = useState({ apple: '', spotify: '' }),
    [filter, setFilter] = useState('All'),
    [limit, setLimit] = useState(60)
  const [missing, setMissing] = useState<import('./tracker').Missing[]>([])
  const load = () =>
    call<Snapshot[]>('backups', { demo })
      .then(setBackups)
      .catch((e) => setError(String(e)))
  useEffect(() => {
    void load()
    void call<import('./tracker').Missing[]>('missing', { demo })
      .then(setMissing)
      .catch((e) => setError(String(e)))
  }, [demo])
  async function open(when?: number) {
    setError('')
    setWorking(true)
    try {
      const data = await call<Snapshot>(when ? 'backup' : 'inventory', { demo, when })
      if (!data) throw Error('Snapshot expired. Refresh to compare again.')
      setSnap(data)
      setCategory(data.scope[0])
      await load()
    } catch (e) {
      setError(String(e))
    } finally {
      setWorking(false)
    }
  }
  const media = (s: Service): Media[] => {
    if (!snap) return []
    if (category === 'playlists') return snap[s].playlists.find((p) => p.id === list[s])?.tracks || []
    if (category === 'songs' && s === 'spotify')
      return snap.spotify.playlists.find((p) => p.name === 'Twinspin · Library Songs')?.tracks || []
    return snap[s][category]
  }
  const a = media('apple'),
    b = media('spotify'),
    rows = difference(a, b),
    shared = rows.filter((r) => r.apple && r.spotify).length
  const dup = [...duplicates(a), ...duplicates(b)]
  const visible = rows.filter((r) => {
    const m = (r.apple || r.spotify)!
    return (
      norm(m.name + ' ' + m.artist).includes(norm(query)) &&
      (filter === 'All' ||
        (filter === 'Shared' && r.apple && r.spotify) ||
        (filter === 'Apple only' && !r.spotify) ||
        (filter === 'Spotify only' && !r.apple) ||
        (filter === 'Unavailable' && (r.apple?.unavailable || r.spotify?.unavailable)))
    )
  })
  return (
    <>
      <div className="title">
        <div>
          <h1>Library</h1>
          <p>
            {demo
              ? 'Sample libraries'
              : imported
                ? 'Apple Music and your Spotify import'
                : 'Your connected accounts'}{' '}
            · Compare, back up and restore.
          </p>
        </div>
        <button className="primary" disabled={working} onClick={() => open()}>
          {working ? 'Reading…' : 'Compare & back up'}
        </button>
      </div>
      <Offline mac={mac && !mobile} demo={demo} free={free} />
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      <section className="panel toolkit">
        <div className="flex">
          <select
            aria-label="Browse backups"
            value={snap?.when || ''}
            onChange={(e) => open(+e.target.value)}
          >
            <option value="" disabled>
              Recent snapshots ({backups.length})
            </option>
            {backups.map((s) => (
              <option key={s.when} value={s.when}>
                {new Date(s.when).toLocaleString()} · {s.scope.length} categories
              </option>
            ))}
          </select>
          <label>
            Import CSV or JSON
            <input
              type="file"
              accept=".csv,.json"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                if (file)
                  try {
                    restore(importRows(await file.text()))
                  } catch (e) {
                    setError(String(e))
                  }
              }}
            />
          </label>
        </div>
        {snap && (
          <>
            <div className="flex">
              <select
                aria-label="Collection"
                value={category}
                onChange={(e) => setCategory(e.target.value as Category)}
              >
                {snap.scope.map((k) => (
                  <option key={k} value={k}>
                    {categories[k]}
                  </option>
                ))}
              </select>
              {category === 'playlists' &&
                (['apple', 'spotify'] as const).map((s) => (
                  <select
                    key={s}
                    aria-label={s}
                    value={list[s]}
                    onChange={(e) => setList({ ...list, [s]: e.target.value })}
                  >
                    <option value="">{services[s]} playlist</option>
                    {snap[s].playlists
                      .filter((p) => !p.readOnly)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                ))}
            </div>
            <div className="counts">
              {[
                ['Apple Music', a.length],
                ['Spotify', b.length],
                ['Shared', shared],
                ['Overlap', rows.length ? Math.round((shared / rows.length) * 100) + '%' : '—'],
              ].map(([label, n]) => (
                <div key={label}>
                  <strong>{n}</strong>
                  {label}
                </div>
              ))}
            </div>
            {[...snap.apple.warnings, ...snap.spotify.warnings].map((w, i) => (
              <p key={i}>{w}</p>
            ))}
            <div className="flex">
              <input
                aria-label="Search libraries"
                placeholder="Search title or artist"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <select aria-label="Availability" value={filter} onChange={(e) => setFilter(e.target.value)}>
                {['All', 'Shared', 'Apple only', 'Spotify only', 'Unavailable'].map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <span>{visible.length} results</span>
            </div>
            <div className="scrollbox">
              {visible.slice(0, limit).map((r, i) => {
                const m = (r.apple || r.spotify)!
                return (
                  <div className="music-row" key={i}>
                    <span>
                      <strong>{m.name}</strong>
                      <br />
                      {m.artist}
                    </span>
                    <span>
                      {(['apple', 'spotify'] as const).map((s) =>
                        r[s]?.url ? (
                          <a key={s} href={r[s]!.url} target="_blank" rel="noreferrer">
                            {services[s]} ↗{' '}
                          </a>
                        ) : r[s] ? (
                          <span key={s} className="provider-name">
                            {services[s]}
                          </span>
                        ) : (
                          ''
                        ),
                      )}
                      {(!r.apple || !r.spotify) && (
                        <div>
                          {imported && r.apple ? (
                            <a href={spotifySearch(m)} target="_blank" rel="noreferrer">
                              Search Spotify ↗
                            </a>
                          ) : (
                            <CatalogLink
                              key={JSON.stringify([snap.when, category, m.id, list])}
                              snap={snap}
                              category={category}
                              source={r.apple ? 'apple' : 'spotify'}
                              m={m}
                              listId={
                                category === 'playlists'
                                  ? list[r.apple ? 'apple' : 'spotify']
                                  : category === 'songs' && r.spotify
                                    ? snap.spotify.playlists.find(
                                        (p) => p.name === 'Twinspin · Library Songs',
                                      )?.id
                                    : undefined
                              }
                            />
                          )}
                        </div>
                      )}
                    </span>
                  </div>
                )
              })}
              {limit < visible.length && (
                <button className="text-btn" onClick={() => setLimit(limit + 100)}>
                  Show more
                </button>
              )}
            </div>
            <details>
              <summary>{dup.length} duplicate recordings in these collections</summary>
              {dup.map((m, i) => (
                <p key={i}>
                  {m.name} · {m.artist}
                </p>
              ))}
            </details>
            <div className="flex">
              <button className="secondary" onClick={() => download('twinspin.csv', csv(flatten(snap)))}>
                Export CSV
              </button>
              <button
                className="secondary"
                onClick={() => download('twinspin.json', JSON.stringify(flatten(snap)))}
              >
                Export JSON
              </button>
              <button className="secondary" onClick={() => restore(flatten(snap))}>
                Preview restore
              </button>
            </div>
            <p>
              Exports cover all categories in this snapshot. Restore looks for missing items in the original
              services. All additions require confirmation.
            </p>
          </>
        )}
      </section>
      {snap && <Studio key={snap.when} snap={snap} compose={compose} mobile={mobile || imported} />}
      {!!missing.length && (
        <details className="panel toolkit">
          <summary>Unavailable items · {missing.length}</summary>
          <p>
            Last known skips. Preview or schedule these categories to retry. A new match clears the entry.
          </p>
          <div className="scrollbox">
            {missing.map((m, i) => (
              <div className="music-row" key={i}>
                <span>
                  {m.item.name} · {m.item.artist}
                  <br />
                  {services[m.to]} · {m.reason}
                </span>
                <span>
                  {m.attempts} checks · {new Date(m.last).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </details>
      )}
      <Recap demo={demo} />
    </>
  )
}
