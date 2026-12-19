import { Bot, Cloud, Code, Database, Eye, Gem, Monitor, PenTool, RefreshCw, Rocket, Search, Server, Smartphone, Target } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLoaderData } from 'react-router'
import { ArticleCards, ProcessRun, ProjectCards, RevealWords, ServiceArt, ServiceCards } from '@/components/blocks'
import { Marquee } from '@/components/live'
import { PricingStack } from '@/components/pricing-stack'
import { ProjectForm, type EnquiryOptions } from '@/components/project-form'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { useSiteSettings } from '@/lib/site-settings'
import { gbp, get, whatsappLink, type Industry, type Insight, type Pricing, type Product, type Service, type WorkConcept } from '@/lib/api'

export async function loader({ request }: { request: Request }) {
  const [services, concepts, industries, insights, pricing, enquiryOptions, products] = await Promise.all([
    get<Service[]>('/services', request.signal),
    get<WorkConcept[]>('/work-concepts', request.signal),
    get<Industry[]>('/industries', request.signal),
    get<Insight[]>('/insights', request.signal),
    // Optional: the home page still renders without the pricing band or the enquiry form.
    get<Pricing>('/pricing', request.signal).catch(() => null),
    get<EnquiryOptions>('/enquiry-options', request.signal).catch(() => null),
    get<Product[]>('/shop', request.signal).catch(() => [] as Product[]),
  ])
  // Featured products first, three at most, for the "From the shop" strip.
  const shop = [...products].sort((a, b) => Number(b.is_featured) - Number(a.is_featured)).slice(0, 3)
  return { services, concepts, industries, insights: insights.slice(0, 3), pricing, enquiryOptions, shop }
}

/** The hero's second line rotates through the studio's four steps; screen readers always get "Made simple." */
const heroLines = ['Made simple.', 'Thought through.', 'Built with care.', 'Made to last.']
/** Each step gets its own glass card over the sculpture, with one of our service illustrations. */
const heroSteps = [
  { name: 'Think', art: 'custom-software', title: 'Understand the problem', body: 'Goals, users and constraints before any code.', Icon: Search },
  { name: 'Design', art: 'product-design', title: 'Shape the experience', body: 'Flows and screens people find easy to use.', Icon: PenTool },
  { name: 'Build', art: 'web-development', title: 'Engineer it properly', body: 'Fast, secure and built to be maintained.', Icon: Code },
  { name: 'Evolve', art: 'cloud-support', title: 'Launch and improve', body: 'Real feedback guides what comes next.', Icon: RefreshCw },
] as const
const HERO_STEP_MS = 3200

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Hero rotation with a pause button (moving content needs one). Reduced motion stays on the first line. */
function useHeroStep() {
  const [step, setStep] = useState(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (paused || reducedMotion()) return
    const timer = setInterval(() => setStep((s) => (s + 1) % heroLines.length), HERO_STEP_MS)
    return () => clearInterval(timer)
  }, [paused])
  return { step, paused, togglePause: () => setPaused((p) => !p) }
}

/**
 * Industries as a list beside a sticky heading: the item crossing the middle of the screen lights up,
 * and its illustration shows in the sticky panel. Phones get a plain list.
 */
