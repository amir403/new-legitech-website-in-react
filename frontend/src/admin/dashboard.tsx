import type { ReactNode } from 'react'
import { AlertTriangleIcon, ArrowUpRightIcon, BanknoteIcon, BarChart3Icon, ClockIcon, EyeOffIcon, HistoryIcon, ImageIcon, InboxIcon, LayersIcon, PackageIcon, PenLineIcon, ReceiptIcon, SettingsIcon, ShoppingBagIcon, TagIcon } from 'lucide-react'
import { Link, useLoaderData, useOutletContext } from 'react-router'
import { adminFetch, canAccess, type Admin } from './api'
import { areaLabel, type Activity } from './activity'

type Overview = {
  stats: { module: string; label: string; value: number }[]
  activity: { label: string; enquiries: number; orders: number }[]
  orderStatuses: { label: string; value: number }[]
  recent: Activity[]
  /** Paid orders only; null without access to orders. */
  revenue: { month: number; total: number; orders: number } | null
  drafts: { module: string; label: string; value: number; note: 'hidden' | 'drafts' | 'scheduled' }[]
  /** Paid orders not yet delivered, soonest due first; null without access to orders. */
  inProgress: { count: number; overdue: number; items: { id: number; reference: string; customer_name: string; item_name: string; stage: string; due_date: string | null }[] } | null
  /** Enquiries still marked new; null without access to enquiries. */
  newEnquiries: { count: number; items: { id: number; name: string; company: string | null; service: string; created_at: string }[] } | null
}

const gbp = (n: number) => '£' + n.toLocaleString('en-GB', { maximumFractionDigits: 0 })
const today = () => new Date().toISOString().slice(0, 10)
const shortDate = (d: string) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

/** Shortcuts to the jobs done most often, shown when the user may do them. */
const quick = [
  { module: 'shop-products', to: '/admin/shop-products/new', label: 'Add product', icon: ShoppingBagIcon },
  { module: 'insights', to: '/admin/insights/new', label: 'Write an insight', icon: PenLineIcon },
  { module: 'pricing-packages', to: '/admin/pricing-packages', label: 'Edit pricing', icon: TagIcon },
  { module: 'media', to: '/admin/media', label: 'Upload images', icon: ImageIcon },
  { module: 'settings', to: '/admin/settings', label: 'Site settings', icon: SettingsIcon },
]

const panel = 'rounded-xl border bg-card p-5 shadow-xs'

function PanelHead({ icon: Icon, title, link }: { icon: typeof InboxIcon; title: string; link?: { to: string; label: string } }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 font-heading text-base font-bold"><Icon className="size-4 text-muted-foreground" aria-hidden="true" /> {title}</h2>
      {link && <Link to={link.to} className="text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">{link.label}</Link>}
    </div>
  )
}

/** A headline number at the top of the dashboard. */
function Kpi({ icon: Icon, label, value, note, to, alert }: { icon: typeof InboxIcon; label: string; value: string; note?: ReactNode; to?: string; alert?: boolean }) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        {label}
        <span className={'grid size-8 place-items-center rounded-lg ' + (alert ? 'bg-destructive/10 text-destructive' : 'bg-primary/15 text-[#516700] dark:text-primary')}><Icon className="size-4" aria-hidden="true" /></span>
      </span>
      <strong className="mt-1 block font-heading text-3xl font-extrabold tabular-nums">{value}</strong>
      {note && <span className="mt-1 block text-xs text-muted-foreground">{note}</span>}
    </>
  )
  const style = panel + ' block transition motion-safe:hover:-translate-y-0.5'
  return to ? <Link to={to} className={style + ' hover:border-ring'}>{body}</Link> : <div className={style}>{body}</div>
}

export const loader = () => adminFetch<Overview>('GET', '/dashboard')

