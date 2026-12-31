/**
 * Field definitions for each content type. Must match the rules in backend/app/Http/Controllers/Admin/ContentController.php,
 * and for the pricing types the Form Requests in backend/app/Http/Requests/Admin/.
 */
export type Field =
  | { name: string; label: string; kind: 'text' | 'textarea' | 'number' | 'switch' | 'datetime' | 'money'; help?: string; optional?: boolean; max?: number; rich?: true }
  | { name: string; label: string; kind: 'list'; help?: string } // string[] edited one item per line
  | { name: string; label: string; kind: 'sections'; item?: string; icons?: true; rich?: true; help?: string } // {heading, body, icon?}[]
  | { name: 'features'; label: string; kind: 'features'; help?: string } // {label, value}[]
  | { name: string; label: string; kind: 'service' | 'services'; help?: string } // one / many service slugs
  | { name: string; label: string; kind: 'select'; options: { value: string; label: string }[]; help?: string }
  | { name: string; label: string; kind: 'category' | 'package'; optional?: boolean; help?: string } // pricing category / package id
  | { name: 'addon_ids'; label: string; kind: 'addons'; help?: string } // add-on ids
  | { name: string; label: string; kind: 'image'; help?: string } // media library URL, or null
  | { name: 'options'; label: string; kind: 'options'; help?: string } // shop product options {id?, name, revisions, delivery_time, price}[]
  | { name: 'brief_fields'; label: string; kind: 'brief'; help?: string } // {label, kind, required}[], with presets from /reference/shop-products

export type ContentType = {
  key: string
  label: string
  singular: string
  title: string
  fields: Field[]
  empty: Record<string, unknown>
  /** Admin API path when it differs from `/${key}`. */
  api?: string
  /** Pricing rows have no slug. */
  slug?: false
  group?: 'pricing' | 'shop'
  /** Second list column; defaults to the slug. */
  meta?: (row: Record<string, unknown>) => string
  /** Heading of the second list column, when meta isn't a category and price. */
  metaLabel?: string
  /**
   * Lays the form out as cards: main ones on the left, `side` ones in a narrower right column.
   * `half` fields sit two to a row. Every field must be in one section. Without it the form is one column.
   */
  sections?: { title: string; fields: string[]; half?: string[]; side?: boolean }[]
}

const gbp = (n: unknown) => `£${Number(n).toLocaleString('en-GB', { maximumFractionDigits: 2 })}`
const priceMeta = (row: Record<string, unknown>) =>
  `${(row.category as { name: string } | null)?.name ?? 'All categories'} · ${gbp(row.min_price)} – ${gbp(row.max_price)}`

const pricing: Pick<ContentType, 'slug' | 'group' | 'meta'> = { slug: false, group: 'pricing', meta: priceMeta }

const priced: Field[] = [
  { name: 'min_price', label: 'Price from (£)', kind: 'money' },
  { name: 'max_price', label: 'Price to (£)', kind: 'money', help: 'Shown as “£from – £to”. Must not be lower than the from price.' },
]

const active: Field[] = [
  { name: 'sort_order', label: 'Order', kind: 'number', help: 'Lower numbers show first. Must be unique within the category.' },
  { name: 'is_active', label: 'Shown on the pricing page', kind: 'switch' },
]


/** Must match $seo in Admin/ContentController.php. Empty = the page's name and summary are used. */
const seo: Field[] = [
  { name: 'seo_title', label: 'Search title', kind: 'text', optional: true, max: 70, help: 'Shown as the link in Google. Empty = the name followed by “| LegiTech.io”.' },
  { name: 'seo_description', label: 'Search description', kind: 'textarea', optional: true, max: 170, help: 'The line under the link in Google. Empty = the summary.' },
]

const publish: Field[] = [
  { name: 'sort_order', label: 'Order', kind: 'number', help: 'Lower numbers show first. On services this is also the card number.' },
  { name: 'is_published', label: 'Published', kind: 'switch' },
]

/** Must match Product::CATEGORIES in backend/app/Models/Product.php. */
export const shopCategories = ['Logo & brand', 'Print', 'Digital', 'Social media']

