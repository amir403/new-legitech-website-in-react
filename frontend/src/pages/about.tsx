import { Check, ExternalLink, MessagesSquare, RefreshCw, Search, Users } from 'lucide-react'
import { Link, useLoaderData } from 'react-router'
import peoplePhoto from '@/assets/about-people.webp'
import { ProcessGrid, ServiceArt } from '@/components/blocks'
import { get, type Industry, type Service, type TeamMember } from '@/lib/api'
import { HeroRotator, Marquee } from '@/components/live'

export async function loader({ request }: { request: Request }) {
  const [services, industries, team] = await Promise.all([
    get<Service[]>('/services', request.signal),
    get<Industry[]>('/industries', request.signal),
    // Optional: the page still renders without the team section.
    get<TeamMember[]>('/team', request.signal).catch(() => []),
  ])
  return { services, industries, team }
}

const rotator = ['Purposeful technology.', 'Honest advice.', 'Lasting partnerships.']

const values = [
  ['Understand first', 'We ask questions and make space for the context behind a brief.', Search],
  ['Make it clear', 'We explain trade-offs and keep decisions connected to your goals.', MessagesSquare],
  ['Work together', 'Design, engineering and your team stay part of the same conversation.', Users],
  ['Keep improving', 'We treat feedback as part of the work, from the first prototype onward.', RefreshCw],
] as const

/** Working commitments, kept to things this site already states elsewhere (pricing, terms, process). */
const promises = [
  'A clear scope and price agreed before any build starts.',
  'Plain English: trade-offs explained, no jargon.',
  'Designs shared early, so you can shape them before code.',
  'Fast, accessible and mobile-friendly by default.',
  'Regular progress you can see, not a big reveal at the end.',
  'Support and improvements available after launch.',
]

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

/** "Chief Executive Officer (CEO)" becomes the full title plus a short badge; roles without brackets have no badge. */
function splitRole(role: string) {
  const match = role.match(/^(.*?)\s*\(([^)]{1,8})\)\s*$/)
  return match ? { title: match[1], short: match[2] } : { title: role, short: null }
}

export default function About() {
  const { services, industries, team } = useLoaderData<typeof loader>()
  return (
    <>
      <title>About | LegiTech.io</title>
      <meta name="description" content="Strategy, design and engineering brought together to turn ambitious ideas into useful digital products." />
      <section className="page-hero section">
        <p className="eyebrow">ABOUT LEGITECH.IO</p>
        <h1>
          Thoughtful people.
          <br />
          <span>
            <HeroRotator lines={rotator} />
          </span>
        </h1>
        <p className="intro">We bring strategy, design and engineering together to help businesses turn ambitious ideas into useful digital products.</p>
      </section>

      <Marquee items={services.map((s) => s.name)} />
      <section className="section detail-intro about-statement">
        <div>
          <p className="eyebrow">OUR POINT OF VIEW</p>
          {/* Photo: Diva Plavalaguna, pexels.com/photo/6147022 (Pexels licence: free to use, no credit needed). */}
          <img className="about-photo" src={peoplePhoto} alt="Three people talking through a project around a laptop" width={1200} height={790} loading="lazy" />
        </div>
        <div>
          <h2>
            Technology is the tool.
            <br />
            People are the point.
          </h2>
          <p>
            Every product starts with people: the team building a business, the customer trying to get something done and the colleagues keeping everything moving. We
            design around those needs.
          </p>
          <p>
            Our work spans websites, mobile applications, custom platforms and business automation. The common thread is clarity: making complicated things easier to
            understand and use.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="section-heading">
          <p className="eyebrow">HOW WE SHOW UP</p>
          <div>
            <h2>
              Curious by nature.
              <br />
              Careful by design.
            </h2>
            <p>Four habits that shape every project, whatever its size.</p>
          </div>
        </div>
        <div className="values-grid">
          {values.map(([title, body, Icon], i) => (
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

      {team.length > 0 && (
        <section className="section">
          <div className="section-heading">
            <p className="eyebrow">THE TEAM</p>
            <div>
              <h2>
                The people
                <br />
                behind the work.
              </h2>
              <p>A small team of strategists, designers and engineers. You work with the same people from the first call to launch.</p>
            </div>
          </div>
          <div className="team-grid">
            {team.map((m) => {
              const { title, short } = splitRole(m.role)
              return (
                <article key={m.slug}>
                  <div className="team-photo">
                    {m.photo_url ? (
                      <img src={m.photo_url} alt={m.name} width={480} height={600} loading="lazy" />
                    ) : (
                      <span className="team-initials" aria-hidden="true">
                        {initials(m.name)}
                      </span>
                    )}
                    {short && <span className="team-badge">{short}</span>}
                  </div>
                  <div className="team-body">
                    <h3>{m.name}</h3>
                    <p className="team-role">{title}</p>
                    {m.bio && <p className="team-bio">{m.bio}</p>}
                    {m.linkedin_url && (
                      <a className="team-link" href={m.linkedin_url} target="_blank" rel="noreferrer">
                        <ExternalLink aria-hidden="true" size={16} strokeWidth={2} />
                        LinkedIn<span className="sr-only">: {m.name} (opens in a new tab)</span>
                      </a>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-heading">
          <p className="eyebrow">WHAT WE DO</p>
          <div>
            <h2>
              {services.length} services.
              <br />
              One team behind them.
            </h2>
            <p>From a first website to the systems that run a business, the same people plan, design and build it with you.</p>
          </div>
        </div>
        <ul className="about-services">
          {services.map((s) => (
            <li key={s.slug}>
              <Link to={`/services/${s.slug}`}>
                <ServiceArt slug={s.slug} className="service-art about-service-art" />
                <span>{s.name}</span>
                <b aria-hidden="true">↗</b>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="section two-col about-promises">
        <div>
          <p className="eyebrow">WHAT YOU CAN EXPECT</p>
          <h2>
            Our promises
            <br />
            to every client.
          </h2>
        </div>
        <ul>
          {promises.map((p) => (
            <li key={p}>
              <Check aria-hidden="true" size={20} strokeWidth={2.25} />
              {p}
            </li>
          ))}
        </ul>
      </section>

      <section className="section">
        <div className="section-heading">
          <p className="eyebrow">WHO WE WORK WITH</p>
          <div>
            <h2>
              Different sectors.
              <br />
              Shared ambition.
            </h2>
            <p>We shape software for start-ups, growing businesses and established teams. These are the {industries.length} sectors we design for.</p>
          </div>
        </div>
        <div className="about-sectors">
          {industries.map((i) => (
            <Link key={i.slug} to="/industries">
              {i.name}
            </Link>
          ))}
        </div>
      </section>

      <section className="section process-section">
        <div className="section-heading">
          <p className="eyebrow">HOW WE WORK</p>
          <div>
            <h2>
              One team.
              <br />A connected process.
            </h2>
            <p>The same clear steps on every project, with you involved at each important decision.</p>
          </div>
        </div>
        <ProcessGrid />
      </section>
    </>
  )
}
