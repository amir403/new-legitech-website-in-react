import { useEffect, useState, type FormEvent } from 'react'
import { CreditCard, FileDown, LogOut, PackageCheck, Repeat, Rocket, UserRound } from 'lucide-react'
import { Link, useLoaderData, useRevalidator, useSearchParams } from 'react-router'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { usePageRestored } from '@/hooks/use-page-restored'
import { accountFetch, gbp, orderEmail, type Account, type AccountOrder, type AccountSubscription } from '@/lib/api'
import { PAYMENT, day } from '@/lib/order-text'

/** `/account`: the sign-in form when signed out, otherwise every order and monthly plan bought with that email address. */
export const loader = async () => (await accountFetch<{ data: Account | null }>('GET', '')).data

/** Runs one request at a time and keeps the message to show under the form. */
function useSend() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  usePageRestored(() => setMessage(''))
  async function send(task: () => Promise<string | void>) {
    setBusy(true)
    setMessage('')
    setFailed(false)
    try {
      setMessage((await task()) ?? '')
    } catch (err) {
      setFailed(true)
      setMessage(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  const status = (
    <p role="status" className={failed ? 'small-copy is-error' : 'small-copy'}>
      {message}
    </p>
  )
  return { busy, send, status }
}

export default function AccountPage() {
  const account = useLoaderData<typeof loader>()
  return (
    <>
      <title>My account | LegiTech.io</title>
      <meta name="robots" content="noindex" />
      {account ? <Dashboard account={account} /> : <SignIn />}
    </>
  )
}

function SignIn() {
  const { revalidate } = useRevalidator()
  const { busy, send, status } = useSend()
  const [email, setEmail] = useState(orderEmail)
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const bought = useSearchParams()[0].get('plan') === 'started'

  const askForCode = (e: FormEvent) => {
    e.preventDefault()
    void send(async () => {
      const { message } = await accountFetch<{ message: string }>('POST', '/code', { email })
      setSent(true)
      return message
    })
  }
  const signIn = (e: FormEvent) => {
    e.preventDefault()
    void send(async () => {
      await accountFetch('POST', '/login', { code: code.trim() })
      await revalidate()
    })
  }

  return (
    <section className="page-hero section order-hero">
      <p className="eyebrow">MY ACCOUNT</p>
      <h1>
        {bought ? 'Thank you.' : 'See all your'}{' '}
        <span>{bought ? 'Your plan is being set up.' : 'orders.'}</span>
      </h1>
      <p className="intro">
        {bought
          ? 'We will email you as soon as it has started, usually within a minute. To see your plan and invoices, sign in with the same email address. No password needed: we send you a 6-digit code.'
          : 'No password needed. Enter the email address you ordered with and we will send you a 6-digit code.'}
      </p>
      <div className="account-signin">
        {sent ? (
          <form key="code" className="order-lookup" onSubmit={signIn}>
            <Label htmlFor="account-code">6-digit code</Label>
            <div className="order-lookup-row">
              <Input id="account-code" autoFocus required inputMode="numeric" autoComplete="one-time-code" pattern="\s*[0-9]{6}\s*" title="The 6 digits from the email" value={code} onChange={(e) => setCode(e.target.value)} />
              <button className="pill" type="submit" disabled={busy}>
                {busy ? 'Checking…' : 'Sign in'}
              </button>
            </div>
            {status}
            <button type="button" className="text-button" disabled={busy} onClick={() => (setSent(false), setCode(''), void send(async () => {}))}>
              Use another email or get a new code
            </button>
          </form>
        ) : (
          <form key="email" className="order-lookup" onSubmit={askForCode}>
            <Label htmlFor="account-email">Email address</Label>
            <div className="order-lookup-row">
              <Input id="account-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <button className="pill" type="submit" disabled={busy}>
                {busy ? 'Sending…' : 'Email me a code'}
              </button>
            </div>
            {status}
          </form>
        )}
        <ul>
          <li>
            <Rocket size={20} strokeWidth={1.75} aria-hidden="true" /> Follow each project step by step
          </li>
          <li>
            <FileDown size={20} strokeWidth={1.75} aria-hidden="true" /> Send us files and download finished work
          </li>
          <li>
            <CreditCard size={20} strokeWidth={1.75} aria-hidden="true" /> Manage monthly plans, cards and invoices
          </li>
        </ul>
      </div>
    </section>
  )
}

function Dashboard({ account }: { account: Account }) {
  const { revalidate } = useRevalidator()
  const { busy, send, status } = useSend()
  const [params, setParams] = useSearchParams()
  const change = params.get('plan') // back from Stripe: "started" or "changed"
  usePageRestored(() => void revalidate()) // the plan may have changed on Stripe's page
  // Stripe tells our server a moment after it sends the customer back here, so load the page's data once more.
  useEffect(() => {
    if (!change) return
    const timer = setTimeout(() => void revalidate(), 4000)
    return () => clearTimeout(timer)
  }, [change, revalidate])

  return (
    <>
      <section className="page-hero section order-hero">
        <p className="eyebrow">MY ACCOUNT</p>
        <h1>
          Hello, <span>{account.name.split(' ')[0]}.</span>
        </h1>
        <div className="account-who">
          <p className="small-copy">Signed in as {account.email}</p>
          <button
            type="button"
            className="outline-button"
            disabled={busy}
            onClick={() =>
              void send(async () => {
                await accountFetch('POST', '/logout')
                await revalidate()
              })
            }
          >
            <LogOut size={15} aria-hidden="true" /> Sign out
          </button>
        </div>
        {status}
        {change && (
          <p className="small-copy" role="status">
            {change === 'started' ? 'Thank you. Your new plan shows here' : 'Changes you made to your plan show here'} within a minute.{' '}
            <button type="button" className="text-button" onClick={() => setParams({}, { replace: true, preventScrollReset: true })}>
              Hide
            </button>
          </p>
        )}
      </section>
      <div className="section order-layout">
        <div>
          {account.subscriptions.length > 0 && (
            <section aria-labelledby="plans-title" className="account-plans">
              <h2 className="panel-title" id="plans-title">
                <Repeat size={19} aria-hidden="true" /> Your monthly plans
              </h2>
              <div className="order-items">
                {account.subscriptions.map((s) => (
                  <PlanCard key={s.reference} plan={s} />
                ))}
              </div>
            </section>
          )}
          <section aria-labelledby="orders-title">
            <h2 className="panel-title" id="orders-title">
              <PackageCheck size={19} aria-hidden="true" /> Your orders
            </h2>
            <div className="order-items">
              {account.orders.map((o) => (
                <OrderCard key={o.reference} order={o} />
              ))}
              {account.orders.length === 0 && (
                <p className="order-empty">
                  No orders yet. See our <Link to="/pricing">packages</Link> or the <Link to="/shop">shop</Link>.
                </p>
              )}
            </div>
          </section>
        </div>
        <aside aria-labelledby="details-title">
          <h2 className="panel-title" id="details-title">
            <UserRound size={19} aria-hidden="true" /> Your details
          </h2>
          <Profile account={account} />
        </aside>
      </div>
    </>
  )
}

/** Card, invoices and cancelling happen on Stripe's own page; it sends the customer back here. */
function PlanCard({ plan: s }: { plan: AccountSubscription }) {
  const { busy, send, status } = useSend()
  const open = (cancel: boolean) =>
    void send(async () => {
      const { url } = await accountFetch<{ url: string }>('POST', `/subscriptions/${encodeURIComponent(s.reference)}/portal`, { cancel })
      window.location.assign(url)
      return 'Opening Stripe…'
    })
  const failed = s.status === 'past_due' || s.status === 'unpaid'

  return (
    <article>
      <header>
        <h3>{s.plan_name}</h3>
        <strong>{gbp(s.amount)} a month</strong>
      </header>
      <p className="small-copy">
        {s.reference} · since {day(s.started_at)}
      </p>
      <ul className="order-terms">
        <li className={failed ? 'is-bad' : s.cancel_at || s.ended_at ? undefined : 'is-good'}>{s.cancel_at && !s.ended_at ? 'Cancelled' : s.status_label}</li>
        {s.ended_at ? <li>Ended: {day(s.ended_at)}</li> : s.cancel_at ? <li>Active until: {day(s.cancel_at)}</li> : s.current_period_end && !failed && <li>Next payment: {day(s.current_period_end)}</li>}
      </ul>
      {failed && <p>We could not take your last payment. Please check or change your card.</p>}
      {s.cancel_at && !s.ended_at && <p>No more payments are taken. To keep the plan after all, open “Card and invoices” before that date, choose the plan and then “Reactivate plan”.</p>}
      <div className="hero-actions">
        <button type="button" className="outline-button" disabled={busy} onClick={() => open(false)}>
          Card and invoices <span className="sr-only">for {s.plan_name}</span>
        </button>
        {s.can_cancel && (
          <button type="button" className="text-button" disabled={busy} onClick={() => open(true)}>
            Cancel plan <span className="sr-only">{s.plan_name}</span>
          </button>
        )}
      </div>
      {status}
    </article>
  )
}

function OrderCard({ order: o }: { order: AccountOrder }) {
  const { revalidate } = useRevalidator()
  const { busy, send, status } = useSend()
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')

  const cancel = (e: FormEvent) => {
    e.preventDefault()
    void send(async () => {
      await accountFetch('POST', `/orders/${encodeURIComponent(o.reference)}/cancel`, { reason })
      setAsking(false)
      await revalidate()
    })
  }

  return (
    <article>
      <header>
        <h3>{o.item_name}</h3>
        <strong>{gbp(o.amount)}</strong>
      </header>
      <p className="small-copy">
        {o.reference} · {day(o.created_at)}
      </p>
      <ul className="order-terms">
        <li className={o.status === 'paid' ? 'is-good' : o.status === 'failed' ? 'is-bad' : undefined}>{PAYMENT[o.status]}</li>
        {o.status !== 'refunded' && o.due_date && <li>Expected: {day(o.due_date)}</li>}
      </ul>
      {(o.status === 'paid' || o.status === 'pending') && (
        <div className="order-step">
          <p>
            <strong>{o.stage}</strong> Step {o.step} of {o.steps}
          </p>
          <div className="order-bar" aria-hidden="true">
            <span style={{ width: `${(o.step / o.steps) * 100}%` }} />
          </div>
        </div>
      )}
      {o.cancel_requested_at && (
        <p>
          {o.cancel_closed_at
            ? `Your cancellation request of ${day(o.cancel_requested_at)} has been dealt with.`
            : `You asked to cancel on ${day(o.cancel_requested_at)}. We will reply by email.`}
        </p>
      )}
      {!asking && (
        <div className="hero-actions">
          <a className={o.can_pay ? 'pill' : 'outline-button'} href={o.tracking_url}>
            {o.can_pay ? `View and pay ${gbp(o.amount)}` : 'View order'} <span className="sr-only">{o.reference}</span>
          </a>
          {o.can_cancel && (
            <button type="button" className="text-button" onClick={() => setAsking(true)}>
              Request cancellation <span className="sr-only">of order {o.reference}</span>
            </button>
          )}
        </div>
      )}
      {asking && (
        <form className="account-form" onSubmit={cancel}>
          <p>
            We will check how much work is done and email you about your refund. See the <Link to="/terms">terms</Link>.
          </p>
          <Label htmlFor={`reason-${o.reference}`}>Reason (optional)</Label>
          <Textarea id={`reason-${o.reference}`} autoFocus rows={3} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="hero-actions">
            <button className="pill" type="submit" disabled={busy}>
              {busy ? 'Sending…' : 'Send cancellation request'}
            </button>
            <button type="button" className="outline-button" disabled={busy} onClick={() => setAsking(false)}>
              Keep my order
            </button>
          </div>
        </form>
      )}
      {status}
    </article>
  )
}

function Profile({ account }: { account: Account }) {
  const { busy, send, status } = useSend()
  const { revalidate } = useRevalidator()
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = Object.fromEntries(new FormData(e.currentTarget))
    void send(async () => {
      await accountFetch('PATCH', '/profile', form)
      await revalidate()
      return 'Saved.'
    })
  }
  return (
    <form className="account-form" onSubmit={save}>
      <Label htmlFor="account-name">Name</Label>
      <Input id="account-name" name="name" required maxLength={120} autoComplete="name" defaultValue={account.name} />
      <Label htmlFor="account-company">Company (optional)</Label>
      <Input id="account-company" name="company" maxLength={160} autoComplete="organization" defaultValue={account.company ?? ''} />
      <button className="outline-button" type="submit" disabled={busy}>
        {busy ? 'Saving…' : 'Save'}
      </button>
      {status}
    </form>
  )
}
