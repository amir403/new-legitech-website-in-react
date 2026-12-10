import { Link, useLoaderData, type LoaderFunctionArgs } from 'react-router'
import { ArticleCards, lines, ServiceArt } from '@/components/blocks'
import { get, type Insight } from '@/lib/api'

export async function loader({ params, request }: LoaderFunctionArgs) {
  const [article, all] = await Promise.all([get<Insight>(`/insights/${params.slug}`, request.signal), get<Insight[]>('/insights', request.signal)])
  // Same topic first, then the newest of the rest.
  const others = all.filter((i) => i.slug !== article.slug)
  const more = [...others.filter((i) => i.category === article.category), ...others.filter((i) => i.category !== article.category)].slice(0, 3)
  return { article, more }
}

export default function InsightDetail() {
  const { article: a, more } = useLoaderData<typeof loader>()
  return (
    <>
      <title>{`${a.title} | LegiTech.io`}</title>
      <meta name="description" content={a.intro} />
      <section className="page-hero section">
        <p className="eyebrow">
          {a.category} / {a.read_minutes} MIN READ
        </p>
        <h1>{a.title}</h1>
        <p className="intro">{a.intro}</p>
      </section>
      <div className="article-layout section">
        <aside>
          {a.cover_image ? (
            <img className="article-aside-cover" src={a.cover_image} alt="" />
          ) : (
            <ServiceArt slug={a.slug} set="insights" className="service-art article-aside-art" />
          )}
          <p className="eyebrow">IN THIS ARTICLE</p>
          {a.sections.map((s, i) => (
            <a key={i} href={`#section-${i}`}>
              {s.heading}
            </a>
          ))}
        </aside>
        <article className="prose">
          {a.sections.map((s, i) => (
            <section key={i} id={`section-${i}`}>
              <h2>{s.heading}</h2>
              <p>{lines(s.body)}</p>
            </section>
          ))}
          <Link className="under-link" to="/insights">
            ← All insights
          </Link>
        </article>
      </div>
      {more.length > 0 && (
        <section className="section insights-section">
          <div className="section-heading">
            <p className="eyebrow">KEEP READING</p>
            <div>
              <h2>More practical thinking.</h2>
            </div>
          </div>
          <ArticleCards insights={more} />
        </section>
      )}
    </>
  )
}
