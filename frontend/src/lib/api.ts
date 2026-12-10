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
export type SiteSettings = Partial<Record<'company_name' | 'footer_tagline' | 'contact_email' | 'phone' | 'whatsapp' | 'address' | 'linkedin_url' | 'instagram_url' | 'x_url' | 'facebook_url', string | null>>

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

export type Pricing = { categories: PricingCategory[]; general_addons: PricedItem[]; bundles: Bundle[] }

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
export type ItemType = 'package' | 'bundle' | 'addon'

export type CheckoutRequest = { items: { type: ItemType; id: number }[]; name: string; email: string; company: string; notes: string; accept_terms: boolean; website: string }

export type OrderStatus = { reference: string; item_name: string; amount: number; status: 'pending' | 'paid' | 'failed' | 'expired' | 'refunded'; tracking_url: string | null }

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
  items: {
    name: string
    type: 'package' | 'bundle' | 'addon'
    amount: number
    details: { description?: string | null; delivery_time?: string | null; revisions?: string | null; support_period?: string | null; features?: { label: string; value: string }[]; includes?: string[] } | null
  }[]
  updates: { stage: string | null; body: string | null; created_at: string }[]
}

/** £1,200 or £3.50: pence only when there are some. */
export const gbp = (n: number) => '£' + n.toLocaleString('en-GB', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })

/** Returns the Stripe Checkout URL to send the visitor to. */
export async function startCheckout(request: CheckoutRequest): Promise<string> {
  const res = await fetch(base + '/checkout', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })
  const json = await res.json().catch(() => ({}))
  if (res.status === 422) throw new ValidationError(json.errors ?? {})
  if (res.status === 429) throw new Error('Too many attempts from this connection. Please try again in a minute.')
  // 503 = checkout switched off, 502 = Stripe unreachable; both carry a message written for visitors.
  if (!res.ok) throw new Error(json.message || 'We could not start the payment. Please try again.')
  return json.url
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

/** Emails the customer their order links. The answer is the same whether or not the email has orders. */
export async function resendOrderLinks(email: string): Promise<string> {
  const res = await fetch(base + '/orders/resend', { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(res.status === 429 ? 'Too many tries. Please wait a minute.' : (body.message ?? 'Something went wrong. Please try again.'))
  return body.message
}
