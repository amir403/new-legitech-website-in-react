import { useState, type FormEvent } from 'react'
import { useLoaderData, useOutletContext, useRevalidator } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PasswordInput } from './password-input'
import { TablePagination, useTablePage } from './table-pagination'
import { adminFetch, apiError, canAccess, type Admin, type Permissions } from './api'
import { ConfirmButton } from './confirm-button'
import { card, cardTitle } from './details'

type Role = { id: number; name: string; permissions: Permissions }
type User = Pick<Admin, 'id' | 'name' | 'email' | 'role_id'> & { role_name: string | null }

export async function usersLoader() {
  const [users, roles] = await Promise.all([
    adminFetch<{ data: User[] }>('GET', '/users'),
    adminFetch<{ data: Pick<Role, 'id' | 'name'>[] }>('GET', '/role-options'),
  ])
  return { users: users.data, roles: roles.data }
}

export const rolesLoader = () => adminFetch<{ data: Role[]; modules: Record<string, string> }>('GET', '/roles')
const selectStyle = 'h-9 rounded-md border border-input bg-background px-2 text-sm'

function useRecordEditor<T extends { id: number; name: string }>(path: string) {
  const [editing, setEditing] = useState<T | 'new' | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const { revalidate } = useRevalidator()

  function edit(record: T | 'new' | null) {
    setError('')
    setEditing(record)
  }

  async function save(body: unknown) {
    setPending(true)
    setError('')
    try {
      const existing = editing && editing !== 'new'
      await adminFetch(existing ? 'PUT' : 'POST', existing ? path + '/' + editing.id : path, body)
      edit(null)
      toast.success('Saved')
      revalidate()
    } catch (err) {
      setError(apiError(err))
    } finally {
      setPending(false)
    }
  }

  async function remove(record: T) {
    setPending(true)
    try {
      await adminFetch('DELETE', path + '/' + record.id)
      if (editing !== 'new' && editing?.id === record.id) edit(null)
      toast.success('Deleted')
      revalidate()
    } catch (err) {
      toast.error(apiError(err))
    } finally {
      setPending(false)
    }
  }

  return { editing, pending, error, edit, save, remove }
}

