import { Check, ChevronRight, Compass, LifeBuoy, Package } from 'lucide-react'
import { useState } from 'react'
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

/** "Not sure where to start?": everyday problems, the service that usually solves them and what that can include. */
const guide: [problem: string, slug: string, includes: string[]][] = [
  ['I need a new website, or mine is not bringing in enquiries.', 'web-development', ['Corporate and marketing websites', 'Customer and partner portals', 'A content system you can edit yourself']],
  ['I want to sell products online.', 'ecommerce', ['Online stores and custom storefronts', 'Payment and checkout integrations', 'Inventory and order management']],
  ['My team runs on spreadsheets and disconnected tools.', 'custom-software', ['Business portals and internal tools', 'CRM and ERP systems', 'Reporting and workflow management']],
  ['I want an app for customers, or for my team on the move.', 'mobile-apps', ['iOS and Android applications', 'API and device integrations', 'Notifications and offline workflows']],
  ['I have an idea for a subscription product.', 'saas-products', ['A first version (MVP) to test the idea', 'Subscription and billing integration', 'User onboarding and admin tools']],
  ['We lose hours every week to repetitive admin.', 'ai-automation', ['Document processing', 'Workflow and approval automation', 'Tool-to-tool integrations']],
  ['People find our product confusing to use.', 'product-design', ['UX research and journey mapping', 'Wireframes and interactive prototypes', 'Interface and interaction design']],
  ['Our systems need to talk to each other, and stay up.', 'cloud-support', ['Third-party APIs and integrations', 'Cloud deployment and configuration', 'Monitoring and maintenance']],
]

/** Pick a problem, see the suggested service: beside the list on wide screens, under the chosen line on small ones. */
function ServiceGuide({ services }: { services: Service[] }) {
  const items = guide.flatMap(([problem, slug, includes]) => {
    const service = services.find((s) => s.slug === slug)
    return service ? [{ problem, service, includes }] : []
  })
  const [open, setOpen] = useState(items[0]?.service.slug)

  return (
    <ul className="service-guide">
      {items.map(({ problem, service: s, includes }) => (
        <li key={s.slug}>
          <button
            type="button"
            aria-expanded={open === s.slug}
            aria-controls={`guide-${s.slug}`}
            onClick={(e) => {
              const button = e.currentTarget
              setOpen(s.slug)
              // On phones the answer above closes and pulls the page up; keep the chosen line in view.
              requestAnimationFrame(() => button.scrollIntoView({ block: 'nearest' }))
            }}
          >
            “{problem}”
            <ChevronRight aria-hidden="true" size={20} />
          </button>
          <div id={`guide-${s.slug}`} className="guide-answer" hidden={open !== s.slug}>
            <ServiceArt slug={s.slug} />
            <div>
              <p className="ways-meta">We would suggest</p>
              <h3>{s.name}</h3>
              <p>{s.summary}</p>
              <ul>
                {includes.map((text) => (
                  <li key={text}>
                    <Check aria-hidden="true" size={18} strokeWidth={2.5} />
                    {text}
                  </li>
                ))}
              </ul>
              <div className="guide-actions">
                <Link className="pill" to={`/services/${s.slug}`}>
                  Explore this service <span aria-hidden="true">↗</span>
                </Link>
                <Link className="under-link" to={`/contact?${new URLSearchParams({ service: s.name })}`}>
                  Ask us about it
                </Link>
              </div>
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}

export default function Services() {
  const { services, from } = useLoaderData<typeof loader>()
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
            <p>Pick the sentence that sounds most like you and see what usually solves it.</p>
          </div>
        </div>
        <ServiceGuide services={services} />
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
