import { useState } from 'react'
import type { Simulation } from '../server/connector'
import { call } from './local'
import { services } from './sync'
import { Monitor, WifiOff } from 'lucide-react'

export function ConnectorPreview({ files }: { files: () => void }) {
  const [result, setResult] = useState<Simulation>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function simulate(mode: 'preview' | 'apply' | 'offline') {
    setBusy(true)
    setError('')
    try {
      setResult(await call<Simulation>('connector-demo', { mode }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Check the local worker.')
    } finally {
      setBusy(false)
    }
  }
  const online = result?.capabilities.online
  return (
    <section className="connector-preview" aria-label="Desktop connector preview">
      <strong>Try a sample favorites merge</strong>
      <p>
        Live Spicetify access needs Spotify’s permission. This simulation runs on your computer with fresh
        sample libraries. It never opens or changes Spotify.
      </p>
      <div role="status">
        {result &&
          (online ? (
            <>
              <p className="connected">
                <Monitor size={16} /> Sample desktop online
              </p>
              <p>
                {[
                  result.capabilities.read && 'Read likes',
                  result.capabilities.search && 'Find recordings',
                  result.capabilities.add && 'Add likes',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <ul>
                {result.additions.map((a, i) => (
                  <li key={i}>
                    {a.title} · {a.artist} → {services[a.to]}
                  </li>
                ))}
              </ul>
              <p>{result.held} held for review. Nothing will be removed.</p>
              {!!result.verified && (
                <strong>
                  {result.verified} sample additions verified · {result.remaining} exact matches left
                </strong>
              )}
            </>
          ) : (
            <p className="connected">
              <WifiOff size={16} /> Sample desktop offline. No changes made.
            </p>
          ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="connector-actions">
        {online && !result?.verified ? (
          <button className="dark" disabled={busy} onClick={() => simulate('apply')}>
            Merge sample favorites
          </button>
        ) : (
          <button className="dark" disabled={busy} onClick={() => simulate('preview')}>
            {!result ? 'Preview sample merge' : online ? 'Restart sample' : 'Reconnect sample'}
          </button>
        )}
        {online && (
          <button className="text-btn" disabled={busy} onClick={() => simulate('offline')}>
            Simulate offline
          </button>
        )}
      </div>
      <p>
        Have an existing backup?{' '}
        <button className="text-btn" onClick={files}>
          Import music files
        </button>
      </p>
    </section>
  )
}
