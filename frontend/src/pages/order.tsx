import { createElement, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, CalendarDays, Check, ClipboardCheck, Code, CreditCard, Eye, FileDown, History, LifeBuoy, MessagesSquare, PackageCheck, Paperclip, PenTool, Receipt, Rocket, Upload, type LucideIcon } from 'lucide-react'
import { Link, useLoaderData, useRevalidator, useSearchParams, type LoaderFunctionArgs } from 'react-router'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { deleteOrderFile, fileSize, get, gbp, orderFileUrl, payOrder, resendOrderLinks, uploadOrderFile, whatsappLink, type CustomerOrder, type OrderFile } from '@/lib/api'
import { usePageRestored } from '@/hooks/use-page-restored'
import { PAYMENT, day } from '@/lib/order-text'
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

/** Payment of an order the team added, on Stripe's own page. */
function PayOrder({ order }: { order: CustomerOrder }) {
  const key = useSearchParams()[0].get('key') ?? ''
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  usePageRestored(() => setBusy(false))

  async function pay() {
    setBusy(true)
    setError('')
    try {
      window.location.assign(await payOrder(order.reference, key))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'We could not start the payment. Please try again.')
      setBusy(false)
    }
  }

  return (
    <div className="order-pay">
      <button type="button" className="pill" disabled={busy} onClick={() => void pay()}>
        {busy ? 'Opening secure payment…' : `Pay ${gbp(order.amount)} securely`} <span aria-hidden="true">↗</span>
      </button>
      <p className="small-copy">
        You pay on Stripe’s secure page. By paying you agree to our <Link to="/terms">terms</Link>.
      </p>
      <p role="status" className="small-copy is-error">
        {error}
      </p>
    </div>
  )
}