export function Users() {
  const { users, roles } = useLoaderData<typeof usersLoader>()
  const me = useOutletContext<Admin>()
  const page = useTablePage(users)
  const editor = useRecordEditor<User>('/users')
  const write = canAccess(me, 'users', true)
  const row = editor.editing === 'new' ? null : editor.editing
  const [invite, setInvite] = useState(true)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void editor.save({ ...Object.fromEntries(form), role_id: form.get('role_id') ? Number(form.get('role_id')) : null, ...(row ? {} : { invite }) })
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="font-heading text-2xl font-bold">Users</h1>{write && <Button disabled={editor.pending} onClick={() => editor.edit('new')}>Add user</Button>}</div>
    {write && editor.editing && <form key={row?.id ?? 'new'} onSubmit={submit} className={card + ' gap-4'} aria-labelledby="user-form-title">
      <h2 id="user-form-title" className={cardTitle}>{row ? 'Edit user' : 'Add user'}</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="grid gap-2"><Label htmlFor="user-name">Name</Label><Input id="user-name" name="name" defaultValue={row?.name} required /></div>
        <div className="grid gap-2"><Label htmlFor="user-email">Email</Label><Input id="user-email" name="email" type="email" defaultValue={row?.email} required /></div>
        {!row && <label className="order-last flex items-start gap-2 text-sm sm:col-span-2 xl:col-span-4">
          <input type="checkbox" checked={invite} onChange={(e) => setInvite(e.target.checked)} className="mt-0.5 size-4 accent-primary" />
          <span>Email them an invite to set their own password <span className="text-muted-foreground">(the link works for 3 days)</span></span>
        </label>}
        {(row || !invite) && <div className="grid gap-2"><Label htmlFor="user-password">{row ? 'New password (optional)' : 'Password'}</Label><PasswordInput id="user-password" name="password" autoComplete="new-password" minLength={12} required={!row} /></div>}
        <div className="grid gap-2"><Label htmlFor="user-role">Role</Label><select id="user-role" name="role_id" className={selectStyle} defaultValue={row?.role_id ?? ''}><option value="">Dashboard only</option>{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></div>
      </div>
      {editor.error && <p role="alert" className="text-sm text-destructive">{editor.error}</p>}
      <div className="flex gap-2"><Button disabled={editor.pending}>Save user</Button><Button type="button" variant="outline" disabled={editor.pending} onClick={() => editor.edit(null)}>Cancel</Button></div>
    </form>}
    <div className="rounded-xl border bg-card"><Table><TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Role</TableHead>{write && <TableHead className="text-right">Actions</TableHead>}</TableRow></TableHeader>
      <TableBody>{users.length === 0 && <TableRow><TableCell colSpan={write ? 4 : 3}>No users to display.</TableCell></TableRow>}
        {page.data.map((user) => <TableRow key={user.id}><TableCell className="font-medium">{user.name}</TableCell><TableCell>{user.email}</TableCell><TableCell>{user.role_id === 0 ? 'Super admin' : user.role_name ?? 'Dashboard only'}</TableCell>
          {write && <TableCell className="space-x-2 text-right">{user.role_id !== 0 && user.id !== me.id && <><Button size="sm" variant="outline" disabled={editor.pending} onClick={() => editor.edit(user)}>Edit</Button><ConfirmButton size="sm" variant="destructive" disabled={editor.pending} title={`Delete ${user.name}?`} description="They can no longer sign in to the admin." confirmLabel="Delete" onConfirm={() => void editor.remove(user)}>Delete</ConfirmButton></>}</TableCell>}
        </TableRow>)}
      </TableBody></Table>
    </div>
    <TablePagination page={page} />
  </div>
}

export function Roles() {
  const { data: roles, modules } = useLoaderData<typeof rolesLoader>()
  const me = useOutletContext<Admin>()
  const page = useTablePage([null, ...roles])
  const editor = useRecordEditor<Role>('/roles')
  const write = canAccess(me, 'roles', true)
  const row = editor.editing === 'new' ? null : editor.editing

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const permissions = Object.fromEntries(Object.keys(modules).filter((key) => form.get(key)).map((key) => [key, form.get(key)]))
    void editor.save({ name: form.get('name'), permissions })
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="font-heading text-2xl font-bold">Roles &amp; Rights</h1>{write && <Button disabled={editor.pending} onClick={() => editor.edit('new')}>Add role</Button>}</div>
    <p className="text-sm text-muted-foreground">Every signed-in user can access the dashboard. View allows access to module records, and Manage also enables the available changes.</p>
    {write && editor.editing && <form key={row?.id ?? 'new'} onSubmit={submit} className={card + ' gap-4'} aria-labelledby="role-form-title">
      <h2 id="role-form-title" className={cardTitle}>{row ? 'Edit role' : 'Add role'}</h2>
      <div className="grid max-w-sm gap-2"><Label htmlFor="role-name">Role name</Label><Input id="role-name" name="name" defaultValue={row?.name} required /></div>
      <h3 className="text-sm font-medium">Rights per module</h3>
      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {Object.entries(modules).filter(([module]) => canAccess(me, module)).map(([module, label]) => <div key={module} className="flex items-center justify-between gap-2 rounded-lg border p-2 pl-3">
          <Label htmlFor={'right-' + module}>{label}</Label>
          <select id={'right-' + module} name={module} className={selectStyle} defaultValue={row?.permissions[module] ?? ''}>
            <option value="">No access</option><option value="view">View</option>{canAccess(me, module, true) && <option value="manage">Manage</option>}
          </select>
        </div>)}
      </div>
      {editor.error && <p role="alert" className="text-sm text-destructive">{editor.error}</p>}
      <div className="flex gap-2"><Button disabled={editor.pending}>Save role</Button><Button type="button" variant="outline" disabled={editor.pending} onClick={() => editor.edit(null)}>Cancel</Button></div>
    </form>}
    <div className="rounded-xl border bg-card"><Table><TableHeader><TableRow><TableHead>Role</TableHead><TableHead>Modules</TableHead>{write && <TableHead className="text-right">Actions</TableHead>}</TableRow></TableHeader>
      <TableBody>
        {page.data.map((role) => role === null
          ? <TableRow key="super-admin"><TableCell className="font-medium">Super admin</TableCell><TableCell>Full access</TableCell>{write && <TableCell />}</TableRow>
          : <TableRow key={role.id}><TableCell className="font-medium">{role.name}</TableCell><TableCell className="min-w-40 whitespace-normal text-sm text-muted-foreground">{Object.keys(role.permissions).map((key) => modules[key]).join(', ') || 'Dashboard only'}</TableCell>
          {write && <TableCell className="space-x-2 text-right">{role.id !== me.role_id && <><Button size="sm" variant="outline" disabled={editor.pending} onClick={() => editor.edit(role)}>Edit</Button><ConfirmButton size="sm" variant="destructive" disabled={editor.pending} title={`Delete the ${role.name} role?`} confirmLabel="Delete" onConfirm={() => void editor.remove(role)}>Delete</ConfirmButton></>}</TableCell>}
        </TableRow>)}
      </TableBody></Table>
    </div>
    <TablePagination page={page} />
  </div>
}