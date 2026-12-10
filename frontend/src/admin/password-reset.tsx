import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordInput } from './password-input'
import { adminFetch, apiError, getMe } from './api'

/** Any admin API call sets the XSRF-TOKEN cookie that the POST below needs. */
export const loader = async () => {
  await getMe()
  return null
}

function Shell({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center portal-login p-4 text-foreground">
      <title>{`${title} | LegiTech.io`}</title>
      <meta name="robots" content="noindex" />
      <Card className="w-full max-w-sm rounded-2xl shadow-xl">
        <CardHeader>
          <CardTitle className="text-xl">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </div>
  )
}

/** /forgot-password: emails a reset link. The answer is the same whether or not the account exists. */
export function ForgotPassword() {
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await adminFetch<{ message: string }>('POST', '/forgot-password', { email: new FormData(event.currentTarget).get('email') })
      setMessage(res.message)
    } catch (err) {
      setError(apiError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell title="Reset your password" description="Enter your admin email and we will send you a link to set a new password.">
      {message ? (
        <p role="status" className="text-sm">{message}</p>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</Button>
        </form>
      )}
      <Link to="/login" className="mt-4 inline-block text-sm underline underline-offset-2">Back to sign in</Link>
    </Shell>
  )
}

/** /reset-password?token=…&email=…(&invite=1): sets a password from an emailed reset link or an invite. */
export function ResetPassword() {
  const [params] = useSearchParams()
  const invite = params.get('invite') === '1'
  const [done, setDone] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const d = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const res = await adminFetch<{ message: string }>('POST', '/reset-password', {
        token: params.get('token'), email: params.get('email'), invite, password: d.get('password'), password_confirmation: d.get('password_confirmation'),
      })
      setDone(res.message)
    } catch (err) {
      setError(apiError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell title={invite ? 'Welcome to the admin' : 'Choose a new password'} description={`For ${params.get('email') ?? 'your account'}. At least 12 characters.`}>
      {done ? (
        <div className="grid gap-4">
          <p role="status" className="text-sm">{done}</p>
          <Button asChild><Link to="/login">Sign in</Link></Button>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="password">New password</Label>
            <PasswordInput id="password" name="password" autoComplete="new-password" minLength={12} required autoFocus />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password_confirmation">Confirm new password</Label>
            <PasswordInput id="password_confirmation" name="password_confirmation" autoComplete="new-password" minLength={12} required />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button disabled={busy || !params.get('token')}>{busy ? 'Saving…' : 'Set password'}</Button>
          {!params.get('token') && <p className="text-sm text-destructive">This link is incomplete. Open the link from your email again.</p>}
        </form>
      )}
    </Shell>
  )
}
