import { Lock } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { data, Link, redirect, useLoaderData, useLocation, useRevalidator, type LoaderFunctionArgs } from 'react-router'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { gbp, get, startCheckout, ValidationError, type ItemType, type OrderStatus, type Pricing } from '@/lib/api'
import { cart, useCart, type CartItem } from '@/lib/cart'

type Item = { type: ItemType; id: number; name: string; description: string | null; amount: number; range: string; includes: string[] }

/** Finds the item in the public pricing data, so the page shows exactly what the API will charge (its min_price). */
export function findItem(pricing: Pricing, type: string, id: number): Item | undefined {
  const base = (p: { id: number; name: string; description: string | null; min_price: number; price_display: string }) => ({
    id: p.id,
    description: p.description,
    amount: p.min_price,
    range: p.price_display,
  })
  if (type === 'package') {
    const p = pricing.categories.flatMap((c) => c.packages).find((x) => x.id === id)
    return p && { ...base(p), type, name: `${p.name} package`, includes: [`Delivery in ${p.delivery_time}`, `${p.revisions} revisions`, `${p.support_period} support after launch`] }
  }
  if (type === 'bundle') {
    const b = pricing.bundles.find((x) => x.id === id)
    return b && { ...base(b), type, name: b.name, includes: [...(b.package ? [`${b.package.name} package`] : []), ...b.addons.map((a) => a.name)] }
  }
  if (type === 'addon') {
    const a = [...pricing.categories.flatMap((c) => c.addons), ...pricing.general_addons].find((x) => x.id === id)
    return a && { ...base(a), type, name: a.name, includes: [] }
  }
}

export async function loader({ request }: LoaderFunctionArgs) {
  return get<Pricing>('/pricing', request.signal)
}

/** Old "Buy now" links (/checkout/package/2): put the item in the cart and show the cart. */
export async function addLoader({ params, request }: LoaderFunctionArgs) {
  const pricing = await get<Pricing>('/pricing', request.signal)
  const item = findItem(pricing, params.type ?? '', Number(params.id))
  if (!item) throw data(null, { status: 404 })
  cart.add(item, pricing)
  return redirect('/checkout')
}

const stepLabels = ['Cart', 'Your details', 'Secure payment', 'Confirmation']

