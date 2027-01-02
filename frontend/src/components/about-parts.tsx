import { Check, Plus } from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ServiceArt } from '@/components/blocks'
import type { Service } from '@/lib/api'

/** Opening a row closes the one above it, which pulls a phone page up: keep the pressed button in view. */
const keepInView = (button: Element) => requestAnimationFrame(() => button.scrollIntoView({ block: 'nearest' }))

/** The width from which the spines stand side by side (site.css). Below it they are rows, which would jump about on hover. */
const SHELF = '(min-width: 1321px)'

/** About: the services as spines on a shelf. Point at one (or click it) and it slides open. */
export function ServiceShelf({ services }: { services: Service[] }) {
  const [open, setOpen] = useState(services[0]?.slug)
  return (
    <ul className="service-shelf" style={{ '--n': services.length } as CSSProperties}>
      {services.map((s) => (
        <li key={s.slug} className={open === s.slug ? 'is-open' : undefined} onPointerEnter={(e) => e.pointerType === 'mouse' && matchMedia(SHELF).matches && setOpen(s.slug)}>
          <button type="button" aria-expanded={open === s.slug} aria-controls={`shelf-${s.slug}`} onClick={(e) => (setOpen(s.slug), keepInView(e.currentTarget))}>
            <span aria-hidden="true">{s.number}</span>
            <b>{s.name}</b>
            <Plus aria-hidden="true" size={20} strokeWidth={2.25} />
          </button>
          <div id={`shelf-${s.slug}`} className="shelf-panel">
            <ServiceArt slug={s.slug} />
            <div>
              <h3>{s.name}</h3>
              <p>{s.summary}</p>
              <Link className="pill" to={`/services/${s.slug}`}>
                Explore service <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}

const screen = (
  <>
    <i />
    <i />
    <i />
  </>
)

/** Working commitments, kept to things this site already states elsewhere (pricing, terms, process). Each has a small picture of it. */
const promises: [promise: string, detail: string, scene: string, picture: ReactNode][] = [
  [
    'A clear scope and price agreed before any build starts.',
    'You see what is included and what it costs before you say yes.',
    'quote',
    <>
      {['Design', 'Build', 'Testing'].map((line) => (
        <span key={line}>
          {line} <Check size={18} strokeWidth={3} />
        </span>
      ))}
      <b>Agreed</b>
    </>,
  ],
  [
    'Plain English: trade-offs explained, no jargon.',
    'If a choice costs more or takes longer, we say so in everyday words.',
    'plain',
    <>
      <s>“Zero-downtime CI/CD deployment”</s>
      <b>“Your site stays open while we update it.”</b>
    </>,
  ],
  [
    'Designs shared early, so you can shape them before code.',
    'You comment while a change is still quick to make.',
    'early',
    <>
      <span className="scene-screen">{screen}</span>
      <b>“Can the button be bigger?”</b>
    </>,
  ],
  [
    'Fast, accessible and mobile-friendly by default.',
    'The same page works on any screen, and for everyone who uses it.',
    'screens',
    ['desktop', 'tablet', 'phone'].map((size) => (
      <span key={size} className={`scene-screen is-${size}`}>
        {screen}
      </span>
    )),
  ],
  [
    'Regular progress you can see, not a big reveal at the end.',
    'You see the work as it grows and tell us what to change.',
    'progress',
    ['First look', 'Next look', 'Nearly there', 'Ready'].map((step) => (
      <span key={step}>
        <i />
        {step}
      </span>
    )),
  ],
  [
    'Support and improvements available after launch.',
    'Fixes, updates and new ideas, through a plan we agree together.',
    'support',
    ['Launch', 'Fixes', 'Updates', 'New ideas'].map((step) => (
      <span key={step}>
        <i />
        {step}
      </span>
    )),
  ],
]

/** About: pick a promise to see what it looks like in practice. */
export function Promises() {
  const [open, setOpen] = useState(0)
  return (
    <ul className="promise-list">
      {promises.map(([promise, detail, scene, picture], i) => (
        <li key={scene}>
          <button type="button" aria-expanded={open === i} aria-controls={`promise-${scene}`} onClick={(e) => (setOpen(i), keepInView(e.currentTarget))}>
            <span className="promise-tick" aria-hidden="true">
              <Check size={18} strokeWidth={3} />
            </span>
            {promise}
          </button>
          <div id={`promise-${scene}`} className="promise-panel" hidden={open !== i}>
            <div className={`promise-scene scene-${scene}`} aria-hidden="true">
              {picture}
            </div>
            <p>{detail}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}
