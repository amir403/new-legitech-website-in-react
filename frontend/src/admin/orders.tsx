import { CopyIcon, ExternalLinkIcon } from 'lucide-react'
import { Fragment, useEffect, useState, type FormEvent } from 'react'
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
import { DetailsShell, Fact, Facts, card, cardTitle } from './details'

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
      await adminFetch(row ? 'PUT' : 'POST', row ? '/orders/' + row.id : '/orders', { ...Object.fromEntries(form), items })
      edit(null)
      toast.success('Manual order saved')
      revalidate()
    } catch (error) {
      setFormError(apiError(error))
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
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{new Date(o.created_at).toLocaleString()}</TableCell>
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
                      <OrderDetails order={o} write={write} onSaved={revalidate} />
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">Stripe payments and refunds are managed in Stripe. Manual orders are saved here as unpaid records.</p>
      <TablePagination page={page} />
    </>
  )
}

/** An open order: a summary strip, then the order and brief, files and progress side by side. */
function OrderDetails({ order: o, write, onSaved }: { order: Order; write: boolean; onSaved: () => void }) {
  const shop = o.status === 'paid' && !!o.delivery_method
  const progress = o.status === 'paid' || o.source === 'manual'

  return (
    <DetailsShell>
      <Facts>
        <Fact label="Reference"><span className="font-mono">{o.reference}</span></Fact>
        <Fact label="Total">
          {gbp(Number(o.amount))}
          {o.discount_code && <span className="font-normal text-muted-foreground"> · {o.discount_code} −{gbp(Number(o.discount_amount))}</span>}
        </Fact>
        <Fact label="Paid">{o.paid_at ? new Date(o.paid_at).toLocaleDateString() : STATUSES[o.status]}</Fact>
        <Fact label="Company">{o.company || 'Not provided'}</Fact>
        <Fact label="Source">{o.source === 'manual' ? 'Added in the admin' : 'Online checkout'}</Fact>
        <Fact label={o.delivery_method ? 'Files by' : 'Stripe payment'}>
          {o.delivery_method ? (o.delivery_method === 'email' ? 'Email attachment' : 'Download link') : o.stripe_payment_intent ? (
            <a className="font-mono underline underline-offset-2" href={`https://dashboard.stripe.com/payments/${encodeURIComponent(o.stripe_payment_intent)}`} target="_blank" rel="noreferrer">
              {o.stripe_payment_intent} ↗<span className="sr-only"> (opens Stripe in a new tab)</span>
            </a>
          ) : '—'}
        </Fact>
      </Facts>

      {o.cancel_requested_at && <Cancellation order={o} write={write} onSaved={onSaved} />}

      {/* Order and files on the left, progress on the right, so a wide screen shows the whole order. */}
      <div className={'grid items-start gap-3 ' + (progress ? '@3xl:grid-cols-2' : '')}>
        <div className="grid gap-3">
        <section className={card} aria-labelledby={`order-${o.id}`}>
          <h3 id={`order-${o.id}`} className={cardTitle}>Order</h3>
          <ul className="mt-3 grid gap-3 text-sm">
            {o.items.map((i) => (
              <li key={i.id}>
                <div className="flex justify-between gap-3 font-medium">
                  <span>{i.quantity > 1 && `${i.quantity} × `}{i.name}</span>
                  <span className="tabular-nums">{gbp(Number(i.amount))}</span>
                </div>
                {i.details?.answers && i.details.answers.length > 0 && (
                  <dl className="mt-2 grid gap-x-4 gap-y-1 rounded-md bg-muted/50 p-3 sm:grid-cols-[max-content_1fr]">
                    {i.details.answers.map((a) => (
                      <Fragment key={a.label}>
                        <dt className="text-muted-foreground">{a.label}</dt>
                        <dd className="whitespace-pre-line">{a.answer || '—'}</dd>
                      </Fragment>
                    ))}
                  </dl>
                )}
              </li>
            ))}
          </ul>
          {o.notes && <p className="mt-3 rounded-md bg-muted/50 p-3 text-sm whitespace-pre-line">{o.notes}</p>}
          {o.delivery_method && o.stripe_payment_intent && (
            <p className="mt-3 text-sm">
              <span className="text-muted-foreground">Stripe payment: </span>
              <a className="font-mono underline underline-offset-2" href={`https://dashboard.stripe.com/payments/${encodeURIComponent(o.stripe_payment_intent)}`} target="_blank" rel="noreferrer">
                {o.stripe_payment_intent} ↗<span className="sr-only"> (opens Stripe in a new tab)</span>
              </a>
            </p>
          )}
          <ol className="mt-4 grid gap-1 border-t pt-3 text-xs" aria-label="Order timeline">
            <li><span className="text-muted-foreground">{new Date(o.created_at).toLocaleString()}</span> · Order created</li>
            {o.paid_at && <li><span className="text-muted-foreground">{new Date(o.paid_at).toLocaleString()}</span> · Payment received</li>}
            {['failed', 'expired', 'refunded'].includes(o.status) && <li><span className="text-muted-foreground">{new Date(o.updated_at).toLocaleString()}</span> · {STATUSES[o.status]}</li>}
          </ol>
          {o.status === 'paid' && o.stripe_payment_intent && <p className="mt-2 text-xs text-muted-foreground">Refunds are made in Stripe; the order is marked as refunded here automatically.</p>}
        </section>
        {shop && <Files order={o} write={write} onSaved={onSaved} />}
        </div>
        {progress && <Progress key={`${o.stage}-${o.due_date}`} order={o} write={write} onSaved={onSaved} />}
      </div>
    </DetailsShell>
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
    <section className={card} aria-labelledby={`cancel-${o.id}`}>
      <h3 id={`cancel-${o.id}`} className={cardTitle}>Cancellation request</h3>
      <p className="mt-2 text-sm text-muted-foreground">
        Asked {new Date(o.cancel_requested_at!).toLocaleString()}.{' '}
        {o.cancel_closed_at ? `Closed ${new Date(o.cancel_closed_at).toLocaleString()}.` : 'Nothing has been refunded yet: reply to the customer, and make any refund in Stripe.'}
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

/** Shop orders: the customer's brief uploads, and the team's finished files with "Deliver". */
function Files({ order, write, onSaved }: { order: Order; write: boolean; onSaved: () => void }) {
  const [busy, setBusy] = useState(false)
  const [picked, setPicked] = useState<File[]>([])
  const [note, setNote] = useState('')
  const [share, setShare] = useState(true)
  const brief = order.files.filter((f) => f.kind === 'brief')
  const delivery = order.files.filter((f) => f.kind === 'delivery')
  const url = (f: OrderFile) => `${adminBase}/orders/${order.id}/files/${f.id}`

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

  const fileList = (files: Order['files'], removable: boolean) => (
    <ul className="mt-2 grid gap-2 text-sm">
      {files.map((f) => (
        <li key={f.id} className="flex items-center gap-3">
          {f.is_image ? (
            <a href={url(f)} target="_blank" rel="noreferrer" className="shrink-0">
              <img src={url(f)} alt={`Preview of ${f.original_name}`} loading="lazy" className="size-16 rounded-md border bg-muted object-contain" />
            </a>
          ) : (
            <span aria-hidden="true" className="grid size-16 shrink-0 place-items-center rounded-md border bg-muted text-xs font-semibold text-muted-foreground">
              {f.original_name.split('.').pop()?.slice(0, 5).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <a className="underline underline-offset-2 [overflow-wrap:anywhere]" href={`${url(f)}?download=1`}>
              <span className="sr-only">Download </span>
              {f.original_name}
            </a>
            <p className="text-muted-foreground">
              {fileSize(f.size)}
              {removable && !order.delivered_at && (f.shared ? ' · Customer can see it' : ' · Hidden from the customer')}
            </p>
            {f.note && <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{f.note}</p>}
          </div>
          {removable && write && !order.delivered_at && (
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void run(() => adminFetch('PATCH', `/orders/${order.id}/files/${f.id}`, { shared: !f.shared }), f.shared ? 'Hidden from the customer.' : 'The customer can now see this file.')}>
              {f.shared ? 'Hide' : 'Show to customer'} <span className="sr-only">{f.original_name}</span>
            </Button>
          )}
          {removable && write && (
            <ConfirmButton variant="ghost" size="sm" disabled={busy} title={`Delete ${f.original_name}?`} confirmLabel="Delete" onConfirm={() => void run(() => adminFetch('DELETE', `/orders/${order.id}/files/${f.id}`), 'File deleted.')}>
              Delete <span className="sr-only">{f.original_name}</span>
            </ConfirmButton>
          )}
        </li>
      ))}
    </ul>
  )

  return (
    <section className={card} aria-labelledby={`files-${order.id}`}>
      <h3 id={`files-${order.id}`} className={cardTitle}>Files</h3>
      <h4 className="mt-3 text-sm font-medium">From the customer</h4>
      {brief.length ? fileList(brief, false) : <p className="mt-1 text-sm text-muted-foreground">No uploads yet. They can add a sketch or old logo on their order page.</p>}
      <h4 className="mt-4 text-sm font-medium">Files for the customer</h4>
      <p className="mt-1 text-sm text-muted-foreground">
        The customer chose {order.delivery_method === 'email' ? 'email: files up to 20 MB in total are attached' : 'a download link'}.{' '}
        {order.delivered_at ? `Delivered ${new Date(order.delivered_at).toLocaleString()}.` : 'Delivering shows every file, emails the customer and moves the order to Delivered.'}
      </p>
      {delivery.length > 0 && fileList(delivery, true)}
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
          <Label className="relative inline-flex h-8 cursor-pointer items-center rounded-md border px-3 text-sm font-medium focus-within:ring-2 focus-within:ring-ring">
            {busy ? 'Working…' : 'Upload files'}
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
      <p className="mt-2 text-xs text-muted-foreground">Up to 25 MB per file: images, SVG, PDF, ZIP, AI, EPS, PSD, Word, HTML or text.</p>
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

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(order.tracking_url)
      toast.success('Customer link copied.')
    } catch {
      window.prompt('Copy the customer link:', order.tracking_url)
    }
  }

  return (
    <section className={card} aria-labelledby={`progress-${order.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`progress-${order.id}`} className={cardTitle}>Project progress</h3>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void copyLink()}>
            <CopyIcon aria-hidden="true" /> Copy customer link
          </Button>
          <Button asChild variant="ghost" size="sm">
            <a href={order.tracking_url} target="_blank" rel="noreferrer">
              Open <ExternalLinkIcon aria-hidden="true" />
              <span className="sr-only">the customer page in a new tab</span>
            </a>
          </Button>
        </div>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Only send the link to the customer: anyone who has it can see this order.</p>
      {write && (
        <form onSubmit={(e) => void save(e)} className="mt-4 grid gap-3">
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
      {order.updates.length > 0 && (
        <ol className="mt-4 grid gap-2 border-l pl-4 text-sm" aria-label="Updates sent">
          {order.updates.map((u) => (
            <li key={u.id}>
              <span className="text-muted-foreground">
                {new Date(u.created_at).toLocaleString()} · {u.user?.name ?? 'Former user'}
              </span>
              {u.stage && <strong className="block">Moved to {STAGES[u.stage as keyof typeof STAGES] ?? u.stage}</strong>}
              {u.body && <p className="whitespace-pre-line">{u.body}</p>}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
