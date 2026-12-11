import { Compass, LifeBuoy, Package } from 'lucide-react'
import { Link, useLoaderData } from 'react-router'
import { ProcessGrid, ServiceArt, ServiceCards } from '@/components/blocks'
import { gbp, get, type Pricing, type Service } from '@/lib/api'
import { HeroRotator, Marquee } from '@/components/live'

const rotator = ['next idea needs.', 'customers will use.', 'business can grow on.']

export async function loader({ request }: { request: Request }) {
  const [services, pricing] = await Promise.all([
    get<Service[]>('/services', request.signal),
    // Optional: the page still renders without the starting price.
    get<Pricing>('/pricing', request.signal).catch(() => null),
  ])
  const prices = (pricing?.categories ?? []).flatMap((c) => c.packages.map((p) => p.min_price))
  return { services, from: prices.length ? Math.min(...prices) : null }
}

/** "Not sure where to start?": everyday problems mapped to the service that usually solves them. */
const guide = [
  ['I need a new website, or mine is not bringing in enquiries.', 'web-development'],
  ['I want to sell products online.', 'ecommerce'],
  ['My team runs on spreadsheets and disconnected tools.', 'custom-software'],
  ['I want an app for customers, or for my team on the move.', 'mobile-apps'],
  ['I have an idea for a subscription product.', 'saas-products'],
  ['We lose hours every week to repetitive admin.', 'ai-automation'],
  ['People find our product confusing to use.', 'product-design'],
  ['Our systems need to talk to each other, and stay up.', 'cloud-support'],
] as const

export default function Services() {
  const { services, from } = useLoaderData<typeof loader>()
  const bySlug = new Map(services.map((s) => [s.slug, s]))
  const ways = [
    {
      icon: Package,
      title: 'Fixed-price package',
      meta: from ? `From ${gbp(from)}` : 'Clear prices',
      body: 'Pick a website or online store package with a set scope, timeline and price. Pay online and we get started.',
      to: '/pricing',
      cta: 'See packages',
    },
    {
      icon: Compass,
      title: 'Custom project',
      meta: 'Quoted after discovery',
      body: 'For software, apps and anything bespoke. We map the problem first, then agree scope, milestones and cost before building.',
      to: '/contact',
      cta: 'Start a conversation',
    },
    {
      icon: LifeBuoy,
      title: 'Ongoing support',
      meta: 'Monthly plans',
      body: 'Updates, monitoring and small improvements after launch, so your product stays secure and keeps getting better.',
      to: `/contact?${new URLSearchParams({ service: 'Integrations, cloud & support' })}`,
      cta: 'Ask about support',
    },
  ]

  return (
    <>
      <title>Services | LegiTech.io</title>
      <meta name="description" content="Custom software, websites, mobile apps, SaaS, design, automation, e-commerce and cloud support." />
      <section className="page-hero section">
        <p className="eyebrow">OUR EXPERTISE</p>
        <h1>
          Everything your
          <br />
          <span>
            <HeroRotator lines={rotator} />
          </span>
        </h1>
        <p className="intro">From a single website to a connected software platform, we bring the right skills together around your goals.</p>
      </section>

      <Marquee items={services.map((s) => s.name)} />
      <section className="section expertise">
        <ServiceCards services={services} />
      </section>

      <section className="section">
        <div className="section-heading">
          <p className="eyebrow">NOT SURE WHERE TO START?</p>
          <div>
            <h2>
              Start with
              <br />
              the problem.
            </h2>
            <p>Pick the sentence that sounds most like you. We will point you to the service that usually solves it.</p>
          </div>
        </div>
        <ul className="service-guide">
          {guide.flatMap(([problem, slug]) => {
            const s = bySlug.get(slug)
            return s
              ? [
                  <li key={slug}>
                    <Link to={`/services/${slug}`}>
                      <ServiceArt slug={slug} className="service-art guide-art" />
                      <span className="guide-problem">“{problem}”</span>
                      <span className="guide-answer">
                        {s.name} <span aria-hidden="true">↗</span>
                      </span>
                    </Link>
                  </li>,
                ]
              : []
          })}
        </ul>
      </section>

      <section className="section">
        <div className="section-heading">
          <p className="eyebrow">WAYS TO WORK WITH US</p>
          <div>
            <h2>
              A fixed price,
              <br />
              or a plan of its own.
            </h2>
            <p>Smaller projects can start from a package today. Bigger ones begin with a conversation.</p>
          </div>
        </div>
        <div className="ways-grid">
          {ways.map(({ icon: Icon, title, meta, body, to, cta }) => (
            <article key={title}>
              <span className="tile-icon" aria-hidden="true">
                <Icon size={22} strokeWidth={1.75} />
              </span>
              <p className="ways-meta">{meta}</p>
              <h3>{title}</h3>
              <p>{body}</p>
              <Link className="under-link" to={to}>
                {cta} ↗
              </Link>
            </article>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-heading">
          <p className="eyebrow">ONE CONNECTED PROCESS</p>
          <div>
            <h2>
              Start where you are.
              <br />
              Build what comes next.
            </h2>
            <p>Every service follows the same clear steps, with you involved at each important decision.</p>
          </div>
        </div>
        <ProcessGrid />
      </section>
    </>
  )
}
