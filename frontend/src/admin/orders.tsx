import { CopyIcon, ExternalLinkIcon } from 'lucide-react'
import { Fragment, useState, type FormEvent } from 'react'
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
import { gbp } from '@/lib/api'
import { ListFilters, TablePagination, fetchTablePage } from './table-pagination'
import { adminFetch, apiError, canAccess, getMe, type Admin } from './api'

type Order = {
  id: number
  reference: string
  source: 'stripe' | 'manual'
  item_name: string
  items: { id: number; item_type: string; item_id: number; name: string; amount: string }[]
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
    if (!window.confirm('Delete manual order ' + order.reference + '?')) return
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
              <input type="checkbox" className="mt-1 accent-[#789b22]" name="items" value={key} defaultChecked={row?.items.some((saved) => saved.item_type === item.type && saved.item_id === item.id)} />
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
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{new Date(o.created_at).toLocaleString()}</TableCell>
                  <TableCell className="space-x-2 text-right">
                    <Button variant="outline" size="sm" aria-expanded={open === o.id} onClick={() => setOpen(open === o.id ? null : o.id)}>
                      {open === o.id ? 'Hide' : 'View'}
                    </Button>
                    {write && o.source === 'manual' && o.status === 'pending' && <><Button variant="outline" size="sm" disabled={pending} onClick={() => edit(o)}>Edit</Button><Button variant="destructive" size="sm" disabled={pending} onClick={() => void remove(o)}>Delete</Button></>}
                  </TableCell>
                </TableRow>
                {open === o.id && (
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableCell colSpan={6} className="whitespace-normal">
                      <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[max-content_1fr]">
                        <dt className="text-muted-foreground">Reference</dt>
                        <dd className="font-mono">{o.reference}</dd>
                        <dt className="text-muted-foreground">Items</dt>
                        <dd>
                          <ul>
                            {o.items.map((i) => (
                              <li key={i.id}>
                                {i.name} <span className="text-muted-foreground tabular-nums">· {gbp(Number(i.amount))}</span>
                              </li>
                            ))}
                          </ul>
                        </dd>
                        <dt className="text-muted-foreground">Company</dt>
                        <dd>{o.company || 'Not provided'}</dd>
                        <dt className="text-muted-foreground">Source</dt>
                        <dd>{o.source === 'manual' ? 'Added in the admin' : 'Online checkout (Stripe)'}</dd>
                        <dt className="text-muted-foreground">Stripe payment</dt>
                        <dd>
                          {o.stripe_payment_intent ? (
                            <a className="font-mono underline underline-offset-2" href={`https://dashboard.stripe.com/payments/${encodeURIComponent(o.stripe_payment_intent)}`} target="_blank" rel="noreferrer">
                              {o.stripe_payment_intent} ↗<span className="sr-only"> (opens Stripe in a new tab)</span>
                            </a>
                          ) : '—'}
                        </dd>
                      </dl>
                      <ol className="mt-4 grid max-w-xl gap-2 border-l pl-4 text-sm" aria-label="Order timeline">
                        <li><span className="text-muted-foreground">{new Date(o.created_at).toLocaleString()}</span> · Order created</li>
                        {o.paid_at && <li><span className="text-muted-foreground">{new Date(o.paid_at).toLocaleString()}</span> · Payment received</li>}
                        {['failed', 'expired', 'refunded'].includes(o.status) && <li><span className="text-muted-foreground">{new Date(o.updated_at).toLocaleString()}</span> · {STATUSES[o.status]}</li>}
                      </ol>
                      {o.status === 'paid' && o.stripe_payment_intent && <p className="mt-3 text-sm text-muted-foreground">Refunds are made in Stripe; the order is marked as refunded here automatically.</p>}
                      {o.notes && <p className="mt-4 max-w-3xl whitespace-pre-line">{o.notes}</p>}
                      {(o.status === 'paid' || o.source === 'manual') && <Progress order={o} write={write} onSaved={revalidate} />}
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
    <section className="mt-6 max-w-3xl rounded-lg border bg-background p-4" aria-label="Project progress">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Project progress</h3>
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
