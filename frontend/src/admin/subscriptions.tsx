import { useLoaderData, useSearchParams, type LoaderFunctionArgs } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { gbp } from '@/lib/api'
import { day } from '@/lib/order-text'
import { ListFilters, TablePagination, fetchTablePage } from './table-pagination'

type Subscription = {
  id: number
  reference: string
  plan_name: string
  amount: string
  customer_name: string
  customer_email: string
  company: string | null
  status: string
  stripe_subscription_id: string | null
  current_period_end: string | null
  cancel_at: string | null
  ended_at: string | null
}

// Same words as App\Models\Subscription::STATUSES; the filter offers the ones that matter day to day.
const STATUSES: Record<string, string> = { active: 'Active', past_due: 'Payment failed', canceled: 'Ended', pending: 'Awaiting payment', expired: 'Not completed' }
const OTHER: Record<string, string> = { trialing: 'Active', unpaid: 'Payment failed', paused: 'Paused', incomplete: 'Awaiting payment', incomplete_expired: 'Not completed' }
const ALL = 'all'

export const loader = ({ request }: LoaderFunctionArgs) => fetchTablePage<Subscription>('/subscriptions', new URL(request.url).searchParams)

const next = (s: Subscription) => {
  if (s.ended_at) return `Ended ${day(s.ended_at)}`
  if (s.cancel_at) return `Cancelled, ends ${day(s.cancel_at)}`
  return s.current_period_end ? `Renews ${day(s.current_period_end)}` : '–'
}

/** Read-only: customers cancel from their account; refunds and cancelling for someone are done in Stripe. */
export function Subscriptions() {
  const page = useLoaderData<typeof loader>()
  const [params, setParams] = useSearchParams()
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">
          Subscriptions <span className="text-base font-normal text-muted-foreground">({page.total})</span>
        </h1>
        <Select value={params.get('status') ?? ALL} onValueChange={(s) => setParams((current) => {
          const query = new URLSearchParams(current)
          query.delete('page')
          if (s === ALL) query.delete('status')
          else query.set('status', s)
          return query
        })}>
          <SelectTrigger className="w-44" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {Object.entries(STATUSES).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">Customers cancel and change their card from their account. To refund a payment or cancel for someone, search for the Stripe ID in the Stripe Dashboard; this list updates by itself.</p>
      <ListFilters exportPath="/subscriptions/export" placeholder="Reference, customer, plan…" />
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead className="text-right">Monthly</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Next</TableHead>
              <TableHead>Reference</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page.data.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">No subscriptions yet.</TableCell>
              </TableRow>
            )}
            {page.data.map((s) => (
              <TableRow key={s.id}>
                <TableCell>
                  <div className="font-medium">{s.customer_name}</div>
                  <a href={`mailto:${s.customer_email}`} className="text-sm text-muted-foreground hover:underline">{s.customer_email}</a>
                  {s.company && <div className="text-sm text-muted-foreground">{s.company}</div>}
                </TableCell>
                <TableCell>{s.plan_name}</TableCell>
                <TableCell className="text-right tabular-nums">{gbp(Number(s.amount))}</TableCell>
                <TableCell>
                  <Badge variant={['active', 'trialing'].includes(s.status) ? 'default' : ['past_due', 'unpaid'].includes(s.status) ? 'destructive' : 'secondary'}>{STATUSES[s.status] ?? OTHER[s.status] ?? s.status}</Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">{next(s)}</TableCell>
                <TableCell className="font-mono text-xs">
                  {s.reference}
                  {s.stripe_subscription_id && <div className="text-muted-foreground">{s.stripe_subscription_id}</div>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <TablePagination page={page} />
    </>
  )
}
