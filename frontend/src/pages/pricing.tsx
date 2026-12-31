import { CalendarCheck, Check, Clock, CreditCard, Minus, PenTool, PoundSterling, Rocket, ShieldCheck, ShoppingBag } from 'lucide-react'
import { useState } from 'react'
import { Link, useLoaderData, useNavigate } from 'react-router'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { gbp, get, type Bundle, type Package, type Plan, type PricedItem, type Pricing as PricingData } from '@/lib/api'
import { cart, conflicts, useCart, type CartItem } from '@/lib/cart'
import { HeroRotator } from '@/components/live'

/** One request for every tab, so switching categories never refetches. */
export const loader = ({ request }: { request: Request }) => get<PricingData>('/pricing', request.signal)

const rotator = ['Honest ranges.', 'No surprises.', 'Fixed quotes.']

const pricingNote = 'Prices in GBP, no VAT. Checkout charges the starting price; if your project needs more, we agree the extra scope and cost with you first.'

const trust = [
  [ShieldCheck, 'Secure checkout by Stripe'],
  [CreditCard, 'Card, Apple Pay and Google Pay'],
  [Clock, 'Pay later with Klarna, where available'],
  [PoundSterling, 'Prices in GBP, no VAT'],
] as const

const afterOrder = [
  [ShoppingBag, 'Order and pay', 'Choose a package or bundle, add any extras and pay securely. You get an email confirmation with your order reference.'],
  [CalendarCheck, 'Kick-off call', 'We get in touch to book a short call, confirm the details of your project and agree what we need from you.'],
  [PenTool, 'Design and build', 'We design first, share it with you for feedback, then build. Your revisions are included as listed in the package.'],
  [Rocket, 'Launch and support', 'We launch together, hand everything over and stay on hand for the support period included with your package.'],
] as const

const pricingFaqs: [string, React.ReactNode][] = [
  ['Why is each price a range?', 'The range covers the usual variation in a project of that size: the number of pages, the amount of content and how much custom design is involved. We confirm a fixed price once we understand your scope.'],
  ['What do I pay at checkout?', 'Checkout charges the starting price of each item in your cart. If your project needs more than that covers, we agree the extra scope and cost with you before anything else is charged.'],
  ['Is VAT included?', 'We are not VAT registered, so no VAT is added. The price you see is the price you pay.'],
  ['Can I spread the cost?', 'Where Klarna is available to you, it appears as a payment option at checkout and lets you pay later or in instalments, subject to Klarna’s own approval.'],
  [
    'What if I change my mind?',
    <>
      You can cancel within 14 days of paying. If we have not started, you get a full refund; if we have, we deduct a fair amount for the work done. See the <Link to="/terms">terms</Link>.
    </>,
  ],
  ['How long will it take?', 'Each package shows its usual delivery time. The clock starts after the kick-off call, once we have your content and any logins we need.'],
]

/**
 * A package or bundle is the order's one project: choosing it replaces any other one and opens checkout.
 * An add-on is added in place, unless the cart holds a different type of project.
 */
function AddToCart({ item, name, price, className, compact }: { item: CartItem; name: string; price: number; className?: string; compact?: boolean }) {
  const pricing = useLoaderData<typeof loader>()
  const navigate = useNavigate()
  const items = useCart()
  const inCart = items.some((i) => i.type === item.type && i.id === item.id)
  // The button is replaced by the link, so move keyboard focus onto it instead of losing it.
  const [added, setAdded] = useState(false)
  if (inCart)
    return (
      <Link autoFocus={added} className={compact ? undefined : className} to="/checkout" aria-label={`${name} is in your cart. Go to checkout`}>
        {compact ? 'In cart ✓' : <>Selected ✓ · Go to checkout</>}
      </Link>
    )
  if (compact) {
    if (items.some((i) => conflicts(pricing, item, i)))
      return (
        <button type="button" className="addon-add" disabled aria-label={`${name}: your cart is for another type of project`}>
          Add
        </button>
      )
    return (
      <button type="button" className="addon-add" onClick={() => (setAdded(true), cart.add(item, pricing))} aria-label={`Add ${name} to cart, ${gbp(price)}`}>
        Add
      </button>
    )
  }
  return (
    <button type="button" className={className} onClick={() => navigate('/checkout', { state: { replaced: cart.add(item, pricing) } })} aria-label={`Choose ${name}, ${gbp(price)}`}>
      Choose this {item.type} · {gbp(price)}
    </button>
  )
}

