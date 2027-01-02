import { Check, Plus } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import type { Service, Tile } from '@/lib/api'
import { tileIcons } from '@/lib/tile-icons'

/** The sections of a service page that respond to the visitor. */

const TileIcon = ({ name, size = 22 }: { name?: string | null; size?: number }) => {
  const Icon = name ? tileIcons[name] : undefined
  return Icon ? (
    <span className="tile-icon" aria-hidden="true">
      <Icon size={size} strokeWidth={1.75} />
    </span>
  ) : null
}

const pad = (n: number) => String(n).padStart(2, '0')

/** What we can build: tick what you need, and the contact form opens with that list in the brief. */
export function FeaturePicker({ service: s }: { service: Pick<Service, 'name' | 'features'> }) {
  const [picked, setPicked] = useState<string[]>([])
  // In the order of the cards, not of the clicks.
  const list = s.features.map((f) => f.heading).filter((name) => picked.includes(name))
  const query = new URLSearchParams([['service', s.name], ...list.map((name) => ['need', name])])
  return (
    <>
      <div className="feature-grid">
        {s.features.map((f, i) => {
          const on = picked.includes(f.heading)
          return (
            <article key={f.heading}>
              <div className="tile-top">
                <span>{pad(i + 1)}</span>
                <TileIcon name={f.icon} />
              </div>
              <h3>{f.heading}</h3>
              {f.body && <p>{f.body}</p>}
              <button
                type="button"
                className="feature-pick"
                aria-pressed={on}
                aria-label={`I need this: ${f.heading}`}
                onClick={() => setPicked((now) => (now.includes(f.heading) ? now.filter((n) => n !== f.heading) : [...now, f.heading]))}
              >
                {on ? <Check aria-hidden="true" size={18} strokeWidth={2.5} /> : <Plus aria-hidden="true" size={18} strokeWidth={2.5} />}
                {on ? 'On your list' : 'I need this'}
              </button>
            </article>
          )
        })}
      </div>
      <div className="feature-list">
        <p aria-live="polite">
          <b>{list.length ? `${list.length} on your list` : 'Need some of these?'}</b>
          <span>{list.length ? list.join(', ') : 'Pick the ones that fit and we will start your brief with them.'}</span>
        </p>
        <Link className={list.length ? 'pill' : 'under-link'} to={`/contact?${query}`}>
          {list.length ? 'Start with this list' : 'Or tell us in your own words'} <span aria-hidden="true">↗</span>
        </Link>
      </div>
    </>
  )
}

/** What to expect: the deliverables as stops on a route, one open at a time. */
export function DeliveryRoute({ steps }: { steps: Tile[] }) {
  const [active, setActive] = useState(0)
  if (!steps.length) return null
  const last = active === steps.length - 1
  return (
    <div className="delivery-route" style={{ '--steps': steps.length, '--done': active / Math.max(1, steps.length - 1) } as CSSProperties}>
      <ol>
        {steps.map((step, i) => (
          <li key={step.heading}>
            <button type="button" className={i < active ? 'is-done' : undefined} aria-expanded={i === active} aria-controls={`route-${i}`} onClick={() => setActive(i)}>
              <span className="route-stop" aria-hidden="true">
                {i < active ? <Check size={18} strokeWidth={3} /> : i + 1}
              </span>
              <span className="route-name">{step.heading}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="route-panel">
        {steps.map((step, i) => (
          <div key={step.heading} id={`route-${i}`} className={i === active ? 'route-step is-open' : 'route-step'}>
            <TileIcon name={step.icon} size={44} />
            <div>
              <p className="ways-meta">Step {i + 1} of {steps.length}</p>
              <h3>{step.heading}</h3>
              {step.body && <p>{step.body}</p>}
            </div>
          </div>
        ))}
        {steps.length > 1 && (
          <button type="button" className="outline-button" onClick={() => setActive(last ? 0 : active + 1)}>
            {last ? 'Back to step 1' : 'Next step'} <span aria-hidden="true">{last ? '↺' : '→'}</span>
          </button>
        )}
      </div>
    </div>
  )
}
