import { useState, type FormEvent } from 'react'
import { Link, redirect, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PasswordInput } from './password-input'
import { adminFetch, apiError, getMe } from './api'

export async function loader() {
  if (await getMe()) throw redirect('/admin')
  return null
}

export function Login() {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // After a correct password, accounts with two-factor on are asked for their authenticator code.
  const [needsCode, setNeedsCode] = useState(false)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      if (needsCode) {
        await adminFetch('POST', '/login/two-factor', { code: d.get('code') })
        navigate('/admin')
        return
      }
      const res = await adminFetch<{ two_factor?: boolean }>('POST', '/login', { email: d.get('email'), password: d.get('password'), remember: d.get('remember') === 'on' })
      if (res.two_factor) setNeedsCode(true)
      else navigate('/admin')
    } catch (err) {
      setError(apiError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen place-items-center portal-login p-4 text-foreground">
      <title>Admin login | LegiTech.io</title>
      <meta name="robots" content="noindex" />
      <Card className="w-full max-w-sm rounded-2xl shadow-xl">
        <CardHeader>
          <CardTitle className="text-xl">LegiTech.io</CardTitle>
          <CardDescription>Sign in to the admin portal.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="grid gap-4">
            {needsCode ? (
              <div className="grid gap-2">
                <Label htmlFor="code">Authenticator code</Label>
                <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus />
                <p className="text-sm text-muted-foreground">Open your authenticator app and enter the 6-digit code for LegiTech.io.</p>
              </div>
            ) : (
              <>
                <div className="grid gap-2">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
                </div>
                <div className="grid gap-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <Label htmlFor="password">Password</Label>
                    <Link to="/forgot-password" className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground">Forgot password?</Link>
                  </div>
                  <PasswordInput id="password" name="password" autoComplete="current-password" required />
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox id="remember" name="remember" />
                  <Label htmlFor="remember" className="font-normal">
                    Keep me signed in
                  </Label>
                </div>
              </>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy}>
              {busy ? 'Signing in…' : needsCode ? 'Verify and sign in' : 'Sign in'}
            </Button>
            {needsCode && (
              <button type="button" className="text-sm text-muted-foreground underline underline-offset-2" onClick={() => { setNeedsCode(false); setError('') }}>
                Use a different account
              </button>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
