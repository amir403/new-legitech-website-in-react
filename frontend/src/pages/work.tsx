import { Check } from 'lucide-react'
import { Link, useLoaderData } from 'react-router'
import { ProcessGrid, ProjectVisual } from '@/components/blocks'
import { get, type WorkConcept } from '@/lib/api'
import { HeroRotator } from '@/components/live'

export const loader = ({ request }: { request: Request }) => get<WorkConcept[]>('/work-concepts', request.signal)

const rotator = ['tangible.', 'interactive.', 'useful.']

export default function Work() {
  const concepts = useLoaderData<typeof loader>()
  return (
    <>
      <title>Our work | LegiTech.io</title>
      <meta name="description" content="Illustrative product concepts showing how thoughtful design can bring a software idea to life." />
      <section className="page-hero section">
        <p className="eyebrow">OUR WORK / SOLUTION CONCEPTS</p>
        <h1>
          Ideas made
          <br />
          <span>
            <HeroRotator lines={rotator} />
          </span>
        </h1>
        <p className="intro">Explore illustrative product concepts. These are design examples, not completed client projects or performance claims.</p>
        <nav className="concept-index" aria-label="Concepts on this page">
          {concepts.map((c, i) => (
            <a key={c.slug} href={`#${c.slug}`}>
              <span>{String(i + 1).padStart(2, '0')}</span> {c.name}
            </a>
          ))}
        </nav>
      </section>
      {concepts.map((c, i) => (
        <section key={c.slug} id={c.slug} className={`section concept-section${i % 2 ? ' is-flipped' : ''}`}>
          <div className="concept-copy">
            <p className="eyebrow">
              {String(i + 1).padStart(2, '0')} / {c.tags}
            </p>
            <h2>{c.title}</h2>
            <p>{c.summary}</p>
            <h3>The opportunity</h3>
            <p>{c.opportunity}</p>
            <h3>What a real build could include</h3>
            <ul className="concept-includes">
              {c.includes.map((item) => (
                <li key={item}>
                  <Check aria-hidden="true" size={18} strokeWidth={2.25} />
                  {item}
                </li>
              ))}
            </ul>
            <Link className="under-link" to={`/contact?${new URLSearchParams({ interest: `A project like the ${c.name} concept` })}`}>
              Discuss a similar idea ↗
            </Link>
          </div>
          <ProjectVisual concept={c} />
        </section>
      ))}
      <section className="section">
        <div className="section-heading">
          <p className="eyebrow">FROM CONCEPT TO LAUNCH</p>
          <div>
            <h2>
              Every real build
              <br />
              starts the same way.
            </h2>
            <p>A concept is a starting point. Here is how we turn an idea like these into working software, with you involved at each step.</p>
          </div>
        </div>
        <ProcessGrid />
      </section>
    </>
  )
}
