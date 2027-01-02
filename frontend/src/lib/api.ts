import { data } from 'react-router'

/** A tile on the service page. `icon` is a name from lib/tile-icons.ts. */
export type Tile = { heading: string; body: string; icon?: string | null }

export type Service = {
  slug: string
  number: string
  icon: string
  name: string
  summary: string
  hero_title: string
  heading: string
  body: string
    features: Tile[]
  deliverables: Tile[]
  related: { slug: string; name: string; summary: string; number: string }[]
  seo_title?: string | null
  seo_description?: string | null
}

export type Insight = {
  slug: string
  category: string
  read_minutes: number
  title: string
  intro: string
  teaser_art: string | null
  /** Optional photo from the media library; replaces the illustration when set. */
  cover_image: string | null
  sections: { heading: string; body: string }[]
  /** Empty only in an admin preview of a draft. */
  published_at: string
  seo_title?: string | null
  seo_description?: string | null
}

export type WorkConcept = {
  slug: string
  name: string
  tags: string
  title: string
  summary: string
  opportunity: string
  includes: string[]
}

/** Api\ContentController@settings: the public fields of Admin → Site settings. Empty ones are null. */
export type SiteSettings = Partial<Record<'company_name' | 'footer_tagline' | 'availability' | 'contact_email' | 'phone' | 'whatsapp' | 'address' | 'linkedin_url' | 'instagram_url' | 'x_url' | 'facebook_url', string | null>>

/** wa.me wants digits only, including the country code. */
export const whatsappLink = (number: string) => 'https://wa.me/' + number.replace(/\D/g, '')

/** Api\ContentController@team. photo_url is a link; without one the site shows initials. */
export type TeamMember = { slug: string; name: string; role: string; bio: string | null; photo_url: string | null; linkedin_url: string | null }

export type Industry = {
  slug: string
  name: string
  summary: string
  service_slug: string | null
  /** Name of the linked service, for the card's link text. */
  service_name: string | null
}

/** GET /api/pricing (Api\PricingController + Http\Resources\*). Raw prices are GBP numbers; *_display is formatted server-side. */
export type PricedItem = {
  id: number
  name: string
  description: string | null
  min_price: number
  max_price: number
  price_display: string
}

export type Package = PricedItem & {
  tier: 'starter' | 'standard' | 'premium'
  currency: string
  delivery_time: string
  revisions: string
  support_period: string
  monthly_maintenance_min: number | null
  monthly_maintenance_max: number | null
  monthly_maintenance_display: string | null
  features: { label: string; value: string }[]
}

export type Bundle = PricedItem & {
  category: string | null
  package: Package | null
  addons: PricedItem[]
}

export type PricingCategory = { id: number; name: string; slug: string; packages: Package[]; addons: PricedItem[] }

/** A monthly plan, charged by Stripe every month until cancelled. */
export type Plan = { id: number; name: string; description: string | null; features: string[]; monthly_price: number }

export type Pricing = { categories: PricingCategory[]; general_addons: PricedItem[]; bundles: Bundle[]; plans: Plan[] }

/** Api\ShopController. A product's price is the option the buyer picks. */
export type ProductOption = { id: number; name: string; revisions: string; delivery_time: string; price: number }
export type BriefField = { label: string; kind: 'text' | 'textarea' | 'colours' | 'upload_note'; required: boolean }
export type Product = {
  id: number
  slug: string
  name: string
  category: string
  summary: string
  description: string
  includes: string[]
  image: string | null
  brief_fields: BriefField[]
  is_featured: boolean
  price_display: string
  options: ProductOption[]
}

export type Enquiry = {
  name: string
  email: string
  company: string
  service: string
  budget: string
  timeline: string
  idea: string
}

/** Thrown by postEnquiry on a 422 so the form can show the server's messages next to each field. */
export class ValidationError extends Error {
  errors: Record<string, string[]>
  constructor(errors: Record<string, string[]>) {
    super('Validation failed')
    this.errors = errors
  }
}

const base = import.meta.env.VITE_API_URL ?? '/api'

/** GET for route loaders. Non-2xx responses become router errors, so errorElement renders them. */
export async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(base + path, { headers: { Accept: 'application/json' }, signal })
  if (!res.ok) throw data(null, { status: res.status, statusText: res.statusText })
  return (await res.json()).data
}

