import { Lock } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { data, Link, redirect, useLoaderData, useLocation, useRevalidator, type LoaderFunctionArgs } from 'react-router'
import { QuantityInput } from '@/components/quantity-input'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { applyDiscount, gbp, get, startCheckout, ValidationError, type BriefField, type ItemType, type OrderStatus, type Pricing, type Product } from '@/lib/api'
import { usePageRestored } from '@/hooks/use-page-restored'
import { cart, useCart, type CartItem } from '@/lib/cart'

type Item = {
  type: ItemType
  id: number
  name: string
  description: string | null
  amount: number
  range: string
  includes: string[]
  /** Shop products only. */
  product?: { slug: string; option_id: number; quantity: number; unit: number; brief: BriefField[] }
}

/** A cart line with today's name and price; undefined when the item (or the product's option) is no longer on sale. */
function lineFor(pricing: Pricing, products: Product[], ref: CartItem): Item | undefined {
  if (ref.type !== 'product') return findItem(pricing, ref.type, ref.id)
  const p = products.find((x) => x.id === ref.id)
  const o = p?.options.find((x) => x.id === ref.option_id)
  if (!p || !o) return undefined
  const quantity = Math.min(10, Math.max(1, ref.quantity ?? 1))
  return {
    type: 'product', id: p.id, name: p.name, description: p.summary, amount: o.price * quantity, range: gbp(o.price),
    includes: [o.name, `${o.delivery_time} delivery`],
    product: { slug: p.slug, option_id: o.id, quantity, unit: o.price, brief: p.brief_fields },
  }
}

/** What was typed at checkout, kept for this tab so coming back from Stripe (or the terms page) doesn't lose it. */
const DRAFT = 'legitech-checkout'

function readDraft(): Record<string, string> {
  try {
    return JSON.parse(sessionStorage.getItem(DRAFT) ?? '{}')
  } catch {
    return {}
  }
}

function saveDraft(form: HTMLFormElement) {
  try {
    // Merged, so the brief of an item taken out of the cart is still there if it is added again.
    sessionStorage.setItem(DRAFT, JSON.stringify({ ...readDraft(), ...Object.fromEntries(new FormData(form)) }))
  } catch {
    // Storage blocked: nothing is kept.
  }
}

const COLOURS_HINT = 'e.g. navy and gold, or #0A2540'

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
  const [pricing, products] = await Promise.all([
    get<Pricing>('/pricing', request.signal),
    // The cart still works for packages if the shop can't be loaded.
    get<Product[]>('/shop', request.signal).catch(() => null),
  ])
  return { pricing, products: products ?? [], shopLoaded: products !== null }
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

export const FieldMessage = ({ id, error }: { id: string; error?: string }) =>
  error ? (
    <p id={`${id}-error`} className="field-error">
      {error}
    </p>
  ) : null

