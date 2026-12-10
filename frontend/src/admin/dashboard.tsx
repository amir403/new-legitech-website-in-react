import { ActivityIcon, ArrowUpRightIcon, BanknoteIcon, BarChart3Icon, EyeOffIcon, ImageIcon, InboxIcon, LayersIcon, PenLineIcon, SettingsIcon, TagIcon } from 'lucide-react'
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
}

const gbp = (n: number) => '£' + n.toLocaleString('en-GB', { maximumFractionDigits: 0 })

/** Shortcuts to the jobs done most often, shown when the user may do them. */
const quick = [
  { module: 'insights', to: '/admin/insights/new', label: 'Write an insight', icon: PenLineIcon },
  { module: 'services', to: '/admin/services', label: 'Edit services', icon: LayersIcon },
  { module: 'pricing-packages', to: '/admin/pricing-packages', label: 'Edit pricing', icon: TagIcon },
  { module: 'enquiries', to: '/admin/enquiries', label: 'Reply to enquiries', icon: InboxIcon },
  { module: 'media', to: '/admin/media', label: 'Upload images', icon: ImageIcon },
  { module: 'settings', to: '/admin/settings', label: 'Site settings', icon: SettingsIcon },
]

export const loader = () => adminFetch<Overview>('GET', '/dashboard')

export function Dashboard() {
  const { stats, activity, orderStatuses, recent, revenue, drafts } = useLoaderData<typeof loader>()
  const me = useOutletContext<Admin>()
  const peak = Math.max(1, ...activity.flatMap((day) => [day.enquiries, day.orders]))
  const orderTotal = orderStatuses.reduce((sum, row) => sum + row.value, 0)
  return (
    <div className="space-y-7">
      <section className="portal-hero relative overflow-hidden rounded-2xl border p-6 sm:p-9">
        <p className="mb-2 text-sm font-semibold text-[#516700] dark:text-primary">LegiTech.io</p>
        <h1 className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">Dashboard</h1>
        <p className="mt-3 text-muted-foreground">Welcome, {me.name}. Here’s what’s happening across your website.</p>
        <ActivityIcon aria-hidden="true" className="pointer-events-none absolute right-8 top-1/2 hidden size-28 -translate-y-1/2 text-[#6b8500]/20 sm:block dark:text-primary/20" />
      </section>
      {quick.some((q) => canAccess(me, q.module, q.to.endsWith('/new'))) && (
        <nav aria-label="Quick actions" className="flex flex-wrap gap-2">
          {quick.filter((q) => canAccess(me, q.module, q.to.endsWith('/new'))).map(({ to, label, icon: Icon }) => (
            <Link key={to} to={to} className="inline-flex items-center gap-2 rounded-full border bg-card px-4 py-2 text-sm font-medium shadow-sm hover:border-ring">
              <Icon className="size-4" aria-hidden="true" /> {label}
            </Link>
          ))}
        </nav>
      )}
      {(revenue || drafts.length > 0) && (
        <div className="grid gap-4 lg:grid-cols-2">
          {revenue && (
            <section className="rounded-2xl border bg-card p-5 shadow-sm">
              <h2 className="flex items-center gap-2 font-heading text-lg font-bold"><BanknoteIcon className="size-5" aria-hidden="true" /> Revenue</h2>
              <p className="mt-1 text-sm text-muted-foreground">Paid orders. Refunds are not counted.</p>
              <dl className="mt-4 grid grid-cols-3 gap-3">
                {[['This month', gbp(revenue.month)], ['All time', gbp(revenue.total)], ['Paid orders', revenue.orders.toLocaleString()]].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-sm text-muted-foreground">{k}</dt>
                    <dd className="mt-1 font-heading text-2xl font-bold tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          <section className="rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-heading text-lg font-bold"><EyeOffIcon className="size-5" aria-hidden="true" /> Not on the site yet</h2>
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
        </div>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3">
        {stats.map(({ module, label, value }) => {
          const card = <><span className="flex justify-between gap-2 text-sm text-muted-foreground">{label}{canAccess(me, module) && <ArrowUpRightIcon className="size-4 shrink-0" />}</span><strong className="mt-2 block font-heading text-2xl tabular-nums">{value.toLocaleString()}</strong></>
          const style = 'rounded-xl border bg-card p-4 shadow-sm transition motion-safe:hover:-translate-y-0.5'
          return canAccess(me, module)
            ? <Link className={style + ' hover:border-ring'} key={module} to={'/admin/' + module}>{card}</Link>
            : <div className={style} key={module}>{card}</div>
        })}
      </div>
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <section className="rounded-2xl border bg-card p-5 shadow-sm">
          <h2 className="flex items-center gap-2 font-heading text-lg font-bold"><BarChart3Icon className="size-5" /> Website activity</h2>
          <p className="mt-1 text-sm text-muted-foreground">Orders and enquiries over the last 7 days</p>
          <div className="my-4 flex flex-wrap gap-4 text-xs text-muted-foreground"><span><i className="mr-1.5 inline-block size-2 rounded-full bg-[#789b22] dark:bg-primary" />Enquiries</span><span><i className="mr-1.5 inline-block size-2 rounded-full bg-[#469886] dark:bg-[#79cbb9]" />Orders</span></div>
          <div className="grid grid-cols-7 gap-1 sm:gap-3">
            {activity.map((day) => <div key={day.label} className="text-center" aria-label={day.label + ': ' + day.enquiries + ' enquiries, ' + day.orders + ' orders'}>
              <div className="flex h-36 items-end justify-center gap-1 border-b" aria-hidden="true">
                <div title={day.enquiries + ' enquiries'} style={{ height: (day.enquiries / peak * 100) + '%' }} className="w-1/3 min-w-1 max-w-7 rounded-t bg-[#789b22] motion-safe:transition-[height] dark:bg-primary" />
                <div title={day.orders + ' orders'} style={{ height: (day.orders / peak * 100) + '%' }} className="w-1/3 min-w-1 max-w-7 rounded-t bg-[#469886] motion-safe:transition-[height] dark:bg-[#79cbb9]" />
              </div>
              <span className="mt-2 block text-[11px] text-muted-foreground">{day.label}</span>
            </div>)}
          </div>
        </section>
        <section className="rounded-2xl border bg-card p-5 shadow-sm">
          <h2 className="flex items-center gap-2 font-heading text-lg font-bold"><LayersIcon className="size-5" /> Order statuses</h2>
          <div className="mt-5 space-y-4">
            {orderStatuses.map(({ label, value }) => <div key={label}>
              <div className="mb-1 flex justify-between text-sm"><span>{label}</span><strong>{value.toLocaleString()}</strong></div>
              <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-[#789b22] dark:bg-primary" style={{ width: (orderTotal ? value / orderTotal * 100 : 0) + '%' }} /></div>
            </div>)}
          </div>
        </section>
      </div>
      {canAccess(me, 'activity') && (
        <section className="rounded-2xl border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-heading text-lg font-bold">Recent changes</h2>
            <Link to="/admin/activity" className="text-sm underline underline-offset-2">Full activity log</Link>
          </div>
          {recent.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Nothing has been changed yet.</p>
          ) : (
            <ul className="mt-4 divide-y text-sm">
              {recent.map((a) => (
                <li key={a.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5">
                  <span><strong className="font-semibold">{a.user?.name ?? 'Former user'}</strong> {a.action} · {areaLabel(a.area)} {a.subject}</span>
                  <span className="text-muted-foreground">{new Date(a.created_at).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}