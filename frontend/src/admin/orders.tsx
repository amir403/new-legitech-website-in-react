import { CheckIcon, CopyIcon, DownloadIcon, ExternalLinkIcon, EyeIcon, EyeOffIcon, Trash2Icon, UploadIcon } from 'lucide-react'
import { Fragment, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useLoaderData, useOutletContext, useRevalidator, useSearchParams, type LoaderFunctionArgs } from 'react-router'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { fileSize, gbp, type OrderFile } from '@/lib/api'
import { ListFilters, TablePagination, fetchTablePage } from './table-pagination'
import { adminBase, adminFetch, adminUpload, apiError, canAccess, getMe, type Admin } from './api'
import { ConfirmButton } from './confirm-button'
import { DetailsShell, card, cardTitle } from './details'

type Order = {
  id: number
  reference: string
  source: 'stripe' | 'manual'
  item_name: string
  items: { id: number; item_type: string; item_id: number; quantity: number; name: string; amount: string; details: { answers?: { label: string; answer: string }[] } | null }[]
  delivery_method: 'email' | 'link' | null
  discount_code: string | null
  discount_amount: string
  files: (OrderFile & { user_id: number | null; shared: boolean })[]
  delivered_at: string | null
  cancel_requested_at: string | null
  cancel_reason: string | null
  cancel_closed_at: string | null
  amount: string
  customer_name: string
  customer_email: string
  company: string | null
  notes: string | null
  status: keyof typeof STATUSES
  stripe_payment_intent: string | null
  paid_at: string | null
  created_at: string
  updated_at: string
  stage: keyof typeof STAGES
  due_date: string | null
  updates: { id: number; stage: string | null; body: string | null; created_at: string; user: { name: string } | null }[]
  /** The customer's private order page. */
  tracking_url: string
}
type OrderOption = { id: number; type: string; name: string; min_price: string }

// Same keys as App\Models\Order::STATUSES.
const STATUSES = { pending: 'Awaiting payment', paid: 'Paid', failed: 'Failed', expired: 'Expired', refunded: 'Refunded' } as const
const ALL = 'all'
const REFRESH_MS = 15_000
// Same keys and order as App\Models\Order::STAGES.
const STAGES = { received: 'Order received', kickoff: 'Kickoff', design: 'Design', build: 'Build', review: 'Your review', delivered: 'Delivered', support: 'Aftercare and support' } as const

/** "31 Dec 2026, 11:39": the month as a word, so day and month can't be mixed up. */
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export async function loader({ request }: LoaderFunctionArgs) {
  const params = new URL(request.url).searchParams
  const [page, me] = await Promise.all([fetchTablePage<Order>('/orders', params), getMe()])
  const options = me && canAccess(me, 'orders', true)
    ? (await adminFetch<{ data: OrderOption[] }>('GET', '/order-options')).data
    : []
  return { page, options }
}


