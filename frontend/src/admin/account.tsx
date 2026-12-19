import { useState, type FormEvent } from 'react'
import { useLocation, useOutletContext, useRevalidator } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordInput } from './password-input'
import { adminFetch, apiError, type Admin } from './api'
import { card, cardTitle } from './details'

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

  const initials = user.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()
  const role = user.role_id === 0 ? 'Super admin' : user.role_id ? 'Team member' : 'Dashboard only'

  return <div className="max-w-6xl space-y-4">
    <header className="flex flex-wrap items-center gap-4">
      <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary font-heading text-lg font-bold text-primary-foreground" aria-hidden="true">{initials}</span>
      <div className="min-w-0">
        <h1 className="font-heading text-2xl font-bold">{password ? 'Change password' : 'My profile'}</h1>
        <p className="truncate text-sm text-muted-foreground">{user.name} · {user.email} · {role}</p>
      </div>
    </header>
    <div className={'grid items-start gap-4 ' + (password ? 'max-w-2xl' : 'lg:grid-cols-2')}>
      <form key={String(password) + user.name + user.email} onSubmit={submit} className={card + ' gap-4'} aria-labelledby="account-title">
        <h2 id="account-title" className={cardTitle}>{password ? 'New password' : 'Your details'}</h2>
        {!password && <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2"><Label htmlFor="name">Name</Label><Input id="name" name="name" autoComplete="name" defaultValue={user.name} required /></div>
          <div className="grid gap-2"><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" autoComplete="email" defaultValue={user.email} required /></div>
        </div>}
        {password && <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2"><Label htmlFor="new_password">New password</Label><PasswordInput id="new_password" name="password" autoComplete="new-password" minLength={12} required /></div>
          <div className="grid gap-2"><Label htmlFor="confirmation">Confirm new password</Label><PasswordInput id="confirmation" name="password_confirmation" autoComplete="new-password" minLength={12} required /></div>
          <p className="text-xs text-muted-foreground sm:col-span-2">At least 12 characters.</p>
        </div>}
        <div className="grid gap-2 border-t pt-4">
          <Label htmlFor="current_password">Current password</Label>
          <PasswordInput id="current_password" name="current_password" autoComplete="current-password" required />
          <p className="text-xs text-muted-foreground">Needed to confirm it is you.</p>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button disabled={saving} className="self-start">{saving ? 'Saving…' : password ? 'Update password' : 'Save changes'}</Button>
      </form>
      {!password && <TwoFactor user={user} />}
    </div>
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
    <section className={card + ' gap-4'} aria-labelledby="two-factor-title">
      <div>
        <div className="flex items-center justify-between gap-3">
          <h2 id="two-factor-title" className={cardTitle}>Two-factor sign-in</h2>
          <span className={'rounded-full px-2.5 py-0.5 text-xs font-semibold ' + (user.two_factor ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>{user.two_factor ? 'On' : 'Off'}</span>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {user.two_factor
            ? 'Signing in needs your password and a code from your authenticator app.'
            : 'Add a second step to signing in with an authenticator app such as Google Authenticator, Microsoft Authenticator or 1Password.'}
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