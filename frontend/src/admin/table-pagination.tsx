import { useId } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { adminFetch } from './api'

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
  const status = params.get('status')
  if (status) query.set('status', status)

  const result = await adminFetch<TablePage<T>>('GET', path + '?' + query)
  if (result.current_page <= result.last_page) return result

  // Deleting the last record on a page can move the last page back.
  query.set('page', String(result.last_page))
  return adminFetch<TablePage<T>>('GET', path + '?' + query)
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