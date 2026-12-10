import { createElement, useState, type FormEvent } from 'react'
import { ClipboardCheck, Code, Eye, LifeBuoy, MessagesSquare, PenTool, Rocket, type LucideIcon } from 'lucide-react'
import { Link, useLoaderData, type LoaderFunctionArgs } from 'react-router'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { get, gbp, resendOrderLinks, whatsappLink, type CustomerOrder } from '@/lib/api'
import { useSiteSettings } from '@/lib/site-settings'

/** `/order/:reference?key=…` from the customer's emails. A wrong or missing key shows the "send me my link" form. */
export async function loader({ params, request }: LoaderFunctionArgs) {
  const key = new URL(request.url).searchParams.get('key')
  if (!params.reference || !key) return null
  try {
    return await get<CustomerOrder>(`/orders/${encodeURIComponent(params.reference)}?${new URLSearchParams({ key })}`, request.signal)
  } catch (e) {
    // get() throws react-router's data(null, { status }) for HTTP errors.
    if ((e as { init?: ResponseInit | null }).init?.status === 404) return null
    throw e
  }
}

/** What each stage (App\Models\Order::STAGES) means for the customer. */
const STAGE_INFO: Record<string, [string, LucideIcon]> = {
  received: ['Payment confirmed and your project is booked in.', ClipboardCheck],
  kickoff: ['A call to agree goals, content and timings.', MessagesSquare],
  design: ['Layouts and visuals for you to see first.', PenTool],
  build: ['We develop and test everything.', Code],
  review: ['You check it and tell us what to change.', Eye],
  delivered: ['Live, handed over and explained.', Rocket],
  support: ['Fixes and small changes after launch.', LifeBuoy],
}

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

const PAYMENT: Record<CustomerOrder['status'], string> = {
  paid: 'Paid',
  pending: 'Awaiting payment',
  failed: 'Payment failed',
  expired: 'Payment not completed',
  refunded: 'Refunded',
}

export default function OrderPage() {
  const order = useLoaderData<typeof loader>()
  return (
    <>
      <title>{order ? `Order ${order.reference} | LegiTech.io` : 'Your order | LegiTech.io'}</title>
      <meta name="robots" content="noindex" />
      {order ? <OrderDetails order={order} /> : <LostLink />}
    </>
  )
}

