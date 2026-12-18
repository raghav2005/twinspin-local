import { Check, ChevronLeft, CircleAlert, ExternalLink, Search, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import {
  autoSelection,
  batches,
  categories,
  norm,
  opposite,
  services,
  type Media,
  type Plan,
  type Selection,
} from './sync'
import { checklist, spotifyLink, spotifyTask } from './free'
import { download } from './archive'
import { call } from './local'
import { Badge } from './Records'
import { Modal } from './Accounts'

function MediaLink({ item }: { item: Media }) {
  const image =
    item.art && /^https:\/\/([a-z0-9-]+\.)*(mzstatic\.com|scdn\.co)\//i.test(item.art) ? (
      <img
        src={item.art}
        alt=""
        referrerPolicy="no-referrer"
        loading="lazy"
        width="36"
        height="36"
        style={{ verticalAlign: 'middle', marginRight: 8, borderRadius: 7 }}
      />
    ) : null
  return item.url ? (
    <a className="media-link" href={item.url} target="_blank" rel="noreferrer">
      {image}
      {item.name} <ExternalLink size={13} />
    </a>
  ) : (
    <>{item.name}</>
  )
}
export function ManualTasks({ changes }: { changes: Plan['changes'] }) {
  const items = changes.filter((c) => c.status === 'manual')
  if (!items.length) return null
  return (
    <div className="manual-actions">
      <p>
        <strong>{items.length} to do in Spotify.</strong> Open each link and check the edition before saving.
        Twinspin can only submit Apple Music additions with an imported copy.
      </p>
      <button className="secondary" onClick={() => download('spotify-checklist.csv', checklist(items))}>
        Download Spotify checklist
      </button>
      <details>
        <summary>Move several tracks or playlists on iPhone</summary>
        <p>
          In Spotify, open <strong>Your Library → Import your music from other apps</strong> if available.
          Choose Apple Music, then select tracks or playlists. The Apple Music playlist{' '}
          <strong>Twinspin · Offline favorites</strong> can carry your merged favorites. Check Liked Songs
          separately after importing.
        </p>
        <p>
          This optional{' '}
          <a
            href="https://support.spotify.com/article/importing-your-playlists-to-spotify/"
            target="_blank"
            rel="noreferrer"
          >
            Spotify transfer
          </a>{' '}
          uses TuneMyMusic and asks for separate consent. Twinspin never sends it your files or credentials.
        </p>
      </details>
    </div>
  )
}
export function Review({
  id,
  plan: initial,
  back,
  submit,
  demo,
}: {
  id: string
  plan: Plan
  back: () => void
  submit: (selection: Selection) => void
  demo: boolean
}) {
  const [plan, setPlan] = useState(initial)
  const [notice, setNotice] = useState('')
  async function lookup(key: string) {
    const query = window.prompt('Search the destination catalog by title or artist')
    if (!query) return
    try {
      const result = await call<Plan['changes'][number]>('search', { id, key, query })
      setPlan({ ...plan, changes: plan.changes.map((c) => (c.key === key ? result : c)) })
      setNotice(
        result.candidates.length ? 'Choose a destination match below.' : 'No results. Try another search.',
      )
    } catch (e) {
      setNotice(String(e))
    }
  }
  const [selected, setSelected] = useState<Selection>(() => autoSelection(plan))
  const manual = plan.changes.some((c) => c.status === 'manual')
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [limit, setLimit] = useState(60)
  const groups = batches(plan, selected)
  const count = groups.reduce((total, g) => total + (g.items.length || 1), 0)
  const choose = (key: string, id: number) => {
    const next = new Map(selected)
    if (id < 0) next.delete(key)
    else next.set(key, id)
    setSelected(next)
  }
  const visible = plan.changes.filter(
    (c) =>
      (filter === 'all' || c.status === filter) &&
      norm(
        [
          c.source.artist,
          c.source.name,
          c.target.listName,
          categories[c.target.category],
          services[c.to],
        ].join(' '),
      ).includes(norm(query)),
  )
  const ready = visible.filter((c) => c.status === 'ready')
  const all = ready.every((c) => selected.has(c.key))
  return (
    <>
      <button className="back" onClick={back}>
        <ChevronLeft size={18} /> Sync settings
      </button>
      <div className="title">
        <div>
          <h1>Review changes</h1>
          <p>
            {plan.present} already present · {demo ? 'Sample libraries only' : 'No changes made yet'}
          </p>
        </div>
      </div>
      {plan.warnings.length > 0 && (
        <details className="alert">
          <summary>
            {plan.warnings.length} library {plan.warnings.length === 1 ? 'notice' : 'notices'}
          </summary>
          {plan.warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
        </details>
      )}
      <ManualTasks changes={plan.changes} />
      {notice && <p role="status">{notice}</p>}
      <div className="panel preview">
        {plan.changes.length === 0 ? (
          <div className="empty">
            <Check size={34} />
            <h2>No additions found</h2>
            <p>These categories have no missing items to add.</p>
          </div>
        ) : (
          <>
            <div className="filters">
              <div className="tabs">
                {Object.entries({
                  all: 'All',
                  ready: 'Matched',
                  review: 'Review',
                  skipped: 'Skipped',
                  ...(manual ? { manual: 'In Spotify' } : {}),
                }).map(([id, name]) => (
                  <button
                    key={id}
                    aria-pressed={id === filter}
                    onClick={() => {
                      setFilter(id)
                      setLimit(60)
                    }}
                  >
                    {name}{' '}
                    <span>
                      {id === 'all'
                        ? plan.changes.length
                        : plan.changes.filter((c) => c.status === id).length}
                    </span>
                  </button>
                ))}
              </div>
              <label className="search">
                <Search size={16} />
                <input
                  aria-label="Search changes"
                  placeholder="Search changes"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
            </div>
            {!!ready.length && (
              <button
                className="text-btn checkall"
                onClick={() => {
                  const next = new Map(selected)
                  for (const c of ready)
                    if (all) next.delete(c.key)
                    else if (!next.has(c.key)) next.set(c.key, 0)
                  setSelected(next)
                }}
              >
                {all ? 'Deselect' : 'Select'} {ready.length} matched
              </button>
            )}
            {!visible.length && <p className="empty">No changes match this filter.</p>}
            {visible.slice(0, limit).map((c) => (
              <div className="proposal" key={c.key}>
                {c.status === 'ready' ? (
                  <input
                    type="checkbox"
                    aria-label={'Add ' + c.source.name}
                    checked={selected.has(c.key)}
                    onChange={(e) => choose(c.key, e.target.checked ? 0 : -1)}
                  />
                ) : (
                  <CircleAlert className={c.status} size={19} />
                )}
                <div className="details">
                  <strong>
                    <MediaLink item={c.source} />
                  </strong>
                  <div className="sub">
                    {c.source.artist} ·{' '}
                    {
                      services[
                        c.reason === 'Already in this catalog' ||
                        (c.status === 'manual' && c.source.url?.startsWith('https://open.spotify.com/'))
                          ? c.to
                          : opposite(c.to)
                      ]
                    }
                  </div>
                  <div className={'reason ' + c.status}>{c.reason}</div>
                  {c.status === 'manual' && (
                    <a href={spotifyLink(c)} target="_blank" rel="noreferrer">
                      {spotifyTask(c)} in Spotify <ExternalLink size={13} />
                    </a>
                  )}
                  {c.status !== 'manual' && !c.createOnly && (
                    <button className="text-btn" onClick={() => lookup(c.key)}>
                      Search catalog
                    </button>
                  )}
                  {(c.status === 'review' || c.candidates.length > 1) && (
                    <label className="pick">
                      Destination match
                      <select
                        aria-label={'Choose match for ' + c.source.name}
                        value={selected.get(c.key) ?? -1}
                        onChange={(e) => choose(c.key, Number(e.target.value))}
                      >
                        <option value="-1">Skip this item</option>
                        {c.candidates.map((x, i) => (
                          <option value={i} key={x.id}>
                            {x.name} · {x.artist}
                            {x.ms
                              ? ' · ' +
                                Math.floor(x.ms / 60000) +
                                'm ' +
                                Math.floor((x.ms % 60000) / 1000) +
                                's'
                              : ''}
                            {x.explicit ? ' · Explicit' : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <div className="destination">
                  <div className="row">
                    <Badge s={c.to} />
                    {services[c.to]}
                  </div>
                  <div className="sub">
                    {c.target.listName
                      ? (c.target.listId ? 'In ' : 'New playlist · ') + c.target.listName
                      : c.target.category === 'favorites'
                        ? c.to === 'apple'
                          ? 'Favorite Songs'
                          : 'Liked Songs'
                        : categories[c.target.category]}
                  </div>
                  {selected.has(c.key) && !c.createOnly && (
                    <div className="sub">
                      <MediaLink item={c.candidates[selected.get(c.key)!]} />
                    </div>
                  )}
                </div>
              </div>
            ))}
            {visible.length > limit && (
              <button className="text-btn more" onClick={() => setLimit(limit + 60)}>
                Show more changes
              </button>
            )}
          </>
        )}
      </div>
      <div className="actions sticky">
        <span className="safety">
          <ShieldCheck size={18} />
          {count} {count === 1 ? 'addition' : 'additions'} selected
          {filter !== 'all' || query ? ' overall' : ''}
        </span>
        <button className="primary" disabled={!count} onClick={() => setConfirm(true)}>
          {demo ? 'Review demo sync' : 'Review sync'}
        </button>
      </div>
      {confirm && (
        <Modal title={demo ? 'Run demo sync?' : 'Add selected music?'} close={() => setConfirm(false)}>
          <p>
            {demo
              ? 'Only the in-memory samples will change.'
              : 'These additions will change your connected libraries. Existing items stay in place.'}
          </p>
          <div className="summary">
            {groups.map((g) => (
              <div className="row" key={JSON.stringify([g.to, g.target])}>
                <Badge s={g.to} />
                <span>
                  <span className="sr-only">{services[g.to]} · </span>
                  {g.target.listName
                    ? (g.target.listId ? 'Append to ' : 'Create ') + g.target.listName
                    : categories[g.target.category]}
                </span>
                <b className="push">{g.items.length || 1}</b>
              </div>
            ))}
          </div>
          <div className="modal-footer">
            <button className="secondary" onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button className="primary" onClick={() => submit(selected)}>
              {demo ? 'Run demo sync' : 'Confirm ' + count + (count === 1 ? ' addition' : ' additions')}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
