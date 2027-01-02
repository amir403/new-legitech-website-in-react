import { Code, MousePointerClick, PenTool, RefreshCw, Rocket, Search, type LucideIcon } from 'lucide-react'
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { Industry, Insight, Service, Tile, WorkConcept } from '@/lib/api'
import { tileIcons } from '@/lib/tile-icons'
import { demos } from '@/components/demos'
import { countUp } from '@/components/live'

/** Renders "\n" in API text as <br>, the way the original headings break. */
export const lines = (text: string) =>
  text.split('\n').map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {line}
    </Fragment>
  ))

type ServiceCard = Pick<Service, 'slug' | 'icon' | 'number' | 'name' | 'summary'>

// Our own SVG files, inlined so their strokes follow the theme colours (currentColor and --brand-text).
const artFiles = import.meta.glob<string>('../assets/*/*.svg', { query: '?raw', import: 'default', eager: true })

type ArtSet = 'services' | 'industries' | 'insights' | 'home'
export const hasArt = (set: ArtSet, slug: string) => `../assets/${set}/${slug}.svg` in artFiles

/** The illustration for a service, industry or article slug, or null for rows added later without one. */
export function ServiceArt({ slug, set = 'services', className = 'service-art' }: { slug: string; set?: ArtSet; className?: string }) {
  const svg = artFiles[`../assets/${set}/${slug}.svg`]
  return svg ? <span className={className} dangerouslySetInnerHTML={{ __html: svg }} /> : null
}

export function ServiceCards({ services }: { services: ServiceCard[] }) {
  return (
    <div className="expanded-services">
      {services.map((s) => (
        <Link key={s.slug} className="service-card" to={`/services/${s.slug}`}>
          <div className="service-top">
            <span className="service-icon">{s.icon}</span>
            <span>{s.number}</span>
          </div>
          <ServiceArt slug={s.slug} />
          <h3>{s.name}</h3>
          <p>{s.summary}</p>
          <span className="card-link">
            Explore service <span>↗</span>
          </span>
        </Link>
      ))}
    </div>
  )
}

/** The parts of a mockup that assemble one after another when it first scrolls into view. */
const MOCK_PARTS = '.mini-stats>div,.mini-row,.lesson,.catalogue>*,.slot-days>*,.slot-grid>*,.chat-q,.chat-a,.shop-line'

/**
 * Makes a mockup feel live: the first time it scrolls into view its parts assemble and its numbers count up;
 * while on screen its "live" details (status dots, the picked slot) pulse. Reduced motion keeps it still.
 */
function useLiveMockup() {
  const ref = useRef<HTMLDivElement>(null)
  // Layout effect: hide the parts before first paint, so nothing flashes before it assembles.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window) || document.visibilityState === 'hidden') return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!still) {
      el.querySelectorAll<HTMLElement>(MOCK_PARTS).forEach((part, i) => part.style.setProperty('--i', String(i)))
      el.classList.add('mock-waiting')
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        el.classList.toggle('is-live', entry.isIntersecting)
        if (entry.isIntersecting && el.classList.contains('mock-waiting')) {
          el.classList.replace('mock-waiting', 'mock-in')
          el.querySelectorAll('.mini-stats>div,.mock-toast b').forEach((stat) => countUp(stat))
        }
      },
      { threshold: 0.35 },
    )
    observer.observe(el)
    return () => {
      observer.disconnect()
      el.classList.remove('mock-waiting', 'is-live')
    }
  }, [])
  return ref
}

/** A work concept's interface. On Work it can be used; on Home it is decorative and switched off (the card caption names it). */
export function ProjectVisual({ concept, decorative }: { concept: Pick<WorkConcept, 'slug' | 'name'>; decorative?: boolean }) {
  const ref = useLiveMockup()
  // New concepts without a demo get the plain backdrop.
  const { Demo, hint } = demos[concept.slug] ?? {}
  return (
    <div
      ref={ref}
      className={`project-visual visual-${concept.slug}`}
      {...(decorative ? { 'aria-hidden': true, inert: true } : { 'aria-label': `Illustrative ${concept.name} interface`, role: 'group' })}
    >
      {Demo && <Demo />}
      {hint && !decorative && (
        <p className="demo-hint">
          <MousePointerClick aria-hidden="true" size={18} strokeWidth={2} /> {hint}
        </p>
      )}
    </div>
  )
}

