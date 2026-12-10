import { useState, type FormEvent } from 'react'
import { useLocation, useOutletContext, useRevalidator } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordInput } from './password-input'
import { adminFetch, apiError, type Admin } from './api'

export function Account() {
  const user = useOutletContext<Admin>()
  const password = useLocation().pathname.endsWith('/password')
  const { revalidate } = useRevalidator()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    setError('')
    setSaving(true)
    try {
      await adminFetch('PATCH', password ? '/password' : '/profile', Object.fromEntries(new FormData(form)))
      form.reset()
      toast.success(password ? 'Password updated' : 'Profile saved')
      revalidate()
    } catch (err) {
      setError(apiError(err))
    } finally {
      setSaving(false)
    }
  }

  return <div className="max-w-xl">
    <h1 className="mb-6 font-heading text-2xl font-bold">{password ? 'Change password' : 'My profile'}</h1>
    <form key={String(password) + user.name + user.email} onSubmit={submit} className="grid gap-5 rounded-xl border bg-card p-6">
      {!password && <>
        <div className="grid gap-2"><Label htmlFor="name">Name</Label><Input id="name" name="name" autoComplete="name" defaultValue={user.name} required /></div>
        <div className="grid gap-2"><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" autoComplete="email" defaultValue={user.email} required /></div>
      </>}
      <div className="grid gap-2"><Label htmlFor="current_password">Current password</Label><PasswordInput id="current_password" name="current_password" autoComplete="current-password" required /></div>
      {password && <>
        <div className="grid gap-2"><Label htmlFor="new_password">New password</Label><PasswordInput id="new_password" name="password" autoComplete="new-password" minLength={12} required /></div>
        <div className="grid gap-2"><Label htmlFor="confirmation">Confirm new password</Label><PasswordInput id="confirmation" name="password_confirmation" autoComplete="new-password" minLength={12} required /></div>
      </>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button disabled={saving} className="justify-self-start">{saving ? 'Saving…' : 'Save changes'}</Button>
    </form>
  </div>
}