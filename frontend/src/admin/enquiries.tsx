import { Fragment, useEffect, useState, type FormEvent } from 'react'
import { useLoaderData, useOutletContext, useRevalidator, useSearchParams, type LoaderFunctionArgs } from 'react-router'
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
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { get } from '@/lib/api'
import { ListFilters, TablePagination, fetchTablePage } from './table-pagination'
import { adminFetch, apiError, canAccess, type Admin } from './api'
import { DetailsShell, Fact, Facts, card, cardTitle } from './details'

type Enquiry = { id: number; name: string; email: string; company: string | null; service: string; budget: string; timeline: string; idea: string; status: string; created_at: string }

// Same keys as App\Models\Enquiry::STATUSES.
const STATUSES = { new: 'New', contacted: 'Contacted', closed: 'Closed' } as const
const ALL = 'all'

export async function loader({ request }: LoaderFunctionArgs) {
  const params = new URL(request.url).searchParams
  const [page, options] = await Promise.all([
    fetchTablePage<Enquiry>('/enquiries', params),
    get<{ services: string[]; budgets: string[]; timelines: string[] }>('/enquiry-options', request.signal),
  ])
  return { page, options }
}

type Note = { id: number; body: string; created_at: string; user_id: number | null; user: { id: number; name: string } | null }