/** Where the visitor is in the purchase. Steps before `current` are done; cart and details share one page. */
function CheckoutSteps({ current }: { current: number }) {
  return (
    <ol className="checkout-steps" aria-label="Checkout progress">
      {stepLabels.map((label, i) => (
        <li key={label} className={i < current ? 'is-done' : i === current ? 'is-current' : undefined} aria-current={i === current ? 'step' : undefined}>
          <span aria-hidden="true">{i < current ? '✓' : i + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  )
}

const FieldMessage = ({ id, error }: { id: string; error?: string }) =>
  error ? (
    <p id={`${id}-error`} className="field-error">
      {error}
    </p>
  ) : null

export default function Checkout() {
  const pricing = useLoaderData<typeof loader>()
  const refs = useCart()
  // Items that were switched off since they were added simply drop out; the API rejects them anyway.
  const items = refs.map((r) => findItem(pricing, r.type, r.id)).filter((i) => i !== undefined)
  const total = items.reduce((sum, i) => sum + i.amount, 0)
  // Set by the pricing page when choosing a package or bundle took another one out of the cart.
  const replaced = ((useLocation().state as { replaced?: CartItem[] } | null)?.replaced ?? []).map((r) => findItem(pricing, r.type, r.id)?.name).filter(Boolean)
  // The removed line's button disappears, so keep keyboard focus in the cart instead of dropping it to the page.
  const cartHeading = useRef<HTMLHeadingElement>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState('')
  const [sending, setSending] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const invalid = (k: string) => (errors[k] ? { 'aria-invalid': true, 'aria-describedby': `${k}-error` } : {})

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const d = new FormData(event.currentTarget)
    const v = (k: string) => String(d.get(k) ?? '').trim()
    setSending(true)
    setErrors({})
    setStatus('')
    try {
      const url = await startCheckout({ items: items.map(({ type, id }) => ({ type, id })), name: v('name'), email: v('email'), company: v('company'), notes: v('notes'), accept_terms: accepted, website: v('website') })
      setStatus('Taking you to secure payment…')
      window.location.assign(url)
    } catch (err) {
      if (err instanceof ValidationError) {
        setErrors(Object.fromEntries(Object.entries(err.errors).map(([k, m]) => [k, m[0]])))
        setStatus(err.errors.items ? err.errors.items[0] : 'Please check the highlighted fields.')
      } else {
        setStatus(err instanceof Error ? err.message : 'We could not start the payment. Please try again.')
      }
      setSending(false)
    }
  }

  const head = (
    <>
      <title>Your cart | LegiTech.io</title>
      <meta name="robots" content="noindex" />
    </>
  )

  if (items.length === 0) {
    // The recommended package of each category, as quick starting points.
    const picks = pricing.categories.flatMap((c) => c.packages.filter((p) => p.tier === 'standard').map((p) => ({ ...p, categoryName: c.name })))
    return (
      <>
        {head}
        <section className="page-hero section">
          <h1>
            Your cart
            <br />
            <span>is empty.</span>
          </h1>
          <p className="intro">Pick a package, bundle or add-on on the pricing page and it will wait for you here.</p>
          <div className="hero-actions">
            <Link className="pill" to="/pricing">
              See all pricing <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </section>
        {picks.length > 0 && (
          <section className="section">
            <div className="section-heading">
              <p className="eyebrow">POPULAR STARTING POINTS</p>
              <div>
                <h2>Most people start here.</h2>
                <p>Our recommended package for each type of project. Add one now, or compare everything on the pricing page.</p>
              </div>
            </div>
            <div className="cart-picks">
              {picks.map((p) => (
                <article key={p.id}>
                  <p className="ways-meta">{p.categoryName}</p>
                  <h3>{p.name} package</h3>
                  {p.description && <p>{p.description}</p>}
                  <p className="price-range">{p.price_display}</p>
                  <button type="button" className="pill" onClick={() => cart.add({ type: 'package', id: p.id }, pricing)}>
                    Add to cart · {gbp(p.min_price)}
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}
      </>
    )
  }

  return (
    <>
      {head}
      <section className="page-hero section checkout-hero">
        <h1>
          Checkout <span>· {items.length} {items.length === 1 ? 'item' : 'items'}</span>
        </h1>
        <CheckoutSteps current={1} />
      </section>
      <section className="section contact-layout checkout-layout">
        <aside>
          <div className="checkout-summary">
            <h2 ref={cartHeading} tabIndex={-1}>
              Your cart
            </h2>
            {replaced.length > 0 && (
              <p className="cart-replaced" role="status">
                Removed {replaced.join(', ')}: an order covers one project. For another project, please place a separate order.
              </p>
            )}
            <ul className="cart-list">
              {items.map((item) => (
                <li key={`${item.type}-${item.id}`}>
                  <div className="cart-line">
                    <p className="checkout-item">{item.name}</p>
                    <span className="cart-price">{gbp(item.amount)}</span>
                  </div>
                  {item.includes.length > 0 && <p className="small-copy">{item.includes.join(' · ')}</p>}
                  <button type="button" className="cart-remove" onClick={() => (cart.remove(item), cartHeading.current?.focus())} aria-label={`Remove ${item.name} from cart`}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <dl className="checkout-total">
              <dt>You pay today</dt>
              <dd className="price-range">{gbp(total)}</dd>
            </dl>
            <p className="small-copy">
              One package or bundle per order. Each item is charged at the starting price of its range. If your project needs more than this covers, we agree the extra scope and cost with you before
              anything else is charged.
            </p>
          </div>
          <Link className="under-link checkout-more" to="/pricing">
            + Add extras from pricing
          </Link>
        </aside>
        <form onSubmit={onSubmit}>
          <h2 className="checkout-form-title">Your details</h2>
          <p className="small-copy checkout-form-note">We use these to send your receipt and to plan your project with you.</p>
          <div className="form-grid">
            <div>
              <Label htmlFor="name">Your name *</Label>
              <Input id="name" name="name" required autoComplete="name" maxLength={120} {...invalid('name')} />
              <FieldMessage id="name" error={errors.name} />
            </div>
            <div>
              <Label htmlFor="email">Email address *</Label>
              <Input id="email" name="email" type="email" required autoComplete="email" maxLength={254} {...invalid('email')} />
              <FieldMessage id="email" error={errors.email} />
            </div>
          </div>
          <Label htmlFor="company">Company</Label>
          <Input id="company" name="company" autoComplete="organization" maxLength={160} {...invalid('company')} />
          <FieldMessage id="company" error={errors.company} />
          <Label htmlFor="notes">Anything we should know?</Label>
          <Textarea id="notes" name="notes" rows={4} maxLength={2000} placeholder="Optional: your website, deadline or a link to your brief." {...invalid('notes')} />
          <FieldMessage id="notes" error={errors.notes} />
          {/* Honeypot: hidden from people and assistive tech; bots that fill it are rejected by the API. */}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, minHeight: 0, opacity: 0 }} />
          <div className="checkout-terms">
            {/* Explicit name: the links inside the label drop out of its computed accessible name. */}
            <Checkbox id="accept_terms" aria-label="I agree to the terms and have read the privacy notice" checked={accepted} onCheckedChange={(c) => setAccepted(c === true)} required {...invalid('accept_terms')} />
            <Label htmlFor="accept_terms">
              I agree to the <Link to="/terms">terms</Link> and have read the <Link to="/privacy">privacy notice</Link>.
            </Label>
          </div>
          <FieldMessage id="accept_terms" error={errors.accept_terms} />
          <div className="form-actions checkout-actions">
            <Button className="pill" type="submit" disabled={sending}>
              {sending ? 'Starting payment…' : `Pay ${gbp(total)} securely`} <span aria-hidden="true">↗</span>
            </Button>
            <Link className="under-link" to="/pricing">
              Back to pricing
            </Link>
          </div>
          <p className="checkout-secure">
            <Lock aria-hidden="true" size={16} strokeWidth={2} />
            You will pay on Stripe’s secure page: card, Apple Pay, Google Pay or Klarna, depending on what is available to you. We never see your card details.
          </p>
          <p id="form-status" role="status" aria-live="polite">
            {status}
          </p>
        </form>
      </section>
    </>
  )
}

export async function successLoader({ request }: LoaderFunctionArgs) {
  const sessionId = new URL(request.url).searchParams.get('session_id')
  if (!sessionId) throw redirect('/pricing')
  return get<OrderStatus>(`/checkout/${encodeURIComponent(sessionId)}`, request.signal)
}

const copy: Record<OrderStatus['status'], [string, string, string]> = {
  paid: ['Payment received.', 'Thank you.', 'We have emailed you a confirmation and will be in touch to plan the next steps.'],
  pending: ['Confirming', 'your payment…', 'This usually takes a few seconds. You will also get an email once it is confirmed.'],
  failed: ['The payment', 'did not go through.', 'Nothing was charged. You can try again, or get in touch and we will help.'],
  expired: ['This checkout', 'has expired.', 'Nothing was charged. Start again from the pricing page whenever you are ready.'],
  refunded: ['This order', 'was refunded.', 'If you have any questions about it, please get in touch.'],
}

export function CheckoutSuccess() {
  const order = useLoaderData<typeof successLoader>()
  const { revalidate } = useRevalidator()
  const [checks, setChecks] = useState(0)
  // Stripe redirects here before its webhook may have reached us; re-check for about 30 seconds.
  useEffect(() => {
    if (order.status !== 'pending' || checks >= 10) return
    const timer = setTimeout(() => {
      setChecks((c) => c + 1)
      revalidate()
    }, 3000)
    return () => clearTimeout(timer)
  }, [order.status, checks, revalidate])
  // The order exists now; keep the cart only if the payment failed, so it can be retried.
  useEffect(() => {
    if (order.status === 'paid' || order.status === 'pending') cart.clear()
  }, [order.status])
  const [line1, line2, body] = copy[order.status]
  return (
    <>
      <title>{order.status === 'paid' ? 'Payment received | LegiTech.io' : 'Order status | LegiTech.io'}</title>
      <meta name="robots" content="noindex" />
      <section className="page-hero section">
        <h1>
          {line1}
          <br />
          <span>{line2}</span>
        </h1>
        <p className="intro">{body}</p>
        <CheckoutSteps current={order.status === 'paid' ? 4 : 3} />
        <dl className="checkout-receipt">
          <div>
            <dt>Reference</dt>
            <dd>{order.reference}</dd>
          </div>
          <div>
            <dt>Items</dt>
            <dd>{order.item_name}</dd>
          </div>
          <div>
            <dt>Amount</dt>
            <dd>{gbp(order.amount)}</dd>
          </div>
        </dl>
        <div className="hero-actions">
          {order.tracking_url ? (
            <a className="pill" href={order.tracking_url}>
              View your order <span aria-hidden="true">↗</span>
            </a>
          ) : (
            <Link className="pill" to="/">
              Back to home <span aria-hidden="true">↗</span>
            </Link>
          )}
          {order.status !== 'paid' && (
            <Link className="outline-button" to="/contact">
              Contact us
            </Link>
          )}
        </div>
      </section>
    </>
  )
}

export function CheckoutCancelled() {
  const hasCart = useCart().length > 0
  return (
    <>
      <title>Payment cancelled | LegiTech.io</title>
      <meta name="robots" content="noindex" />
      <section className="page-hero section">
        <h1>
          Payment cancelled.
          <br />
          <span>Nothing was charged.</span>
        </h1>
        <p className="intro">Changed your mind or have a question first? Pick another package, or tell us what you need and we will send a quote.</p>
        <div className="hero-actions">
          {/* The cart is kept after a cancelled payment, so offer to go straight back to it. */}
          <Link className="pill" to={hasCart ? '/checkout' : '/pricing'}>
            {hasCart ? 'Return to your cart' : 'Back to pricing'} <span aria-hidden="true">↗</span>
          </Link>
          <Link className="outline-button" to="/contact">
            Ask a question
          </Link>
        </div>
      </section>
    </>
  )
}