function OrderDetails({ order }: { order: CustomerOrder }) {
  const settings = useSiteSettings()
  const stages = Object.entries(order.stages)
  const current = Math.max(0, stages.findIndex(([key]) => key === order.stage))
  const working = order.status === 'paid' || order.status === 'pending'
  const delivered = ['delivered', 'support'].includes(order.stage)

  return (
    <>
      <section className="page-hero section order-hero">
        <p className="eyebrow">
          HELLO {order.customer_name.split(' ')[0].toUpperCase()} · ORDER {order.reference}
        </p>
        <h1>
          {working ? 'Your project:' : 'Your order:'}
          <br />
          <span>{working ? order.stages[order.stage] : PAYMENT[order.status]}.</span>
        </h1>
        <dl className="checkout-receipt order-facts">
          <div>
            <dt>Payment</dt>
            <dd>
              {PAYMENT[order.status]}
              {order.paid_at && order.status === 'paid' && ` · ${day(order.paid_at)}`}
            </dd>
          </div>
          <div>
            <dt>{delivered ? 'Delivered' : 'Expected delivery'}</dt>
            <dd>{order.due_date ? day(order.due_date) : 'Agreed at the kickoff call'}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd>{gbp(order.amount)}</dd>
          </div>
        </dl>
      </section>

      {working && (
        <section className="section order-progress" aria-labelledby="progress-title">
          <h2 id="progress-title" className="sr-only">
            Progress
          </h2>
          <ol className="order-stages">
            {stages.map(([key, label], i) => (
              <li key={key} className={i < current ? 'is-done' : i === current ? 'is-current' : undefined} aria-current={i === current ? 'step' : undefined}>
                <div className="order-stage-top" aria-hidden="true">
                  <span className="order-stage-mark">{i < current ? '✓' : i + 1}</span>
                  {STAGE_INFO[key] && createElement(STAGE_INFO[key][1], { size: 20, strokeWidth: 1.75 })}
                </div>
                <strong>
                  {label}
                  {i < current && <span className="sr-only"> (done)</span>}
                  {i === current && <span className="sr-only"> (current)</span>}
                </strong>
                {STAGE_INFO[key] && <p>{STAGE_INFO[key][0]}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="section order-layout">
        <section aria-labelledby="items-title">
          <p className="eyebrow" id="items-title">
            WHAT YOU BOUGHT
          </p>
          <div className="order-items">
            {order.items.map((item) => (
              <article key={item.name}>
                <header>
                  <h3>{item.name}</h3>
                  <strong>{gbp(item.amount)}</strong>
                </header>
                {item.details?.description && <p>{item.details.description}</p>}
                <ul className="order-terms">
                  {item.details?.delivery_time && <li>Delivery: {item.details.delivery_time}</li>}
                  {item.details?.revisions && <li>Revisions: {item.details.revisions}</li>}
                  {item.details?.support_period && <li>Support after launch: {item.details.support_period}</li>}
                </ul>
                {item.details?.includes && item.details.includes.length > 0 && (
                  <p className="small-copy">Includes: {item.details.includes.join(', ')}</p>
                )}
                {item.details?.features && item.details.features.length > 0 && (
                  <dl className="order-features">
                    {item.details.features.map((f) => (
                      <div key={f.label}>
                        <dt>{f.label}</dt>
                        <dd>{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </article>
            ))}
          </div>
        </section>

        <aside aria-labelledby="updates-title">
          <p className="eyebrow" id="updates-title">
            UPDATES
          </p>
          <ol className="order-updates">
            {order.updates.map((u, i) => (
              <li key={i}>
                <time dateTime={u.created_at}>{day(u.created_at)}</time>
                {u.stage && <strong>Moved to {order.stages[u.stage] ?? u.stage}</strong>}
                {u.body && <p>{u.body}</p>}
              </li>
            ))}
            {order.paid_at && (
              <li>
                <time dateTime={order.paid_at}>{day(order.paid_at)}</time>
                <strong>Payment received</strong>
              </li>
            )}
            <li>
              <time dateTime={order.created_at}>{day(order.created_at)}</time>
              <strong>Order placed</strong>
            </li>
          </ol>
          <div className="order-help">
            <p>Questions about your project? Quote {order.reference}.</p>
            <div className="hero-actions">
              {settings.contact_email && (
                <a className="outline-button" href={`mailto:${settings.contact_email}?subject=${encodeURIComponent('Order ' + order.reference)}`}>
                  Email us
                </a>
              )}
              {settings.whatsapp && (
                <a className="outline-button" href={whatsappLink(settings.whatsapp)} target="_blank" rel="noreferrer">
                  WhatsApp <span className="sr-only">(opens in a new tab)</span>
                </a>
              )}
              {!settings.contact_email && !settings.whatsapp && (
                <Link className="outline-button" to="/contact">
                  Contact us
                </Link>
              )}
            </div>
          </div>
        </aside>
      </div>
    </>
  )
}

function LostLink() {
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [message, setMessage] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setState('sending')
    try {
      setMessage(await resendOrderLinks(email))
      setState('sent')
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setState('error')
    }
  }

  return (
    <section className="page-hero section">
      <p className="eyebrow">YOUR ORDER</p>
      <h1>
        Find your
        <br />
        <span>order.</span>
      </h1>
      <p className="intro">This link is incomplete or has expired. Enter the email you ordered with and we will send you the links to your orders.</p>
      <form className="order-lookup" onSubmit={(e) => void submit(e)}>
        <Label htmlFor="order-email">Email address</Label>
        <div className="order-lookup-row">
          <Input id="order-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="pill" type="submit" disabled={state === 'sending'}>
            {state === 'sending' ? 'Sending…' : 'Email my links'}
          </button>
        </div>
        <p role="status" className={state === 'error' ? 'small-copy is-error' : 'small-copy'}>
          {state === 'sent' || state === 'error' ? message : ''}
        </p>
      </form>
    </section>
  )
}