/** Contact form service to pre-select for each category. The form ignores a value that isn't one of its options. */
const contactService: Record<string, string> = { website: 'Website & web app development', 'e-commerce': 'E-commerce development' }

const contactLink = (item: string, price: string, category?: string) =>
  `/contact?${new URLSearchParams({ ...(category && contactService[category] ? { service: contactService[category] } : {}), interest: `${item} (${price})` })}`

const mid = (p: PricedItem) => (p.min_price + p.max_price) / 2

function PriceRange({ display }: { display: string | null }) {
  return display ? (
    <span className="price-range" data-count>
      {display}
    </span>
  ) : null
}

/** Values starting with ✅ / ❌ render as icons with a text label for screen readers; any text after the mark is kept. */
function FeatureIcon({ value }: { value: string }) {
  const included = value.startsWith('✅')
  if (!included && !value.startsWith('❌')) return <>{value}</>
  const rest = value.slice(1).trim()
  const Icon = included ? Check : Minus
  return (
    <span className={included ? 'feature-yes' : 'feature-no'}>
      <Icon aria-hidden="true" size={14} strokeWidth={3} />
      <span className={rest ? undefined : 'sr-only'}>{rest || (included ? 'Included' : 'Not included')}</span>
    </span>
  )
}

/** Comparison rows: every feature row used by any package in the category, then the fixed package columns. */
function rows(packages: Package[]) {
  const labels = [...new Set(packages.flatMap((p) => p.features.map((f) => f.label)))]
  return [
    ...labels.map((label) => ({ label, values: packages.map((p) => p.features.find((f) => f.label === label)?.value ?? '—') })),
    { label: 'Support after launch', values: packages.map((p) => p.support_period) },
    { label: 'Delivery time', values: packages.map((p) => p.delivery_time) },
    { label: 'Revisions', values: packages.map((p) => p.revisions) },
    { label: 'Monthly maintenance', values: packages.map((p) => (p.monthly_maintenance_display ? `${p.monthly_maintenance_display} / month` : '—')) },
  ]
}

type Row = ReturnType<typeof rows>[number]

