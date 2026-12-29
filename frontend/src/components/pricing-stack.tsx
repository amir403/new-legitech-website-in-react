import { Gem, MessagesSquare, Rocket, Sparkles } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router'
import { gbp, type Package, type Pricing } from '@/lib/api'
import { useActiveCard } from '@/lib/active-card'
import { cart } from '@/lib/cart'

const tierIcon = { starter: Rocket, standard: Sparkles, premium: Gem } as const

/** "Pages: Up to 8" style lines from a package's comparison rows; rows marked ❌ are left out, ✅ rows show the label only. */
function included(p: Package) {
  return p.features
    .filter((f) => !f.value.startsWith('❌'))
    .slice(0, 4)
    .map((f) => (f.value.startsWith('✅') ? f.label : `${f.label}: ${f.value}`))
}

/**
 * Home pricing: as you scroll, each package card slides up over the last while the big price beside it
 * follows the card in view. One category at a time; the last card is for projects that need a custom quote.
 */
export function PricingStack({ pricing }: { pricing: Pricing }) {
  const categories = pricing.categories.filter((c) => c.packages.length)
  const [slug, setSlug] = useState(categories[0]?.slug)
  const category = categories.find((c) => c.slug === slug) ?? categories[0]
  const { active, setActive, ref } = useActiveCard(category)
  const navigate = useNavigate()

  if (!category) return null
  const packages = category.packages
  const current = packages[active]

  return (
    <section className="section pricing-stack-section" aria-labelledby="pricing-stack-title">
      <div className="section-heading">
        <p className="eyebrow">PRICING</p>
        <div>
          <h2 id="pricing-stack-title">
            One clear price.
            <br />
            No surprises.
          </h2>
          <p>Fixed-scope packages with a starting price you can pay online. Bigger ideas get a quote before any work starts.</p>
        </div>
      </div>
      {categories.length > 1 && (
        <div className="pricing-stack-tabs" role="group" aria-label="Type of project">
          {categories.map((c) => (
            <button key={c.slug} type="button" aria-pressed={c.slug === category.slug} onClick={() => (setSlug(c.slug), setActive(0))}>
              {c.name}
            </button>
          ))}
        </div>
      )}
      <div className="pricing-stack">
        <div className="pricing-stack-side" aria-hidden="true">
          <div key={`${category.slug}-${active}`} className="pricing-stack-now">
            <b>{current ? gbp(current.min_price) : 'Custom'}</b>
            <span>{current ? current.name : 'Something bigger'}</span>
            <small>{current ? `${category.name} · starting price` : 'Scoped and quoted with you'}</small>
          </div>
        </div>
        <div className="pricing-stack-cards">
          {packages.map((p, i) => {
            const Icon = tierIcon[p.tier] ?? Rocket
            return (
              <article key={p.id} ref={ref(i)} data-index={i} className={`pricing-stack-card is-${p.tier}`} style={{ '--i': i } as CSSProperties}>
                <span className="pricing-stack-icon" aria-hidden="true"><Icon size={20} /></span>
                <h3>{p.name}</h3>
                {p.description && <p className="pricing-stack-desc">{p.description}</p>}
                <p className="pricing-stack-price">
                  {p.price_display} <small>one-off, per project</small>
                </p>
                <h4>What’s included</h4>
                <ul>
                  {included(p).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <dl>
                  <div><dt>Delivery</dt><dd>{p.delivery_time}</dd></div>
                  <div><dt>Revisions</dt><dd>{p.revisions}</dd></div>
                  <div><dt>Support</dt><dd>{p.support_period}</dd></div>
                </dl>
                <button type="button" className="pricing-stack-cta" onClick={() => navigate('/checkout', { state: { replaced: cart.add({ type: 'package', id: p.id }, pricing) } })} aria-label={`Choose ${p.name}, ${gbp(p.min_price)}`}>
                  Choose {p.name} · {gbp(p.min_price)} <span aria-hidden="true">↗</span>
                </button>
              </article>
            )
          })}
          <article ref={ref(packages.length)} data-index={packages.length} className="pricing-stack-card is-custom" style={{ '--i': packages.length } as CSSProperties}>
            <span className="pricing-stack-icon" aria-hidden="true"><MessagesSquare size={20} /></span>
            <h3>Something bigger</h3>
            <p className="pricing-stack-desc">Custom software, platforms and integrations, scoped together and quoted before work starts.</p>
            <h4>Often includes</h4>
            <ul>
              <li>Custom software and admin tools</li>
              <li>Integrations with the tools you already use</li>
              <li>A phased plan, starting with a first release</li>
              <li>Support and improvements after launch</li>
            </ul>
            <Link className="pricing-stack-cta" to="/contact">
              Talk to us about it <span aria-hidden="true">↗</span>
            </Link>
          </article>
        </div>
      </div>
      <p className="pricing-stack-note">
        Prices in GBP, no VAT. <Link to="/pricing">Compare every package, add-on and bundle ↗</Link>
      </p>
    </section>
  )
}
