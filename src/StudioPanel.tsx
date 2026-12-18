import { useState } from 'react'
import { call } from './local'
import type { Snapshot } from './archive'
import { services, type Service } from './sync'
import type { Mix, Cleanup, Tickets } from './studio'
export function Studio({
  snap,
  compose,
  mobile,
}: {
  snap: Snapshot
  compose: (m: Mix) => void
  mobile: boolean
}) {
  const [from, setFrom] = useState<Service>('apple'),
    [ids, setIds] = useState<string[]>([]),
    [name, setName] = useState(''),
    [size, setSize] = useState(0),
    [repeat, setRepeat] = useState(true)
  const [armed, setArmed] = useState(false),
    [mode, setMode] = useState<Cleanup['mode']>('managed'),
    [category, setCategory] = useState<Cleanup['category']>('favorites'),
    [ticket, setTicket] = useState<Tickets>(),
    [chosen, setChosen] = useState<number[]>([]),
    [phrase, setPhrase] = useState(''),
    [note, setNote] = useState(''),
    [busy, setBusy] = useState(false)
  function reset() {
    setChosen([])
    setPhrase('')
    setTicket(undefined)
    setNote('')
  }
  async function inspect() {
    reset()
    setBusy(true)
    try {
      setTicket(await call<Tickets>('cleanup', { when: snap.when, demo: snap.demo, category, mode }))
    } catch (e) {
      setNote(String(e))
    } finally {
      setBusy(false)
    }
  }
  async function apply() {
    setBusy(true)
    try {
      const result = await call<{ count: number }>('remove', { id: ticket?.id, phrase, chosen })
      reset()
      setArmed(false)
      setNote(result.count + ' removed from Spotify. Schedules are paused. Refresh your comparison.')
    } catch (e) {
      setNote(String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      {snap.scope.includes('playlists') && (
        <details className="panel toolkit">
          <summary>Copy, merge or split playlists</summary>
          <p>
            Create new private playlists on the other service. Select in playback order. Originals stay
            intact.
          </p>
          <select
            aria-label="Playlist source"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value as Service)
              setIds([])
            }}
          >
            <option value="apple">Apple Music → Spotify</option>
            <option value="spotify">Spotify → Apple Music</option>
          </select>
          <div className="scrollbox">
            {snap[from].playlists
              .filter((l) => !l.readOnly)
              .map((l) => (
                <label key={l.id}>
                  <input
                    type="checkbox"
                    checked={ids.includes(l.id)}
                    onChange={(e) =>
                      setIds(e.target.checked ? [...ids, l.id] : ids.filter((s) => s !== l.id))
                    }
                  />{' '}
                  {ids.includes(l.id) ? ids.indexOf(l.id) + 1 + '. ' : ''}
                  {l.name} · {l.tracks.length}
                </label>
              ))}
          </div>
          <div className="grid-tools">
            <label>
              New playlist name
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              Tracks per list (0 for one)
              <input type="number" min={0} value={size} onChange={(e) => setSize(Number(e.target.value))} />
            </label>
          </div>
          <label>
            <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} /> Keep
            repeated tracks in order
          </label>
          <button
            className="secondary"
            disabled={!ids.length || !name.trim()}
            onClick={() => compose({ from, name, repeat, size, ids, when: snap.when })}
          >
            Preview playlist copy
          </button>
        </details>
      )}
      {!mobile && (
        <details
          className="panel toolkit"
          onToggle={(e) => {
            if (!e.currentTarget.open) {
              reset()
              setArmed(false)
            }
          }}
        >
          <summary>Advanced · reviewed removals</summary>
          <p>
            Optional, host only. The normal merge keeps everything. Compare this snapshot against both
            libraries again before any removal. Apple changes require a manual step. Keep a private backup.
          </p>
          <label>
            <input
              type="checkbox"
              checked={armed}
              onChange={(e) => {
                reset()
                setArmed(e.target.checked)
              }}
            />{' '}
            Enable removal review for this session
          </label>
          {armed && (
            <>
              <div className="grid-tools">
                <select
                  aria-label="Collection to reconcile"
                  disabled={busy}
                  value={category}
                  onChange={(e) => {
                    reset()
                    setCategory(e.target.value as Cleanup['category'])
                  }}
                >
                  <option value="favorites">Liked songs</option>
                  <option value="albums">Albums</option>
                </select>
                <select
                  disabled={busy}
                  aria-label="Removal policy"
                  value={mode}
                  onChange={(e) => {
                    reset()
                    setMode(e.target.value as Cleanup['mode'])
                  }}
                >
                  <option value="managed">Removed since snapshot</option>
                  <option value="mirror">Mirror Apple on Spotify</option>
                  <option value="undo">Undo last eligible Spotify additions</option>
                </select>
              </div>
              <p>
                {mode === 'mirror'
                  ? 'Run an Apple-to-Spotify addition preview first. This step lists extra Spotify items, including independent saves.'
                  : mode === 'managed'
                    ? 'List previously shared items that are now missing on one service.'
                    : 'Review Spotify saves from the most recent successful eligible run.'}
              </p>
              <button disabled={busy} className="secondary" onClick={inspect}>
                Compare for removals
              </button>
              {ticket && (
                <>
                  <h3>{ticket.choices.length} possible Spotify removals</h3>
                  <div className="scrollbox">
                    {ticket.choices.map((m, i) => (
                      <label key={i}>
                        <input
                          type="checkbox"
                          checked={chosen.includes(i)}
                          onChange={(e) => {
                            setPhrase('')
                            setChosen(e.target.checked ? [...chosen, i] : chosen.filter((x) => x !== i))
                          }}
                        />{' '}
                        {m.name} · {m.artist}
                      </label>
                    ))}
                  </div>
                  {ticket.manual.map((m) => (
                    <p key={m.id}>
                      Review in {services.apple} ·{' '}
                      {m.url ? (
                        <a href={m.url} target="_blank" rel="noreferrer">
                          {m.name}
                        </a>
                      ) : (
                        m.name
                      )}
                    </p>
                  ))}
                  {!!chosen.length && (
                    <>
                      <label>
                        Type REMOVE {chosen.length} to confirm. Automatic schedules will pause.
                        <input value={phrase} onChange={(e) => setPhrase(e.target.value)} />
                      </label>
                      <button
                        disabled={busy || phrase !== 'REMOVE ' + chosen.length}
                        className="secondary"
                        onClick={apply}
                      >
                        Remove {chosen.length} from {snap.demo ? 'demo ' : ''}Spotify
                      </button>
                    </>
                  )}
                </>
              )}
            </>
          )}
          {note && <p role="status">{note}</p>}
        </details>
      )}
    </>
  )
}