export default function Checkout() {
  const { pricing, products, shopLoaded } = useLoaderData<typeof loader>()
  const refs = useCart()
  // Items that were switched off since they were added drop out; the API rejects them anyway.
  const items = refs.map((r) => lineFor(pricing, products, r)).filter((i) => i !== undefined)
  // Take them out of the saved cart too, or the header keeps counting them.
  useEffect(() => {
    for (const r of refs) if (!lineFor(pricing, products, r) && (r.type !== 'product' || shopLoaded)) cart.remove(r)
  }, [refs, pricing, products, shopLoaded])
  const total = items.reduce((sum, i) => sum + i.amount, 0)
  const shop = items.some((i) => i.product)
  // Set by the pricing and shop pages when adding something took other items out of the cart.
  const replacedRefs = (useLocation().state as { replaced?: CartItem[] } | null)?.replaced ?? []
  const replaced = replacedRefs.map((r) => lineFor(pricing, products, r)?.name).filter(Boolean)
  const mixed = replacedRefs.some((r) => (r.type === 'product') !== shop)
  const [draft] = useState(readDraft)
  const [delivery, setDelivery] = useState((draft.delivery_method ?? '') as 'email' | 'link' | '')
  // The removed line's button disappears, so keep keyboard focus in the cart instead of dropping it to the page.
  const cartHeading = useRef<HTMLHeadingElement>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState('')
  const [sending, setSending] = useState(false)
  const [accepted, setAccepted] = useState(false)
  usePageRestored(() => (setSending(false), setStatus('')))
  const invalid = (k: string) => (errors[k] ? { 'aria-invalid': true, 'aria-describedby': `${k}-error` } : {})
  const [codeInput, setCodeInput] = useState('')
  const [applied, setApplied] = useState<{ code: string; discount: number } | null>(null)
  const [codeMessage, setCodeMessage] = useState('')
  const payable = Math.round((total - (applied?.discount ?? 0)) * 100) / 100

  /** The cart for the API; answers only when paying (the brief isn't needed to price a discount). */
  const cartLines = (answer?: (id: number, j: number) => string) =>
    items.map(({ type, id, product }) =>
      product
        ? { type, id, option_id: product.option_id, quantity: product.quantity, ...(answer && { answers: product.brief.map((f, j) => (f.kind === 'upload_note' ? '' : answer(id, j))) }) }
        : { type, id },
    )

  async function checkCode(code: string) {
    setCodeMessage('')
    try {
      const result = await applyDiscount(code, cartLines())
      setApplied(result)
      setCodeMessage(`${result.code} applied: ${gbp(result.discount)} off.`)
    } catch (err) {
      setApplied(null)
      setCodeMessage(err instanceof ValidationError ? (err.errors.discount_code ?? err.errors.items ?? ['This code is not valid.'])[0] : (err as Error).message)
    }
  }

  // The discount depends on the cart, so re-check it when the cart changes (after a pause: the API allows 10 checks a minute).
  const cartKey = JSON.stringify(refs)
  const appliedCode = applied?.code
  useEffect(() => {
    if (!appliedCode) return
    const timer = setTimeout(() => void checkCode(appliedCode), 500)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the cart should trigger this
  }, [cartKey])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // Otherwise they would pay the full price without noticing.
    if (codeInput.trim() && !applied) {
      setCodeMessage('Press Apply to use this code, or clear it to pay without a discount.')
      setStatus('Your discount code is not applied yet.')
      document.getElementById('discount_code')?.focus()
      return
    }
    const d = new FormData(event.currentTarget)
    const v = (k: string) => String(d.get(k) ?? '').trim()
    setSending(true)
    setErrors({})
    setStatus('')
    try {
      const lines = cartLines((id, j) => v(`answer-${id}-${j}`))
      const url = await startCheckout({ items: lines, ...(shop && delivery && { delivery_method: delivery }), ...(applied && { discount_code: applied.code }), name: v('name'), email: v('email'), company: v('company'), notes: v('notes'), accept_terms: accepted, website: v('website') })
      setStatus('Taking you to secure payment…')
      window.location.assign(url)
    } catch (err) {
      if (err instanceof ValidationError) {
        setErrors(Object.fromEntries(Object.entries(err.errors).map(([k, m]) => [k, m[0]])))
        setStatus(err.errors.items ? err.errors.items[0] : 'Please check the highlighted fields.')
        if (err.errors.discount_code) {
          setApplied(null)
          setCodeMessage(err.errors.discount_code[0])
        }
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
          <p className="intro">Pick a package on the pricing page, or a design from the shop, and it will wait for you here.</p>
          <div className="hero-actions">
            <Link className="pill" to="/pricing">
              See all pricing <span aria-hidden="true">↗</span>
            </Link>
            <Link className="outline-button" to="/shop">
              Visit the shop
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
                Removed {replaced.join(', ')}: {mixed ? 'shop items and packages need separate orders.' : 'an order covers one project. For another project, please place a separate order.'}
              </p>
            )}
            <ul className="cart-list">
              {items.map((item) => (
                <li key={`${item.type}-${item.id}`}>
                  <div className="cart-line">
                    <p className="checkout-item">{item.product ? <Link to={`/shop/${item.product.slug}`}>{item.name}</Link> : item.name}</p>
                    <span className="cart-price">{gbp(item.amount)}</span>
                  </div>
                  {item.includes.length > 0 && <p className="small-copy">{item.includes.join(' · ')}</p>}
                  {item.product && (
                    <label className="cart-quantity">
                      Quantity
                      <QuantityInput
                        label={`Quantity of ${item.name}`}
                        min={1}
                        max={10}
                        value={item.product.quantity}
                        onChange={(quantity) => cart.update({ type: 'product', id: item.id, option_id: item.product!.option_id, quantity })}
                      />
                      {item.product.quantity > 1 && <span className="small-copy">× {gbp(item.product.unit)}</span>}
                    </label>
                  )}
                  <button type="button" className="cart-remove" onClick={() => (cart.remove(item), cartHeading.current?.focus())} aria-label={`Remove ${item.name} from cart`}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            {applied && (
              <dl className="checkout-discount">
                <div>
                  <dt>Subtotal</dt>
                  <dd>{gbp(total)}</dd>
                </div>
                <div>
                  <dt>Discount ({applied.code})</dt>
                  <dd>−{gbp(applied.discount)}</dd>
                </div>
              </dl>
            )}
            <dl className="checkout-total">
              <dt>You pay today</dt>
              <dd className="price-range">{gbp(payable)}</dd>
            </dl>
            <form
              className="discount-form"
              onSubmit={(e) => {
                e.preventDefault()
                if (codeInput.trim()) void checkCode(codeInput.trim())
              }}
            >
              <Label htmlFor="discount_code">Discount code</Label>
              <div>
                <Input id="discount_code" value={codeInput} readOnly={!!applied} onChange={(e) => setCodeInput(e.target.value)} maxLength={40} autoComplete="off" aria-describedby="discount-status" />
                {applied ? (
                  <Button type="button" variant="outline" onClick={() => (setApplied(null), setCodeInput(''), setCodeMessage('Code removed.'))}>
                    Remove
                  </Button>
                ) : (
                  <Button type="submit" variant="outline">
                    Apply
                  </Button>
                )}
              </div>
              <p id="discount-status" className="small-copy" role="status">
                {codeMessage}
              </p>
            </form>
            {shop ? (
              <p className="small-copy">Each design is made from the brief you fill in here. After payment you can also send us a sketch or your old logo on your order page.</p>
            ) : (
              <p className="small-copy">
                One package or bundle per order. Each item is charged at the starting price of its range. If your project needs more than this covers, we agree the extra scope and cost with you before
                anything else is charged.
              </p>
            )}
          </div>
          <Link className="under-link checkout-more" to={shop ? '/shop' : '/pricing'}>
            {shop ? '+ Add more from the shop' : '+ Add extras from pricing'}
          </Link>
        </aside>
        <form onSubmit={onSubmit} onChange={(e) => saveDraft(e.currentTarget)}>
          <h2 className="checkout-form-title">Your details</h2>
          <p className="small-copy checkout-form-note">We use these to send your receipt and to plan your project with you.</p>
          <div className="form-grid">
            <div>
              <Label htmlFor="name">Your name *</Label>
              <Input id="name" name="name" defaultValue={draft.name} required autoComplete="name" maxLength={120} {...invalid('name')} />
              <FieldMessage id="name" error={errors.name} />
            </div>
            <div>
              <Label htmlFor="email">Email address *</Label>
              <Input id="email" name="email" type="email" defaultValue={draft.email} required autoComplete="email" maxLength={254} {...invalid('email')} />
              <FieldMessage id="email" error={errors.email} />
            </div>
          </div>
          <Label htmlFor="company">Company</Label>
          <Input id="company" name="company" defaultValue={draft.company} autoComplete="organization" maxLength={160} {...invalid('company')} />
          <FieldMessage id="company" error={errors.company} />
          {items.map((item, i) =>
            item.product && item.product.brief.length > 0 ? (
              <fieldset key={item.id} className="checkout-brief">
                <legend>Your brief: {item.name}</legend>
                {item.product.brief.map((f, j) => {
                  const id = `answer-${item.id}-${j}`
                  const key = `items.${i}.answers.${j}`
                  if (f.kind === 'upload_note') return <p key={id} className="small-copy">{f.label}</p>
                  const props = { id, name: id, defaultValue: draft[id], required: f.required, maxLength: 2000, ...(errors[key] ? { 'aria-invalid': true, 'aria-describedby': `${key}-error` } : {}) }
                  return (
                    <div key={id}>
                      <Label htmlFor={id}>
                        {f.label}
                        {f.required && ' *'}
                      </Label>
                      {f.kind === 'textarea' ? <Textarea {...props} rows={2} /> : <Input {...props} placeholder={f.kind === 'colours' ? COLOURS_HINT : undefined} />}
                      <FieldMessage id={key} error={errors[key]} />
                    </div>
                  )
                })}
              </fieldset>
            ) : null,
          )}
          {shop && (
            <fieldset className="checkout-brief checkout-delivery">
              <legend>How should we send your finished files? *</legend>
              {(
                [
                  ['email', 'Email me the files', 'Attached to an email, plus a link to your order page.'],
                  ['link', 'Give me a download link', 'An email with a link to your order page, where you can view and download them.'],
                ] as const
              ).map(([value, title, hint]) => (
                <label key={value} className="option-card">
                  <input type="radio" name="delivery_method" value={value} required checked={delivery === value} onChange={() => setDelivery(value)} {...invalid('delivery_method')} />
                  <span className="option-name">{title}</span>
                  <span className="option-meta">{hint}</span>
                </label>
              ))}
              <FieldMessage id="delivery_method" error={errors.delivery_method} />
            </fieldset>
          )}
          <Label htmlFor="notes">Anything we should know?</Label>
          <Textarea id="notes" name="notes" defaultValue={draft.notes} rows={2} maxLength={2000} placeholder="Optional: your website, deadline or a link to your brief." {...invalid('notes')} />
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
              {sending ? 'Starting payment…' : `Pay ${gbp(payable)} securely`} <span aria-hidden="true">↗</span>
            </Button>
            <Link className="under-link" to={shop ? '/shop' : '/pricing'}>
              {shop ? 'Back to the shop' : 'Back to pricing'}
            </Link>
          </div>
          <p className="checkout-secure">
            <Lock aria-hidden="true" size={16} strokeWidth={2} />
            You will pay on Stripe’s secure page: card, Apple Pay, Google Pay or another option available to you. We never see your card details.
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
    if (order.from_cart && (order.status === 'paid' || order.status === 'pending')) {
      cart.clear()
      try {
        sessionStorage.removeItem(DRAFT)
      } catch {
        // Storage blocked: there is nothing to remove.
      }
    }
  }, [order.status, order.from_cart])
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
          {order.status === 'paid' ? (
            <Link className="outline-button" to="/account">
              See all your orders
            </Link>
          ) : (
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