export function ProjectCards({ concepts }: { concepts: WorkConcept[] }) {
  return (
    <div className="project-grid">
      {concepts.map((c) => (
        <Link key={c.slug} to={`/work#${c.slug}`} className="project-card">
          <ProjectVisual concept={c} decorative />
          <div className="project-caption">
            <div>
              <small>ILLUSTRATIVE CONCEPT</small>
              <h3>{c.name}</h3>
              <p>{c.tags}</p>
            </div>
            <span>↗</span>
          </div>
        </Link>
      ))}
    </div>
  )
}

const pad = (n: number) => String(n).padStart(2, '0')

export function IndustryGrid({ industries }: { industries: Industry[] }) {
  return (
    <div className="industry-grid">
      {industries.map((ind, i) => (
        <Link key={ind.slug} to={ind.service_slug ? `/services/${ind.service_slug}` : '/contact'}>
          <div className="industry-top">
            <span>{pad(i + 1)}</span>
            <ServiceArt slug={ind.slug} set="industries" className="service-art industry-art" />
          </div>
          <h3>{ind.name}</h3>
          <p>{ind.summary}</p>
          <b className="industry-link">
            {ind.service_name ?? 'Start a conversation'} <span aria-hidden="true">↗</span>
          </b>
        </Link>
      ))}
    </div>
  )
}

/** An article's picture: its cover photo if one is set, else its SVG illustration, else the teaser text. Decorative. */
export function ArticleArt({ article }: { article: Pick<Insight, 'slug' | 'teaser_art' | 'cover_image'> }) {
  if (article.cover_image) return <img className="article-cover" src={article.cover_image} alt="" loading="lazy" />
  return hasArt('insights', article.slug) ? <ServiceArt slug={article.slug} set="insights" className="service-art article-svg" /> : <span>{article.teaser_art}</span>
}

export function ArticleCards({ insights }: { insights: Omit<Insight, 'sections'>[] }) {
  return (
    <div className="article-grid">
      {insights.map((a, i) => (
        <Link key={a.slug} className="article-card" to={`/insights/${a.slug}`}>
          <div className={`article-art art-${i % 3}`} aria-hidden="true">
            <ArticleArt article={a} />
          </div>
          <small>
            {a.category} · {a.read_minutes} min read
          </small>
          <h3>{a.title}</h3>
          <p>{a.intro}</p>
          <span className="card-link">Read article ↗</span>
        </Link>
      ))}
    </div>
  )
}

const steps: [string, string, LucideIcon][] = [
  ['Discover', 'Understand your users, map the challenge and agree on priorities.', Search],
  ['Design', 'Explore the experience with clear flows and interactive prototypes.', PenTool],
  ['Develop', 'Build in focused stages with visible progress and regular feedback.', Code],
  ['Test & launch', 'Check the experience, prepare the release and document the essentials.', Rocket],
  ['Support & evolve', 'Maintain your product and plan the next improvements together.', RefreshCw],
]

export function ProcessGrid() {
  return (
    <div className="process-grid">
      {steps.map(([title, body, Icon], i) => (
        <article key={title}>
          <div className="tile-top">
            <span className="step-number">{pad(i + 1)}</span>
            <span className="tile-icon" aria-hidden="true">
              <Icon size={22} strokeWidth={1.75} />
            </span>
          </div>
          <h3>{title}</h3>
          <p>{body}</p>
        </article>
      ))}
    </div>
  )
}

/** The illustration beside each step on the home page. */
const stepArt: [string, 'services' | 'insights'][] = [
  ['planning-your-mvp', 'insights'],
  ['product-design', 'services'],
  ['web-development', 'services'],
  ['before-you-press-launch', 'insights'],
  ['software-needs-looking-after', 'insights'],
]

/**
 * Home: the steps as wide cards that slide sideways while the section is pinned, and the section turns lime
 * while it is in view. Below 900px, and with reduced motion, the cards are a row you swipe instead.
 */
