import { Link, useLoaderData, useSearchParams } from 'react-router'
import { ArticleArt, ArticleCards } from '@/components/blocks'
import { get, type Insight } from '@/lib/api'
import { HeroRotator, Marquee } from '@/components/live'

export const loader = ({ request }: { request: Request }) => get<Insight[]>('/insights', request.signal)

/** A suggested reading order for someone planning a project. Articles that are missing or unpublished are skipped. */
const readingPath = [
  ['Plan', 'what-shapes-software-cost'],
  ['Scope', 'planning-your-mvp'],
  ['Design', 'design-before-development'],
  ['Choose the platform', 'app-web-app-or-both'],
  ['Launch', 'before-you-press-launch'],
  ['Grow', 'software-needs-looking-after'],
] as const

const rotator = ['A smarter next step.', 'Fewer surprises.', 'Better decisions.']

export default function Insights() {
  const insights = useLoaderData<typeof loader>()
  const [params, setParams] = useSearchParams()
  const topic = params.get('topic')
  const topics = [...new Set(insights.map((i) => i.category))]
  const [featured, ...rest] = insights
  // The featured article sits above the grid, so only repeat it when a topic filter is on.
  const shown = topic ? insights.filter((i) => i.category === topic) : rest
  const path = readingPath.flatMap(([stage, slug]) => {
    const article = insights.find((i) => i.slug === slug)
    return article ? [{ stage, article }] : []
  })
  const setTopic = (t: string | null) => setParams(t ? { topic: t } : {}, { preventScrollReset: true })

  return (
    <>
      <title>Insights | LegiTech.io</title>
      <meta name="description" content="Practical thinking for people planning a website, application or new digital product." />
      <section className="page-hero section">
        <p className="eyebrow">IDEAS & INSIGHTS</p>
        <h1>
          A clearer view.
          <br />
          <span>
            <HeroRotator lines={rotator} />
          </span>
        </h1>
        <p className="intro">Practical thinking for people planning a website, application or new digital product.</p>
      </section>

      {featured && (
        <section className="section featured-insight-section">
          <Link className="featured-insight" to={`/insights/${featured.slug}`}>
            <div className="article-art art-0" aria-hidden="true">
              <ArticleArt article={featured} />
            </div>
            <div>
              <p className="eyebrow">
                LATEST · {featured.category} · {featured.read_minutes} MIN READ
              </p>
              <h2>{featured.title}</h2>
              <p className="large-copy">{featured.intro}</p>
              <span className="card-link">
                Read article <span aria-hidden="true">↗</span>
              </span>
            </div>
          </Link>
        </section>
      )}

      <Marquee items={[...new Set(insights.map((i) => i.category))]} />
      <section className="section insights-section">
        <div className="section-heading">
          <p className="eyebrow">ALL ARTICLES</p>
          <div>
            <h2>Browse by topic.</h2>
            <p>
              {insights.length} short, practical guides. No jargon, no sales pitch: just what we would tell you over a coffee.
            </p>
          </div>
        </div>
        <div className="topic-filter" role="group" aria-label="Filter articles by topic">
          <button type="button" aria-pressed={!topic} onClick={() => setTopic(null)}>
            All topics
          </button>
          {topics.map((t) => (
            <button key={t} type="button" aria-pressed={topic === t} onClick={() => setTopic(t)}>
              {t.toLowerCase()}
            </button>
          ))}
        </div>
        <ArticleCards insights={shown} />
      </section>

      {path.length > 2 && (
        <section className="section reading-path-section">
          <div className="section-heading">
            <p className="eyebrow">PLANNING A PROJECT?</p>
            <div>
              <h2>
                Read these
                <br />
                in order.
              </h2>
              <p>A short route from first idea to a product that keeps improving after launch.</p>
            </div>
          </div>
          <ol className="reading-path">
            {path.map(({ stage, article }, i) => (
              <li key={article.slug}>
                <Link to={`/insights/${article.slug}`}>
                  <span className="reading-step">
                    {String(i + 1).padStart(2, '0')} · {stage}
                  </span>
                  <h3>{article.title}</h3>
                  <p>{article.intro}</p>
                  <small>{article.read_minutes} min read ↗</small>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  )
}
