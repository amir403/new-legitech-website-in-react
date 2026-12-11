import { redirect } from 'react-router'

/** Thrown on 422 so forms can show Laravel's messages next to each field. */
export class AdminValidationError extends Error {
  errors: Record<string, string[]>
  constructor(message: string, errors: Record<string, string[]>) {
    super(message)
    this.errors = errors
  }
}

// Laravel sets XSRF-TOKEN on every web response; sending it back as a header satisfies CSRF protection.
const xsrf = () => decodeURIComponent(document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/)?.[1] ?? '')

// The API may be on another subdomain (VITE_API_URL); its session cookie is shared through SESSION_DOMAIN.
export const adminBase = (import.meta.env.VITE_API_URL ?? '/api') + '/admin'

export async function adminFetch<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(adminBase + path, {
    method,
    credentials: 'include',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-XSRF-TOKEN': xsrf() },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  // 401 = not logged in, 419 = session (and CSRF token) expired.
  if (res.status === 401 || res.status === 419) throw redirect('/login')
  if (res.status === 204) return undefined as T
  const json = await res.json().catch(() => ({}))
  if (res.status === 422) throw new AdminValidationError(json.message, json.errors ?? {})
  if (res.status === 403 && (method === 'GET' || method === 'HEAD')) throw new Response(null, { status: 403 })
  if (!res.ok) throw new Error(json.message || `Request failed (${res.status})`)
  return json as T
}

/** Multipart upload (the browser sets the Content-Type boundary). Same error handling as adminFetch. */
export async function adminUpload<T = unknown>(path: string, body: FormData): Promise<T> {
  const res = await fetch(adminBase + path, { method: 'POST', credentials: 'include', headers: { Accept: 'application/json', 'X-XSRF-TOKEN': xsrf() }, body })
  if (res.status === 401 || res.status === 419) throw redirect('/login')
  const json = await res.json().catch(() => ({}))
  if (res.status === 422) throw new AdminValidationError(json.message, json.errors ?? {})
  if (res.status === 413) throw new Error('This file is too large for the server. Images can be up to 5 MB.')
  if (!res.ok) throw new Error(json.message || `Upload failed (${res.status})`)
  return json as T
}

export type Permissions =Partial<Record<string, 'view' | 'manage'>>
export type Admin = { id: number; name: string; email: string; role_id: number | null; permissions: Permissions; two_factor: boolean }

export function canAccess(user: Admin, module: string, write = false) {
  const permission = user.permissions[module]
  return user.role_id === 0 || permission === 'manage' || (!write && permission === 'view')
}

export function apiError(error: unknown) {
  if (error instanceof Response && [301, 302, 303, 307, 308].includes(error.status)) {
    window.location.assign(error.headers.get('Location') ?? '/login')
    return 'Your session has expired.'
  }
  if (error instanceof AdminValidationError) return Object.values(error.errors)[0]?.[0] ?? error.message
  return error instanceof Error ? error.message : 'Request failed.'
}

export const getMe = async () => (await adminFetch<{ data: Admin | null }>('GET', '/me')).data
