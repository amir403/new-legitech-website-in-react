import { useLoaderData, type LoaderFunctionArgs } from 'react-router'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { TablePagination, fetchTablePage } from './table-pagination'

export type Activity = { id: number; action: string; area: string; subject: string | null; fields: string | null; created_at: string; user: { id: number; name: string } | null }

export const loader = ({ request }: LoaderFunctionArgs) => fetchTablePage<Activity>('/activity', new URL(request.url).searchParams)

/** "pricing/packages/price" → "Pricing packages price". */
export const areaLabel = (area: string) => (area.charAt(0).toUpperCase() + area.slice(1)).replaceAll('/', ' ').replaceAll('-', ' ')

export function ActivityPage() {
  const page = useLoaderData<typeof loader>()
  return (
    <>
      <h1 className="mb-2 text-2xl font-bold">Activity log <span className="text-base font-normal text-muted-foreground">({page.total})</span></h1>
      <p className="mb-6 text-muted-foreground">Every change made in the admin, newest first. Field names are recorded, never their values.</p>
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Who</TableHead>
              <TableHead>What</TableHead>
              <TableHead className="hidden md:table-cell">Fields</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page.data.length === 0 && (
              <TableRow><TableCell colSpan={4} className="py-10 text-center text-muted-foreground">Nothing has been changed yet.</TableCell></TableRow>
            )}
            {page.data.map((a) => (
              <TableRow key={a.id}>
                <TableCell className="whitespace-nowrap text-muted-foreground">{new Date(a.created_at).toLocaleString()}</TableCell>
                <TableCell>{a.user?.name ?? 'Former user'}</TableCell>
                <TableCell><span className="capitalize">{a.action}</span> · {areaLabel(a.area)} {a.subject && <span className="text-muted-foreground">{a.subject}</span>}</TableCell>
                <TableCell className="hidden max-w-80 truncate text-muted-foreground md:table-cell" title={a.fields ?? undefined}>{a.fields ?? '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <TablePagination page={page} />
    </>
  )
}
