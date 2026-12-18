import { useId } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { adminBase, adminFetch } from './api'

const pageSizes = [5, 10, 25, 50]

export type TablePage<T> = {
  data: T[]
  current_page: number
  last_page: number
  per_page: number
  total: number
}

function paginationParams(params: URLSearchParams) {
  const page = Number(params.get('page'))
  const size = Number(params.get('per_page'))
  return {
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    size: pageSizes.includes(size) ? size : 10,
  }
}

export function useTablePage<T>(rows: T[]): TablePage<T> {
  const [params] = useSearchParams()
  const { page, size } = paginationParams(params)
  const lastPage = Math.max(1, Math.ceil(rows.length / size))
  const current = Math.min(page, lastPage)

  return {
    data: rows.slice((current - 1) * size, current * size),
    current_page: current,
    last_page: lastPage,
    per_page: size,
    total: rows.length,
  }
}

export async function fetchTablePage<T>(path: string, params: URLSearchParams) {
  const { page, size } = paginationParams(params)
  const query = new URLSearchParams({ page: String(page), per_page: String(size) })
  for (const key of listFilterKeys) {
    const value = params.get(key)
    if (value) query.set(key, value)
  }

  const result = await adminFetch<TablePage<T>>('GET', path + '?' + query)
  if (result.current_page <= result.last_page) return result

  // Deleting the last record on a page can move the last page back.
  query.set('page', String(result.last_page))
  return adminFetch<TablePage<T>>('GET', path + '?' + query)
}

/** URL search params that the list endpoints accept (and the CSV exports reuse). */
const listFilterKeys = ['status', 'q', 'from', 'to'] as const

/** Search box, received-date range and a CSV download of the filtered list. Filters live in the URL. */
export function ListFilters({ exportPath, placeholder }: { exportPath: string; placeholder: string }) {
  const id = useId()
  const [params, setParams] = useSearchParams()
  const exportQuery = new URLSearchParams()
  for (const key of listFilterKeys) {
    const value = params.get(key)
    if (value) exportQuery.set(key, value)
  }

  function set(key: string, value: string) {
    setParams((current) => {
      const next = new URLSearchParams(current)
      next.delete('page')
      if (value) next.set(key, value)
      else next.delete(key)
      return next
    }, { preventScrollReset: true })
  }

  return (
    <form role="search" className="mb-4 flex flex-wrap items-end gap-3" onSubmit={(event) => {
      event.preventDefault()
      set('q', String(new FormData(event.currentTarget).get('q') ?? '').trim())
    }}>
      <div className="grid gap-1.5">
        <label htmlFor={id + 'q'} className="text-xs text-muted-foreground">Search</label>
        <div className="flex gap-2">
          <Input id={id + 'q'} name="q" type="search" defaultValue={params.get('q') ?? ''} placeholder={placeholder} className="w-56" />
          <Button type="submit" variant="outline">Search</Button>
        </div>
      </div>
      <div className="grid gap-1.5">
        <label htmlFor={id + 'from'} className="text-xs text-muted-foreground">From</label>
        <Input id={id + 'from'} type="date" value={params.get('from') ?? ''} max={params.get('to') ?? undefined} onChange={(e) => set('from', e.target.value)} className="w-40" />
      </div>
      <div className="grid gap-1.5">
        <label htmlFor={id + 'to'} className="text-xs text-muted-foreground">To</label>
        <Input id={id + 'to'} type="date" value={params.get('to') ?? ''} min={params.get('from') ?? undefined} onChange={(e) => set('to', e.target.value)} className="w-40" />
      </div>
      {(params.get('q') || params.get('from') || params.get('to')) && (
        <Button type="button" variant="ghost" onClick={() => setParams((current) => {
          const next = new URLSearchParams(current)
          for (const key of ['q', 'from', 'to', 'page']) next.delete(key)
          return next
        })}>Clear</Button>
      )}
      {/* A plain link: the browser downloads the file with the session cookie. */}
      <Button asChild variant="outline" className="ml-auto">
        <a href={adminBase + exportPath + (exportQuery.size ? '?' + exportQuery : '')} download>Export CSV</a>
      </Button>
    </form>
  )
}

export function TablePagination({ page }: { page: Omit<TablePage<unknown>, 'data'> }) {
  const id = useId()
  const [, setParams] = useSearchParams()
  const { current_page: current, last_page: last, per_page: size, total } = page

  function goTo(target: number, perPage = size) {
    setParams((params) => {
      const next = new URLSearchParams(params)
      next.set('page', String(target))
      next.set('per_page', String(perPage))
      return next
    }, { preventScrollReset: true })
  }

  return (
    <nav aria-label="Table pagination" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
      <p aria-live="polite" className="text-muted-foreground">
        {total === 0 ? '0 records' : `${(current - 1) * size + 1}–${Math.min(current * size, total)} of ${total}`}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="text-muted-foreground">Rows per page</label>
        <select id={id} value={size} onChange={(event) => goTo(1, Number(event.target.value))} className="h-8 rounded-md border border-input bg-background px-2">
          {pageSizes.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
        <Button type="button" variant="outline" size="sm" disabled={current <= 1} onClick={() => goTo(current - 1)}>Previous</Button>
        <span className="tabular-nums">Page {current} of {last}</span>
        <Button type="button" variant="outline" size="sm" disabled={current >= last} onClick={() => goTo(current + 1)}>Next</Button>
      </div>
    </nav>
  )
}