export const contentTypes: ContentType[] = [
  {
    key: 'services',
    label: 'Services',
    singular: 'service',
    title: 'name',
    fields: [
      { name: 'name', label: 'Name', kind: 'text' },
      { name: 'icon', label: 'Icon', kind: 'text', help: 'One symbol, e.g. ⌘' },
      { name: 'summary', label: 'Summary', kind: 'textarea', help: 'Shown on cards and under the page title.' },
      { name: 'hero_title', label: 'Page title', kind: 'text' },
      { name: 'heading', label: 'Intro heading', kind: 'textarea', help: 'Line breaks are kept.' },
      { name: 'body', label: 'Intro text', kind: 'textarea', rich: true },
      { name: 'features', label: 'What we can build', kind: 'sections', item: 'Tile', icons: true, help: 'A short title, a sentence or two and an icon for each.' },
      { name: 'deliverables', label: 'What to expect', kind: 'sections', item: 'Tile', icons: true, help: 'A short title, a sentence or two and an icon for each.' },
      { name: 'related_slugs', label: 'Keep exploring', kind: 'services', help: 'Up to 4 related services.' },
      ...seo,
      ...publish,
    ],
    sections: [
      { title: 'Service', fields: ['name', 'icon', 'hero_title', 'summary'], half: ['name', 'icon'] },
      { title: 'Page intro', fields: ['heading', 'body'] },
      { title: 'What we can build', fields: ['features'] },
      { title: 'What to expect', fields: ['deliverables'] },
      { title: 'Publishing', fields: ['is_published', 'sort_order'], side: true },
      { title: 'Keep exploring', fields: ['related_slugs'], side: true },
      { title: 'Search engines', fields: ['seo_title', 'seo_description'], side: true },
    ],
    empty: { icon: '', name: '', summary: '', hero_title: '', heading: '', body: '', features: [{ heading: '', body: '' }], deliverables: [{ heading: '', body: '' }], related_slugs: [], seo_title: null, seo_description: null, sort_order: 0, is_published: false },
  },
  {
    key: 'insights',
    label: 'Insights',
    singular: 'insight',
    title: 'title',
    fields: [
      { name: 'title', label: 'Title', kind: 'text' },
      { name: 'category', label: 'Category', kind: 'text' },
      { name: 'read_minutes', label: 'Read time (minutes)', kind: 'number' },
      { name: 'intro', label: 'Intro', kind: 'textarea' },
      { name: 'teaser_art', label: 'Card art text', kind: 'text', optional: true, help: 'Short text on the card, e.g. 01 → 02' },
      { name: 'cover_image', label: 'Cover image', kind: 'image', help: 'Optional. Shown on the article card and page instead of the illustration.' },
      { name: 'sections', label: 'Sections', kind: 'sections', rich: true },
      { name: 'published_at', label: 'Publish date', kind: 'datetime', optional: true, help: 'Empty = draft. A future date schedules it.' },
      ...seo,
    ],
    sections: [
      { title: 'Article', fields: ['title', 'category', 'read_minutes', 'intro', 'teaser_art'], half: ['category', 'read_minutes'] },
      { title: 'Sections', fields: ['sections'] },
      { title: 'Publishing', fields: ['published_at'], side: true },
      { title: 'Cover image', fields: ['cover_image'], side: true },
      { title: 'Search engines', fields: ['seo_title', 'seo_description'], side: true },
    ],
    empty: { title: '', category: '', read_minutes: 4, intro: '', teaser_art: '', cover_image: null, sections: [{ heading: '', body: '' }], published_at: null, seo_title: null, seo_description: null },
  },
  {
    key: 'work-concepts',
    label: 'Work concepts',
    singular: 'work concept',
    title: 'name',
    fields: [
      { name: 'name', label: 'Name', kind: 'text' },
      { name: 'tags', label: 'Tags', kind: 'text', help: 'e.g. Custom software / Workflow design' },
      { name: 'title', label: 'Headline', kind: 'text' },
      { name: 'summary', label: 'Summary', kind: 'textarea' },
      { name: 'opportunity', label: 'The opportunity', kind: 'textarea' },
      { name: 'includes', label: 'What a real build could include', kind: 'list', help: 'One per line.' },
      ...publish,
    ],
    sections: [
      { title: 'Concept', fields: ['name', 'tags', 'title', 'summary'], half: ['name', 'tags'] },
      { title: 'Details', fields: ['opportunity', 'includes'] },
      { title: 'Publishing', fields: ['is_published', 'sort_order'], side: true },
    ],
    empty: { name: '', tags: '', title: '', summary: '', opportunity: '', includes: [], sort_order: 0, is_published: false },
  },
  {
    key: 'industries',
    label: 'Industries',
    singular: 'industry',
    title: 'name',
    fields: [
      { name: 'name', label: 'Name', kind: 'text' },
      { name: 'summary', label: 'Summary', kind: 'textarea' },
      { name: 'service_slug', label: 'Links to service', kind: 'service', help: 'Empty = links to the contact page.' },
      ...publish,
    ],
    sections: [
      { title: 'Industry', fields: ['name', 'summary', 'service_slug'] },
      { title: 'Publishing', fields: ['is_published', 'sort_order'], side: true },
    ],
    empty: { name: '', summary: '', service_slug: null, sort_order: 0, is_published: false },
  },
  {
    key: 'team',
    label: 'Team',
    singular: 'team member',
    title: 'name',
    fields: [
      { name: 'name', label: 'Name', kind: 'text' },
      { name: 'role', label: 'Role', kind: 'text', help: 'For example: Founder, Lead developer.' },
      { name: 'bio', label: 'Short bio', kind: 'textarea', optional: true, help: 'One or two sentences. Up to 600 characters.' },
      { name: 'photo_url', label: 'Photo', kind: 'image', help: 'A square-ish photo works best. Without one, the card shows their initials.' },
      { name: 'linkedin_url', label: 'LinkedIn link', kind: 'text', optional: true },
      ...publish,
    ],
    sections: [
      { title: 'Person', fields: ['name', 'role', 'bio', 'linkedin_url'], half: ['name', 'role'] },
      { title: 'Photo', fields: ['photo_url'], side: true },
      { title: 'Publishing', fields: ['is_published', 'sort_order'], side: true },
    ],
    empty: { name: '', role: '', bio: null, photo_url: null, linkedin_url: null, sort_order: 0, is_published: true },
  },
  {
    key: 'pricing-categories',
    api: '/pricing/categories',
    label: 'Pricing categories',
    singular: 'category',
    title: 'name',
    slug: false,
    group: 'pricing',
    fields: [
      { name: 'name', label: 'Name', kind: 'text' },
      { name: 'slug', label: 'Slug', kind: 'text' },
      { name: 'sort_order', label: 'Order', kind: 'number' },
    ],
    sections: [
      { title: 'Category', fields: ['name', 'slug', 'sort_order'], half: ['name', 'slug'] },
    ],
    empty: { name: '', slug: '', sort_order: 0 },
  },
  {
    key: 'pricing-packages',
    api: '/pricing/packages',
    label: 'Packages',
    singular: 'package',
    title: 'name',
    ...pricing,
    fields: [
      { name: 'pricing_category_id', label: 'Category', kind: 'category' },
      { name: 'name', label: 'Name', kind: 'text' },
      {
        name: 'tier',
        label: 'Tier',
        kind: 'select',
        help: 'The Standard tier is highlighted as recommended.',
        options: [
          { value: 'starter', label: 'Starter' },
          { value: 'standard', label: 'Standard' },
          { value: 'premium', label: 'Premium' },
        ],
      },
      { name: 'description', label: 'Short description', kind: 'textarea', optional: true },
      ...priced,
      { name: 'delivery_time', label: 'Delivery time', kind: 'text', help: 'e.g. 3 – 4 weeks' },
      { name: 'revisions', label: 'Revisions', kind: 'text' },
      { name: 'support_period', label: 'Support after launch', kind: 'text', help: 'e.g. 2 months' },
      { name: 'monthly_maintenance_min', label: 'Monthly maintenance from (£)', kind: 'money', optional: true },
      { name: 'monthly_maintenance_max', label: 'Monthly maintenance to (£)', kind: 'money', optional: true, help: 'Leave empty to show “£from+”.' },
      { name: 'features', label: 'Comparison rows', kind: 'features', help: 'Use the same row labels, in the same order, for every package in a category. Start a value with ✅ or ❌ to show a tick or a dash.' },
      ...active,
    ],
    sections: [
      { title: 'Package', fields: ['pricing_category_id', 'tier', 'name', 'description'], half: ['pricing_category_id', 'tier'] },
      { title: 'Comparison rows', fields: ['features'] },
      { title: 'Price', fields: ['min_price', 'max_price', 'monthly_maintenance_min', 'monthly_maintenance_max'], side: true },
      { title: 'What is included', fields: ['delivery_time', 'revisions', 'support_period'], side: true },
      { title: 'Visibility', fields: ['is_active', 'sort_order'], side: true },
    ],
    empty: {
      pricing_category_id: null, name: '', tier: 'starter', description: '', min_price: 0, max_price: 0, delivery_time: '', revisions: '', support_period: '',
      monthly_maintenance_min: null, monthly_maintenance_max: null, features: [{ label: '', value: '' }], sort_order: 0, is_active: false,
    },
  },
  {
    key: 'pricing-addons',
    api: '/pricing/addons',
    label: 'Add-ons',
    singular: 'add-on',
    title: 'name',
    ...pricing,
    fields: [
      { name: 'pricing_category_id', label: 'Category', kind: 'category', optional: true, help: 'Empty = shown in every category.' },
      { name: 'name', label: 'Name', kind: 'text' },
      { name: 'description', label: 'Note', kind: 'text', optional: true, help: 'e.g. Per page' },
      ...priced,
      ...active,
    ],
    sections: [
      { title: 'Add-on', fields: ['pricing_category_id', 'name', 'description'] },
      { title: 'Price', fields: ['min_price', 'max_price'], side: true },
      { title: 'Visibility', fields: ['is_active', 'sort_order'], side: true },
    ],
    empty: { pricing_category_id: null, name: '', description: '', min_price: 0, max_price: 0, sort_order: 0, is_active: false },
  },
  {
    key: 'pricing-bundles',
    api: '/pricing/bundles',
    label: 'Bundles',
    singular: 'bundle',
    title: 'name',
    ...pricing,
    fields: [
      { name: 'pricing_category_id', label: 'Category', kind: 'category', optional: true, help: 'Empty = shown in every category.' },
      { name: 'name', label: 'Name', kind: 'text' },
      { name: 'description', label: 'Short description', kind: 'textarea', optional: true },
      ...priced,
      { name: 'package_id', label: 'Includes package', kind: 'package', optional: true },
      { name: 'addon_ids', label: 'Includes add-ons', kind: 'addons', help: 'A “Save about £…” badge appears when the bundle costs less than these parts bought separately.' },
      ...active,
    ],
    sections: [
      { title: 'Bundle', fields: ['pricing_category_id', 'name', 'description'] },
      { title: 'What is in it', fields: ['package_id', 'addon_ids'] },
      { title: 'Price', fields: ['min_price', 'max_price'], side: true },
      { title: 'Visibility', fields: ['is_active', 'sort_order'], side: true },
    ],
    empty: { pricing_category_id: null, package_id: null, name: '', description: '', min_price: 0, max_price: 0, addon_ids: [], sort_order: 0, is_active: false },
  },
  {
    key: 'pricing-plans',
    api: '/pricing/plans',
    label: 'Monthly plans',
    singular: 'monthly plan',
    title: 'name',
    slug: false,
    group: 'pricing',
    metaLabel: 'Price',
    meta: (row) => (row.monthly_price === null ? 'No price yet' : `${gbp(row.monthly_price)} a month`),
    // Must match PlanController::validated() in the backend.
    fields: [
      { name: 'name', label: 'Name', kind: 'text', max: 120 },
      { name: 'description', label: 'Short description', kind: 'textarea', optional: true, max: 500 },
      { name: 'features', label: 'What is included', kind: 'list', help: 'One per line. Customers pay for exactly this every month.' },
      { name: 'monthly_price', label: 'Price per month (£)', kind: 'money', optional: true, help: 'Needed before the plan can be shown. A new price is for new subscribers only; existing ones keep theirs.' },
      { name: 'sort_order', label: 'Order', kind: 'number', help: 'Lower numbers show first.' },
      { name: 'is_active', label: 'Shown on the pricing page', kind: 'switch' },
    ],
    sections: [
      { title: 'Plan', fields: ['name', 'description', 'features'] },
      { title: 'Price', fields: ['monthly_price'], side: true },
      { title: 'Visibility', fields: ['is_active', 'sort_order'], side: true },
    ],
    empty: { name: '', description: '', features: [], monthly_price: null, sort_order: 0, is_active: false },
  },
  {
    key: 'shop-products',
    api: '/shop/products',
    label: 'Products',
    singular: 'product',
    title: 'name',
    group: 'shop',
    meta: (row) => {
      const prices = ((row.options as { price: string | number }[]) ?? []).map((o) => Number(o.price))
      return `${String(row.category)} · ${prices.length ? (Math.min(...prices) === Math.max(...prices) ? gbp(prices[0]) : `${gbp(Math.min(...prices))} – ${gbp(Math.max(...prices))}`) : 'no options'}`
    },
    fields: [
      { name: 'name', label: 'Name', kind: 'text' },
      { name: 'category', label: 'Category', kind: 'select', options: shopCategories.map((c) => ({ value: c, label: c })) },
      { name: 'summary', label: 'Summary', kind: 'text', max: 255, help: 'One line on the shop card.' },
      { name: 'description', label: 'Description', kind: 'textarea', rich: true },
      { name: 'image', label: 'Image', kind: 'image', help: 'Shown on the card and the product page.' },
      { name: 'includes', label: 'What you get', kind: 'list', help: 'One per line.' },
      { name: 'options', label: 'Options and prices', kind: 'options', help: 'The buyer picks one. With one option the product has a fixed price.' },
      { name: 'brief_fields', label: 'Brief questions', kind: 'brief', help: 'Asked at checkout. Start from a preset, then edit. A note is shown as text, not asked.' },
      { name: 'sort_order', label: 'Order', kind: 'number', help: 'Lower numbers show first.' },
      { name: 'is_featured', label: 'Featured', kind: 'switch' },
      { name: 'is_active', label: 'Shown in the shop', kind: 'switch' },
    ],
    sections: [
      { title: 'Product', fields: ['name', 'category', 'summary', 'description'], half: ['name', 'category'] },
      { title: 'Options and prices', fields: ['options'] },
      { title: 'Brief questions', fields: ['brief_fields'] },
      { title: 'Visibility', fields: ['is_active', 'is_featured', 'sort_order'], side: true },
      { title: 'Image', fields: ['image'], side: true },
      { title: 'What you get', fields: ['includes'], side: true },
    ],
    empty: {
      name: '', category: 'Logo & brand', summary: '', description: '', image: null, includes: [],
      options: [{ name: '', revisions: '', delivery_time: '', price: 0 }], brief_fields: [], sort_order: 0, is_featured: false, is_active: false,
    },
  },
  {
    key: 'shop-discounts',
    api: '/shop/discount-codes',
    label: 'Discount codes',
    singular: 'discount code',
    title: 'code',
    metaLabel: 'Discount · uses',
    slug: false,
    group: 'shop',
    meta: (row) =>
      `${row.type === 'percent' ? `${Number(row.value)}% off` : `${gbp(row.value)} off`} · used ${Number(row.used_count)}${Number(row.max_uses) ? ` of ${Number(row.max_uses)}` : ''}${row.ends_at ? ` · until ${new Date(String(row.ends_at)).toLocaleDateString('en-GB')}` : ''}`,
    // Must match DiscountCodeController::validated() in the backend.
    fields: [
      { name: 'code', label: 'Code', kind: 'text', max: 40, help: 'What the customer types, e.g. WELCOME10. Letters, numbers, dashes and underscores; saved in capitals.' },
      { name: 'type', label: 'Discount type', kind: 'select', options: [{ value: 'percent', label: 'Percentage off' }, { value: 'fixed', label: 'Fixed amount off (£)' }] },
      { name: 'value', label: 'Amount', kind: 'money', help: 'A percentage (1–100) or pounds, depending on the type.' },
      {
        name: 'applies_to',
        label: 'Works on',
        kind: 'select',
        options: [
          { value: 'all', label: 'Everything' },
          { value: 'shop', label: 'Shop items only' },
          { value: 'packages', label: 'Pricing packages, bundles and add-ons only' },
        ],
      },
      { name: 'min_order', label: 'Minimum order (£)', kind: 'money', optional: true, help: 'Empty = any order.' },
      { name: 'starts_at', label: 'Starts', kind: 'datetime', optional: true, help: 'Empty = straight away.' },
      { name: 'ends_at', label: 'Ends', kind: 'datetime', optional: true, help: 'Empty = no end date.' },
      { name: 'max_uses', label: 'Maximum uses', kind: 'number', help: '0 = no limit. Only paid orders count.' },
      { name: 'is_active', label: 'Active', kind: 'switch' },
    ],
    sections: [
      { title: 'Code', fields: ['code', 'type', 'value', 'applies_to'], half: ['code', 'type', 'value', 'applies_to'] },
      { title: 'Status', fields: ['is_active'], side: true },
      { title: 'Dates', fields: ['starts_at', 'ends_at'], side: true },
      { title: 'Limits', fields: ['min_order', 'max_uses'], side: true },
    ],
    empty: { code: '', type: 'percent', value: 10, applies_to: 'all', min_order: null, starts_at: null, ends_at: null, max_uses: 0, is_active: false },
  },
]

export const apiPath = (type: ContentType) => type.api ?? `/${type.key}`

export const findType = (key: string | undefined) => contentTypes.find((t) => t.key === key)

// Dev check: a field missing from every section would silently vanish from its form.
if (import.meta.env.DEV) {
  for (const type of contentTypes) {
    if (!type.sections) continue
    const placed = type.sections.flatMap((sec) => sec.fields)
    for (const f of type.fields) {
      if (placed.filter((name) => name === f.name).length !== 1) console.error(`content-types: ${type.key}.${f.name} must be in exactly one section`)
    }
    for (const name of placed) if (!type.fields.some((f) => f.name === name)) console.error(`content-types: ${type.key} section names unknown field ${name}`)
  }
}