/** Api\CheckoutController. The server charges each item's min_price; the browser never sends an amount. */
export type ItemType = 'package' | 'bundle' | 'addon' | 'product'

export type CheckoutRequest = {
  items: { type: ItemType; id: number; option_id?: number; quantity?: number; answers?: string[] }[]
  delivery_method?: 'email' | 'link'
  discount_code?: string
  name: string; email: string; company: string; notes: string; accept_terms: boolean; website: string }

/** Api\SubscriptionController. */
export type SubscribeRequest = { plan_id: number; name: string; email: string; company: string; accept_terms: boolean; website: string }

export type OrderStatus = { reference: string; item_name: string; amount: number; status: 'pending' | 'paid' | 'failed' | 'expired' | 'refunded'; tracking_url: string | null; /** False for an order the team added, paid from its own page. */ from_cart: boolean }

/** Api\OrderController@show: the customer's private order page. details is what an item included when it was bought (empty on older orders). */
export type CustomerOrder = {
  reference: string
  customer_name: string
  status: OrderStatus['status']
  stage: string
  /** Stage key => label, in timeline order. */
  stages: Record<string, string>
  due_date: string | null
  amount: number
  created_at: string
  paid_at: string | null
  discount_code: string | null
  discount_amount: number
  /** Shop orders: how the finished files are sent. */
  delivery_method: 'email' | 'link' | null
  delivered_at: string | null
  /** The customer's brief uploads, and the team's files once delivered. */
  files: OrderFile[]
  can_upload: boolean
  /** An order added by the team, still to be paid online. */
  can_pay: boolean
  items: {
    name: string
    type: ItemType
    quantity: number
    amount: number
    details: {
      description?: string | null
      delivery_time?: string | null
      revisions?: string | null
      support_period?: string | null
      features?: { label: string; value: string }[]
      includes?: string[]
      /** Shop products: the brief answers given at checkout. */
      answers?: { label: string; answer: string }[]
    } | null
  }[]
  updates: { stage: string | null; body: string | null; created_at: string }[]
}

export type OrderFile = { id: number; kind: 'brief' | 'delivery'; original_name: string; note: string | null; size: number; is_image: boolean; created_at: string }

/** A file on the customer's order; the order key in the link is the proof, as for the page itself. */
export const orderFileUrl = (reference: string, key: string, id: number, download = false) =>
  `${base}/orders/${encodeURIComponent(reference)}/files/${id}?${new URLSearchParams({ key, ...(download && { download: '1' }) })}`

export async function uploadOrderFile(reference: string, key: string, file: File, note: string): Promise<void> {
  const body = new FormData()
  body.append('file', file)
  if (note) body.append('note', note)
  const res = await fetch(`${base}/orders/${encodeURIComponent(reference)}/files?${new URLSearchParams({ key })}`, { method: 'POST', headers: { Accept: 'application/json' }, body })
  const json = await res.json().catch(() => ({}))
  if (res.status === 413) throw new Error('This file is too large. Files can be up to 25 MB.')
  if (res.status === 429) throw new Error('Too many uploads. Please try again in a minute.')
  if (!res.ok) throw new Error(json.errors?.file?.[0] ?? json.errors?.note?.[0] ?? json.message ?? 'The upload failed. Please try again.')
}

export async function deleteOrderFile(reference: string, key: string, id: number): Promise<void> {
  const res = await fetch(orderFileUrl(reference, key, id), { method: 'DELETE', headers: { Accept: 'application/json' } })
  // 404: already gone, for example deleted in another tab.
  if (!res.ok && res.status !== 404) throw new Error((await res.json().catch(() => ({}))).message || 'The file could not be deleted. Please try again.')
}

/** Returns the Stripe Checkout URL for an order the team added. */
export async function payOrder(reference: string, key: string): Promise<string> {
  const res = await fetch(`${base}/orders/${encodeURIComponent(reference)}/pay?${new URLSearchParams({ key })}`, { method: 'POST', headers: { Accept: 'application/json' } })
  const json = await res.json().catch(() => ({}))
  if (res.status === 429) throw new Error('Too many attempts from this connection. Please try again in a minute.')
  if (!res.ok) throw new Error(json.message || 'We could not start the payment. Please try again.')
  return json.url
}

/** "2.4 MB", "820 KB". */
export const fileSize = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

/** £1,200 or £3.50: pence only when there are some. */
export const gbp = (n: number) => '£' + n.toLocaleString('en-GB', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })

