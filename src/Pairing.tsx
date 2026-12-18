import { Legal } from './Legal'
import { useState } from 'react'
import { KeyRound, ShieldCheck } from 'lucide-react'
import { pair } from './local'
import { message } from './Accounts'
import { Badge } from './Records'
import { ArrowLeftRight } from 'lucide-react'

export function Pairing({ ready, error }: { ready: () => Promise<void>; error: string }) {
  const [code, setCode] = useState(() => {
    const key = location.hash.match(/^#pair=([A-F0-9-]{14})$/)?.[1]
    if (key) history.replaceState({}, '', location.pathname)
    return key || ''
  })
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <main className="pair-page">
      <div className="brand">
        <img width="38" height="38" alt="" src="/icon.svg" />
        Twinspin
      </div>
      <section className="panel pair-card">
        <div className="pair-art">
          <Badge s="spotify" />
          <ArrowLeftRight size={26} />
          <Badge s="apple" />
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setIssue('')
            try {
              await pair(code)
              await ready()
            } catch (e) {
              setIssue(message(e))
            } finally {
              setBusy(false)
            }
          }}
        >
          <h1>Pair this browser</h1>
          <p>Enter the one-time code from the computer running Twinspin.</p>
          <label>
            Pairing code
            <input
              autoFocus
              autoComplete="one-time-code"
              placeholder="XXXX-XXXX-XXXX"
              maxLength={18}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          {(issue || error) && (
            <p className="alert" role="alert">
              {issue || error}
            </p>
          )}
          <button type="submit" disabled={busy || !code.trim()} className="primary">
            <KeyRound size={18} />
            Connect to Twinspin
          </button>
          <p className="sub">
            Need a code? Run <code>npm run pair</code> in the Twinspin folder. Codes expire in 10 minutes.
          </p>
        </form>
      </section>
      <Legal />
      <div className="safety">
        <ShieldCheck size={17} />
        Your computer runs every sync.
      </div>
    </main>
  )
}
