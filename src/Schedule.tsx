import { Calendar, Automation } from './Automation'
import { useState } from 'react'
import {
  AlarmClock,
  ArrowLeftRight,
  Check,
  Clock3,
  LockKeyhole,
  Play,
  Radio,
  ShieldCheck,
} from 'lucide-react'
import { intervals, type Schedule as Config, type Run, type Status } from './contracts'
import { categories, type Category, type Options } from './sync'
import { directions } from './Records'
import { Modal, message } from './Accounts'
import { Controls } from './Controls'
import { call } from './local'

const frequency = (n: number) =>
  n === 1 ? 'Hourly' : n === 24 ? 'Daily' : n === 168 ? 'Weekly' : 'Every ' + n + ' hours'
const format = (t: number) =>
  new Date(t).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })
export function Schedule({
  status,
  refresh,
  demo,
  options,
  inspect,
}: {
  status: Status
  refresh: () => Promise<void>
  demo: boolean
  options: Options
  inspect: (options: Options, demo: boolean) => void
}) {
  const [name, setName] = useState('Main')
  const saved = status.jobs.find((s) => (s.name || 'Main') === name) ?? status.schedule
  const [draft, setDraft] = useState<Config>(() =>
    saved.enabled || status.history.some((h) => h.trigger !== 'manual')
      ? saved
      : { ...saved, ...options, demo },
  )
  const [prompt, setPrompt] = useState(false)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const latest = status.history.find((h) => h.trigger !== 'manual' && (h.job || 'Main') === name)
  const canLive = status.connected.apple && status.connected.spotify
  const imported = !draft.demo && !!status.spotifyImport
  const policy = imported ? 'review' : draft.mode
  const busy = working || !!status.busy
  const change = (values: Partial<Config>) => {
    setDraft({ ...draft, ...values })
    setNote('')
    setError('')
  }
  async function action(type: 'run' | 'save' | 'pause' | 'sample') {
    setError('')
    setNote('')
    setWorking(true)
    setPrompt(false)
    try {
      if (type === 'sample') {
        const { title } = await call<{ title: string }>('sample-like', { name })
        setNote('Liked “' + title + '” in the sample Spotify library.')
      } else if (type === 'run') {
        const result = await call<Run>('run', { name })
        if (result.error) setError(result.error)
        else setNote('Run complete. ' + result.count + ' added, ' + result.pending + ' left for review.')
      } else {
        const updated = await call(
          'schedule',
          type === 'save'
            ? {
                ...draft,
                watch: !imported && !!draft.watch,
                mode: policy,
                name: draft.name || 'Main',
                enabled: true,
              }
            : { name, enabled: false },
        )
        const id = type === 'save' ? draft.name || 'Main' : name
        setName(id)
        setDraft(updated.jobs.find((s) => (s.name || 'Main') === id)!)
        setNote(type === 'save' ? 'Schedule saved on this computer.' : 'Schedule paused.')
      }
    } catch (e) {
      setError(message(e))
    } finally {
      await refresh()
      setWorking(false)
    }
  }
  return (
    <>
      <div className="title">
        <div>
          <h1>Schedule</h1>
          <p>Run on this computer, even when the browser is closed.</p>
        </div>
      </div>
      <Automation status={status} inspect={inspect} refresh={refresh} />
      <section className="panel toolkit">
        <div className="grid-tools">
          <label>
            Saved schedule
            <select
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setDraft(status.jobs.find((s) => (s.name || 'Main') === e.target.value)!)
                setNote('')
              }}
            >
              {status.jobs.map((s) => (
                <option key={s.name || 'Main'}>{s.name || 'Main'}</option>
              ))}
            </select>
          </label>
          <label>
            Save as
            <input value={draft.name ?? 'Main'} onChange={(e) => change({ name: e.target.value })} />
          </label>
        </div>
        <p>A new name creates another schedule. Use the existing name to replace it.</p>
      </section>
      <section className="timer-hero">
        <span className="timer-icon">
          <AlarmClock size={32} />
        </span>
        <div className="details">
          <h2>
            {saved.enabled
              ? (saved.demo ? 'Demo schedule' : 'Live schedule') +
                ' · ' +
                (saved.time || frequency(saved.hours))
              : 'Schedule paused'}
          </h2>
          <p>
            {saved.enabled
              ? 'Next run ' +
                format(saved.next!) +
                ' · ' +
                (saved.mode === 'review' ? 'Preview only' : 'Auto-add exact matches')
              : 'Choose a frequency and save to get started.'}
          </p>
        </div>
        {saved.enabled && (
          <div className="row push">
            <button className="secondary" disabled={busy} onClick={() => action('pause')}>
              Pause
            </button>
            <button className="primary" disabled={busy} onClick={() => action('run')}>
              <Play size={16} />
              Run now
            </button>
          </div>
        )}
      </section>
      {saved.enabled && saved.watch && (
        <section className="panel watch-status" aria-label="Library watch">
          <div className="details">
            <strong>
              {saved.queued
                ? saved.queued.attempt
                  ? 'Reconnecting · retry ' + saved.queued.attempt + ' of 4'
                  : 'Comparison queued'
                : 'Watching for changes'}
            </strong>
            <p>
              {saved.queued
                ? 'Fresh comparison after ' +
                  new Date(saved.queued.at).toLocaleTimeString() +
                  ' · Quiet hours apply'
                : saved.checked
                  ? 'Last checked ' + format(saved.checked) + ' · Checks every 15 minutes'
                  : 'Waiting for the first library check'}
            </p>
          </div>
          {saved.demo && !status.mobile && saved.categories.includes('favorites') && (
            <button className="secondary" disabled={busy} onClick={() => action('sample')}>
              Add a demo like
            </button>
          )}
        </section>
      )}
      {latest && (
        <div className="panel latest">
          <div className="details">
            <strong>
              Last {latest.demo ? 'demo' : 'live'} run · {format(latest.when)}
            </strong>
            <p>
              {latest.error ||
                latest.count +
                  ' added · ' +
                  latest.pending +
                  ' left for review · ' +
                  latest.warnings +
                  ' notices'}
            </p>
          </div>
          <button
            className="text-btn"
            disabled={busy || (!saved.demo && !canLive)}
            onClick={() => inspect(saved, saved.demo)}
          >
            Review current changes
          </button>
        </div>
      )}
      {(error || note || status.busy) && (
        <div role="status" className={error ? 'alert' : 'feedback'}>
          {error || status.busy || note}
        </div>
      )}
      <section className="panel schedule-form">
        <div className="panel-heading">
          <h2>Schedule settings</h2>
          <span className="safety">
            <Radio size={16} />
            Local service
          </span>
        </div>
        <div className="controls">
          <label>
            Libraries
            <select
              value={draft.demo ? 'demo' : 'live'}
              onChange={(e) => change({ demo: e.target.value === 'demo' })}
            >
              <option value="demo">Demo libraries</option>
              <option value="live" disabled={!canLive}>
                My libraries{!canLive ? ' · connect first' : ''}
              </option>
            </select>
          </label>
          <label>
            Frequency
            <select value={draft.hours} onChange={(e) => change({ hours: Number(e.target.value) })}>
              {intervals.map((h) => (
                <option key={h} value={h}>
                  {frequency(h)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Direction
            <select
              value={draft.direction}
              onChange={(e) => change({ direction: e.target.value as Options['direction'] })}
            >
              {Object.entries(directions).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="watch-option">
          <label>
            <input
              type="checkbox"
              checked={!imported && !!draft.watch}
              disabled={imported}
              onChange={(e) => change({ watch: e.target.checked })}
            />{' '}
            Watch for library changes
          </label>
          <p>
            {imported
              ? 'A saved Spotify export cannot report new activity.'
              : 'Local changes queue a comparison. The worker also reads selected collections every 15 minutes and catches up after restart. Large playlists can use many API requests. Quiet hours apply.'}
          </p>
        </div>
        <h3>What to sync</h3>
        <div className="choices">
          {(Object.keys(categories) as Category[]).map((c) => (
            <label key={c}>
              <input
                type="checkbox"
                disabled={
                  !draft.demo &&
                  c === 'artists' &&
                  status.spotifyAccess?.features?.artists === false &&
                  !draft.categories.includes(c)
                }
                checked={draft.categories.includes(c)}
                onChange={(e) =>
                  change({
                    categories: e.target.checked
                      ? [...draft.categories, c]
                      : draft.categories.filter((x) => x !== c),
                  })
                }
              />
              {categories[c]}
            </label>
          ))}
        </div>
        <h3>When a match is found</h3>
        {imported && (
          <p>
            Preview only. Schedules compare Apple Music with your last Spotify import. Refresh the files in
            Accounts to include new Spotify saves.
          </p>
        )}
        <div className="policies">
          {(['review', 'exact'] as const).map((m) => (
            <button
              key={m}
              disabled={imported && m === 'exact'}
              aria-pressed={policy === m}
              onClick={() => change({ mode: m })}
            >
              {m === 'review' ? <ShieldCheck size={20} /> : <ArrowLeftRight size={20} />}
              <div className="details">
                <strong>{m === 'review' ? 'Preview only' : 'Auto-add exact matches'}</strong>
                <span className="sub">
                  {m === 'review'
                    ? 'Log differences. Review before writing.'
                    : 'Add unique ISRC or UPC matches. Hold the rest for review.'}
                </span>
              </div>
              {policy === m && <Check size={17} className="push" />}
            </button>
          ))}
        </div>
      </section>
      <Calendar s={draft} change={change} />
      <Controls
        key={String(draft.demo)}
        value={draft}
        update={change}
        demo={draft.demo}
        profiles={status.profiles}
        free={!draft.demo && !!status.spotifyFree}
        imported={imported}
        canUpload={draft.demo || status.spotifyAccess?.features?.covers !== false}
        refresh={refresh}
      />
      <div className="actions">
        <span className="safety">
          <Clock3 size={17} />
          Missed runs catch up once when the host wakes.
        </span>
        <button
          className="primary"
          disabled={busy || !draft.categories.length || (!draft.demo && !canLive)}
          onClick={() => (policy === 'exact' && !draft.demo ? setPrompt(true) : action('save'))}
        >
          {saved.enabled ? 'Save schedule' : 'Enable schedule'}
        </button>
      </div>
      <p className="local-note">
        <LockKeyhole size={15} />
        Keep the service running. Use <code>npm run service:install</code> on macOS or Linux to start at
        login. Run now uses saved settings.
      </p>
      {prompt && (
        <Modal title="Allow automatic additions?" close={() => setPrompt(false)}>
          <p>
            {directions[draft.direction]} · {draft.time || frequency(draft.hours)} ·{' '}
            {draft.categories.map((c) => categories[c]).join(', ')}
          </p>
          <p>
            {draft.watch && 'Library changes and worker restarts can trigger extra runs. '}
            Exact matches will be added to your real libraries without asking each time. This may restore
            removed songs, create playlists or append to existing public playlists. Nothing will be deleted.
          </p>
          <div className="modal-footer">
            <button className="secondary" onClick={() => setPrompt(false)}>
              Cancel
            </button>
            <button className="primary" onClick={() => action('save')}>
              Allow and save
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