function OrderDetails({ order }: { order: CustomerOrder }) {
  const settings = useSiteSettings()
  const stages = Object.entries(order.stages)
  const current = Math.max(0, stages.findIndex(([key]) => key === order.stage))
  const working = order.status === 'paid' || order.status === 'pending'
  const delivered = ['delivered', 'support'].includes(order.stage)
  // The due date is only a plan; once delivered, show when it really happened.
  const date = (delivered && (order.delivered_at ?? order.updates.find((u) => u.stage === 'delivered')?.created_at)) || order.due_date
  const facts: [string, ReactNode, LucideIcon][] = [
    ['Payment', `${PAYMENT[order.status]}${order.paid_at && order.status === 'paid' ? ` · ${day(order.paid_at)}` : ''}`, CreditCard],
    ...(working || delivered ? [[delivered ? 'Delivered' : 'Expected delivery', date ? day(date) : 'Agreed at the kickoff call', CalendarDays] as [string, ReactNode, LucideIcon]] : []),
    [
      'Total',
      <>
        {gbp(order.amount)}
        {order.discount_code && <span className="small-copy"> (after {order.discount_code}: −{gbp(order.discount_amount)})</span>}
      </>,
      Receipt,
    ],
  ]
  // Newest first. Manual orders can move on before they are paid, so payment isn't always the oldest entry.
  const timeline = [
    ...order.updates.map((u) => ({ at: u.created_at, title: u.stage && `Moved to ${order.stages[u.stage] ?? u.stage}`, body: u.body })),
    ...(order.paid_at ? [{ at: order.paid_at, title: 'Payment received', body: null }] : []),
    { at: order.created_at, title: 'Order placed', body: null },
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))

  return (
    <>
      <section className="page-hero section order-hero">
        <Link to="/account" className="order-back">
          <ArrowLeft size={16} aria-hidden="true" /> All your orders
        </Link>
        <p className="eyebrow">
          HELLO {order.customer_name.split(' ')[0].toUpperCase()} · ORDER {order.reference}
        </p>
        <h1>
          {working ? 'Your project:' : 'Your order:'}{' '}
          <span>{working ? order.stages[order.stage] : PAYMENT[order.status]}.</span>
        </h1>
        <dl className="order-facts">
          {facts.map(([label, value, Icon]) => (
            <div key={label}>
              <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {order.can_pay && <PayOrder order={order} />}
      </section>

      {working && (
        <section className="section order-progress" aria-labelledby="progress-title">
          <div className="order-progress-head">
            <h2 id="progress-title" className="panel-title">
              Project progress
            </h2>
            <span>
              Step {current + 1} of {stages.length}
            </span>
          </div>
          <div className="order-bar" aria-hidden="true">
            <span style={{ width: `${((current + 1) / stages.length) * 100}%` }} />
          </div>
          <ol className="order-stages">
            {stages.map(([key, label], i) => (
              <li key={key} className={i < current ? 'is-done' : i === current ? 'is-current' : undefined} aria-current={i === current ? 'step' : undefined}>
                <div className="order-stage-top" aria-hidden="true">
                  <span className="order-stage-mark">{i < current ? <Check size={15} strokeWidth={3} /> : i + 1}</span>
                  {i === current && <span className="order-stage-now">Now</span>}
                  {STAGE_INFO[key] && createElement(STAGE_INFO[key][1], { size: 22, strokeWidth: 1.75 })}
                </div>
                <strong>
                  {label}
                  {i < current && <span className="sr-only"> (done)</span>}
                  {i === current && <span className="sr-only"> (current)</span>}
                </strong>
                {STAGE_INFO[key] && <p>{key === 'received' && order.status === 'pending' ? 'We have your order. Payment is still to come.' : STAGE_INFO[key][0]}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="section order-layout">
        <div>
          {order.delivery_method && order.status === 'paid' && <OrderFiles order={order} />}
          <section aria-labelledby="items-title" className="order-files">
            <h2 className="panel-title" id="items-title">
              <PackageCheck size={19} aria-hidden="true" /> What you bought
            </h2>
            <div className="order-items">
              {order.items.map((item, i) => (
                <article key={i}>
                  <header>
                    <h3>
                      {item.quantity > 1 && `${item.quantity} × `}
                      {item.name}
                    </h3>
                    <strong>{gbp(item.amount)}</strong>
                  </header>
                  {item.details?.description && <p>{item.details.description}</p>}
                  <ul className="order-terms">
                    {item.details?.delivery_time && <li>Delivery: {item.details.delivery_time}</li>}
                    {item.details?.revisions && <li>Revisions: {item.details.revisions}</li>}
                    {item.details?.support_period && <li>Support after launch: {item.details.support_period}</li>}
                  </ul>
                  {item.details?.includes && item.details.includes.length > 0 && (
                    <ul className="plan-features order-includes">
                      {item.details.includes.map((text, i) => (
                        <li key={i}>
                          <Check size={16} aria-hidden="true" /> {text}
                        </li>
                      ))}
                    </ul>
                  )}
                  {item.details?.answers && item.details.answers.length > 0 && (
                    <details className="order-brief">
                      <summary>Your brief</summary>
                      <dl className="order-features">
                        {item.details.answers.map((a, i) => (
                          <div key={i}>
                            <dt>{a.label}</dt>
                            <dd>{a.answer || '—'}</dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  )}
                  {item.details?.features && item.details.features.length > 0 && (
                    <dl className="order-features">
                      {item.details.features.map((f, i) => (
                        <div key={i}>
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
        </div>

        <aside aria-labelledby="updates-title">
          <h2 className="panel-title" id="updates-title">
            <History size={19} aria-hidden="true" /> Updates
          </h2>
          <div className="order-timeline">
            <ol className="order-updates">
              {timeline.map((entry, i) => (
                <li key={i}>
                  <time dateTime={entry.at}>{day(entry.at)}</time>
                  {entry.title && <strong>{entry.title}</strong>}
                  {entry.body && <p>{entry.body}</p>}
                </li>
              ))}
            </ol>
          </div>
          <div className="order-help">
            <h2 className="panel-title">Questions?</h2>
            <p>Tell us your order number: {order.reference}.</p>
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

// Same limits as Api\OrderController@upload.
const MAX_FILE_BYTES = 25 * 1024 * 1024
const MAX_FILES = 5
const FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']

/** Shop orders: the finished files once delivered, and the customer's sketch / old logo / ideas. */
function OrderFiles({ order }: { order: CustomerOrder }) {
  const key = useSearchParams()[0].get('key') ?? ''
  const { revalidate } = useRevalidator()
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [picked, setPicked] = useState<File[]>([])
  const [note, setNote] = useState('')
  const [deleting, setDeleting] = useState<number | null>(null)
  const delivered = order.files.filter((f) => f.kind === 'delivery')
  const brief = order.files.filter((f) => f.kind === 'brief')

  async function run(task: () => Promise<void>, doing: string, done: string) {
    setBusy(true)
    setError('')
    setStatus(doing)
    try {
      await task()
      setStatus(done)
    } catch (err) {
      setStatus('')
      setError((err as Error).message)
    } finally {
      setBusy(false)
      void revalidate()
    }
  }

  /** Says at once what is wrong with a file, instead of after a long upload. */
  function pick(files: File[]) {
    setStatus('')
    const room = MAX_FILES - brief.length
    if (files.length > room) return setError(`An order can have ${MAX_FILES} files, so you can add ${room} more. You picked ${files.length}.`)
    const bad = files.find((f) => f.size > MAX_FILE_BYTES || !FILE_TYPES.includes(f.type))
    if (!bad) {
      setError('')
      return setPicked(files)
    }
    setError(bad.size > MAX_FILE_BYTES ? `${bad.name} is ${fileSize(bad.size)}. Files can be up to 25 MB.` : `${bad.name} can't be added. Please choose an image (JPG, PNG, WebP, GIF) or a PDF.`)
  }

  async function upload(e: FormEvent) {
    e.preventDefault()
    await run(async () => {
      for (const file of picked) {
        await uploadOrderFile(order.reference, key, file, note.trim())
        // One by one, so after a failure only the files still to send are left.
        setPicked((files) => files.filter((f) => f !== file))
      }
      setNote('')
    }, 'Uploading…', 'Uploaded. Thank you!')
  }

  return (
    <>
      <section className="order-files" aria-labelledby="files-title">
        <h2 className="panel-title" id="files-title">
          <FileDown size={19} aria-hidden="true" /> {order.delivered_at ? 'Your finished files' : 'Files from our team'}
        </h2>
        {delivered.length > 0 ? (
          <ul className="file-rows" aria-labelledby="files-title">
            {delivered.map((f) => (
              <li key={f.id}>
                <FilePreview file={f} url={orderFileUrl(order.reference, key, f.id)} />
                <div>
                  <span className="file-name">{f.original_name}</span>
                  <p className="file-meta">{fileSize(f.size)}</p>
                  {f.note && <p className="file-note">{f.note}</p>}
                  <a className="outline-button" href={orderFileUrl(order.reference, key, f.id, true)}>
                    Download <span className="sr-only">{f.original_name}</span>
                  </a>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="order-empty">
            Nothing here yet. {order.delivery_method === 'email' ? 'We email you the finished files, and they also appear here.' : 'Your files appear here to view and download, and we email you when they are ready.'}
          </p>
        )}
      </section>
      {/* After delivery nothing can be added, so without files there is nothing to show. */}
      {(!order.delivered_at || brief.length > 0) && (
        <section className="order-files" aria-labelledby="brief-title">
          <h2 className="panel-title" id="brief-title">
            <Paperclip size={19} aria-hidden="true" /> Your sketch, old logo or ideas
          </h2>
          {brief.length > 0 && (
            <ul className="file-rows">
              {brief.map((f) => (
                <li key={f.id}>
                  <FilePreview file={f} url={orderFileUrl(order.reference, key, f.id)} />
                  <div>
                    <a className="file-name" href={orderFileUrl(order.reference, key, f.id)} target="_blank" rel="noreferrer">
                      {f.original_name}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                    <p className="file-meta">
                      {fileSize(f.size)}
                      {!order.delivered_at && (
                        <button
                          type="button"
                          className="file-delete"
                          disabled={busy}
                          onBlur={() => setDeleting(null)}
                          onClick={() => {
                            if (deleting !== f.id) return setDeleting(f.id)
                            setDeleting(null)
                            void run(() => deleteOrderFile(order.reference, key, f.id), 'Deleting…', 'File deleted.')
                          }}
                        >
                          {deleting === f.id ? 'Yes, delete it' : 'Delete'} <span className="sr-only">{f.original_name}</span>
                        </button>
                      )}
                    </p>
                    {f.note && <p className="file-note">{f.note}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {picked.length > 0 ? (
            <form className="file-draft" onSubmit={(e) => void upload(e)}>
              <p className="file-name">{picked.map((f) => f.name).join(', ')}</p>
              <Label htmlFor="file-note">{picked.length > 1 ? 'What are these files for?' : 'What is this file for?'} (optional)</Label>
              <Textarea id="file-note" rows={3} maxLength={500} autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Our old logo. Please keep the blue." />
              <div className="hero-actions">
                <button className="pill" type="submit" disabled={busy}>
                  {busy ? 'Uploading…' : 'Upload'}
                </button>
                <button className="outline-button" type="button" disabled={busy} onClick={() => (setPicked([]), setError(''))}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            !order.delivered_at &&
            (order.can_upload ? (
              <label className="file-upload">
                <Upload size={22} strokeWidth={1.75} aria-hidden="true" />
                <strong>Add files</strong>
                <span>{brief.length ? `${brief.length} of ${MAX_FILES} added.` : 'A sketch, your current logo, or designs you like.'} Images or PDF, up to 25 MB each.</span>
                <input
                  type="file"
                  multiple
                  accept={FILE_TYPES.join(',')}
                  disabled={busy}
                  onChange={(e) => {
                    pick(Array.from(e.target.files ?? []))
                    e.target.value = ''
                  }}
                />
              </label>
            ) : (
              <p className="order-empty">You have added {MAX_FILES} files, the most an order can have. Delete one to add another.</p>
            ))
          )}
          {error && (
            <p className="file-error" role="alert">
              {error}
            </p>
          )}
          <p className="small-copy" role="status">
            {status}
          </p>
        </section>
      )}
    </>
  )
}

/** The image itself, or the file type (PDF, ZIP) for anything a browser can't show as an image. */
function FilePreview({ file, url }: { file: OrderFile; url: string }) {
  return file.is_image ? (
    <a href={url} target="_blank" rel="noreferrer" className="file-preview">
      <img src={url} alt={`Preview of ${file.original_name}`} loading="lazy" />
    </a>
  ) : (
    <span className="file-preview" aria-hidden="true">
      {file.original_name.split('.').pop()?.toUpperCase()}
    </span>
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
    <section className="page-hero section order-hero">
      <p className="eyebrow">YOUR ORDER</p>
      <h1>
        Find your{' '}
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
