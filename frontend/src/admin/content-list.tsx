import { useEffect, useRef, useState } from 'react'
import { GripVerticalIcon } from 'lucide-react'
import { Link, useLoaderData, useOutletContext, useRevalidator, type LoaderFunctionArgs } from 'react-router'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { adminFetch, apiError, canAccess, type Admin } from './api'
import { TablePagination, useTablePage } from './table-pagination'
import { apiPath, findType } from './content-types'

export type Row = { id: number; slug: string; is_published?: boolean; is_active?: boolean; published_at?: string | null; sort_order?: number } & Record<string, unknown>

export async function loader({ params }: LoaderFunctionArgs) {
  const type = findType(params.type)
  if (!type) throw new Response(null, { status: 404 })
  return { typeKey: type.key, rows: (await adminFetch<{ data: Row[] }>('GET', apiPath(type))).data }
}

const short = (iso: unknown) => new Date(String(iso)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

function status(row: Row) {
  if (!('published_at' in row) && !('is_published' in row) && !('is_active' in row)) return '—'
  if ('is_published' in row) return row.is_published ? 'Published' : 'Hidden'
  if ('is_active' in row) return row.is_active ? 'Published' : 'Hidden'
  if (!row.published_at) return 'Draft'
  return new Date(row.published_at) > new Date() ? `Scheduled · ${short(row.published_at)}` : 'Published'
}

export function ContentList() {
  const { typeKey, rows } = useLoaderData<typeof loader>()
  const type = findType(typeKey)!
  const write = canAccess(useOutletContext<Admin>(), typeKey, true)
  const { revalidate } = useRevalidator()
  // Lists ordered by sort_order can be dragged (or moved with the arrow keys on the handle). Pricing orders within a category, insights by date.
  const sortable = write && !type.group && 'sort_order' in type.empty
  const [order, setOrder] = useState(rows)
  const [loaded, setLoaded] = useState(rows)
  if (loaded !== rows) {
    // Fresh data from the server (after a save or a delete) replaces the local order.
    setLoaded(rows)
    setOrder(rows)
  }
  const latest = useRef(order)
  useEffect(() => {
    latest.current = order
  }, [order])
  const [dragging, setDragging] = useState<number | null>(null)
  const page = useTablePage(order)

  const moved = (list: Row[], id: number, to: number) => {
    const from = list.findIndex((r) => r.id === id)
    if (from < 0 || to < 0 || to >= list.length || from === to) return list
    const next = [...list]
    next.splice(to, 0, ...next.splice(from, 1))
    return next
  }

  async function saveOrder(list: Row[]) {
    if (list.every((r, i) => r.id === rows[i]?.id)) return
    try {
      await adminFetch('POST', `${apiPath(type)}/reorder`, { ids: list.map((r) => r.id) })
      toast.success('New order saved.')
      revalidate()
    } catch (e) {
      toast.error(apiError(e))
      setOrder(rows)
    }
  }

  async function remove(row: Row) {
    try {
      await adminFetch('DELETE', `${apiPath(type)}/${row.id}`)
      toast.success(`Deleted “${String(row[type.title])}”.`)
      revalidate()
    } catch (e) {
      toast.error(apiError(e))
    }
  }

  return (
    <>
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">{type.label}</h1>
        {write && <Button asChild>
          <Link to={`/admin/${type.key}/new`}>New {type.singular}</Link>
        </Button>}

      </div>
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              {sortable && <TableHead className="w-10"><span className="sr-only">Order</span></TableHead>}
              <TableHead>{type.title === 'title' ? 'Title' : type.title === 'code' ? 'Code' : 'Name'}</TableHead>
              <TableHead className="hidden md:table-cell">{type.metaLabel ?? (type.meta ? 'Category · price' : 'Slug')}</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={sortable ? 5 : 4} className="py-10 text-center text-muted-foreground">
                  Nothing here yet.
                </TableCell>
              </TableRow>
            )}
            {page.data.map((row) => (
              <TableRow
                key={row.id}
                className={dragging === row.id ? 'opacity-50' : undefined}
                {...(sortable && {
                  onDragOver: (e: React.DragEvent) => {
                    if (dragging === null) return
                    e.preventDefault()
                    if (dragging !== row.id) setOrder((list) => moved(list, dragging, list.findIndex((r) => r.id === row.id)))
                  },
                  onDrop: (e: React.DragEvent) => e.preventDefault(),
                })}
              >
                {sortable && (
                  <TableCell className="w-10 pr-0">
                    <button
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move'
                        e.dataTransfer.setData('text/plain', String(row.id))
                        const tr = e.currentTarget.closest('tr')
                        if (tr) e.dataTransfer.setDragImage(tr, 16, 16)
                        setDragging(row.id)
                      }}
                      onDragEnd={() => {
                        setDragging(null)
                        void saveOrder(latest.current)
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                        e.preventDefault()
                        const at = order.findIndex((r) => r.id === row.id)
                        const next = moved(order, row.id, at + (e.key === 'ArrowUp' ? -1 : 1))
                        setOrder(next)
                        void saveOrder(next)
                      }}
                      className="flex size-8 cursor-grab items-center justify-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing"
                      aria-label={`Reorder ${String(row[type.title])}: drag, or press the up and down arrow keys`}
                    >
                      <GripVerticalIcon className="size-4" aria-hidden="true" />
                    </button>
                  </TableCell>
                )}
                <TableCell className="font-medium">
                  <Link to={`/admin/${type.key}/${row.id}`} className="hover:underline">
                    {String(row[type.title])}
                  </Link>
                </TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">{type.meta ? type.meta(row) : row.slug}</TableCell>
                <TableCell>
                  <Badge variant={status(row) === 'Published' ? 'default' : status(row).startsWith('Scheduled') ? 'outline' : 'secondary'}>{status(row)}</Badge>
                </TableCell>
                <TableCell className="space-x-2 text-right">
                  <Button asChild variant="outline" size="sm">
                    <Link to={`/admin/${type.key}/${row.id}`}>{write ? 'Edit' : 'View'}</Link>
                  </Button>
                  {write && (
                    <Button asChild variant="ghost" size="sm">
                      <Link to={`/admin/${type.key}/new?from=${row.id}`} aria-label={`Copy “${String(row[type.title])}” as a new ${type.singular}`}>
                        Copy
                      </Link>
                    </Button>
                  )}
                  {write && <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="destructive" size="sm">
                        Delete
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete “{String(row[type.title])}”?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This removes it from the website and cannot be undone. To hide it temporarily, switch it off in the edit form instead.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction variant="destructive" onClick={() => remove(row)}>
                          Delete
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>}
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
