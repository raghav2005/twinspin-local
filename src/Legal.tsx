import privacy from '../PRIVACY.md?raw'
import terms from '../TERMS.md?raw'

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <details className="notice">
      <summary>{title}</summary>
      <div tabIndex={0} className="notice-body">
        {body
          .trim()
          .split(/\n\n+/)
          .map((part, i) =>
            part.startsWith('#') ? <h3 key={i}>{part.replace(/^#+ /, '')}</h3> : <p key={i}>{part}</p>,
          )}
      </div>
    </details>
  )
}
export function Legal() {
  return (
    <div className="notices">
      <Notice title="Privacy notice" body={privacy} />
      <Notice title="User terms" body={terms} />
    </div>
  )
}
