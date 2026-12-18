import { editions } from './reconcile'
import { kinds } from './filters'
import { useState } from 'react'
import { call } from './local'
import { directions } from './Records'
import { categories, type Options, type Service, type Direction } from './sync'
import type { Route, Profile } from './rules'
type Lists = Record<Service, { name: string; id: string }[]>
export function Controls({
  value: o,
  free,
  imported,
  canUpload,
  update,
  demo,
  profiles,
  refresh,
}: {
  free: boolean
  imported: boolean
  canUpload: boolean
  value: Options
  update: (o: Options) => void
  demo: boolean
  profiles: Profile[]
  refresh: () => Promise<void>
}) {
  const [lists, setLists] = useState<Lists>(),
    [name, setName] = useState(''),
    [note, setNote] = useState('')
  const patch = (v: Partial<Options>) => update({ ...o, ...v })
  const routes = o.routes ?? []
  async function save(remove = false) {
    try {
      await call('profile', { name: name.trim(), demo, options: o, remove })
      await refresh()
      setNote(remove ? 'Removed profile' : 'Saved profile')
    } catch (e) {
      setNote(String(e))
    }
  }
  const dirs = Object.entries(directions).map(([id, d]) => (
    <option key={id} value={id}>
      {d}
    </option>
  ))
  const route = (i: number, v: Partial<Route>) =>
    patch({ routes: routes.map((r, n) => (n === i ? { ...r, ...v } : r)) })
  return (
    <details className="panel toolkit">
      <summary>Profiles & sync rules</summary>
      <p>
        By default, merge both sides and keep every like and favorite. Rules below override the main
        direction.
      </p>
      <div className="flex">
        <select
          aria-label="Load profile"
          value=""
          onChange={(e) => {
            const p = profiles.find((p) => p.demo === demo && p.name === e.target.value)
            if (p) {
              setName(p.name)
              update(p.options)
              setNote('Loaded ' + p.name)
            }
          }}
        >
          <option value="">Load {demo ? 'demo' : 'live'} profile</option>
          {profiles
            .filter((p) => p.demo === demo)
            .map((p) => (
              <option key={p.name}>{p.name}</option>
            ))}
        </select>
        <input placeholder="Profile name" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="secondary" onClick={() => save()}>
          Save profile
        </button>
        {profiles.some((p) => p.demo === demo && p.name === name) && (
          <button className="text-btn" onClick={() => save(true)}>
            Forget profile
          </button>
        )}
      </div>
      {note && <p role="status">{note}</p>}
      <div className="grid-tools">
        {o.categories.map((c) => (
          <label key={c}>
            {categories[c]}
            <select
              value={o.directions?.[c] || ''}
              onChange={(e) => patch({ directions: { ...o.directions, [c]: e.target.value || undefined } })}
            >
              <option value="">Use main direction</option>
              {dirs}
            </select>
          </label>
        ))}
      </div>
      {o.categories.includes('playlists') && (
        <>
          <h3>Playlist pairs</h3>
          <label>
            <input
              type="checkbox"
              checked={!!o.onlyLinked}
              onChange={(e) => patch({ onlyLinked: e.target.checked })}
            />{' '}
            Only sync selected playlists
          </label>
          <p>
            Choose one side to match by name, or choose both to link them across renames. Each playlist can
            belong to one pair.
          </p>
          <button
            className="text-btn"
            onClick={() =>
              call<Lists>('lists', { demo })
                .then(setLists)
                .catch((e) => setNote(String(e)))
            }
          >
            Load my playlists
          </button>
          {routes.map((r, i) => (
            <div className="flex" key={i}>
              {(['apple', 'spotify'] as const).map((s) => (
                <select
                  key={s}
                  value={r[s] || ''}
                  aria-label={s + ' playlist'}
                  onChange={(e) => route(i, { [s]: e.target.value || undefined })}
                >
                  <option value="">{s === 'apple' ? 'Apple Music' : 'Spotify'} · auto</option>
                  {r[s] && !lists?.[s].some((p) => p.id === r[s]) && <option value={r[s]}>{r[s]}</option>}
                  {lists?.[s].map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              ))}
              <select
                aria-label="Pair direction"
                value={r.direction}
                onChange={(e) => route(i, { direction: e.target.value as Direction })}
              >
                {dirs}
                <option value="off">Exclude</option>
              </select>
              <button
                className="text-btn"
                onClick={() => patch({ routes: routes.filter((_, n) => n !== i) })}
              >
                Remove rule
              </button>
            </div>
          ))}
          {lists && (
            <button
              className="secondary"
              onClick={() =>
                patch({ routes: [...routes, { direction: o.directions?.playlists ?? o.direction }] })
              }
            >
              Add playlist rule
            </button>
          )}
        </>
      )}
      <h3>Filters & smart playlists</h3>
      <div className="grid-tools">
        <label>
          Added in last N days
          <input
            type="number"
            min="0"
            placeholder="All time"
            value={o.days ?? ''}
            onChange={(e) => patch({ days: Number(e.target.value) })}
          />
        </label>
        <label>
          From
          <input type="date" value={o.after || ''} onChange={(e) => patch({ after: e.target.value })} />
        </label>
        <label>
          Through
          <input type="date" value={o.before || ''} onChange={(e) => patch({ before: e.target.value })} />
        </label>
        <label>
          Exclude artists
          <textarea
            placeholder="One name per line"
            value={o.excludeArtists || ''}
            onChange={(e) => patch({ excludeArtists: e.target.value })}
          />
        </label>
        <label>
          Exclude songs or albums
          <textarea
            placeholder="One title per line"
            value={o.excludeTitles || ''}
            onChange={(e) => patch({ excludeTitles: e.target.value })}
          />
        </label>
        <label>
          Smart favorites playlist
          <input
            placeholder="Optional name"
            value={o.smart || ''}
            onChange={(e) => patch({ smart: e.target.value })}
          />
        </label>
      </div>
      <p>Date filters skip unknown dates. Leave formats unchecked to include all releases.</p>
      <div className="flex">
        {kinds.map((k) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={o.formats?.includes(k) || false}
              onChange={(e) =>
                patch({
                  formats: e.target.checked ? [...(o.formats || []), k] : o.formats?.filter((i) => i !== k),
                })
              }
            />{' '}
            {k}
          </label>
        ))}
      </div>
      <label>
        <input type="checkbox" checked={!!o.clean} onChange={(e) => patch({ clean: e.target.checked })} />{' '}
        Exclude explicit recordings
      </label>
      <label>
        <input
          type="checkbox"
          checked={!!o.metadata}
          onChange={(e) => patch({ metadata: e.target.checked })}
        />{' '}
        Copy descriptions when creating playlists
      </label>
      {!imported && (canUpload || o.covers) && (
        <label>
          <input type="checkbox" checked={!!o.covers} onChange={(e) => patch({ covers: e.target.checked })} />{' '}
          Copy my Apple playlist covers to new Spotify playlists. I have rights to these images.
        </label>
      )}
      <label>
        <input type="checkbox" checked={!!o.offline} onChange={(e) => patch({ offline: e.target.checked })} />{' '}
        Prepare offline favorites {free ? 'in Apple Music' : 'on both services'}
      </label>
      <p>
        Smart lists add matching favorites from both accounts, independent of direction.{' '}
        {free
          ? 'Spotify Free does not include offline music. Open Twinspin · Offline favorites in Apple Music to download it.'
          : 'In each music app, open Twinspin · Offline favorites and choose Download on each device.'}{' '}
        <a href="https://support.spotify.com/article/listen-offline/" target="_blank" rel="noreferrer">
          Spotify
        </a>{' '}
        ·{' '}
        <a
          href="https://support.apple.com/guide/iphone/add-music-and-listen-offline-iph0cff2d191/ios"
          target="_blank"
          rel="noreferrer"
        >
          Apple Music
        </a>
      </p>
      <h3>Matching & conflicts</h3>
      <div className="grid-tools">
        <label>
          Previously synced, now missing
          <select
            value={o.conflicts ?? 'merge'}
            onChange={(e) => patch({ conflicts: e.target.value as Options['conflicts'] })}
          >
            <option value="merge">Merge again (default)</option>
            <option value="review">Ask before restoring</option>
            <option value="respect">Respect removal</option>
          </select>
        </label>
        <label>
          Prefer in suggestions
          <select
            value={o.version || ''}
            onChange={(e) => patch({ version: e.target.value as Options['version'] })}
          >
            <option value="">Source edition</option>
            {editions.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        <input type="checkbox" checked={!!o.strict} onChange={(e) => patch({ strict: e.target.checked })} />{' '}
        Require review without matching catalog codes
      </label>
      <label>
        <input
          type="checkbox"
          checked={o.incremental !== false}
          onChange={(e) => patch({ incremental: e.target.checked })}
        />{' '}
        Reuse recent catalog lookups
      </label>
      <label>
        <input
          type="checkbox"
          checked={o.verify !== false}
          onChange={(e) => patch({ verify: e.target.checked })}
        />{' '}
        Recheck destinations after writing
      </label>
      <h3>Live automatic additions</h3>
      <label>
        Hold for review above{' '}
        <input
          type="number"
          min="1"
          max="5000"
          value={o.limit ?? 50}
          onChange={(e) => patch({ limit: Number(e.target.value) })}
        />{' '}
        additions
      </label>
      <label>
        <input
          type="checkbox"
          checked={!!o.allowNew}
          onChange={(e) => patch({ allowNew: e.target.checked })}
        />{' '}
        Allow new playlists
      </label>
      <label>
        <input
          type="checkbox"
          checked={!!o.allowPublic}
          onChange={(e) => patch({ allowPublic: e.target.checked })}
        />{' '}
        Allow public and unknown-visibility playlists
      </label>
    </details>
  )
}