export function ProcessRun({ heading }: { heading: ReactNode }) {
  const section = useRef<HTMLElement>(null)
  const run = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLOListElement>(null)
  const [active, setActive] = useState(0)
  const [lit, setLit] = useState(false)

  useEffect(() => {
    const still = window.matchMedia('(max-width: 900px), (prefers-reduced-motion: reduce)')
    let frame = 0
    const update = () => {
      frame = 0
      const box = run.current!.getBoundingClientRect()
      const sec = section.current!.getBoundingClientRect()
      const vh = window.innerHeight
      setLit(sec.top < vh * 0.55 && sec.bottom > vh * 0.45)
      if (still.matches) return void (track.current!.style.transform = '')
      const p = Math.min(1, Math.max(0, -box.top / (box.height - vh)))
      const distance = track.current!.scrollWidth - run.current!.clientWidth
      track.current!.style.transform = `translateX(${-p * distance}px)`
      setActive(Math.min(steps.length - 1, Math.round(p * (steps.length - 1))))
    }
    const onScroll = () => void (frame ||= requestAnimationFrame(update))
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  return (
    <section ref={section} className={lit ? 'section process-section process-run-section is-lit' : 'section process-section process-run-section'}>
      <div ref={run} className="process-run" style={{ '--n': steps.length } as CSSProperties}>
        <div className="process-run-pin">
          {heading}
          <div className="process-run-view">
            <ol ref={track} className="process-run-track">
              {steps.map(([title, body, Icon], i) => (
                <li key={title} className="process-run-card">
                  <div className="process-run-text">
                    <div className="tile-top">
                      <span className="tile-icon" aria-hidden="true">
                        <Icon size={22} strokeWidth={1.75} />
                      </span>
                      <span className="process-run-label">STEP {pad(i + 1)} / {pad(steps.length)}</span>
                    </div>
                    <b className="process-run-num" aria-hidden="true">{pad(i + 1)}</b>
                    <h3>{title}</h3>
                    <p>{body}</p>
                  </div>
                  <ServiceArt slug={stepArt[i][0]} set={stepArt[i][1]} className="service-art process-run-art" />
                </li>
              ))}
            </ol>
          </div>
          <div className="process-run-progress" aria-hidden="true">
            <span>{pad(active + 1)} / {pad(steps.length)}</span>
            <i style={{ '--p': (active + 1) / steps.length } as CSSProperties} />
          </div>
        </div>
      </div>
    </section>
  )
}

/** Heading lines whose words light up one by one as they scroll up the screen. */
export function RevealWords({ lines }: { lines: string[] }) {
  const el = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const top = el.current!.getBoundingClientRect().top
      const vh = window.innerHeight
      el.current!.style.setProperty('--reveal', String(Math.min(1, Math.max(0, (vh * 0.9 - top) / (vh * 0.45)))))
    }
    const onScroll = () => void (frame ||= requestAnimationFrame(update))
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])
  const words = lines.map((line) => line.split(' '))
  let n = 0
  return (
    <span ref={el} className="reveal-words" style={{ '--count': words.flat().length } as CSSProperties}>
      {words.map((line, l) => (
        <Fragment key={l}>
          {l > 0 && <br />}
          {line.map((w, i) => (
            <Fragment key={i}>
              <span style={{ '--w': n++ } as CSSProperties}>{w}</span>
              {i < line.length - 1 && ' '}
            </Fragment>
          ))}
        </Fragment>
      ))}
    </span>
  )
}

/** Numbered tiles without body text: service features and deliverables. */
export function NumberedTiles({ className, items }: { className: string; items: Tile[] }) {
  return (
    <div className={className}>
      {items.map((item, i) => {
        const Icon = item.icon ? tileIcons[item.icon] : undefined
        return (
          <article key={item.heading}>
            <div className="tile-top">
              <span>{pad(i + 1)}</span>
              {Icon && (
                <span className="tile-icon" aria-hidden="true">
                  <Icon size={22} strokeWidth={1.75} />
                </span>
              )}
            </div>
            <h3>{item.heading}</h3>
            {item.body && <p>{item.body}</p>}
          </article>
        )
      })}
    </div>
  )
}
