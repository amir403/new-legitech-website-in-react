import { Lock } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { data, Link, useLoaderData, type LoaderFunctionArgs } from 'react-router'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { accountFetch, gbp, get, startCheckout, ValidationError, type Account, type Pricing } from '@/lib/api'
import { usePageRestored } from '@/hooks/use-page-restored'
import { FieldMessage } from './checkout'

/** `/subscribe/{plan id}`: the buyer's details for one monthly plan, then Stripe's payment page. */
export async function loader({ params, request }: LoaderFunctionArgs) {
  const [pricing, account] = await Promise.all([
    get<Pricing>('/pricing', request.signal),
    // Only fills in the form for someone signed in; buying works without it.
    accountFetch<{ data: Account | null }>('GET', '').then((r) => r.data).catch(() => null),
  ])
  const plan = pricing.plans.find((p) => p.id === Number(params.id))
  if (!plan) throw data(null, { status: 404 })
  return { plan, account }
}

export default function Subscribe() {
  const { plan, account } = useLoaderData<typeof loader>()
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState('')
  const [sending, setSending] = useState(false)
  const [accepted, setAccepted] = useState(false)
  usePageRestored(() => (setSending(false), setStatus('')))
  const invalid = (k: string) => (errors[k] ? { 'aria-invalid': true, 'aria-describedby': `${k}-error` } : {})

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const d = new FormData(event.currentTarget)
    const v = (k: string) => String(d.get(k) ?? '').trim()
    setSending(true)
    setErrors({})
    setStatus('')
    try {
      const url = await startCheckout({ plan_id: plan.id, name: v('name'), email: v('email'), company: v('company'), accept_terms: accepted, website: v('website') }, '/subscribe')
      setStatus('Taking you to secure payment…')
      window.location.assign(url)
    } catch (err) {
      if (err instanceof ValidationError) setErrors(Object.fromEntries(Object.entries(err.errors).map(([k, m]) => [k, m[0]])))
      setStatus(err instanceof ValidationError ? (err.errors.plan_id?.[0] ?? 'Please check the highlighted fields.') : (err as Error).message)
      setSending(false)
    }
  }

  return (
    <>
      <title>{`${plan.name} | LegiTech.io`}</title>
      <meta name="robots" content="noindex" />
      <section className="page-hero section checkout-hero">
        <h1>
          {plan.name} <span>· monthly plan</span>
        </h1>
      </section>
      <section className="section contact-layout checkout-layout">
        <aside>
          <div className="checkout-summary">
            <h2>Your plan</h2>
            <p className="checkout-item">{plan.name}</p>
            {plan.description && <p className="small-copy">{plan.description}</p>}
            {plan.features.length > 0 && (
              <ul>
                {plan.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            )}
            <dl className="checkout-total">
              <dt>Every month</dt>
              <dd className="price-range">{gbp(plan.monthly_price)}</dd>
            </dl>
            <p className="small-copy">You pay {gbp(plan.monthly_price)} today, then the same amount every month until you cancel. No VAT is added. Cancel any time in your account; the plan then runs to the end of the month you paid for.</p>
          </div>
        </aside>
        <form onSubmit={onSubmit}>
          <h2 className="checkout-form-title">Your details</h2>
          <p className="small-copy checkout-form-note">You manage the plan by signing in with this email address, so use one you can open.</p>
          <div className="form-grid">
            <div>
              <Label htmlFor="name">Your name *</Label>
              <Input id="name" name="name" required autoComplete="name" maxLength={120} defaultValue={account?.name} {...invalid('name')} />
              <FieldMessage id="name" error={errors.name} />
            </div>
            <div>
              <Label htmlFor="email">Email address *</Label>
              <Input id="email" name="email" type="email" required autoComplete="email" maxLength={254} defaultValue={account?.email} {...invalid('email')} />
              <FieldMessage id="email" error={errors.email} />
            </div>
          </div>
          <Label htmlFor="company">Company</Label>
          <Input id="company" name="company" autoComplete="organization" maxLength={160} defaultValue={account?.company ?? ''} {...invalid('company')} />
          <FieldMessage id="company" error={errors.company} />
          {/* Honeypot: hidden from people and assistive tech; bots that fill it are rejected by the API. */}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, minHeight: 0, opacity: 0 }} />
          <div className="checkout-terms">
            <Checkbox id="accept_terms" aria-label="I agree to the terms, including the monthly payment, and have read the privacy notice" checked={accepted} onCheckedChange={(c) => setAccepted(c === true)} required {...invalid('accept_terms')} />
            <Label htmlFor="accept_terms">
              I agree to the <Link to="/terms">terms</Link>, including the monthly payment, and have read the <Link to="/privacy">privacy notice</Link>.
            </Label>
          </div>
          <FieldMessage id="accept_terms" error={errors.accept_terms} />
          <div className="form-actions checkout-actions">
            <Button className="pill" type="submit" disabled={sending}>
              {sending ? 'Starting payment…' : `Subscribe for ${gbp(plan.monthly_price)} a month`} <span aria-hidden="true">↗</span>
            </Button>
            <Link className="under-link" to="/pricing">
              Back to pricing
            </Link>
          </div>
          <p className="checkout-secure">
            <Lock aria-hidden="true" size={16} strokeWidth={2} />
            You will pay on Stripe’s secure page. We never see your card details.
          </p>
          <p id="form-status" role="status" aria-live="polite">
            {status}
          </p>
        </form>
      </section>
    </>
  )
}
