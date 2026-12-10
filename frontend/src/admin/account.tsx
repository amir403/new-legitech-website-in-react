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
    {!password && <TwoFactor user={user} />}
  </div>
}

/** Turn two-factor sign-in on (scan or type the key into an authenticator app, then confirm a code) or off. */
function TwoFactor({ user }: { user: Admin }) {
  const { revalidate } = useRevalidator()
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(event: FormEvent<HTMLFormElement>, step: 'start' | 'confirm' | 'disable') {
    event.preventDefault()
    const form = event.currentTarget
    const d = Object.fromEntries(new FormData(form))
    setBusy(true)
    setError('')
    try {
      if (step === 'start') {
        setSetup((await adminFetch<{ data: { secret: string; uri: string } }>('POST', '/two-factor', d)).data)
      } else {
        await adminFetch(step === 'confirm' ? 'POST' : 'DELETE', step === 'confirm' ? '/two-factor/confirm' : '/two-factor', d)
        setSetup(null)
        toast.success(step === 'confirm' ? 'Two-factor sign-in is on' : 'Two-factor sign-in is off')
        revalidate()
      }
      form.reset()
    } catch (err) {
      setError(apiError(err))
    } finally {
      setBusy(false)
    }
  }

  const passwordField = (id: string) => (
    <div className="grid gap-2"><Label htmlFor={id}>Current password</Label><PasswordInput id={id} name="current_password" autoComplete="current-password" required /></div>
  )

  return (
    <section className="mt-8 grid gap-4 rounded-xl border bg-card p-6" aria-labelledby="two-factor-title">
      <div>
        <h2 id="two-factor-title" className="font-heading text-lg font-bold">Two-factor sign-in</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {user.two_factor
            ? 'On. Signing in needs your password and a code from your authenticator app.'
            : 'Off. Add a second step to signing in with an authenticator app such as Google Authenticator, Microsoft Authenticator or 1Password.'}
        </p>
      </div>
      {user.two_factor ? (
        <form onSubmit={(e) => void run(e, 'disable')} className="grid gap-4">
          {passwordField('tf-disable-password')}
          <Button variant="outline" disabled={busy} className="justify-self-start">Turn off</Button>
        </form>
      ) : setup ? (
        <form onSubmit={(e) => void run(e, 'confirm')} className="grid gap-4">
          <ol className="grid list-decimal gap-2 pl-5 text-sm">
            <li>
              In your authenticator app, add an account and enter this key:
              <code className="mt-1 block w-fit rounded bg-muted px-2 py-1 font-mono tracking-wider select-all">{setup.secret.match(/.{1,4}/g)?.join(' ')}</code>
              On your phone you can <a className="underline underline-offset-2" href={setup.uri}>open it in your authenticator app</a> instead.
            </li>
            <li>Enter the 6-digit code the app shows.</li>
          </ol>
          <div className="grid gap-2">
            <Label htmlFor="tf-code">Code</Label>
            <Input id="tf-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required className="w-40" />
          </div>
          <Button disabled={busy} className="justify-self-start">Turn on</Button>
        </form>
      ) : (
        <form onSubmit={(e) => void run(e, 'start')} className="grid gap-4">
          {passwordField('tf-start-password')}
          <Button variant="outline" disabled={busy} className="justify-self-start">Set up two-factor sign-in</Button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </section>
  )
}