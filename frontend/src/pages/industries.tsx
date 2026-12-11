import { Map as MapIcon, MessagesSquare, UsersRound } from 'lucide-react'
import { Link, useLoaderData, useSearchParams } from 'react-router'
import { IndustryGrid, ServiceArt } from '@/components/blocks'
import { get, type Industry } from '@/lib/api'
import { HeroRotator, Marquee } from '@/components/live'

export const loader = ({ request }: { request: Request }) => get<Industry[]>('/industries', request.signal)

const rotator = ['Better connected.', 'Simpler to run.', 'Ready to grow.']

const approach = [
  [MessagesSquare, 'Listen to your team', 'We start with the people who do the work: what slows them down, what customers ask for, and what must not change.'],
  [MapIcon, 'Map the rules and systems', 'Regulations, approvals, data and the tools you already use. We design around them instead of working against them.'],
  [UsersRound, 'Test with real users', 'Prototypes go in front of the people who will use them, so the first release fits your sector on day one.'],
] as const

export default function Industries() {
  const industries = useLoaderData<typeof loader>()
  // Filter by the service a sector usually starts with (?need=<service slug>).
  const [params, setParams] = useSearchParams()
  const need = params.get('need')
  const needs = [...new Map(industries.filter((i) => i.service_slug && i.service_name).map((i) => [i.service_slug!, i.service_name!])).entries()]
  const shown = need ? industries.filter((i) => i.service_slug === need) : industries
  const setNeed = (slug: string | null) => setParams(slug ? { need: slug } : {}, { preventScrollReset: true, replace: true })
  return (
    <>
      <title>Industries | LegiTech.io</title>
      <meta name="description" content="Software shaped around your users, workflows and operational needs." />
      <section className="page-hero section">
        <p className="eyebrow">INDUSTRIES</p>
        <h1>
          Your world.
          <br />
          <span>
            <HeroRotator lines={rotator} />
          </span>
        </h1>
        <p className="intro">We shape software around your users, workflows and operational needs. Explore where our services can help.</p>
      </section>
      <Marquee items={industries.map((i) => i.name)} />
      <section className="section expertise industries-list">
        <div className="section-heading">
          <p className="eyebrow">WHERE WE HELP</p>
          <div>
            <h2>
              {industries.length} sectors.
              <br />
              One way of working.
            </h2>
            <p>Every sector has its own rules, users and pressures. We start by learning yours, then pick the service that fits. Each card shows where we usually begin.</p>
          </div>
        </div>
        {needs.length > 1 && (
          <div className="topic-filter industry-filter" role="group" aria-label="Filter sectors by what you need">
            <button type="button" aria-pressed={!need} onClick={() => setNeed(null)}>
              All sectors <span>{industries.length}</span>
            </button>
            {needs.map(([slug, name]) => (
              <button key={slug} type="button" aria-pressed={need === slug} onClick={() => setNeed(slug)}>
                {name} <span>{industries.filter((i) => i.service_slug === slug).length}</span>
              </button>
            ))}
          </div>
        )}
        <p className="sr-only" role="status">{shown.length} sectors shown</p>
        <IndustryGrid industries={shown} />
      </section>

      <section className="section">
        <div className="section-heading">
          <p className="eyebrow">HOW WE GET TO KNOW YOUR SECTOR</p>
          <div>
            <h2>
              Your rules.
              <br />
              Your users.
            </h2>
            <p>Every sector has its own language and constraints. This is how we learn yours before we design anything.</p>
          </div>
        </div>
        <div className="ways-grid">
          {approach.map(([Icon, title, body], i) => (
            <article key={title}>
              <span className="tile-icon" aria-hidden="true">
                <Icon size={22} strokeWidth={1.75} />
              </span>
              <p className="ways-meta">Step {i + 1}</p>
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="section detail-intro">
        <div>
          <p className="eyebrow">A DIFFERENT SECTOR?</p>
          <ServiceArt slug="any-sector" set="industries" className="service-art service-art-large" />
        </div>
        <div>
          <h2>Start with the challenge.</h2>
          <p className="large-copy">
            You do not need to fit a category. Tell us what your team needs to do, where the friction is and what a better experience would look like.
          </p>
          <Link className="under-link" to="/contact">
            Discuss your project ↗
          </Link>
        </div>
      </section>
    </>
  )
}
