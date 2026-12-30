import { useState, type FormEvent } from 'react'
import { Link, useLoaderData, useRevalidator } from 'react-router'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { accountFetch, gbp, type Account, type AccountOrder } from '@/lib/api'
import { PAYMENT, day } from '@/lib/order-text'

/** `/account`: the sign-in form when signed out, otherwise every order placed with that email address. */
export const loader = async () => (await accountFetch<{ data: Account | null }>('GET', '')).data

/** Runs one request at a time and keeps the message to show under the form. */
function useSend() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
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
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)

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
    <section className="page-hero section">
      <p className="eyebrow">MY ACCOUNT</p>
      <h1>
        See all your
        <br />
        <span>orders.</span>
      </h1>
      <p className="intro">No password needed. Enter the email address you ordered with and we will send you a 6-digit code.</p>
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
    </section>
  )
}

function Dashboard({ account }: { account: Account }) {
  const { revalidate } = useRevalidator()
  const { busy, send, status } = useSend()

  return (
    <>
      <section className="page-hero section order-hero">
        <p className="eyebrow">MY ACCOUNT</p>
        <h1>
          Hello, <span>{account.name.split(' ')[0]}.</span>
        </h1>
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
          Sign out
        </button>
        {status}
      </section>
      <div className="section order-layout">
        <section aria-labelledby="orders-title">
          <h2 className="eyebrow" id="orders-title">
            YOUR ORDERS
          </h2>
          <div className="order-items">
            {account.orders.map((o) => (
              <OrderCard key={o.reference} order={o} />
            ))}
            {account.orders.length === 0 && (
              <p>
                No orders yet. See our <Link to="/pricing">packages</Link> or the <Link to="/shop">shop</Link>.
              </p>
            )}
          </div>
        </section>
        <aside aria-labelledby="details-title">
          <h2 className="eyebrow" id="details-title">
            YOUR DETAILS
          </h2>
          <Profile account={account} />
        </aside>
      </div>
    </>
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
        <li>{PAYMENT[o.status]}</li>
        {o.status !== 'refunded' && <li>Stage: {o.stage}</li>}
        {o.status !== 'refunded' && o.due_date && <li>Expected: {day(o.due_date)}</li>}
      </ul>
      {o.cancel_requested_at && (
        <p>
          {o.cancel_closed_at
            ? `Your cancellation request of ${day(o.cancel_requested_at)} has been dealt with.`
            : `You asked to cancel on ${day(o.cancel_requested_at)}. We will reply by email.`}
        </p>
      )}
      {!asking && (
        <div className="hero-actions">
          <a className="outline-button" href={o.tracking_url}>
            View order <span className="sr-only">{o.reference}</span>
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