function PackageCard({ pkg, index, comparison, category }: { pkg: Package; index: number; comparison: Row[]; category: string }) {
  const recommended = pkg.tier === 'standard'
  return (
    <article className={recommended ? 'package-card is-recommended' : 'package-card'}>
      <div className="package-head">
        <h3>{pkg.name}</h3>
        {recommended && <span className="badge">Recommended</span>}
      </div>
      {pkg.description && <p className="package-desc">{pkg.description}</p>}
      <p className="package-price">
        <PriceRange display={pkg.price_display} />
        <span className="package-price-note">one-off, per project</span>
      </p>
      <dl className="package-meta">
        <div>
          <dt>Delivery</dt>
          <dd>{pkg.delivery_time}</dd>
        </div>
        <div>
          <dt>Revisions</dt>
          <dd>{pkg.revisions}</dd>
        </div>
        <div>
          <dt>Support</dt>
          <dd>{pkg.support_period}</dd>
        </div>
      </dl>
      {pkg.monthly_maintenance_display && <p className="package-maint">Maintenance: {pkg.monthly_maintenance_display} / month</p>}
      <AddToCart className={recommended ? 'pill package-cta' : 'outline-button package-cta'} item={{ type: 'package', id: pkg.id }} name={`the ${pkg.name} package`} price={pkg.min_price} />
      <Link className="package-quote" to={contactLink(`${pkg.name} package`, pkg.price_display, category)}>
        or ask for a custom quote
      </Link>
      {/* Phones get the full feature list here instead of the comparison table. */}
      <details className="package-details">
        <summary>Everything included</summary>
        <dl>
          {comparison.map((row) => (
            <div key={row.label}>
              <dt>{row.label}</dt>
              <dd>
                <FeatureIcon value={row.values[index]} />
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </article>
  )
}

function PackageComparisonTable({ packages, comparison, categoryName }: { packages: Package[]; comparison: Row[]; categoryName: string }) {
  return (
    <div className="pricing-block comparison">
      <h2 className="pricing-subhead">Compare every detail</h2>
      <table className="comparison-table">
        <caption className="sr-only">{categoryName} packages compared</caption>
        <thead>
          <tr>
            <td />
            {packages.map((p) => (
              <th scope="col" key={p.id} className={p.tier === 'standard' ? 'is-recommended' : undefined}>
                {p.name}
                <PriceRange display={p.price_display} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {comparison.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              {row.values.map((v, i) => (
                <td key={packages[i].id} className={packages[i].tier === 'standard' ? 'is-recommended' : undefined}>
                  <FeatureIcon value={v} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function AddonsSection({ addons }: { addons: PricedItem[] }) {
  const pricing = useLoaderData<typeof loader>()
  const items = useCart()
  const blocked = addons.some((a) => items.some((i) => conflicts(pricing, { type: 'addon', id: a.id }, i)))
  if (!addons.length) return null
  return (
    <div className="pricing-block">
      <div className="pricing-block-head">
        <h2 className="pricing-subhead">Add-ons</h2>
        <p>Add any of these to a package, or order them on their own.</p>
      </div>
      {blocked && <p className="pricing-note">Your cart is for another type of project, so some of these need a separate order.</p>}
      <ul className="addon-list">
        {addons.map((a) => (
          <li key={a.id}>
            <div>
              <h3>{a.name}</h3>
              {a.description && <p>{a.description}</p>}
            </div>
            <span className="addon-buy">
              <PriceRange display={a.price_display} />
              <AddToCart compact item={{ type: 'addon', id: a.id }} name={a.name} price={a.min_price} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function BundleCard({ bundle }: { bundle: Bundle }) {
  const parts: PricedItem[] = [...(bundle.package ? [bundle.package] : []), ...bundle.addons]
  // Display only: what the parts cost separately (midpoints) minus the bundle's midpoint. Hidden when it isn't a saving.
  const savings = Math.round(parts.reduce((sum, p) => sum + mid(p), 0) - mid(bundle))
  return (
    <article className="bundle-card">
      <div className="bundle-copy">
        <div className="package-head">
          <h3>{bundle.name}</h3>
          {savings > 0 && <span className="badge">Save about £{savings.toLocaleString('en-GB')}</span>}
        </div>
        {bundle.description && <p className="package-desc">{bundle.description}</p>}
        <ul className="bundle-parts" aria-label={`${bundle.name} includes`}>
          {parts.map((p) => (
            <li key={`${'tier' in p ? 'package' : 'addon'}-${p.id}`}>{'tier' in p ? `${p.name} package` : p.name}</li>
          ))}
        </ul>
      </div>
      <div className="bundle-buy">
        <PriceRange display={bundle.price_display} />
        <AddToCart className="pill package-cta" item={{ type: 'bundle', id: bundle.id }} name={`the ${bundle.name}`} price={bundle.min_price} />
        <Link className="package-quote" to={contactLink(bundle.name, bundle.price_display, bundle.category ?? undefined)}>
          or ask a question first
        </Link>
      </div>
    </article>
  )
}

/** Hidden until the team has set a price and switched a plan on. */
function PlansSection({ plans }: { plans: Plan[] }) {
  if (!plans.length) return null
  return (
    <section className="section" id="plans">
      <div className="section-heading">
        <p className="eyebrow">MONTHLY PLANS</p>
        <div>
          <h2>
            Care after
            <br />
            launch.
          </h2>
          <p>One fixed price a month. Cancel any time from your account.</p>
        </div>
      </div>
      <div className="package-grid">
        {plans.map((p) => (
          <article key={p.id} className="package-card">
            <div className="package-head">
              <h3>{p.name}</h3>
            </div>
            {p.description && <p className="package-desc">{p.description}</p>}
            <p className="package-price">
              <PriceRange display={gbp(p.monthly_price)} />
              <span className="package-price-note">a month, no VAT</span>
            </p>
            {p.features.length > 0 && (
              <ul className="plan-features">
                {p.features.map((f) => (
                  <li key={f}>
                    <Check aria-hidden="true" size={16} strokeWidth={3} />
                    {f}
                  </li>
                ))}
              </ul>
            )}
            <Link className="outline-button package-cta" to={`/subscribe/${p.id}`}>
              Choose plan <span className="sr-only">{p.name}</span>
            </Link>
          </article>
        ))}
      </div>
    </section>
  )
}

export default function Pricing() {
  const { categories, general_addons, bundles, plans } = useLoaderData<typeof loader>()
  return (
    <>
      <title>Pricing | LegiTech.io</title>
      <meta name="description" content="Website and Shopify e-commerce packages in GBP, with add-ons and brand bundles. Indicative price ranges for every package." />
      <section className="page-hero section pricing-hero">
        <p className="eyebrow">PRICING</p>
        <h1>
          Clear packages.
          <br />
          <span>
            <HeroRotator lines={rotator} />
          </span>
        </h1>
        <p className="intro">Pick a starting point for your website or online store. Every project gets a fixed quote once we understand the scope.</p>
        <ul className="trust-row">
          {trust.map(([Icon, label]) => (
            <li key={label}>
              <Icon aria-hidden="true" size={18} strokeWidth={1.75} />
              {label}
            </li>
          ))}
        </ul>
      </section>
      <section className="section pricing-section">
        {categories.length > 0 && (
          <Tabs defaultValue={categories[0].slug}>
            <TabsList className="pricing-tabs" aria-label="Package type">
              {categories.map((c) => (
                <TabsTrigger key={c.slug} value={c.slug}>
                  {c.name}
                </TabsTrigger>
              ))}
            </TabsList>
            {categories.map((c) => {
              const comparison = rows(c.packages)
              const categoryBundles = bundles.filter((b) => b.category === null || b.category === c.slug)
              return (
                <TabsContent key={c.slug} value={c.slug}>
                  <div className="package-grid">
                    {c.packages.map((p, i) => (
                      <PackageCard key={p.id} pkg={p} index={i} comparison={comparison} category={c.slug} />
                    ))}
                  </div>
                  <p className="pricing-note">{pricingNote}</p>
                  {c.packages.length > 0 && <PackageComparisonTable packages={c.packages} comparison={comparison} categoryName={c.name} />}
                  {categoryBundles.length > 0 && (
                    <div className="pricing-block">
                      <div className="pricing-block-head">
                        <h2 className="pricing-subhead">Bundles</h2>
                        <p>Everything you need to launch, priced together.</p>
                      </div>
                      <div className="bundle-list">
                        {categoryBundles.map((b) => (
                          <BundleCard key={b.id} bundle={b} />
                        ))}
                      </div>
                    </div>
                  )}
                  <AddonsSection addons={[...c.addons, ...general_addons]} />
                </TabsContent>
              )
            })}
          </Tabs>
        )}
      </section>
      <PlansSection plans={plans} />

      <section className="section">
        <div className="section-heading">
          <p className="eyebrow">AFTER YOU ORDER</p>
          <div>
            <h2>
              What happens
              <br />
              next.
            </h2>
            <p>No guesswork once you have paid. Four clear steps from checkout to launch.</p>
          </div>
        </div>
        <ol className="order-steps">
          {afterOrder.map(([Icon, title, body], i) => (
            <li key={title}>
              <div className="tile-top">
                <span className="step-number">{String(i + 1).padStart(2, '0')}</span>
                <span className="tile-icon" aria-hidden="true">
                  <Icon size={22} strokeWidth={1.75} />
                </span>
              </div>
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="section faq-section">
        <div>
          <p className="eyebrow">PRICING QUESTIONS</p>
          <h2>
            Good to know
            <br />
            before you buy.
          </h2>
          <div className="bigger-project">
            <h3>Need something bigger?</h3>
            <p>Custom software, apps and platforms are quoted individually after a short discovery conversation.</p>
            <Link className="under-link" to="/services">
              Explore our services ↗
            </Link>
          </div>
        </div>
        <Accordion type="multiple" className="faqs">
          {pricingFaqs.map(([q, a]) => (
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
    </>
  )
}