export function Orders() {
  const { page, options } = useLoaderData<typeof loader>()
  const write = canAccess(useOutletContext<Admin>(), 'orders', true)
  const { revalidate } = useRevalidator()
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState<number | null>(null)
  const [editing, setEditing] = useState<Order | 'new' | null>(null)
  const [pending, setPending] = useState(false)
  const [formError, setFormError] = useState('')
  const row = editing === 'new' ? null : editing
  const choices = new Map(options.map((item) => [item.type + ':' + item.id, item]))
  for (const item of row?.items ?? []) {
    choices.set(item.item_type + ':' + item.item_id, { id: item.item_id, type: item.item_type, name: item.name, min_price: item.amount })
  }

  // New uploads, payments and requests show up without a reload. The check runs outside the loader, so a failed one
  // is skipped instead of replacing the page (and any half-typed update) with the error screen.
  useEffect(() => {
    const abort = new AbortController()
    const check = async () => {
      if (document.hidden) return
      try {
        const latest = await fetchTablePage<Order>('/orders', params)
        if (!abort.signal.aborted && JSON.stringify(latest) !== JSON.stringify(page)) void revalidate()
      } catch {
        // The next check tries again.
      }
    }
    const timer = setInterval(() => void check(), REFRESH_MS)
    document.addEventListener('visibilitychange', () => void check(), { signal: abort.signal })
    return () => {
      clearInterval(timer)
      abort.abort()
    }
  }, [page, params, revalidate])

  function edit(order: Order | 'new' | null) {
    setFormError('')
    setEditing(order)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const items = form.getAll('items').map((key) => {
      const item = choices.get(String(key))!
      return { type: item.type, id: item.id }
    })
    setPending(true)
    setFormError('')
    try {
      await adminFetch(row ? 'PUT' : 'POST', row ? '/orders/' + row.id : '/orders', { ...Object.fromEntries(form), items, notify: form.has('notify') })
      edit(null)
      toast.success(form.has('notify') ? 'Manual order saved and emailed to the customer' : 'Manual order saved')
      revalidate()
    } catch (error) {
      setFormError(apiError(error))
    } finally {
      setPending(false)
    }
  }

  async function markPaid(order: Order) {
    setPending(true)
    try {
      await adminFetch('POST', '/orders/' + order.id + '/mark-paid')
      if (row?.id === order.id) edit(null)
      toast.success('Order marked as paid')
      revalidate()
    } catch (error) {
      toast.error(apiError(error))
    } finally {
      setPending(false)
    }
  }

  async function remove(order: Order) {
    setPending(true)
    try {
      await adminFetch('DELETE', '/orders/' + order.id)
      if (row?.id === order.id) edit(null)
      toast.success('Manual order deleted')
      revalidate()
    } catch (error) {
      toast.error(apiError(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">
          Orders <span className="text-base font-normal text-muted-foreground">({page.total})</span>
        </h1>
        <Select value={params.get('status') ?? ALL} onValueChange={(s) => setParams((current) => {
          const next = new URLSearchParams(current)
          next.delete('page')
          if (s === ALL) next.delete('status')
          else next.set('status', s)
          return next
        })}>
          <SelectTrigger className="w-44" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {Object.entries(STATUSES).map(([k, label]) => (
              <SelectItem key={k} value={k}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <ListFilters exportPath="/orders/export" placeholder="Reference, customer…" />
      {write && <Button className="mb-4" disabled={pending} onClick={() => edit('new')}>Add manual order</Button>}
      {write && editing && <form key={row?.id ?? 'new'} onSubmit={submit} className="mb-5 grid gap-4 rounded-xl border bg-card p-5 sm:grid-cols-2">
        <h2 className="font-heading font-bold sm:col-span-2">{row ? 'Edit manual order' : 'Add manual order'}</h2>
        <div className="grid gap-2"><Label htmlFor="order-name">Customer name</Label><Input id="order-name" name="customer_name" defaultValue={row?.customer_name} required /></div>
        <div className="grid gap-2"><Label htmlFor="order-email">Customer email</Label><Input id="order-email" name="customer_email" type="email" defaultValue={row?.customer_email} required /></div>
        <div className="grid gap-2"><Label htmlFor="order-company">Company</Label><Input id="order-company" name="company" defaultValue={row?.company ?? ''} /></div>
        <div className="grid gap-2"><Label htmlFor="order-notes">Notes</Label><Textarea id="order-notes" name="notes" defaultValue={row?.notes ?? ''} /></div>
        <fieldset className="grid gap-2 sm:col-span-2">
          <legend className="mb-2 text-sm font-medium">Pricing items</legend>
          <div className="grid max-h-56 gap-2 overflow-y-auto rounded-md border p-3 sm:grid-cols-2">
            {Array.from(choices, ([key, item]) => <label key={key} className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1 accent-[#0a5fc4]" name="items" value={key} defaultChecked={row?.items.some((saved) => saved.item_type === item.type && saved.item_id === item.id)} />
              <span>{item.name} <span className="text-muted-foreground">({item.type}, {gbp(Number(item.min_price))})</span></span>
            </label>)}
          </div>
        </fieldset>
        {!row && <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" className="mt-1 accent-[#0a5fc4]" name="notify" defaultChecked /><span>Email the customer a link to see this order and pay</span></label>}
        {formError && <p role="alert" className="text-sm text-destructive sm:col-span-2">{formError}</p>}
        <div className="flex gap-2 sm:col-span-2"><Button disabled={pending}>Save order</Button><Button type="button" variant="outline" disabled={pending} onClick={() => edit(null)}>Cancel</Button></div>
      </form>}
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead className="hidden md:table-cell">Item</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden sm:table-cell">Created</TableHead>
              <TableHead className="text-right">Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page.data.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  No orders yet.
                </TableCell>
              </TableRow>
            )}
            {page.data.map((o) => (
              <Fragment key={o.id}>
                <TableRow>
                  <TableCell>
                    <div className="font-medium">{o.customer_name}</div>
                    <a href={`mailto:${o.customer_email}`} className="text-sm text-muted-foreground hover:underline">
                      {o.customer_email}
                    </a>
                  </TableCell>
                  <TableCell className="hidden max-w-56 truncate md:table-cell">{o.item_name}</TableCell>
                  <TableCell className="text-right tabular-nums">{gbp(Number(o.amount))}</TableCell>
                  <TableCell>
                    <Badge variant={o.status === 'paid' ? 'default' : o.status === 'pending' ? 'outline' : 'secondary'}>{o.source === 'manual' && o.status === 'pending' ? 'Manual · unpaid' : STATUSES[o.status]}</Badge>
                    {o.cancel_requested_at && !o.cancel_closed_at && <Badge variant="destructive" className="ml-1">Cancellation request</Badge>}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{when(o.created_at)}</TableCell>
                  <TableCell className="space-x-2 text-right">
                    <Button variant="outline" size="sm" aria-expanded={open === o.id} onClick={() => setOpen(open === o.id ? null : o.id)}>
                      {open === o.id ? 'Hide' : 'View'}
                    </Button>
                    {write && o.source === 'manual' && o.status === 'pending' && <><Button variant="outline" size="sm" disabled={pending} onClick={() => edit(o)}>Edit</Button><ConfirmButton variant="destructive" size="sm" disabled={pending} title={`Delete manual order ${o.reference}?`} confirmLabel="Delete" onConfirm={() => void remove(o)}>Delete</ConfirmButton></>}
                  </TableCell>
                </TableRow>
                {open === o.id && (
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableCell colSpan={6} className="whitespace-normal p-3 sm:p-4">
                      <OrderDetails order={o} write={write} onSaved={revalidate} markPaid={write && o.source === 'manual' && o.status === 'pending' && <ConfirmButton variant="outline" size="sm" disabled={pending} title={`Has ${gbp(Number(o.amount))} arrived for ${o.reference}?`} description={`Use this for money received outside Stripe, such as a bank transfer. ${o.customer_name} is emailed that the payment was received, and can no longer pay online. This cannot be undone.`} confirmLabel="Mark as paid" onConfirm={() => void markPaid(o)}>Mark as paid</ConfirmButton>} />
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">Stripe payments and refunds are managed in Stripe. The customer can pay a manual order from their order page; if they pay another way, open the order and use “Mark as paid”.</p>
      <TablePagination page={page} />
    </>
  )
}

/** An open order: the key facts and stage on top, then what the customer gave us on the left and the team's work on the right. */
function OrderDetails({ order: o, write, onSaved, markPaid }: { order: Order; write: boolean; onSaved: () => void; markPaid: ReactNode }) {
  const shop = o.status === 'paid' && !!o.delivery_method
  const progress = o.status === 'paid' || o.source === 'manual'
  const about = [o.company, o.source === 'manual' ? 'Added in the admin' : 'Online checkout', o.source === 'manual' && o.status === 'paid' && !o.stripe_payment_intent && 'Paid outside Stripe', o.delivery_method && (o.delivery_method === 'email' ? 'Files by email' : 'Files by download link')].filter(Boolean)

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(o.tracking_url)
      toast.success('Customer link copied. Only send it to this customer: anyone who has it can see the order.')
    } catch {
      window.prompt('Copy the customer link:', o.tracking_url)
    }
  }

  return (
    <DetailsShell>
      <section className={card + ' gap-5'} aria-label="Summary">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <p className="flex flex-wrap items-baseline gap-x-3 text-lg font-bold">
              <span>{o.reference}</span>
              <span className="tabular-nums">{gbp(Number(o.amount))}</span>
              {o.discount_code && <span className="text-sm font-normal text-muted-foreground">after {o.discount_code}: −{gbp(Number(o.discount_amount))}</span>}
            </p>
            <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{about.join(' · ')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {markPaid}
            {o.stripe_payment_intent && (
              <Button asChild variant="outline" size="sm">
                <a href={`https://dashboard.stripe.com/payments/${encodeURIComponent(o.stripe_payment_intent)}`} target="_blank" rel="noreferrer">
                  Stripe payment <ExternalLinkIcon aria-hidden="true" />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              </Button>
            )}
            <Button asChild variant="outline" size="sm">
              <a href={o.tracking_url} target="_blank" rel="noreferrer">
                Customer page <ExternalLinkIcon aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </Button>
            <Button type="button" size="sm" onClick={() => void copyLink()}>
              <CopyIcon aria-hidden="true" /> Copy customer link
            </Button>
          </div>
        </div>
        {progress && <Stages stage={o.stage} />}
      </section>

      {o.cancel_requested_at && <Cancellation order={o} write={write} onSaved={onSaved} />}

      <div className="grid items-start gap-3 @3xl:grid-cols-2">
        <div className="grid gap-3">
          <section className={card} aria-labelledby={`order-${o.id}`}>
            <h3 id={`order-${o.id}`} className={cardTitle}>Order</h3>
            <ul className="mt-2 grid gap-3 text-sm">
              {o.items.map((i) => (
                <OrderItem key={i.id} item={i} />
              ))}
            </ul>
            {o.notes && (
              <div className="mt-3 text-sm">
                <h4 className="text-xs text-muted-foreground">Note</h4>
                <p className="whitespace-pre-line [overflow-wrap:anywhere]">{o.notes}</p>
              </div>
            )}
          </section>
          {shop && <CustomerFiles order={o} />}
          {progress && <History order={o} />}
        </div>
        <div className="grid gap-3">
          {progress && <Progress key={`${o.stage}-${o.due_date}`} order={o} write={write} onSaved={onSaved} />}
          {shop && <TeamFiles order={o} write={write} onSaved={onSaved} />}
          {!progress && <History order={o} />}
        </div>
      </div>
    </DetailsShell>
  )
}

/** Where the project is, as the customer sees it: done stages ticked, the current one filled. Narrow screens name only the current one. */
function Stages({ stage }: { stage: Order['stage'] }) {
  const stages = Object.entries(STAGES)
  const current = stages.findIndex(([key]) => key === stage)
  return (
    <div>
      <ol className="isolate grid grid-cols-7" aria-label="Project stages">
        {stages.map(([key, label], i) => (
          <li key={key} aria-current={i === current ? 'step' : undefined} className="relative flex flex-col items-center gap-1.5 text-center text-xs">
            {i > 0 && <span aria-hidden="true" className={'absolute top-3.5 right-1/2 h-0.5 w-full ' + (i <= current ? 'bg-primary' : 'bg-border')} />}
            <span
              aria-hidden="true"
              className={
                'relative z-10 grid size-7 place-items-center rounded-full border-2 font-semibold ' +
                (i < current ? 'border-primary bg-primary text-primary-foreground' : i === current ? 'border-primary bg-background ring-4 ring-primary/25' : 'border-border bg-background text-muted-foreground')
              }
            >
              {i < current ? <CheckIcon className="size-4" strokeWidth={3} /> : i + 1}
            </span>
            <span className={'sr-only px-1 @3xl:not-sr-only @3xl:px-1 ' + (i === current ? 'font-semibold' : 'text-muted-foreground')}>
              {label}
              {i < current && <span className="sr-only"> (done)</span>}
            </span>
          </li>
        ))}
      </ol>
      <p aria-hidden="true" className="mt-3 text-center text-sm font-medium @3xl:hidden">
        Now: {STAGES[stage]}
      </p>
    </div>
  )
}

/** One line of the order and its brief. Questions left empty share one line instead of taking a row each. */
function OrderItem({ item: i }: { item: Order['items'][number] }) {
  const answers = i.details?.answers ?? []
  const skipped = answers.filter((a) => !a.answer)
  return (
    <li>
      <div className="flex justify-between gap-3 text-base font-semibold">
        <span>
          {i.quantity > 1 && `${i.quantity} × `}
          {i.name}
        </span>
        <span className="tabular-nums">{gbp(Number(i.amount))}</span>
      </div>
      {answers.length > skipped.length && (
        <dl className="mt-1.5 grid gap-x-6 gap-y-2 @5xl:grid-cols-2">
          {answers.filter((a) => a.answer).map((a, i) => (
            <div key={i}>
              <dt className="text-xs text-muted-foreground">{a.label}</dt>
              <dd className="whitespace-pre-line [overflow-wrap:anywhere]">{a.answer}</dd>
            </div>
          ))}
        </dl>
      )}
      {skipped.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Not answered: {skipped.map((a) => a.label).join(', ')}</p>}
    </li>
  )
}

/** Payment events and progress updates in one list, newest first; older ones are folded away. */
function History({ order: o }: { order: Order }) {
  const entries = [
    ...o.updates.map((u) => ({ at: u.created_at, by: u.user?.name ?? 'Former user', title: u.stage && `Moved to ${STAGES[u.stage as keyof typeof STAGES] ?? u.stage}`, body: u.body })),
    ...(['failed', 'expired', 'refunded'].includes(o.status) ? [{ at: o.updated_at, by: null, title: STATUSES[o.status], body: null }] : []),
    ...(o.paid_at ? [{ at: o.paid_at, by: null, title: 'Payment received', body: null }] : []),
    { at: o.created_at, by: null, title: 'Order created', body: null },
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  const list = (part: typeof entries) => (
    <ol className="grid gap-2 border-l pl-3 text-sm">
      {part.map((e, i) => (
        <li key={i}>
          {e.title && <strong className="block font-medium">{e.title}</strong>}
          {e.body && <p className="whitespace-pre-line [overflow-wrap:anywhere]">{e.body}</p>}
          <span className="text-xs text-muted-foreground">
            {when(e.at)}
            {e.by && ` · ${e.by}`}
          </span>
        </li>
      ))}
    </ol>
  )
  return (
    <section className={card} aria-labelledby={`history-${o.id}`}>
      <h3 id={`history-${o.id}`} className={cardTitle + ' mb-2'}>History</h3>
      {list(entries.slice(0, 3))}
      {entries.length > 3 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm underline underline-offset-2">Older ({entries.length - 3})</summary>
          <div className="mt-2">{list(entries.slice(3))}</div>
        </details>
      )}
    </section>
  )
}

/** The customer asked, in their account, to cancel this order. The refund is made in Stripe; this only records that it was dealt with. */
function Cancellation({ order: o, write, onSaved }: { order: Order; write: boolean; onSaved: () => void }) {
  async function close() {
    try {
      await adminFetch('POST', `/orders/${o.id}/cancellation/close`)
      toast.success('Request closed.')
      onSaved()
    } catch (err) {
      toast.error(apiError(err))
    }
  }
  return (
    <section className={card + (o.cancel_closed_at ? '' : ' border-destructive/60')} aria-labelledby={`cancel-${o.id}`}>
      <h3 id={`cancel-${o.id}`} className={cardTitle}>Cancellation request</h3>
      <p className="mt-2 text-sm text-muted-foreground">
        Asked {when(o.cancel_requested_at!)}.{' '}
        {o.cancel_closed_at ? `Closed ${when(o.cancel_closed_at)}.` : 'Nothing has been refunded yet: reply to the customer, and make any refund in Stripe.'}
      </p>
      <p className="mt-2 text-sm whitespace-pre-line">{o.cancel_reason || 'No reason given.'}</p>
      {write && !o.cancel_closed_at && (
        <ConfirmButton className="mt-3 self-start" variant="outline" size="sm" title="Close this request?" description="The customer sees that it has been dealt with. They are not emailed, so reply to them first." confirmLabel="Close request" onConfirm={() => void close()}>
          Close request
        </ConfirmButton>
      )}
    </section>
  )
}

const fileUrl = (order: Order, f: OrderFile) => `${adminBase}/orders/${order.id}/files/${f.id}`

/** A file's preview, name, size and note; `children` are its buttons. */
function FileRow({ url, file: f, info, children }: { url: string; file: OrderFile; info?: string; children?: ReactNode }) {
  return (
    <li className="flex items-start gap-3 rounded-lg border bg-muted/30 p-2.5 text-sm">
      {f.is_image ? (
        <a href={url} target="_blank" rel="noreferrer" className="shrink-0">
          <img src={url} alt={`Preview of ${f.original_name}`} loading="lazy" className="h-14 w-20 rounded-md border bg-muted object-cover" />
        </a>
      ) : (
        <span aria-hidden="true" className="grid h-14 w-20 shrink-0 place-items-center rounded-md border bg-primary/10 text-sm font-bold">
          {f.original_name.split('.').pop()?.slice(0, 5).toUpperCase()}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="font-medium [overflow-wrap:anywhere]">{f.original_name}</p>
        <p className="text-xs text-muted-foreground">
          {fileSize(f.size)}
          {info && ` · ${info}`}
        </p>
        {f.note && <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{f.note}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button asChild variant="ghost" size="icon-sm">
          <a href={`${url}?download=1`} title="Download">
            <DownloadIcon aria-hidden="true" />
            <span className="sr-only">Download {f.original_name}</span>
          </a>
        </Button>
        {children}
      </div>
    </li>
  )
}

/** Shop orders: what the customer sent with their brief. */
function CustomerFiles({ order }: { order: Order }) {
  const files = order.files.filter((f) => f.kind === 'brief')
  return (
    <section className={card} aria-labelledby={`brief-${order.id}`}>
      <h3 id={`brief-${order.id}`} className={cardTitle}>Files from the customer{files.length > 0 && ` (${files.length})`}</h3>
      {files.length > 0 ? (
        <ul className="mt-3 grid gap-2">
          {files.map((f) => (
            <FileRow key={f.id} file={f} url={fileUrl(order, f)} />
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">No uploads yet. They can add a sketch or old logo on their order page.</p>
      )}
    </section>
  )
}

/** Shop orders: the team's finished files, with "Deliver". */
function TeamFiles({ order, write, onSaved }: { order: Order; write: boolean; onSaved: () => void }) {
  const [busy, setBusy] = useState(false)
  const [picked, setPicked] = useState<File[]>([])
  const [note, setNote] = useState('')
  const [share, setShare] = useState(true)
  const delivery = order.files.filter((f) => f.kind === 'delivery')

  async function run(task: () => Promise<unknown>, done: string) {
    setBusy(true)
    try {
      await task()
      toast.success(done)
      onSaved()
    } catch (err) {
      toast.error(apiError(err))
    } finally {
      setBusy(false)
    }
  }

  async function upload(e: FormEvent) {
    e.preventDefault()
    await run(async () => {
      for (const file of picked) {
        const body = new FormData()
        body.append('file', file)
        if (note.trim()) body.append('note', note.trim())
        body.append('shared', share ? '1' : '0')
        await adminUpload(`/orders/${order.id}/files`, body)
        // One by one, so after a failure only the files still to send are left.
        setPicked((files) => files.filter((f) => f !== file))
      }
      setNote('')
    }, order.delivered_at || share ? 'Uploaded. The customer can see it on their order page.' : 'Uploaded. The customer sees the files once you press Deliver.')
  }

  return (
    <section className={card} aria-labelledby={`files-${order.id}`}>
      <h3 id={`files-${order.id}`} className={cardTitle}>Files for the customer{delivery.length > 0 && ` (${delivery.length})`}</h3>
      <p className="mt-1 text-xs text-muted-foreground">
        {order.delivered_at ? `Delivered ${when(order.delivered_at)}.` : 'Delivering shows every file, emails the customer and moves the order to Delivered.'}
        {order.delivery_method === 'email' && ' Files up to 20 MB in total are attached to the email.'}
      </p>
      {delivery.length > 0 && (
        <ul className="mt-3 grid gap-2">
          {delivery.map((f) => (
            <FileRow key={f.id} file={f} url={fileUrl(order, f)} info={order.delivered_at ? undefined : f.shared ? 'Customer can see it' : 'Hidden from the customer'}>
              {write && !order.delivered_at && (
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void run(() => adminFetch('PATCH', `/orders/${order.id}/files/${f.id}`, { shared: !f.shared }), f.shared ? 'Hidden from the customer.' : 'The customer can now see this file.')}>
                  {f.shared ? <EyeOffIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />}
                  {f.shared ? 'Hide' : 'Show'} <span className="sr-only">{f.original_name} {f.shared ? 'from' : 'to'} the customer</span>
                </Button>
              )}
              {write && (
                <ConfirmButton variant="ghost" size="icon-sm" disabled={busy} title={`Delete ${f.original_name}?`} confirmLabel="Delete" onConfirm={() => void run(() => adminFetch('DELETE', `/orders/${order.id}/files/${f.id}`), 'File deleted.')}>
                  <Trash2Icon aria-hidden="true" />
                  <span className="sr-only">Delete {f.original_name}</span>
                </ConfirmButton>
              )}
            </FileRow>
          ))}
        </ul>
      )}
      {write && picked.length > 0 && (
        <form onSubmit={(e) => void upload(e)} className="mt-3 grid gap-2 rounded-md border p-3">
          <p className="text-sm font-medium [overflow-wrap:anywhere]">{picked.map((f) => f.name).join(', ')}</p>
          <Label htmlFor={`file-note-${order.id}`}>Note for the customer (optional)</Label>
          <Textarea id={`file-note-${order.id}`} rows={2} maxLength={500} autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Use this one on dark backgrounds." />
          {!order.delivered_at && (
            <Label className="font-normal">
              <Checkbox checked={share} onCheckedChange={(c) => setShare(c === true)} /> Show to the customer now (no email is sent)
            </Label>
          )}
          <div className="flex gap-2">
            <Button size="sm" disabled={busy}>{busy ? 'Uploading…' : 'Upload'}</Button>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setPicked([])}>Cancel</Button>
          </div>
        </form>
      )}
      {write && picked.length === 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Label className="relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-sm font-medium focus-within:ring-2 focus-within:ring-ring">
            <UploadIcon className="size-4" aria-hidden="true" /> {busy ? 'Working…' : 'Upload files'}
            <input type="file" multiple className="absolute inset-0 cursor-pointer opacity-0" disabled={busy} onChange={(e) => (setPicked(Array.from(e.target.files ?? [])), (e.target.value = ''))} />
          </Label>
          <ConfirmButton
            size="sm"
            disabled={busy || !delivery.length}
            title={order.delivered_at ? 'Send the files again?' : 'Deliver these files?'}
            description={order.delivered_at ? 'The customer gets the delivery email again.' : 'The customer is emailed and the order moves to Delivered.'}
            confirmLabel={order.delivered_at ? 'Send again' : 'Deliver'}
            onConfirm={() => void run(() => adminFetch('POST', `/orders/${order.id}/deliver`), 'Delivered and emailed to the customer.')}
          >
            {order.delivered_at ? 'Send again' : 'Deliver to customer'}
          </ConfirmButton>
        </div>
      )}
      {write && <p className="mt-2 text-xs text-muted-foreground">Up to 25 MB per file: images, SVG, PDF, ZIP, AI, EPS, PSD, Word, HTML or text.</p>}
    </section>
  )
}

/** Project progress the customer sees on their order page: stage, due date and notes (emailed unless unticked). */
function Progress({ order, write, onSaved }: { order: Order; write: boolean; onSaved: () => void }) {
  const [stage, setStage] = useState<string>(order.stage)
  const [due, setDue] = useState(order.due_date ?? '')
  const [body, setBody] = useState('')
  const [notify, setNotify] = useState(true)
  const [saving, setSaving] = useState(false)
  const changed = stage !== order.stage || due !== (order.due_date ?? '') || body.trim() !== ''
  const emails = stage !== order.stage || body.trim() !== ''

  async function save(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await adminFetch('POST', `/orders/${order.id}/progress`, { stage, due_date: due || null, body: body.trim() || null, notify })
      toast.success(notify && emails ? 'Saved and emailed to the customer.' : 'Saved.')
      setBody('')
      onSaved()
    } catch (err) {
      toast.error(apiError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={card} aria-labelledby={`progress-${order.id}`}>
      <h3 id={`progress-${order.id}`} className={cardTitle}>{write ? 'Update progress' : 'Progress'}</h3>
      {!write && <p className="mt-2 text-sm">Expected delivery: {order.due_date ? new Date(order.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'not set'}</p>}
      {write && (
        <form onSubmit={(e) => void save(e)} className="mt-2 grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor={`stage-${order.id}`}>Stage</Label>
              <Select value={stage} onValueChange={setStage}>
                <SelectTrigger id={`stage-${order.id}`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(STAGES).map(([key, label]) => (
                    <SelectItem key={key} value={key}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`due-${order.id}`}>Expected delivery</Label>
              <Input id={`due-${order.id}`} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`note-${order.id}`}>Update for the customer (optional)</Label>
            <Textarea id={`note-${order.id}`} rows={3} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="e.g. The first design drafts are ready for your review." />
          </div>
          <Label className="font-normal">
            <Checkbox checked={notify} onCheckedChange={(c) => setNotify(c === true)} /> Email the customer about a new stage or update
          </Label>
          <Button type="submit" className="justify-self-start" disabled={!changed || saving}>
            {saving ? 'Saving…' : 'Save progress'}
          </Button>
        </form>
      )}
    </section>
  )
}
