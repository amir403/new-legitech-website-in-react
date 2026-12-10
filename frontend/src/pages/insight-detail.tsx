import { useEffect, useRef, useState } from 'react'
import { Link, useLoaderData, type LoaderFunctionArgs } from 'react-router'
import { ArticleCards, ServiceArt } from '@/components/blocks'
import { get, type Insight } from '@/lib/api'
import { PreviewNotice, contentPath, isPreview } from '@/components/preview-notice'
import { RichText } from '@/components/rich-text'

export async function loader({ params, request }: LoaderFunctionArgs) {
  const [article, all] = await Promise.all([get<Insight>(contentPath(request, 'insights', params.slug), request.signal), get<Insight[]>('/insights', request.signal)])
  // Same topic first, then the newest of the rest.
  const others = all.filter((i) => i.slug !== article.slug)
  const more = [...others.filter((i) => i.category === article.category), ...others.filter((i) => i.category !== article.category)].slice(0, 3)
  return { article, more, preview: isPreview(request) }
}

const pad = (n: number) => String(n).padStart(2, '0')
const published = (date: string) => new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

/** Which section is being read (for the contents list) and how far through the article the reader is. */
function useReading(article: React.RefObject<HTMLElement | null>, count: number) {
  const [active, setActive] = useState(0)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const el = article.current
    if (!el) return
    const sections = [...el.querySelectorAll<HTMLElement>('section[id^="section-"]')]

    let frame = 0
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const box = el.getBoundingClientRect()
        const total = box.height - window.innerHeight * 0.5
        setProgress(Math.min(1, Math.max(0, (window.innerHeight * 0.5 - box.top) / Math.max(total, 1))))
        // Current = the last section whose top has reached the upper third of the screen.
        const line = window.innerHeight * 0.33
        let current = 0
        sections.forEach((s, i) => {
          if (s.getBoundingClientRect().top <= line) current = i
        })
        setActive(current)
      })
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [article, count])

  return { active, progress }
}

export default function InsightDetail() {
  const { article: a, more, preview } = useLoaderData<typeof loader>()
  const body = useRef<HTMLElement>(null)
  const toc = useRef<HTMLDetailsElement>(null)
  const { active, progress } = useReading(body, a.sections.length)
  const [copied, setCopied] = useState(false)
  const url = typeof window === 'undefined' ? '' : window.location.origin + '/insights/' + a.slug

  // The contents list starts open on wide screens and folded on phones, where it would push the article down.
  useEffect(() => {
    if (toc.current) toc.current.open = !window.matchMedia('(max-width: 900px)').matches
  }, [a.slug])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      window.prompt('Copy this link:', url)
    }
  }

  return (
    <>
      <title>{a.seo_title || `${a.title} | LegiTech.io`}</title>
      <meta name="description" content={a.seo_description || a.intro} />
      <PreviewNotice show={preview} />
      <div className="reading-progress" aria-hidden="true">
        <span style={{ transform: `scaleX(${progress})` }} />
      </div>
      <section className="page-hero section">
        <p className="eyebrow">
          {a.category} / {a.read_minutes} MIN READ
        </p>
        <h1>{a.title}</h1>
        <p className="intro">{a.intro}</p>
        <p className="article-meta">
          {a.published_at ? <>Published <time dateTime={a.published_at}>{published(a.published_at)}</time></> : 'Not published yet'} · {a.sections.length} sections
        </p>
      </section>
      <div className="article-layout section">
        <aside>
          {a.cover_image ? (
            <img className="article-aside-cover" src={a.cover_image} alt="" />
          ) : (
            <ServiceArt slug={a.slug} set="insights" className="service-art article-aside-art" />
          )}
          <details ref={toc} className="article-toc" open>
            <summary className="eyebrow">In this article ({a.sections.length})</summary>
            <nav aria-label="In this article">
              <ol>
                {a.sections.map((s, i) => (
                  <li key={i}>
                    <a href={`#section-${i}`} aria-current={active === i ? 'location' : undefined}>
                      <span>{pad(i + 1)}</span> {s.heading}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </details>
        </aside>
        <article className="prose" ref={body}>
          {a.sections.map((s, i) => (
            <section key={i} id={`section-${i}`}>
              <span className="prose-number" aria-hidden="true">
                {pad(i + 1)}
              </span>
              <h2>{s.heading}</h2>
              <RichText text={s.body} />
            </section>
          ))}
          <div className="article-end">
            <div className="article-share">
              <p>Found this useful? Share it.</p>
              <button type="button" className="outline-button" onClick={() => void copyLink()}>
                {copied ? 'Link copied ✓' : 'Copy link'}
              </button>
              <a className="outline-button" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer">
                Share on LinkedIn <span className="sr-only">(opens in a new tab)</span>
              </a>
            </div>
            <div className="article-cta">
              <h2>Planning something like this?</h2>
              <p>Tell us where you are and what you want to achieve. We reply by email with honest next steps.</p>
              <Link className="pill" to={`/contact?${new URLSearchParams({ interest: `After reading "${a.title}"` })}`}>
                Start a conversation <span aria-hidden="true">↗</span>
              </Link>
            </div>
            <Link className="under-link" to="/insights">
              ← All insights
            </Link>
          </div>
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
