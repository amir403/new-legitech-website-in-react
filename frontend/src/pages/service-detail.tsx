import { Link, useLoaderData, type LoaderFunctionArgs } from 'react-router'
import { lines, NumberedTiles, ProjectVisual, ServiceArt } from '@/components/blocks'
import { get, type Service } from '@/lib/api'
import { PreviewNotice, contentPath, isPreview } from '@/components/preview-notice'
import { RichText } from '@/components/rich-text'
import { Marquee } from '@/components/live'

export const loader = async ({ params, request }: LoaderFunctionArgs) => ({ ...(await get<Service>(contentPath(request, 'services', params.slug), request.signal)), preview: isPreview(request) })

/** Services with a fixed-price package on /pricing. */
const packageLabel: Record<string, string> = { 'web-development': 'See website packages', ecommerce: 'See online store packages' }

/** Services with a work concept that shows the idea in use: service slug => concept slug, name and what it shows. */
const tryIt: Record<string, [slug: string, name: string, text: string]> = {
  'custom-software': ['operations', 'Operations workspace', 'One shared view of the work, instead of status updates spread across spreadsheets and inboxes.'],
  'web-development': ['booking', 'Booking platform', 'A website can do more than inform. Here visitors book for themselves, without a phone call.'],
  'mobile-apps': ['field', 'Field service app', 'The next job, the details and the sign-off, all in one place for a team on the move.'],
  'saas-products': ['learning', 'Learning platform', 'A subscription product works when people can see their progress and want to come back.'],
  ecommerce: ['commerce', 'Commerce experience', 'Choosing and adding to the basket should take seconds, on any screen.'],
  'ai-automation': ['assistant', 'Document assistant', 'The assistant does the reading. A person still checks and approves.'],
}

export default function ServiceDetail() {
  const s = useLoaderData<typeof loader>()
  const demo = tryIt[s.slug]
  return (
    <>
      <title>{s.seo_title || `${s.name} | LegiTech.io`}</title>
      <meta name="description" content={s.seo_description || s.summary} />
      <PreviewNotice show={s.preview} />
      <section className="page-hero section">
        <p className="eyebrow">SERVICE / {s.number}</p>
        <h1>{s.hero_title}</h1>
        <p className="intro">{s.summary}</p>
        <div className="hero-actions">
          {/* Pre-selects this service in the contact form; the names match the form's options. */}
          <Link className="pill" to={`/contact?${new URLSearchParams({ service: s.name })}`}>
            Start a project <span aria-hidden="true">↗</span>
          </Link>
          {packageLabel[s.slug] ? (
            <Link className="outline-button" to="/pricing">
              {packageLabel[s.slug]}
            </Link>
          ) : (
            <Link className="under-link" to="/services">
              All services
            </Link>
          )}
        </div>
      </section>
      <Marquee items={s.features.map((f) => f.heading)} />
      <section className="section detail-intro">
        <div>
          <p className="eyebrow">{s.name}</p>
          <ServiceArt slug={s.slug} className="service-art service-art-large" />
        </div>
        <div>
          <h2>{lines(s.heading)}</h2>
          <RichText className="large-copy" text={s.body} />
        </div>
      </section>
      {demo && (
        <section className="section concept-section">
          <div className="concept-copy">
            <p className="eyebrow">TRY IT YOURSELF</p>
            <h2>
              See the idea
              <br />
              in use.
            </h2>
            <p>{demo[2]}</p>
            <p className="small-copy">An illustrative concept, not a client project.</p>
            <Link className="under-link" to={`/work#${demo[0]}`}>
              About this concept ↗
            </Link>
          </div>
          {/* Keyed: moving between services starts the next demo fresh. */}
          <ProjectVisual key={demo[0]} concept={{ slug: demo[0], name: demo[1] }} />
        </section>
      )}
      <section className="section expertise">
        <div className="section-heading">
          <p className="eyebrow">WHAT WE CAN BUILD</p>
          <div>
            <h2>The possibilities.</h2>
            <p>Scope and features are tailored to your priorities.</p>
          </div>
        </div>
        <NumberedTiles className="feature-grid" items={s.features} />
      </section>
      <section className="section">
        <div className="section-heading">
          <p className="eyebrow">WHAT TO EXPECT</p>
          <div>
            <h2>
              A clear route
              <br />
              to delivery.
            </h2>
            <p>Deliverables are agreed at the start of each engagement.</p>
          </div>
        </div>
        <NumberedTiles className="deliverables" items={s.deliverables} />
      </section>
      {s.related.length > 0 && (
        <section className="section related">
          <h2>Keep exploring.</h2>
          <div className="related-links">
            {s.related.map((r) => (
              <Link key={r.slug} className="related-card" to={`/services/${r.slug}`}>
                <div>
                  <span className="related-number">SERVICE / {r.number}</span>
                  <h3>{r.name}</h3>
                  <p>{r.summary}</p>
                  <span className="card-link">
                    Explore service <span aria-hidden="true">↗</span>
                  </span>
                </div>
                <ServiceArt slug={r.slug} />
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