const ORDER_EMAIL = 'legitech-order-email'

/** The address just used at checkout (this tab only), to fill in the account sign-in. It is a convenience, never proof: the emailed code is. */
export function orderEmail() {
  try {
    return sessionStorage.getItem(ORDER_EMAIL) ?? ''
  } catch {
    return ''
  }
}

/** Returns the Stripe Checkout URL to send the visitor to. */
export async function startCheckout(request: CheckoutRequest | SubscribeRequest, path: '/checkout' | '/subscribe' = '/checkout'): Promise<string> {
  const res = await fetch(base + path, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })
  const json = await res.json().catch(() => ({}))
  if (res.status === 422) throw new ValidationError(json.errors ?? {})
  if (res.status === 429) throw new Error('Too many attempts from this connection. Please try again in a minute.')
  // 503 = checkout switched off, 502 = Stripe unreachable; both carry a message written for visitors.
  if (!res.ok) throw new Error(json.message || 'We could not start the payment. Please try again.')
  try {
    sessionStorage.setItem(ORDER_EMAIL, request.email)
  } catch {
    // Storage blocked: they type the address again at sign-in.
  }
  return json.url
}

/** "Apply" at checkout: what a discount code takes off this cart. The server checks the code again when paying. */
export async function applyDiscount(code: string, items: CheckoutRequest['items']): Promise<{ code: string; discount: number; total: number }> {
  const res = await fetch(base + '/checkout/discount', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ discount_code: code, items }),
  })
  const json = await res.json().catch(() => ({}))
  if (res.status === 422) throw new ValidationError(json.errors ?? {})
  if (res.status === 429) throw new Error('Too many attempts. Please try again in a minute.')
  if (!res.ok) throw new Error('We could not check this code. Please try again.')
  return json.data
}

export async function postEnquiry(enquiry: Enquiry): Promise<void> {
  const res = await fetch(base + '/enquiries', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(enquiry),
  })
  if (res.status === 422) throw new ValidationError((await res.json()).errors)
  if (res.status === 429) throw new Error('Too many enquiries from this connection. Please try again in a minute.')
  if (!res.ok) throw new Error('We could not send your enquiry. Please try again or download the brief instead.')
}

// Laravel sets XSRF-TOKEN on every web response; sending it back as a header satisfies CSRF protection.
export const xsrf = () => decodeURIComponent(document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/)?.[1] ?? '')

/** Api\AccountController: the signed-in customer and their orders. */
export type AccountOrder = Pick<CustomerOrder, 'reference' | 'status' | 'created_at' | 'due_date' | 'amount'> & {
  item_name: string
  /** The stage's label, not its key. */
  stage: string
  /** Position of the stage, 1 to `steps`. */
  step: number
  steps: number
  tracking_url: string
  can_cancel: boolean
  can_pay: boolean
  cancel_requested_at: string | null
  cancel_closed_at: string | null
}
export type AccountSubscription = {
  reference: string
  plan_name: string
  amount: number
  /** Stripe's status, e.g. active, past_due, canceled. */
  status: string
  status_label: string
  started_at: string
  current_period_end: string | null
  cancel_at: string | null
  ended_at: string | null
  can_cancel: boolean
}
export type Account = { email: string; name: string; company: string | null; orders: AccountOrder[]; subscriptions: AccountSubscription[] }

/** The customer account API: session cookie and CSRF, unlike the rest of the public API. */
export async function accountFetch<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(base + '/account' + path, {
    method,
    credentials: 'include',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-XSRF-TOKEN': xsrf() },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (res.status === 204) return undefined as T
  const json = await res.json().catch(() => ({}))
  if (res.ok) return json as T
  if (res.status === 401 || res.status === 419) throw new Error('You have been signed out. Please reload the page and try again.')
  if (res.status === 429) throw new Error('Too many tries. Please wait a minute.')
  const errors = Object.values((json.errors ?? {}) as Record<string, string[]>)
  throw new Error(errors[0]?.[0] ?? (res.status < 500 && json.message ? json.message : 'Something went wrong. Please try again.'))
}

/** Emails the customer their order links. The answer is the same whether or not the email has orders. */
export async function resendOrderLinks(email: string): Promise<string> {
  const res = await fetch(base + '/orders/resend', { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(res.status === 429 ? 'Too many tries. Please wait a minute.' : (body.message ?? 'Something went wrong. Please try again.'))
  return body.message
}
