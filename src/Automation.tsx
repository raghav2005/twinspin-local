import { useState } from 'react'
import { call } from './local'
import type { Schedule, Status } from './contracts'
export function Calendar({ s, change }: { s: Schedule; change: (v: Partial<Schedule>) => void }) {
  return (
    <details className="panel toolkit">
      <summary>Clock time, triggers & quiet hours</summary>
      <p>
        A clock time overrides the interval. Times use the host’s time zone. No selected weekdays means every
        day.
      </p>
      <div className="grid-tools">
        {(['time', 'quietFrom', 'quietTo'] as const).map((k, i) => (
          <label key={k}>
            {['Run at', 'Quiet from', 'Quiet until'][i]}
            <input type="time" value={s[k] || ''} onChange={(e) => change({ [k]: e.target.value })} />
          </label>
        ))}
      </div>
      <div className="flex">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => (
          <label key={d}>
            <input
              type="checkbox"
              checked={!!s.weekdays?.includes(i)}
              onChange={(e) =>
                change({
                  weekdays: e.target.checked
                    ? [...(s.weekdays || []), i]
                    : s.weekdays?.filter((x) => x !== i),
                })
              }
            />
            {d}
          </label>
        ))}
      </div>
      {(['startup', 'wake', 'notify'] as const).map((k, i) => (
        <label key={k}>
          <input type="checkbox" checked={!!s[k]} onChange={(e) => change({ [k]: e.target.checked })} />{' '}
          {['Run when the worker starts', 'Run after waking', 'Show macOS notifications'][i]}
        </label>
      ))}
    </details>
  )
}
export function Automation({
  status,
  inspect,
  refresh,
}: {
  status: Status
  inspect: (s: Schedule, demo: boolean) => void
  refresh: () => Promise<void>
}) {
  const [key, setKey] = useState(''),
    [error, setError] = useState('')
  async function token(revoke: boolean) {
    try {
      const res = await call<{ key: string }>('shortcut', { revoke })
      setKey(res.key)
      await refresh()
    } catch (e) {
      setError(String(e))
    }
  }
  return (
    <>
      {!!status.inbox.length && (
        <section className="panel toolkit">
          <h2>Approval inbox</h2>
          {status.inbox.map((q) => (
            <details key={q.schedule.name || 'Main'}>
              <summary>
                {q.schedule.name || 'Main'} · {q.total} pending · {q.schedule.demo ? 'Demo' : 'Live'}
              </summary>
              <p>{new Date(q.when).toLocaleString()} · Showing up to 200. Review refreshes the comparison.</p>
              <div style={{ maxHeight: 180, overflow: 'auto' }}>
                {q.items.map((x, i) => (
                  <p key={i}>{x}</p>
                ))}
              </div>
              <div className="flex">
                <button className="secondary" onClick={() => inspect(q.schedule, q.schedule.demo)}>
                  Review now
                </button>
                <button
                  className="text-btn"
                  onClick={() =>
                    call('dismiss', { name: q.schedule.name })
                      .then(refresh)
                      .catch((e) => setError(String(e)))
                  }
                >
                  Dismiss
                </button>
              </div>
            </details>
          ))}
        </section>
      )}
      {!status.mobile && (
        <details className="panel toolkit">
          <summary>Apple Shortcuts</summary>
          <p>
            Use Get Contents of URL to POST JSON to <code>{status.origin}/api/shortcut/run</code>. Send the
            schedule name as “name” and set Authorization to Bearer followed by a space and the key. Anyone
            with this key can trigger enabled schedules. Use your private HTTPS address on iPhone.
          </p>
          <div className="flex">
            <button className="secondary" onClick={() => token(false)}>
              {status.shortcut ? 'Replace key' : 'Create key'}
            </button>
            {status.shortcut && (
              <button className="text-btn" onClick={() => token(true)}>
                Revoke key
              </button>
            )}
          </div>
          {key && (
            <p>
              Copy once · <code>{key}</code>
            </p>
          )}
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  )
}
