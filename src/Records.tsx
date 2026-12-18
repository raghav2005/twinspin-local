import { ArrowLeftRight, ArrowRight, ArrowLeft, ChevronDown } from 'lucide-react'
import { type Direction, type Service, services } from './sync'

export function Badge({ s }: { s: Service }) {
  return s === 'spotify' ? (
    <svg viewBox="0 0 100 100" className="service-icon" aria-hidden="true">
      <circle cx="50" cy="50" r="50" fill="#1ed760" />
      <g fill="none" stroke="#101010" strokeLinecap="round">
        <path d="M21 35C37 30 62 30 79 40" strokeWidth="8.2" />
        <path d="M25 50C39 46 60 46 74 55" strokeWidth="7" />
        <path d="M29 64C41 61 55 61 68 68" strokeWidth="6" />
      </g>
    </svg>
  ) : (
    <svg viewBox="0 0 100 100" className="service-icon" aria-hidden="true">
      <rect width="100" height="100" rx="23" fill="#fb3156" />
      <path
        fill="white"
        d="M37 27Q37 23 41 22L72 16Q77 15 77 20V67C77 81 55 84 55 72C55 61 71 65 71 59V34L43 40V73C43 88 20 90 20 78C20 66 37 71 37 64Z"
      />
    </svg>
  )
}
export const directions: Record<Direction, string> = {
  both: 'Two-way sync',
  spotify: 'Spotify to Apple Music',
  apple: 'Apple Music to Spotify',
}
export function RouteIcon({ direction }: { direction: Direction }) {
  const Icon = direction === 'both' ? ArrowLeftRight : direction === 'spotify' ? ArrowRight : ArrowLeft
  return <Icon strokeWidth={2.25} aria-hidden="true" />
}
function Wave() {
  return (
    <svg className="wave" viewBox="0 0 1080 162" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="waveink" gradientUnits="userSpaceOnUse" x1="0" x2="1080">
          <stop stopColor="#36c296" stopOpacity=".25" />
          <stop offset=".32" stopColor="#38c69b" />
          <stop offset=".5" stopColor="#9d81f8" />
          <stop offset=".67" stopColor="#fa729c" />
          <stop offset="1" stopColor="#f17da4" stopOpacity=".27" />
        </linearGradient>
      </defs>
      <g fill="url(#waveink)">
        {Array.from({ length: 181 }, (_, i) => {
          const val = Math.abs(i - 90)
          const peak =
            Math.exp(-Math.pow((val - 31) / 9, 2)) * 79 +
            Math.exp(-Math.pow((val - 17) / 5, 2)) * 39 +
            Math.exp(-Math.pow((val - 76) / 8, 2)) * 58 +
            12 +
            13 * Math.sin(val * 0.31) ** 2
          const height = 5 + peak * (0.29 + 0.71 * Math.abs(Math.sin(i * 17.74) * Math.cos(i * 11.71)))
          return <rect key={i} x={i * 6 - 1.6} y={81 - height / 2} width="3.2" height={height} rx="1.6" />
        })}
      </g>
    </svg>
  )
}
export function Records({
  imported,
  demo,
  direction,
  change,
}: {
  imported?: boolean
  demo: boolean
  direction: Direction
  change: (d: Direction) => void
}) {
  return (
    <section className="records" aria-label="Sync direction">
      <Wave />
      {(['spotify', 'apple'] as const).map((s) => (
        <div key={s} className={'deck ' + s}>
          <div className="vinyl" aria-hidden="true">
            <div className="label">
              <Badge s={s} />
            </div>
          </div>
          <h2>{services[s]}</h2>
          <span className="connection">
            {!demo && !(imported && s === 'spotify') && <i />}
            {demo ? 'Sample library' : imported && s === 'spotify' ? 'Imported copy' : 'Connected'}
          </span>
        </div>
      ))}
      <div className="route">
        <div className="exchange">
          <RouteIcon direction={direction} />
        </div>
        <label className="direction">
          <span>{directions[direction]}</span>
          <ChevronDown size={15} />
          <select
            value={direction}
            aria-label="Sync direction"
            onChange={(e) => change(e.target.value as Direction)}
          >
            {Object.entries(directions).map(([v, name]) => (
              <option value={v} key={v}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  )
}