export function Dashboard() {
  const { stats, activity, orderStatuses, recent, revenue, drafts, inProgress, newEnquiries } = useLoaderData<typeof loader>()
  const me = useOutletContext<Admin>()
  const peak = Math.max(1, ...activity.flatMap((day) => [day.enquiries, day.orders]))
  const orderTotal = orderStatuses.reduce((sum, row) => sum + row.value, 0)
  const shortcuts = quick.filter((q) => canAccess(me, q.module, q.to.endsWith('/new')))
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="font-heading text-2xl font-extrabold tracking-tight sm:text-3xl">{greeting}, {me.name.split(' ')[0]}</h1>
        </div>
        {shortcuts.length > 0 && (
          <nav aria-label="Quick actions" className="flex flex-wrap gap-2">
            {shortcuts.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} className="inline-flex h-9 items-center gap-2 rounded-lg border bg-card px-3 text-sm font-medium shadow-xs hover:border-ring">
                <Icon className="size-4" aria-hidden="true" /> {label}
              </Link>
            ))}
          </nav>
        )}
      </header>

      {(revenue || inProgress || newEnquiries) && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-3">
          {revenue && <Kpi icon={BanknoteIcon} label="Revenue this month" value={gbp(revenue.month)} note={`${gbp(revenue.total)} all time`} />}
          {inProgress && <Kpi icon={inProgress.overdue ? AlertTriangleIcon : PackageIcon} alert={inProgress.overdue > 0} label="Orders in progress" value={String(inProgress.count)} note={inProgress.overdue ? `${inProgress.overdue} past the due date` : 'Paid, not yet delivered'} to="/admin/orders?status=paid" />}
          {newEnquiries && <Kpi icon={InboxIcon} label="New enquiries" value={String(newEnquiries.count)} note="Not yet contacted" to="/admin/enquiries?status=new" />}
          {revenue && <Kpi icon={ReceiptIcon} label="Paid orders" value={revenue.orders.toLocaleString()} note="Refunds not counted" to="/admin/orders" />}
        </div>
      )}

      {(inProgress || newEnquiries) && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {inProgress && (
            <section className={panel} aria-labelledby="dash-progress">
              <div id="dash-progress"><PanelHead icon={ClockIcon} title="Orders to deliver" link={{ to: '/admin/orders?status=paid', label: 'All orders' }} /></div>
              {inProgress.items.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">Nothing waiting. Every paid order is delivered.</p>
              ) : (
                <ul className="mt-3 divide-y text-sm">
                  {inProgress.items.map((o) => {
                    const late = !!o.due_date && o.due_date < today()
                    return (
                      <li key={o.id}>
                        <Link to={`/admin/orders?q=${encodeURIComponent(o.reference)}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 py-2.5 hover:text-foreground">
                          <span className="truncate font-medium">{o.item_name}</span>
                          <span className={'text-xs tabular-nums ' + (late ? 'font-semibold text-destructive' : 'text-muted-foreground')}>{o.due_date ? (late ? 'Overdue · ' : 'Due ') + shortDate(o.due_date) : 'No due date'}</span>
                          <span className="truncate text-xs text-muted-foreground">{o.customer_name} · <span className="font-mono">{o.reference}</span></span>
                          <span className="justify-self-end rounded-full bg-muted px-2 py-0.5 text-xs">{o.stage}</span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )}
          {newEnquiries && (
            <section className={panel} aria-labelledby="dash-enquiries">
              <div id="dash-enquiries"><PanelHead icon={InboxIcon} title="New enquiries" link={{ to: '/admin/enquiries?status=new', label: 'All enquiries' }} /></div>
              {newEnquiries.items.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">You are all caught up.</p>
              ) : (
                <ul className="mt-3 divide-y text-sm">
                  {newEnquiries.items.map((e) => (
                    <li key={e.id}>
                      <Link to={`/admin/enquiries?q=${encodeURIComponent(e.name)}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 py-2.5">
                        <span className="truncate font-medium">{e.name}{e.company && <span className="font-normal text-muted-foreground"> · {e.company}</span>}</span>
                        <span className="text-xs text-muted-foreground tabular-nums">{shortDate(e.created_at)}</span>
                        <span className="col-span-2 truncate text-xs text-muted-foreground">{e.service}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <section className={panel} aria-labelledby="dash-activity">
          <div id="dash-activity"><PanelHead icon={BarChart3Icon} title="Last 7 days" /></div>
          <div className="my-3 flex flex-wrap gap-4 text-xs text-muted-foreground"><span><i className="mr-1.5 inline-block size-2 rounded-full bg-[#789b22] dark:bg-primary" />Enquiries</span><span><i className="mr-1.5 inline-block size-2 rounded-full bg-[#469886] dark:bg-[#79cbb9]" />Orders</span></div>
          <div className="grid grid-cols-7 gap-1 sm:gap-3">
            {activity.map((day) => <div key={day.label} className="text-center" aria-label={day.label + ': ' + day.enquiries + ' enquiries, ' + day.orders + ' orders'}>
              <div className="flex h-32 items-end justify-center gap-1 border-b" aria-hidden="true">
                <div title={day.enquiries + ' enquiries'} style={{ height: (day.enquiries / peak * 100) + '%' }} className="w-1/3 min-w-1 max-w-7 rounded-t bg-[#789b22] motion-safe:transition-[height] dark:bg-primary" />
                <div title={day.orders + ' orders'} style={{ height: (day.orders / peak * 100) + '%' }} className="w-1/3 min-w-1 max-w-7 rounded-t bg-[#469886] motion-safe:transition-[height] dark:bg-[#79cbb9]" />
              </div>
              <span className="mt-2 block text-[11px] text-muted-foreground">{day.label}</span>
            </div>)}
          </div>
        </section>
        <section className={panel} aria-labelledby="dash-statuses">
          <div id="dash-statuses"><PanelHead icon={LayersIcon} title="Order statuses" /></div>
          <div className="mt-4 space-y-3.5">
            {orderStatuses.map(({ label, value }) => <div key={label}>
              <div className="mb-1 flex justify-between text-sm"><span>{label}</span><strong className="tabular-nums">{value.toLocaleString()}</strong></div>
              <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-[#789b22] dark:bg-primary" style={{ width: (orderTotal ? value / orderTotal * 100 : 0) + '%' }} /></div>
            </div>)}
          </div>
        </section>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className={panel} aria-labelledby="dash-drafts">
          <div id="dash-drafts"><PanelHead icon={EyeOffIcon} title="Not on the site yet" /></div>
          {drafts.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Everything is published.</p>
          ) : (
            <ul className="mt-3 divide-y text-sm">
              {drafts.map((d) => (
                <li key={d.module + d.note}>
                  <Link to={'/admin/' + d.module} className="flex justify-between gap-3 py-2.5 hover:underline">
                    <span>{d.label} <span className="text-muted-foreground">· {d.note}</span></span>
                    <strong className="tabular-nums">{d.value}</strong>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        {canAccess(me, 'activity') && (
          <section className={panel} aria-labelledby="dash-recent">
            <div id="dash-recent"><PanelHead icon={HistoryIcon} title="Recent changes" link={{ to: '/admin/activity', label: 'Activity log' }} /></div>
            {recent.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Nothing has been changed yet.</p>
            ) : (
              <ul className="mt-3 divide-y text-sm">
                {recent.slice(0, 6).map((a) => (
                  <li key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-2.5">
                    <span className="truncate"><strong className="font-semibold">{a.user?.name ?? 'Former user'}</strong> {a.action} · {areaLabel(a.area)} {a.subject}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{shortDate(a.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      <section aria-labelledby="dash-content">
        <h2 id="dash-content" className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Content</h2>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,9rem),1fr))] gap-2">
          {stats.map(({ module, label, value }) => {
            const body = <><span className="flex justify-between gap-2 text-xs text-muted-foreground">{label}{canAccess(me, module) && <ArrowUpRightIcon className="size-3.5 shrink-0" aria-hidden="true" />}</span><strong className="mt-1 block font-heading text-xl tabular-nums">{value.toLocaleString()}</strong></>
            const style = 'rounded-lg border bg-card px-3 py-2.5 transition'
            return canAccess(me, module)
              ? <Link className={style + ' hover:border-ring'} key={module} to={'/admin/' + module}>{body}</Link>
              : <div className={style} key={module}>{body}</div>
          })}
        </div>
      </section>
    </div>
  )
}
