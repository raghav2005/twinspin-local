import { appearance } from './desktop'
import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  CalendarClock,
  CheckCircle2,
  CircleHelp,
  Clock3,
  Disc3,
  FlaskConical,
  Heart,
  History,
  Link2,
  ListMusic,
  LoaderCircle,
  Music2,
  RefreshCw,
  ScanLine,
  Settings2,
  ShieldCheck,
  TriangleAlert,
  X,
} from 'lucide-react'
import '@fontsource-variable/manrope'
import './style.css'
import { Accounts, Modal, message } from './Accounts'
import { Records, directions } from './Records'
import { LibraryPage, RunDetails } from './Library'
import type { Row } from './archive'
import { Controls } from './Controls'
import { Review, ManualTasks } from './Review'
import { finishSpotify } from './auth'
import { paired, call } from './local'
import { Pairing } from './Pairing'
import { Schedule } from './Schedule'
import type { Run, Status } from './contracts'
import { categories, defaultOptions, type Category, type Options, type Plan, type Selection } from './sync'

const layout = [
  ['favorites', Heart, 'Spotify Liked Songs and Apple Music Favorite Songs'],
  ['playlists', ListMusic, 'Personal playlists and their tracks'],
  ['albums', Disc3, 'Saved albums in both libraries'],
  ['artists', Heart, 'Review artist follows and favorites'],
  ['favoriteAlbums', Disc3, 'Apple favorites to saved Spotify albums'],
  ['songs', Music2, 'Apple library songs and a separate Spotify playlist'],
] as const
type Screen = 'library' | 'home' | 'history' | 'schedule' | 'reading' | 'review' | 'writing' | 'result'
function Root() {
  const [data, setData] = useState<Status | null>(null)
  const [issue, setIssue] = useState('')
  const [connectionError, setConnectionError] = useState('')
  const [callback, setCallback] = useState(false)
  const [starting, setStarting] = useState(true)
  async function refresh() {
    try {
      const next = await call('status')
      if (paired()) setData(next)
      setConnectionError('')
    } catch (e) {
      setConnectionError(message(e))
    }
  }
  useEffect(() => {
    const unpair = () => {
      setData(null)
      setCallback(false)
      setIssue('')
    }
    window.addEventListener('unpaired', unpair)
    async function boot() {
      if (paired()) {
        try {
          setCallback(await finishSpotify())
        } catch (e) {
          setIssue(message(e))
          setCallback(true)
        }
        await refresh()
      }
      setStarting(false)
    }
    void boot()
    const timer = setInterval(() => {
      if (paired() && !document.hidden) void refresh()
    }, 2000)
    return () => {
      clearInterval(timer)
      window.removeEventListener('unpaired', unpair)
    }
  }, [])
  if (starting) return <main className="empty">Connecting to the local service…</main>
  if (!data) return <Pairing ready={refresh} error={connectionError} />
  return (
    <>
      <App data={data} refresh={refresh} issue={issue} callback={callback} />
      {connectionError && (
        <div className="offline" role="alert">
          {connectionError}
        </div>
      )}
    </>
  )
}
function App({
  data,
  refresh,
  issue,
  callback,
}: {
  data: Status
  refresh: () => Promise<void>
  issue: string
  callback: boolean
}) {
  const active = data.connected.apple && data.connected.spotify
  const [screen, setScreen] = useState<Screen>('home')
  const [options, setOptions] = useState<Options>(defaultOptions)
  const [demo, setDemo] = useState(!active)
  const available = layout.filter(
    ([id]) => demo || id !== 'artists' || data.spotifyAccess?.features?.artists !== false,
  )
  const imported = !demo && data.spotifyImport
  const free = !demo && !!data.spotifyFree
  const [accounts, setAccounts] = useState(callback)
  const [help, setHelp] = useState(false)
  const [authError, setAuthError] = useState(issue)
  const [error, setError] = useState('')
  const [plan, setPlan] = useState<Plan | null>(null)
  const [completed, setCompleted] = useState(0)
  const [clear, setClear] = useState(false)
  const previewId = useRef('')
  const busy = screen === 'reading' || screen === 'writing'
  const history = data.history
  const status =
    data.busy || (screen === 'reading' ? 'Comparing both libraries…' : 'Waiting for the local service…')
  useEffect(() => {
    if (!active && !demo) {
      setDemo(true)
      setScreen('home')
      setPlan(null)
    }
  }, [active, demo])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screen])
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    if (busy) window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [busy])
  function navigate(next: Screen) {
    setError('')
    setPlan(null)
    previewId.current = ''
    setScreen(next)
  }
  function openAccounts() {
    setAuthError('')
    setAccounts(true)
  }
  function changeMode(d: boolean) {
    navigate('home')
    setDemo(d)
  }
  function toggle(c: Category) {
    const set = new Set(options.categories)
    if (set.has(c)) set.delete(c)
    else set.add(c)
    setOptions({ ...options, categories: [...set] })
  }
  async function preview(
    request: Options = options,
    sample = demo,
    rows?: Row[],
    mix?: import('./studio').Mix,
  ) {
    if (!sample && !active) {
      openAccounts()
      return
    }
    setOptions(request)
    setDemo(sample)
    setScreen('reading')
    setError('')
    try {
      const next = await call<{ id: string; plan: Plan }>(mix ? 'compose' : rows ? 'restore' : 'preview', {
        mix,
        options: request,
        demo: sample,
        rows,
      })
      previewId.current = next.id
      setPlan(next.plan)
      setScreen('review')
    } catch (e) {
      setError(message(e).includes('aborted') ? '' : message(e))
      setScreen('home')
    } finally {
      void refresh()
    }
  }
  const locked = useRef(false)
  async function submit(selection: Selection) {
    if (!previewId.current || !plan || locked.current) return
    locked.current = true
    setScreen('writing')
    setCompleted(0)
    try {
      const entry = await call<Run>('approve', { id: previewId.current, selection: [...selection] })
      setCompleted(entry.count)
      setError(entry.error || '')
    } catch (e) {
      setError(message(e))
    } finally {
      if (!plan.changes.some((c) => c.status === 'manual')) setPlan(null)
      setScreen('result')
      previewId.current = ''
      locked.current = false
      void refresh()
    }
  }
  return (
    <>
      <header className="topbar">
        <div className="bar-inner">
          <button className="brand" disabled={busy} onClick={() => navigate('home')}>
            <img width="34" height="34" src="/icon.svg" alt="" />
            Twinspin
          </button>
          <nav>
            <button
              disabled={busy}
              aria-current={
                screen !== 'history' && screen !== 'schedule' && screen !== 'library' ? 'page' : undefined
              }
              onClick={() => {
                if (screen !== 'home') navigate('home')
              }}
            >
              <ArrowLeftRight size={17} />
              Sync
            </button>
            <button
              disabled={busy}
              aria-current={screen === 'schedule' ? 'page' : undefined}
              onClick={() => navigate('schedule')}
            >
              <CalendarClock size={17} />
              Schedule
            </button>
            <button
              disabled={busy}
              aria-current={screen === 'history' ? 'page' : undefined}
              onClick={() => navigate('history')}
            >
              <History size={18} />
              History
            </button>
            <button
              disabled={busy}
              aria-current={screen === 'library' ? 'page' : undefined}
              onClick={() => navigate('library')}
            >
              <ListMusic size={17} />
              Library
            </button>
          </nav>
          <div className="utilities">
            {demo && (
              <button className="demo-tag" disabled={busy} onClick={openAccounts}>
                <FlaskConical size={15} />
                <span>
                  Demo<span className="long"> mode</span>
                </span>
              </button>
            )}
            <button
              className="square"
              disabled={busy}
              title="Accounts and installation"
              aria-label="Accounts and installation"
              onClick={openAccounts}
            >
              <Settings2 size={21} />
            </button>
          </div>
        </div>
      </header>
      <main>
        {imported && (
          <p className="alert">
            Spotify copy imported {new Date(imported.importedAt).toLocaleDateString()}. Additions to Spotify
            are manual.{' '}
            {data.mobile ? (
              'Refresh files on the host.'
            ) : (
              <button className="text-btn" onClick={openAccounts}>
                Refresh files
              </button>
            )}
          </p>
        )}
        {screen === 'library' && (
          <LibraryPage
            mac={!!data.mac}
            free={free}
            imported={!!imported}
            mobile={data.mobile}
            compose={(mix) => preview(options, demo, undefined, mix)}
            key={String(demo) + String(data.spotifyImport?.importedAt)}
            demo={demo}
            restore={(rows) => preview(options, demo, rows)}
          />
        )}
        {screen === 'schedule' && (
          <Schedule status={data} demo={demo} refresh={refresh} options={options} inspect={preview} />
        )}
        {screen === 'home' && (
          <>
            <div className="title">
              <div>
                <h1>Library sync</h1>
                <p>
                  {demo
                    ? 'Try a sync with sample libraries or connect your accounts.'
                    : 'Choose what to compare across your music libraries.'}
                </p>
              </div>
              <button className="secondary connect" onClick={openAccounts}>
                <Link2 size={18} />
                {demo ? 'Connect accounts' : 'Manage accounts'}
              </button>
            </div>
            {error && (
              <div className="alert row" role="alert">
                <TriangleAlert size={18} />
                <span>{error}</span>
                <button className="square push" aria-label="Dismiss error" onClick={() => setError('')}>
                  <X size={18} />
                </button>
              </div>
            )}
            {!demo &&
              data.spotifyAccess?.authorizedAt &&
              Date.now() - data.spotifyAccess.authorizedAt >= 173 * 86400000 && (
                <p className="alert">
                  Spotify access may need renewal. Open Accounts to renew with the same Spotify account.
                </p>
              )}
            {data.expires && data.expires < Date.now() + 604800000 ? (
              <p className="alert">
                Apple authorization expires {new Date(data.expires).toLocaleString()}. Reconnect in Accounts.
              </p>
            ) : null}
            {(data.inbox.length > 0 || data.jobs.length > 1) && (
              <button className="running" onClick={() => navigate('schedule')}>
                {data.jobs.filter((j) => j.enabled).length} active schedules · {data.inbox.length} awaiting
                review
              </button>
            )}
            {data.schedule.enabled && (
              <button className="running" onClick={() => navigate('schedule')}>
                <CalendarClock size={17} />
                {data.schedule.demo ? 'Demo' : 'Live'} schedule ·{' '}
                {data.schedule.mode === 'review' ? 'Preview only' : 'Auto-add exact matches'} · Next{' '}
                {new Date(data.schedule.next!).toLocaleString()}
              </button>
            )}
            <Records
              imported={!!imported}
              demo={demo}
              direction={options.direction}
              change={(direction) => setOptions({ ...options, direction })}
            />
            <section className="panel scope">
              <div className="panel-heading">
                <h2>What to sync</h2>
                <button
                  className="text-btn"
                  onClick={() =>
                    setOptions({
                      ...options,
                      categories:
                        options.categories.length === available.length ? [] : available.map((l) => l[0]),
                    })
                  }
                >
                  {options.categories.length === available.length ? 'Deselect all' : 'Select all'}
                </button>
              </div>
              {layout.map(([id, Icon, desc]) => (
                <button
                  role="switch"
                  aria-label={categories[id]}
                  aria-checked={options.categories.includes(id)}
                  key={id}
                  className="scope-row"
                  disabled={
                    !demo &&
                    id === 'artists' &&
                    data.spotifyAccess?.features?.artists === false &&
                    !options.categories.includes(id)
                  }
                  onClick={() => toggle(id)}
                >
                  <span className={'tile ' + id}>
                    <Icon size={21} strokeWidth={2.25} fill={id === 'favorites' ? 'currentColor' : 'none'} />
                  </span>
                  <span className="details">
                    <strong>{categories[id]}</strong>
                    <span className="sub">
                      {!demo && id === 'artists' && data.spotifyAccess?.features?.artists === false
                        ? 'Reconnect Spotify and allow artist access to enable this.'
                        : desc}
                    </span>
                  </span>
                  <span className="switch push" />
                </button>
              ))}
            </section>
            <Controls
              key={String(demo)}
              value={options}
              update={setOptions}
              demo={demo}
              profiles={data.profiles}
              free={free}
              imported={!!imported}
              canUpload={demo || data.spotifyAccess?.features?.covers !== false}
              refresh={refresh}
            />
            <div className="actions">
              <span className="safety">
                <ShieldCheck size={19} />
                Adds only. Nothing gets deleted.
              </span>
              <button className="primary" disabled={!options.categories.length} onClick={() => preview()}>
                <ScanLine size={19} />
                Preview sync
              </button>
            </div>
            <button
              className="help"
              onClick={() => preview({ direction: 'both', categories: ['favorites'], offline: true })}
            >
              <Heart size={16} />
              {free ? 'Merge favorites & prepare Apple downloads' : 'Merge favorites & prepare downloads'}
            </button>
            <button className="help" onClick={() => setHelp(true)}>
              <CircleHelp size={15} />
              How matching works
            </button>
          </>
        )}
        {screen === 'review' && plan && (
          <Review
            id={previewId.current}
            plan={plan}
            demo={demo}
            submit={submit}
            back={() => navigate('home')}
          />
        )}
        {busy && (
          <section className="panel empty" aria-live="polite">
            <LoaderCircle className="spin" size={42} />
            <h2>{screen === 'reading' ? 'Comparing libraries' : 'Applying additions'}</h2>
            <p>{status}</p>
            {screen === 'reading' ? (
              <button
                className="secondary"
                onClick={() => void call('cancel').catch((e) => setError(message(e)))}
              >
                Cancel scan
              </button>
            ) : (
              <p>{data.progress ?? completed} submitted. Keep this window open.</p>
            )}
          </section>
        )}
        {screen === 'result' && (
          <section className="panel empty">
            {error ? <TriangleAlert size={40} className="review" /> : <CheckCircle2 size={44} />}
            <h1>{error ? 'Sync stopped' : demo ? 'Demo sync complete' : 'Additions submitted'}</h1>
            <p>
              {completed} {completed === 1 ? 'addition' : 'additions'}{' '}
              {demo ? 'applied to the sample libraries.' : 'accepted for processing.'}
            </p>
            {error && (
              <div role="alert" className="alert">
                {error} Earlier batches may have succeeded. Check both services before starting a fresh scan.
              </div>
            )}
            <p>
              {demo
                ? 'Only the local samples changed. Preview again to see what’s left.'
                : 'Apple Music can take time to update. Re-scan after the libraries settle to verify the changes.'}
            </p>
            {plan && <ManualTasks changes={plan.changes} />}
            {options.offline && (
              <button className="secondary" onClick={() => navigate('library')}>
                Offline listening options
              </button>
            )}
            <div className="row">
              <button className="secondary" onClick={() => navigate('home')}>
                Back to sync
              </button>
              {demo && !error && (
                <button className="primary" onClick={() => preview()}>
                  <RefreshCw size={17} />
                  Preview again
                </button>
              )}
            </div>
          </section>
        )}
        {screen === 'history' && (
          <>
            <div className="title">
              <div>
                <h1>Sync history</h1>
                <p>Manual and scheduled runs on the local service.</p>
              </div>
              {!!history.length && (
                <button className="secondary" onClick={() => setClear(true)}>
                  Clear history
                </button>
              )}
            </div>
            <section className="panel">
              {history.length === 0 ? (
                <div className="empty">
                  <Clock3 size={36} />
                  <h2>No syncs yet</h2>
                  <p>Your previews from the scheduler and confirmed syncs will appear here.</p>
                  <button className="primary" onClick={() => navigate('home')}>
                    Go to sync
                  </button>
                </div>
              ) : (
                history.map((h) => (
                  <div key={h.when} className="history-row row">
                    <span className="tile playlists">
                      <History size={20} />
                    </span>
                    <div className="details">
                      <strong>
                        {directions[h.direction]}
                        {h.demo ? ' · Demo' : ''}
                      </strong>
                      <span className="sub">
                        {new Date(h.when).toLocaleString()} ·{' '}
                        {h.trigger === 'manual'
                          ? 'Manual'
                          : h.trigger === 'change'
                            ? 'Library change or catch-up'
                            : h.trigger === 'retry'
                              ? 'Connection retry'
                              : h.mode === 'exact'
                                ? 'Scheduled additions'
                                : 'Scheduled preview'}
                      </span>
                      {h.confirmed !== undefined && (
                        <span className="sub">
                          {h.confirmed} of {h.count} confirmed by rereading the destination
                          {h.confirmed < h.count ? ' · scan again after processing' : ''}
                        </span>
                      )}
                      <RunDetails when={h.when} />
                      {h.error && <span className="reason review">{h.error}</span>}
                      {h.pending > 0 && (
                        <span className="sub">
                          {h.pending} left for review · {h.warnings} notices
                        </span>
                      )}
                    </div>
                    <span className="push">
                      {h.error ? 'Stopped · ' : ''}
                      {h.removed
                        ? h.removed + ' removals'
                        : h.count + ' ' + (h.count === 1 ? 'addition' : 'additions')}
                    </span>
                  </div>
                ))
              )}
            </section>
          </>
        )}
      </main>
      {accounts && (
        <Accounts
          demo={demo}
          useDemo={changeMode}
          initialError={authError}
          refresh={refresh}
          status={data}
          close={() => {
            setAccounts(false)
            if (!active) setDemo(true)
          }}
        />
      )}
      {clear && (
        <Modal title="Clear sync history?" close={() => setClear(false)}>
          <p>
            This removes detailed run history and undo records on this host. Snapshots are retained. Your
            music stays in both libraries.
          </p>
          <div className="modal-footer">
            <button className="secondary" onClick={() => setClear(false)}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={() => {
                void call('clear')
                  .then(refresh)
                  .catch((e) => setError(message(e)))
                setClear(false)
              }}
            >
              Clear history
            </button>
          </div>
        </Modal>
      )}
      {help && (
        <Modal title="How matching works" close={() => setHelp(false)}>
          <h3>Favorites stay separate</h3>
          <p>
            Spotify Liked Songs pair with Apple Favorite Songs. Ordinary Apple songs use a private Spotify
            playlist named “Twinspin · Library Songs”. Add songs to that playlist to send them back to your
            Apple library.
          </p>
          <h3>Playlists and albums</h3>
          <p>
            Unique names pair personal playlists. Twinspin appends missing recordings once in source order. It
            skips ambiguous names and read-only lists. Partial albums need review before saving the full
            release.
          </p>
          <h3>Check your matches</h3>
          <p>
            Recording and release codes take priority. Twinspin also checks titles, artists, lengths and track
            counts. Uncertain editions stay unchecked. Nothing is removed, so a future two-way sync may
            suggest restoring an item you removed on just one service.
          </p>
          <p>
            Only catalog metadata moves between services. Audio files, play counts and listening history stay
            where they are.
          </p>
        </Modal>
      )}
    </>
  )
}
appearance()
createRoot(document.getElementById('root')!).render(<Root />)