/** Private notes on an enquiry (who called, what was agreed). Loaded when the row is opened. */
function EnquiryNotes({ enquiry, me, write }: { enquiry: Enquiry; me: Admin; write: boolean }) {
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    adminFetch<{ data: Note[] }>('GET', `/enquiries/${enquiry.id}/notes`).then((r) => live && setNotes(r.data), (err) => live && setError(apiError(err)))
    return () => {
      live = false
    }
  }, [enquiry.id])

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    setBusy(true)
    setError('')
    try {
      const { data } = await adminFetch<{ data: Note }>('POST', `/enquiries/${enquiry.id}/notes`, { body: new FormData(form).get('body') })
      setNotes((current) => [data, ...(current ?? [])])
      form.reset()
    } catch (err) {
      setError(apiError(err))
    } finally {
      setBusy(false)
    }
  }

  async function remove(note: Note) {
    try {
      await adminFetch('DELETE', `/enquiries/${enquiry.id}/notes/${note.id}`)
      setNotes((current) => current?.filter((n) => n.id !== note.id) ?? null)
    } catch (err) {
      toast.error(apiError(err))
    }
  }

  return (
    <section className={card} aria-labelledby={`notes-${enquiry.id}`}>
      <h3 id={`notes-${enquiry.id}`} className={cardTitle + ' mb-3'}>Internal notes</h3>
      {write && (
        <form onSubmit={add} className="mb-4 grid gap-2">
          <Label htmlFor={`note-${enquiry.id}`} className="sr-only">Add a note</Label>
          <Textarea id={`note-${enquiry.id}`} name="body" rows={2} maxLength={2000} required placeholder="Add a note for the team, e.g. called on Monday, proposal sent." />
          <Button size="sm" disabled={busy} className="justify-self-start">{busy ? 'Saving…' : 'Add note'}</Button>
        </form>
      )}
      {error && <p role="alert" className="mb-2 text-sm text-destructive">{error}</p>}
      {notes === null && !error && <p className="text-sm text-muted-foreground">Loading notes…</p>}
      {notes?.length === 0 && <p className="text-sm text-muted-foreground">No notes yet.</p>}
      <ul className="grid gap-3">
        {notes?.map((note) => (
          <li key={note.id} className="rounded-lg border bg-background p-3 text-sm">
            <p className="whitespace-pre-line">{note.body}</p>
            <p className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>{note.user?.name ?? 'Former user'} · {new Date(note.created_at).toLocaleString()}</span>
              {write && (note.user_id === me.id || me.role_id === 0) && (
                <button type="button" className="underline underline-offset-2 hover:text-destructive" onClick={() => void remove(note)}>Delete</button>
              )}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Enquiries() {
  const { page, options } = useLoaderData<typeof loader>()
  const me = useOutletContext<Admin>()
  const write = canAccess(me, 'enquiries', true)
  const [params, setParams] = useSearchParams()
  const { revalidate } = useRevalidator()
  const [open, setOpen] = useState<number | null>(null)
  const [editing, setEditing] = useState<Enquiry | 'new' | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const row = editing === 'new' ? null : editing
  function edit(item: Enquiry | 'new' | null) {
    setFormError('')
    setEditing(item)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError('')
    setSaving(true)
    try {
      await adminFetch(row ? 'PUT' : 'POST', row ? '/enquiries/' + row.id : '/enquiries', Object.fromEntries(new FormData(event.currentTarget)))
      edit(null)
      toast.success('Enquiry saved')
      revalidate()
    } catch (error) {
      setFormError(apiError(error))
    } finally {
      setSaving(false)
    }
  }

  async function setStatus(e: Enquiry, status: string) {
    try {
      await adminFetch('PATCH', `/enquiries/${e.id}`, { status })
      toast.success(`Marked as ${STATUSES[status as keyof typeof STATUSES].toLowerCase()}.`)
      revalidate()
    } catch (err) {
      toast.error(apiError(err))
    }
  }

  async function remove(e: Enquiry) {
    try {
      await adminFetch('DELETE', `/enquiries/${e.id}`)
      toast.success('Enquiry deleted.')
      revalidate()
    } catch (err) {
      toast.error(apiError(err))
    }
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">
          Enquiries <span className="text-base font-normal text-muted-foreground">({page.total})</span>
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
      <ListFilters exportPath="/enquiries/export" placeholder="Name, email, company…" />
      {write && <Button className="mb-4" disabled={saving} onClick={() => edit('new')}>Add enquiry</Button>}
      {write && editing && <form key={row?.id ?? 'new'} onSubmit={submit} className="mb-5 grid gap-4 rounded-xl border bg-card p-5 sm:grid-cols-2">
        <h2 className="font-heading font-bold sm:col-span-2">{row ? 'Edit enquiry' : 'Add enquiry'}</h2>
        {(['name', 'email', 'company'] as const).map((key) => <div className="grid gap-2" key={key}>
          <Label htmlFor={'enquiry-' + key} className="capitalize">{key}</Label>
          <Input id={'enquiry-' + key} name={key} type={key === 'email' ? 'email' : 'text'} defaultValue={row?.[key] ?? ''} required={key !== 'company'} />
        </div>)}
        {([['service', options.services], ['budget', options.budgets], ['timeline', options.timelines]] as const).map(([key, choices]) => <div className="grid gap-2" key={key}>
          <Label htmlFor={'enquiry-' + key} className="capitalize">{key}</Label>
          <select id={'enquiry-' + key} name={key} defaultValue={row?.[key] ?? ''} required className="h-9 rounded-md border border-input bg-background px-2 text-sm">
            <option value="" disabled>Select {key}</option>
            {row?.[key] && !choices.includes(row[key]) && <option value={row[key]}>{row[key]}</option>}
            {choices.map((choice) => <option key={choice}>{choice}</option>)}
          </select>
        </div>)}
        <div className="grid gap-2"><Label htmlFor="enquiry-status">Status</Label><select id="enquiry-status" name="status" defaultValue={row?.status ?? 'new'} className="h-9 rounded-md border border-input bg-background px-2 text-sm">{Object.entries(STATUSES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
        <div className="grid gap-2 sm:col-span-2"><Label htmlFor="enquiry-idea">Project details</Label><Textarea id="enquiry-idea" name="idea" defaultValue={row?.idea} minLength={10} maxLength={5000} required /></div>
        {formError && <p role="alert" className="text-sm text-destructive sm:col-span-2">{formError}</p>}
        <div className="flex gap-2 sm:col-span-2"><Button disabled={saving}>Save enquiry</Button><Button type="button" variant="outline" disabled={saving} onClick={() => edit(null)}>Cancel</Button></div>
      </form>}
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>From</TableHead>
              <TableHead className="hidden md:table-cell">Service</TableHead>
              <TableHead className="hidden sm:table-cell">Received</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page.data.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                  No enquiries yet.
                </TableCell>
              </TableRow>
            )}
            {page.data.map((e) => (
              <Fragment key={e.id}>
                <TableRow>
                  <TableCell>
                    <div className="font-medium">{e.name}</div>
                    <a href={`mailto:${e.email}`} className="text-sm text-muted-foreground hover:underline">
                      {e.email}
                    </a>
                  </TableCell>
                  <TableCell className="hidden max-w-56 truncate md:table-cell">{e.service}</TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{new Date(e.created_at).toLocaleString()}</TableCell>
                  <TableCell>
                    {write ? <Select value={e.status} onValueChange={(s) => setStatus(e, s)}>
                      <SelectTrigger size="sm" className="w-32" aria-label={`Status for ${e.name}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(STATUSES).map(([k, label]) => (
                          <SelectItem key={k} value={k}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select> : STATUSES[e.status as keyof typeof STATUSES]}
                  </TableCell>
                  <TableCell className="space-x-2 text-right whitespace-nowrap">
                    <Button variant="outline" size="sm" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? null : e.id)}>
                      {open === e.id ? 'Hide' : 'View'}
                    </Button>
                    {write && <Button variant="outline" size="sm" disabled={saving} onClick={() => edit(e)}>Edit</Button>}
                    {write && <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="destructive" size="sm">
                          Delete
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete the enquiry from {e.name}?</AlertDialogTitle>
                          <AlertDialogDescription>This permanently removes their details. Use this for spam or when they ask to be deleted.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction variant="destructive" onClick={() => remove(e)}>
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>}
                  </TableCell>
                </TableRow>
                {open === e.id && (
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableCell colSpan={5} className="whitespace-normal p-3 sm:p-4">
                      <DetailsShell>
                        <Facts>
                          <Fact label="Email"><a className="underline underline-offset-2" href={`mailto:${e.email}`}>{e.email}</a></Fact>
                          <Fact label="Company">{e.company || 'Not provided'}</Fact>
                          <Fact label="Service">{e.service}</Fact>
                          <Fact label="Budget">{e.budget}</Fact>
                          <Fact label="Timeline">{e.timeline}</Fact>
                          <Fact label="Received">{new Date(e.created_at).toLocaleDateString()}</Fact>
                        </Facts>
                        <div className="grid items-start gap-3 @3xl:grid-cols-2">
                          <section className={card} aria-labelledby={`idea-${e.id}`}>
                            <h3 id={`idea-${e.id}`} className={cardTitle}>Their idea</h3>
                            <p className="mt-3 text-sm whitespace-pre-line">{e.idea}</p>
                            <Button asChild variant="outline" size="sm" className="mt-4 self-start">
                              <a href={`mailto:${e.email}?subject=${encodeURIComponent('Your enquiry to LegiTech.io')}`}>Reply by email</a>
                            </Button>
                          </section>
                          <EnquiryNotes enquiry={e} me={me} write={write} />
                        </div>
                      </DetailsShell>
                    </TableCell>
                  </TableRow>

                )}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </div>
      <TablePagination page={page} />
    </>
  )
}
