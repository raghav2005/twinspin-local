import { useState } from 'react'
import { call } from './local'
export function Offline({ mac, demo, free }: { mac: boolean; demo: boolean; free: boolean }) {
  const [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false)
  async function download() {
    if (
      !window.confirm(
        'Ask Music on this Mac to download the entire Twinspin · Offline favorites playlist? This uses storage and network data.',
      )
    )
      return
    setBusy(true)
    try {
      const { requested } = await call<{ requested: number }>('download', { confirm: true, demo })
      setMessage('Music received a request for ' + requested + ' tracks. Check progress in Music.')
    } catch (e) {
      setMessage(String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <details className="panel toolkit">
      <summary>Offline listening</summary>
      <p>
        Choose Merge favorites on Sync. Approve the preview and wait for {free ? 'Apple Music' : 'both apps'}{' '}
        to show Twinspin · Offline favorites. Check that the correct accounts are signed in.
      </p>
      {mac && !demo && (
        <button disabled={busy} className="secondary" onClick={download}>
          {busy ? 'Waiting for Music…' : 'Download in Music on this Mac'}
        </button>
      )}
      {message && <p role="status">{message}</p>}
      <p>
        {free
          ? 'Spotify Free allows music streaming only. Open the playlist in Apple Music on iPhone and select Download.'
          : 'Open the playlist in Apple Music or Spotify Premium and select Download on each device.'}{' '}
        Twinspin never exports audio files.
      </p>
    </details>
  )
}