function IndustryList({ industries }: { industries: Industry[] }) {
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const items = [...(listRef.current?.children ?? [])] as HTMLElement[]
    if (!items.length || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(items.indexOf(e.target as HTMLElement))),
      { rootMargin: '-45% 0px -45% 0px' },
    )
    items.forEach((item) => observer.observe(item))
    return () => observer.disconnect()
  }, [industries])
  const current = industries[active]
  return (
    <div className="industry-sticky">
      <div className="industry-sticky-panel">
        <p className="eyebrow">05 / BUILT AROUND YOUR WORLD</p>
        <h2>
          Different industries.
          <br />
          Shared ambition.
        </h2>
        <p>Solutions shaped around the way your organisation actually works.</p>
        {current && (
          <div className="industry-now" aria-hidden="true">
            <ServiceArt key={current.slug} slug={current.slug} set="industries" className="service-art industry-now-art" />
            <b>{String(active + 1).padStart(2, '0')}</b>
            <span key={current.name} className="industry-now-name">{current.name}</span>
          </div>
        )}
        <Link className="under-link" to="/industries">
          See all {industries.length} industries ↗
        </Link>
      </div>
      <ol ref={listRef} className="industry-rows">
        {industries.map((ind, i) => (
          <li key={ind.slug} className={i === active ? 'is-active' : undefined}>
            <Link to={ind.service_slug ? `/services/${ind.service_slug}` : '/contact'}>
              <span className="industry-row-num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
              <span className="industry-row-text">
                <b>{ind.name}</b>
                <small>{ind.summary}</small>
              </span>
              <span className="industry-row-go" aria-hidden="true">↗</span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  )
}

const disciplines = ['Think clearly.', 'Design thoughtfully.', 'Build beautifully.', 'Keep evolving.']

const principles = [
  ['Your goals come first.', 'We connect design and development decisions to the problem you need to solve.', Target],
  ['Progress you can see.', 'Shared milestones and regular feedback keep the work understandable.', Eye],
  ['The details matter.', 'Usability, performance and maintainability belong in the conversation from the start.', Gem],
  ['Built for what comes next.', 'A focused first release, with a foundation for future improvements.', Rocket],
] as const

const stack = [
  ['Web & frontend', 'React, TypeScript and modern CSS for fast, accessible interfaces on every screen size.', Monitor, ['React', 'TypeScript', 'Modern CSS', 'Accessibility']],
  ['Mobile platforms', 'Native and cross-platform apps for iPhone and Android, ready for the app stores.', Smartphone, ['iPhone', 'Android', 'Cross-platform', 'App stores']],
  ['Backend & APIs', 'Laravel and Node.js services with secure, well-documented APIs your other tools can use.', Server, ['Laravel', 'Node.js', 'APIs', 'Security']],
  ['Cloud infrastructure', 'Managed hosting, automated deployments, backups and monitoring that keep things running.', Cloud, ['Hosting', 'Deployments', 'Backups', 'Monitoring']],
  ['Data & integrations', 'MySQL and PostgreSQL databases, plus connections to payments, CRMs and accounting tools.', Database, ['MySQL', 'PostgreSQL', 'Payments', 'CRMs']],
  ['AI & automation', 'Language models, document processing and workflow automation, with people kept in the loop.', Bot, ['Language models', 'Documents', 'Workflows', 'People in the loop']],
] as const

const faqs = [
  ['How much does a project cost?', 'Cost depends on the scope, complexity, integrations and level of design required. We start by understanding your priorities, then agree on a scope and estimate before development begins.'],
  ['How long will development take?', 'A focused website and a custom software platform have very different timelines. Discovery helps define a realistic schedule, milestones and what can be delivered in the first release.'],
  ['Can you improve an existing website or application?', 'Yes. We can review an existing product, identify its constraints and plan targeted design, performance, integration or feature improvements.'],
  ['Who owns the source code?', 'Ownership, licences and handover deliverables are agreed in the project contract before work starts. Third-party tools and open-source components may have their own licence terms.'],
  ['Do you provide support after launch?', 'Yes. Maintenance, updates and further development can be arranged. The support scope, response expectations and costs are agreed for each engagement.'],
  ['Can we start with a smaller first version?', 'Yes. An MVP focuses on the essential user journey, so you can launch a useful first version and use feedback to decide what comes next.'],
]

export default function Home() {
  const { services, concepts, industries, insights, pricing, enquiryOptions, shop } = useLoaderData<typeof loader>()
  const { contact_email: email, whatsapp, availability } = useSiteSettings()
  const prices = pricing?.categories.flatMap((c) => c.packages.map((p) => p.min_price)) ?? []
  const hero = useHeroStep()
  return (
    <>
      <title>LegiTech.io | Complexity. Made simple.</title>
      <meta name="description" content="We turn ambitious ideas into websites, apps and software that move your business forward." />
      <section className="hero">
        <div className="hero-top">
          <p className="eyebrow">
            <span className="tiny-cross">✳</span> STRATEGY. DESIGN. DEVELOPMENT.
          </p>
          <p className="edition">
            GOOD IDEAS DESERVE
            <br />
            EXCEPTIONAL SOFTWARE.
          </p>
        </div>
        <div className="hero-content">
          <div className="hero-copy">
            <h1>
              Complexity.
              <br />
              <span className="sr-only">Made simple.</span>
              <span className="hero-rotator" aria-hidden="true">
                {heroLines.map((line, i) => (
                  <span key={line} className={i === hero.step ? 'is-on' : undefined}>
                    {line}
                  </span>
                ))}
              </span>
            </h1>
            <p className="intro">
              We turn ambitious ideas into websites, apps and software that move your business forward. Thoughtfully designed. Built around you.
            </p>
            <div className="hero-actions">
              <Button asChild className="pill">
                <Link to="/contact">
                  Start your project <span>↗</span>
                </Link>
              </Button>
              <Link className="under-link" to="/services">
                Explore our services
              </Link>
            </div>
            {availability && (
              <p className="availability-badge">
                <i aria-hidden="true" />
                <b>Availability</b> {availability}
              </p>
            )}
          </div>
          <div className="hero-art" data-step={hero.step}>
            <img src="/hero-sculpture.png" alt="" width={1024} height={1024} fetchPriority="high" />
            <div className={hero.paused ? 'hero-steps is-paused' : 'hero-steps'}>
              <ol aria-hidden="true">
                {heroSteps.map((s, i) => (
                  <li key={s.name} className={i === hero.step ? 'is-on' : i < hero.step ? 'is-done' : undefined}>
                    <i />
                    <b>
                      {String(i + 1).padStart(2, '0')} {s.name}
                    </b>
                  </li>
                ))}
              </ol>
              <button type="button" onClick={hero.togglePause} aria-label={hero.paused ? 'Play the headline animation' : 'Pause the headline animation'}>
                {hero.paused ? '▶' : '❚❚'}
              </button>
            </div>
            <div className="hero-cards" aria-hidden="true">
              {heroSteps.map(({ name, art, title, body, Icon }, i) => (
                <div key={name} className={i === hero.step ? 'hero-card is-on' : 'hero-card'}>
                  <ServiceArt slug={art} className="service-art hero-card-art" />
                  <div>
                    <em>
                      <Icon size={14} strokeWidth={2} /> {String(i + 1).padStart(2, '0')} / {name}
                    </em>
                    <strong>{title}</strong>
                    <small>{body}</small>
                  </div>
                </div>
              ))}
            </div>
            <span>
              CONNECTED THINKING.
              <br />
              CONSIDERED ENGINEERING.
            </span>
          </div>
        </div>
        <div className="hero-bottom">
          <span>YOUR VISION. OUR NEXT CHALLENGE.</span>
          <a href="#expertise">SCROLL TO EXPLORE ↓</a>
        </div>
      </section>

      <Marquee items={disciplines} />

      <section className="section home-statement" aria-label="What we believe">
        <p className="home-statement-text">
          <RevealWords lines={['Good ideas deserve exceptional software. We plan it with you, design it with care and build it to last.']} />
        </p>
        <ul className="home-stats">
          <li>
            <b data-count>{String(services.length).padStart(2, '0')}</b>
            <span>Services</span>
            <small>Websites, apps, software and AI, from one team.</small>
          </li>
          <li>
            <b data-count>{String(industries.length).padStart(2, '0')}</b>
            <span>Industries</span>
            <small>Sectors we design and build for.</small>
          </li>
          {prices.length > 0 && (
            <li>
              <b data-count>{gbp(Math.min(...prices))}</b>
              <span>Fixed-price start</span>
              <small>Every package is priced before work begins.</small>
            </li>
          )}
          <li>
            <b data-count>05</b>
            <span>Steps</span>
            <small>One connected process, from first call to launch.</small>
          </li>
        </ul>
      </section>

      <section className="section expertise" id="expertise">
        <div className="section-heading">
          <p className="eyebrow">01 / WHAT WE DO</p>
          <div>
            <h2>
              One partner.
              <br />
              Every possibility.
            </h2>
            <p>Eight connected services. From your first idea to the systems that power your business.</p>
          </div>
        </div>
        <ServiceCards services={services} />
        {shop.length > 0 && (
          <div className="pricing-teaser">
            <div>
              <h3>From the shop.</h3>
              <p>Logos, business cards and more for your brand, at a fixed price.</p>
              <Link className="under-link" to="/shop">
                Visit the shop <span aria-hidden="true">↗</span>
              </Link>
            </div>
            <ul>
              {shop.map((p) => (
                <li key={p.id}>
                  <Link to={`/shop/${p.slug}`}>
                    <span>{p.name}</span>
                    <b>from {gbp(Math.min(...p.options.map((o) => o.price)))}</b>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {pricing && <PricingStack pricing={pricing} />}

      <section className="section">
        <div className="section-heading">
          <p className="eyebrow">02 / POSSIBILITIES IN PRACTICE</p>
          <div>
            <h2>
              See what
              <br />
              takes shape.
            </h2>
            <p>Illustrative product concepts showing how thoughtful design can bring a software idea to life.</p>
          </div>
        </div>
        <ProjectCards concepts={concepts.slice(0, 3)} />
        {concepts.length > 3 && (
          <Link className="under-link section-more" to="/work">
            See all {concepts.length} concepts ↗
          </Link>
        )}
      </section>

      <section className="section why-section">
        <div>
          <p className="eyebrow">03 / WHY LEGITECH.IO</p>
          <h2>
            A clear path.
            <br />
            A close partnership.
          </h2>
          <p className="intro">Good software comes from understanding your business as well as the technology.</p>
          <Link className="under-link" to="/about">
            Get to know us ↗
          </Link>
          <ServiceArt slug="partnership" set="home" className="service-art home-side-art" />
        </div>
        <div className="principles">
          {principles.map(([title, body, Icon], i) => (
            <article key={title}>
              <div className="tile-top">
                <span>{String(i + 1).padStart(2, '0')}</span>
                <span className="tile-icon" aria-hidden="true">
                  <Icon size={22} strokeWidth={1.75} />
                </span>
              </div>
              <h3>{title}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </section>

      <ProcessRun
        heading={
          <div className="section-heading">
            <p className="eyebrow">04 / HOW WE WORK</p>
            <div>
              <h2>
                <RevealWords lines={['From first thought.', 'To next chapter.']} />
              </h2>
              <p>A connected process, with you involved at every important decision.</p>
            </div>
          </div>
        }
      />

      <section className="section">
        <IndustryList industries={industries.slice(0, 8)} />
      </section>

      <section className="section">
        <div className="section-heading">
          <p className="eyebrow">06 / TECHNOLOGY WITH PURPOSE</p>
          <div>
            <h2>
              The right tools.
              <br />
              <span>For the right reasons.</span>
            </h2>
            <p>Your requirements guide the stack. We consider the experience, integrations and long-term maintenance before choosing the technology.</p>
          </div>
        </div>
        <ol className="tech-rows">
          {stack.map(([title, body, Icon, tools], i) => (
            <li key={title}>
              <span className="tech-rows-num">{String(i + 1).padStart(2, '0')}</span>
              <h3>
                <span className="tile-icon" aria-hidden="true">
                  <Icon size={20} strokeWidth={1.75} />
                </span>
                {title}
              </h3>
              <div className="tech-rows-body">
                <p>{body}</p>
                <ul aria-label={`${title} covers`}>
                  {tools.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="section insights-section">
        <div className="section-heading">
          <p className="eyebrow">07 / IDEAS & INSIGHTS</p>
          <div>
            <h2>
              A little perspective.
              <br />
              A better next step.
            </h2>
            <Link className="under-link" to="/insights">
              Explore all insights ↗
            </Link>
          </div>
        </div>
        <ArticleCards insights={insights} />
      </section>

      <section className="section faq-section">
        <div>
          <p className="eyebrow">08 / A FEW GOOD QUESTIONS</p>
          <h2>
            Before
            <br />
            we begin.
          </h2>
          <p>
            Have a different question?
            <br />
            <Link className="under-link" to="/contact">
              Let’s talk ↗
            </Link>
          </p>
          <ServiceArt slug="questions" set="home" className="service-art home-side-art" />
        </div>
        <Accordion type="multiple" className="faqs">
          {faqs.map(([q, a]) => (
            <AccordionItem key={q} value={q}>
              <AccordionTrigger>
                {q}
                <span aria-hidden="true">+</span>
              </AccordionTrigger>
              <AccordionContent>
                <p>{a}</p>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      {/* Replaces the site-wide lime band on Home (router: handle contactBand false): the form is right here. */}
      <section className="home-contact" id="start">
        <div className="home-contact-pitch">
          <p className="eyebrow">HAVE SOMETHING IN MIND?</p>
          <h2>
            Let’s make
            <br />
            your next move.
          </h2>
          <p>Tell us what you are building. We read every brief and reply by email with clear next steps.</p>
          <ul>
            <li>A reply from the team, not a sales script.</li>
            <li>Scope, timeline and price agreed before work starts.</li>
            <li>Leave out passwords and payment details.</li>
          </ul>
          <div className="home-contact-next">
            <h3>What happens next</h3>
            <ol>
              <li><b>Send your brief</b><span>A few lines is enough. You can add detail later.</span></li>
              <li><b>We reply by email</b><span>With questions, ideas or a suggested first step.</span></li>
              <li><b>Agree the plan</b><span>Scope, timeline and price, before any work starts.</span></li>
            </ol>
          </div>
          {(email || whatsapp) && (
            <p className="home-contact-direct">
              Prefer to talk directly?{' '}
              {email && <a href={`mailto:${email}`}>{email}</a>}
              {email && whatsapp && ' · '}
              {whatsapp && <a href={whatsappLink(whatsapp)} target="_blank" rel="noreferrer">WhatsApp us</a>}
            </p>
          )}
        </div>
        {enquiryOptions ? (
          <ProjectForm options={enquiryOptions} ideaRows={4} />
        ) : (
          <Link className="round-cta" to="/contact" aria-label="Start a project enquiry">
            ↗
          </Link>
        )}
      </section>
    </>
  )
}
