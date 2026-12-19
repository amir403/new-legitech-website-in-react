import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BoldIcon, ExternalLinkIcon, LinkIcon, ListIcon } from 'lucide-react'
import { Link, useBlocker, useLoaderData, useNavigate, useOutletContext, type LoaderFunctionArgs } from 'react-router'
import { toast } from 'sonner'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { tileIcons } from '@/lib/tile-icons'
import { AdminValidationError, adminFetch, apiError, canAccess, getMe, type Admin } from './api'
import { ImageField } from './media'

import { apiPath, findType, type Field } from './content-types'
import type { Row } from './content-list'
import { ConfirmButton } from './confirm-button'
import { card, cardTitle } from './details'

export async function loader({ params, request }: LoaderFunctionArgs) {
  const type = findType(params.type)
  if (!type) throw new Response(null, { status: 404 })
  const needs = (...kinds: Field['kind'][]) => type.fields.some((f) => kinds.includes(f.kind))
  const me = await getMe()
  if (!me) throw new Response(null, { status: 302, headers: { Location: '/login' } })
  if (!canAccess(me, type.key, !params.id)) throw new Response(null, { status: 403 })
  type Option = { id: number; name: string }
  const references = needs('category', 'package', 'addons', 'service', 'services', 'brief')
    ? adminFetch<{ categories?: Option[]; packages?: Option[]; addons?: Option[]; services?: { slug: string; name: string }[]; presets?: { name: string; fields: BriefField[] }[] }>('GET', '/reference/' + type.key)
    : null
  // "Copy as new" opens /new?from=<id>: the form starts from that item.
  const source = params.id ?? new URL(request.url).searchParams.get('from')
  const [found, options] = await Promise.all([
    source ? adminFetch<{ data: Row }>('GET', `${apiPath(type)}/${source}`).then((r) => r.data) : null,
    references,
  ])
  const row = params.id ? found : null
  return { typeKey: type.key, row, copy: params.id ? null : found, services: options?.services ?? [], categories: options?.categories ?? [], packages: options?.packages ?? [], addons: options?.addons ?? [], presets: options?.presets ?? [] }
}

type BriefField = { label: string; kind: 'text' | 'textarea' | 'colours' | 'upload_note'; required: boolean }
type ProductOption = { id?: number; name: string; revisions: string; delivery_time: string; price: number | string }
const briefKinds = { text: 'Short answer', textarea: 'Long answer', colours: 'Colours', upload_note: 'Note (not a question)' }


/** Textarea with Bold / Link / List buttons that write the small markup the site renders (see components/rich-text.tsx). */
function RichTextarea({ value, onChange, ...props }: Omit<React.ComponentProps<typeof Textarea>, 'value' | 'onChange'> & { value: string; onChange: (value: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  function format(kind: 'bold' | 'link' | 'list') {
    const el = ref.current
    if (!el) return
    const [a, b] = [el.selectionStart, el.selectionEnd]
    const before = value.slice(0, a)
    const after = value.slice(b)
    const picked = value.slice(a, b)
    let insert: string
    if (kind === 'bold') insert = `**${picked || 'bold text'}**`
    else if (kind === 'link') {
      const url = window.prompt('Link address: https://… for another site, or /contact for a page on this one')?.trim()
      if (!url) return
      insert = `[${picked || 'link text'}](${url})`
    } else {
      insert = (picked || 'List item').split('\n').map((l) => '- ' + l.replace(/^\s*[-•]\s+/, '')).join('\n')
      // A list is its own paragraph, so it needs a blank line around it.
      if (before.trim()) insert = (before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n') + insert
      if (after.trim()) insert += after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n'
    }
    onChange(before + insert + after)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(a + insert.length, a + insert.length)
    })
  }
  return (
    <div className="grid gap-1.5">
      <div className="flex flex-wrap gap-1" role="toolbar" aria-label="Text formatting">
        <Button type="button" variant="outline" size="sm" onClick={() => format('bold')} aria-label="Bold"><BoldIcon /></Button>
        <Button type="button" variant="outline" size="sm" onClick={() => format('link')} aria-label="Link"><LinkIcon /></Button>
        <Button type="button" variant="outline" size="sm" onClick={() => format('list')} aria-label="Bulleted list"><ListIcon /></Button>
        <span className="self-center text-xs text-muted-foreground">**bold**, [text](link), lines starting with “- ”. A blank line starts a new paragraph.</span>
      </div>
      <Textarea ref={ref} value={value} onChange={(e) => onChange(e.target.value)} {...props} />
    </div>
  )
}


/** Where an item shows on the public site. Unpublished services and articles open as a preview. */
function sitePage(typeKey: string, row: Row | null): { href: string; label: string } | null {
  if (!row) return null
  if (typeKey === 'services' || typeKey === 'insights') {
    const live = typeKey === 'services' ? row.is_published : Boolean(row.published_at) && new Date(String(row.published_at)) <= new Date()
    return live ? { href: `/${typeKey}/${row.slug}`, label: 'View on site' } : { href: `/${typeKey}/${row.slug}?preview`, label: 'Preview' }
  }
  const pages: Record<string, string> = { 'work-concepts': '/work', industries: '/industries', team: '/about' }
  if (typeKey === 'shop-products') return row.is_active ? { href: `/shop/${row.slug}`, label: 'View on site' } : null
  const href = pages[typeKey] ?? (typeKey.startsWith('pricing-') ? '/pricing' : null)
  return href ? { href, label: 'View on site' } : null
}

type Values = Record<string, unknown>
const NONE = '__none__' // Radix Select can't use '' as an item value.

/** `datetime-local` wants local "YYYY-MM-DDTHH:mm"; the API sends/accepts ISO strings. */
const toLocalInput = (iso: unknown) => {
  if (!iso) return ''
  const d = new Date(String(iso))
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

/** "Logo & brand design!" → "logo-and-brand-design": what the slug rules accept (lowercase letters, numbers, single dashes). */
const slugify = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 80)
    .replace(/^-+|-+$/g, '')

export function ContentForm() {
  const { typeKey, row, copy, services, categories, packages, addons, presets } = useLoaderData<typeof loader>()
  const type = findType(typeKey)!
  const navigate = useNavigate()
  const write = canAccess(useOutletContext<Admin>(), type.key, true)
  const [initial] = useState<Values>(() => {
    if (row) return { ...type.empty, ...row }
    const start = type.slug === false ? { ...type.empty } : { slug: '', ...type.empty }
    if (!copy) return start
    // A copy keeps the content but starts hidden, with a new slug still to choose.
    const { id: _id, slug: _slug, created_at: _c, updated_at: _u, ...rest } = copy
    const hidden = 'published_at' in type.empty ? { published_at: null } : 'is_active' in type.empty ? { is_active: false } : { is_published: false }
    const title = `${String(copy[type.title])} (copy)`
    return { ...start, ...rest, [type.title]: title, ...('slug' in start ? { slug: slugify(title) } : {}), ...hidden }
  })
  const [values, setValues] = useState<Values>(initial)
  const site = sitePage(type.key, row)
  const saved = useRef(false)
  const dirty = write && JSON.stringify(values) !== JSON.stringify(initial)
  // Read through refs: after a save the router navigates before this component renders again.
  const dirtyRef = useRef(false)
  useEffect(() => {
    dirtyRef.current = dirty
  }, [dirty])
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirtyRef.current && !saved.current && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  // On a new row the slug follows the title until someone edits the slug itself.
  const slugEdited = useRef(Boolean(row))
  const set = (name: string, value: unknown) => {
    if (name === 'slug') slugEdited.current = true
    const follow = !slugEdited.current && name === type.title && 'slug' in values
    setValues((v) => ({ ...v, [name]: value, ...(follow ? { slug: slugify(String(value ?? '')) } : {}) }))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!write) return
    setSaving(true)
    setErrors({})
    try {
      if (row) {
        await adminFetch('PUT', `${apiPath(type)}/${row.id}`, values)
        toast.success('Saved.')
      } else {
        await adminFetch('POST', apiPath(type), values)
        toast.success(`Created. It is ${values.is_published === false || values.is_active === false || values.published_at === null ? 'hidden until you publish it' : 'live'}.`)
      }
      saved.current = true
      navigate(`/admin/${type.key}`)
    } catch (err) {
      if (err instanceof AdminValidationError) {
        setErrors(Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v[0]])))
        toast.error('Please fix the highlighted fields.')
      } else {
        toast.error(apiError(err))
      }
    } finally {
      setSaving(false)
    }
  }

  // Array fields report errors as "features.2" or "sections.0.body"; show them on the parent field.
  const errorFor = (name: string) => errors[name] ?? Object.entries(errors).find(([k]) => k.startsWith(name + '.'))?.[1]

  function input(f: Field) {
    const v = values[f.name]
    const id = `f-${f.name}`
    const invalid = errorFor(f.name) ? true : undefined
    switch (f.kind) {
      case 'text':
      case 'textarea': {
        const text = String(v ?? '')
        const props = { id, value: text, maxLength: f.max, 'aria-invalid': invalid, 'aria-describedby': f.max ? `${id}-count` : undefined }
        const field =
          f.kind === 'text' ? <Input {...props} onChange={(e) => set(f.name, e.target.value)} />
          : f.rich ? <RichTextarea {...props} rows={6} onChange={(t) => set(f.name, t)} />
          : <Textarea {...props} rows={3} onChange={(e) => set(f.name, e.target.value)} />
        if (!f.max) return field
        return (
          <>
            {field}
            <p id={`${id}-count`} className="text-right text-xs tabular-nums text-muted-foreground">
              {text.length} / {f.max}
            </p>
          </>
        )
      }
      case 'image':
        return <ImageField id={id} value={(v as string | null) || null} onChange={(url) => set(f.name, url)} invalid={invalid} />
      case 'number':
        return <Input id={id} type="number" className="w-32" value={String(v ?? 0)} onChange={(e) => set(f.name, e.target.valueAsNumber || 0)} aria-invalid={invalid} />
      case 'money':
        return (
          <Input
            id={id}
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            className="w-40"
            value={v === null || v === undefined ? '' : String(v)}
            // Optional amounts stay null when cleared (an open-ended maintenance price shows as "£150+").
            onChange={(e) => set(f.name, e.target.value === '' ? (f.optional ? null : 0) : e.target.valueAsNumber)}
            aria-invalid={invalid}
          />
        )
      case 'select':
        return (
          <Select value={String(v ?? '')} onValueChange={(s) => set(f.name, s)}>
            <SelectTrigger id={id} className="w-72" aria-invalid={invalid}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {f.options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )
      case 'category':
      case 'package': {
        const list = f.kind === 'category' ? categories : packages
        return (
          <Select value={v === null || v === undefined ? NONE : String(v)} onValueChange={(s) => set(f.name, s === NONE ? null : Number(s))}>
            <SelectTrigger id={id} className="w-72" aria-invalid={invalid}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE} disabled={!f.optional}>
                {f.kind === 'package' ? 'None' : f.optional ? 'All categories' : 'Choose a category'}
              </SelectItem>
              {list.map((o) => (
                <SelectItem key={o.id} value={String(o.id)}>
                  {o.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )
      }
      case 'addons': {
        const selected = (v as number[]) ?? []
        return (
          <div className="grid gap-2 sm:grid-cols-2">
            {addons.map((a) => (
              <Label key={a.id} className="font-normal">
                <Checkbox checked={selected.includes(a.id)} onCheckedChange={(c) => set(f.name, c ? [...selected, a.id] : selected.filter((x) => x !== a.id))} />
                {a.name}
              </Label>
            ))}
          </div>
        )
      }
      case 'features': {
        const rows = (v as { label: string; value: string }[]) ?? []
        const update = (i: number, patch: Partial<{ label: string; value: string }>) => set('features', rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
        const move = (i: number, by: number) => {
          const next = [...rows]
          ;[next[i], next[i + by]] = [next[i + by], next[i]]
          set('features', next)
        }
        return (
          <div className="grid gap-2">
            {rows.map((r, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_auto] sm:items-center">
                <Input aria-label={`Row ${i + 1} label`} placeholder="Label, e.g. Pages" value={r.label} onChange={(e) => update(i, { label: e.target.value })} aria-invalid={errors[`features.${i}.label`] ? true : undefined} />
                <Input aria-label={`Row ${i + 1} value`} placeholder="Value, e.g. Up to 8 pages" value={r.value} onChange={(e) => update(i, { value: e.target.value })} aria-invalid={errors[`features.${i}.value`] ? true : undefined} />
                <div className="flex gap-1">
                  <Button type="button" variant="ghost" size="sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move row ${i + 1} up`}>
                    ↑
                  </Button>
                  <Button type="button" variant="ghost" size="sm" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={`Move row ${i + 1} down`}>
                    ↓
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => set('features', rows.filter((_, j) => j !== i))}>
                    Remove
                  </Button>
                </div>
              </div>
            ))}
            <Button type="button" variant="outline" className="justify-self-start" onClick={() => set('features', [...rows, { label: '', value: '' }])}>
              Add row
            </Button>
          </div>
        )
      }
      case 'options': {
        const rows = (v as ProductOption[]) ?? []
        const update = (i: number, patch: Partial<ProductOption>) => set('options', rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
        const bad = (i: number, key: string) => (errors[`options.${i}.${key}`] ? true : undefined)
        return (
          <div className="grid gap-2">
            {rows.map((r, i) => (
              <div key={r.id ?? `new-${i}`} className="grid gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_7rem_auto] sm:items-center">
                <Input aria-label={`Option ${i + 1} name`} placeholder="Name, e.g. 3 revisions" value={r.name} onChange={(e) => update(i, { name: e.target.value })} aria-invalid={bad(i, 'name')} />
                <Input aria-label={`Option ${i + 1} revisions`} placeholder="Revisions, e.g. 3" value={r.revisions} onChange={(e) => update(i, { revisions: e.target.value })} aria-invalid={bad(i, 'revisions')} />
                <Input aria-label={`Option ${i + 1} delivery time`} placeholder="Delivery, e.g. 3 – 5 days" value={r.delivery_time} onChange={(e) => update(i, { delivery_time: e.target.value })} aria-invalid={bad(i, 'delivery_time')} />
                <Input aria-label={`Option ${i + 1} price (£)`} type="number" min={1} step="0.01" inputMode="decimal" placeholder="£" value={String(r.price ?? '')} onChange={(e) => update(i, { price: e.target.value === '' ? '' : e.target.valueAsNumber })} aria-invalid={bad(i, 'price')} />
                <Button type="button" variant="ghost" size="sm" disabled={rows.length === 1} onClick={() => set('options', rows.filter((_, j) => j !== i))}>
                  Remove
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" className="justify-self-start" disabled={rows.length >= 10} onClick={() => set('options', [...rows, { name: '', revisions: '', delivery_time: '', price: '' }])}>
              Add option
            </Button>
          </div>
        )
      }
      case 'brief': {
        const rows = (v as BriefField[]) ?? []
        const update = (i: number, patch: Partial<BriefField>) => set('brief_fields', rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
        return (
          <div className="grid gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground">Presets:</span>
              {presets.map((p) => (
                <ConfirmButton key={p.name} variant="outline" size="sm" skip={!rows.length} title={`Replace the questions with the ${p.name} preset?`} description="The questions you have now are removed." confirmLabel="Replace" onConfirm={() => set('brief_fields', p.fields)}>
                  {p.name}
                </ConfirmButton>
              ))}
            </div>
            {rows.map((r, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_11rem_auto_auto] sm:items-center">
                <Input aria-label={`Question ${i + 1}`} placeholder="Question, e.g. Company name" value={r.label} onChange={(e) => update(i, { label: e.target.value })} aria-invalid={errors[`brief_fields.${i}.label`] ? true : undefined} />
                <Select value={r.kind} onValueChange={(kind) => update(i, { kind: kind as BriefField['kind'], required: kind === 'upload_note' ? false : r.required })}>
                  <SelectTrigger aria-label={`Question ${i + 1} type`} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(briefKinds).map(([k, label]) => (
                      <SelectItem key={k} value={k}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Label className="font-normal">
                  <Checkbox checked={r.required} disabled={r.kind === 'upload_note'} onCheckedChange={(c) => update(i, { required: c === true })} />
                  Required
                </Label>
                <Button type="button" variant="ghost" size="sm" onClick={() => set('brief_fields', rows.filter((_, j) => j !== i))}>
                  Remove
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" className="justify-self-start" onClick={() => set('brief_fields', [...rows, { label: '', kind: 'text', required: false }])}>
              Add question
            </Button>
          </div>
        )
      }
      case 'switch':
        return <Switch id={id} checked={Boolean(v)} onCheckedChange={(c) => set(f.name, c)} />
      case 'datetime':
        return (
          <div className="flex items-center gap-2">
            <Input id={id} type="datetime-local" className="w-60" value={toLocalInput(v)} onChange={(e) => set(f.name, e.target.value ? new Date(e.target.value).toISOString() : null)} aria-invalid={invalid} />
            {Boolean(v) && (
              <Button type="button" variant="ghost" size="sm" onClick={() => set(f.name, null)}>
                {f.name === 'published_at' ? 'Make draft' : 'Clear'}
              </Button>
            )}
          </div>
        )
      case 'list':
        return (
          <Textarea
            id={id}
            rows={5}
            value={((v as string[]) ?? []).join('\n')}
            // Keep blank lines while typing; they are dropped on save by the trim below.
            onChange={(e) => set(f.name, e.target.value.split('\n'))}
            onBlur={(e) => set(f.name, e.target.value.split('\n').map((s) => s.trim()).filter(Boolean))}
            aria-invalid={invalid}
          />
        )
      case 'sections': {
        const sections = (v as { heading: string; body: string; icon?: string | null }[]) ?? []
        const update = (i: number, patch: Partial<{ heading: string; body: string; icon: string | null }>) => set(f.name, sections.map((s, j) => (j === i ? { ...s, ...patch } : s)))
        const noun = f.item ?? 'Section'
        return (
          <div className="grid gap-3">
            {sections.map((s, i) => (
              <Card key={i} className="py-4">
                <CardContent className="grid gap-2 px-4">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={`${id}-${i}`}>
                      {noun} {i + 1}
                    </Label>
                    <Button type="button" variant="ghost" size="sm" disabled={sections.length === 1} onClick={() => set(f.name, sections.filter((_, j) => j !== i))}>
                      Remove
                    </Button>
                  </div>
                  <Input id={`${id}-${i}`} placeholder="Heading" value={s.heading} onChange={(e) => update(i, { heading: e.target.value })} />
                  {f.rich ? (
                    <RichTextarea aria-label={`${noun} ${i + 1} text`} placeholder="Text" rows={6} value={s.body} onChange={(body) => update(i, { body })} />
                  ) : (
                    <Textarea aria-label={`${noun} ${i + 1} text`} placeholder="Text" rows={4} value={s.body} onChange={(e) => update(i, { body: e.target.value })} />
                  )}
                  {f.icons && (
                    <Select value={s.icon ?? NONE} onValueChange={(icon) => update(i, { icon: icon === NONE ? null : icon })}>
                      <SelectTrigger aria-label={`${noun} ${i + 1} icon`} className="w-full sm:w-64">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>No icon</SelectItem>
                        {Object.entries(tileIcons).map(([name, Icon]) => (
                          <SelectItem key={name} value={name}>
                            <Icon aria-hidden="true" /> {name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </CardContent>
              </Card>
            ))}
            <Button type="button" variant="outline" className="justify-self-start" onClick={() => set(f.name, [...sections, { heading: '', body: '' }])}>
              Add {noun.toLowerCase()}
            </Button>
          </div>
        )
      }
      case 'service':
        return (
          <Select value={(v as string | null) ?? NONE} onValueChange={(s) => set(f.name, s === NONE ? null : s)}>
            <SelectTrigger id={id} className="w-72" aria-invalid={invalid}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>None (contact page)</SelectItem>
              {services.map((s) => (
                <SelectItem key={s.slug} value={s.slug}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )
      case 'services': {
        const selected = (v as string[]) ?? []
        return (
          <div className="grid gap-2 sm:grid-cols-2">
            {services
              .filter((s) => s.slug !== row?.slug)
              .map((s) => (
                <Label key={s.slug} className="font-normal">
                  <Checkbox checked={selected.includes(s.slug)} onCheckedChange={(c) => set(f.name, c ? [...selected, s.slug] : selected.filter((x) => x !== s.slug))} />
                  {s.name}
                </Label>
              ))}
          </div>
        )
      }
    }
  }

  const hasSide = !!type.sections?.some((sec) => sec.side)
  const slugField = type.slug !== false && (
    <div className="grid gap-2">
          <Label htmlFor="f-slug">URL slug</Label>
        {row ? (
          <p className="text-sm text-muted-foreground">
            <code>{row.slug}</code> (fixed after creation, because site links depend on it)
          </p>
        ) : (
          <>
            <Input id="f-slug" value={String(values.slug)} onChange={(e) => set('slug', e.target.value)} placeholder="e.g. data-engineering" aria-invalid={errors.slug ? true : undefined} />
            <p className="text-sm text-muted-foreground">Lowercase letters, numbers and dashes. It cannot be changed later.</p>
          </>
        )}
          {errors.slug && <p className="text-sm text-destructive">{errors.slug}</p>}
    </div>
  )

  function fieldBlock(f: Field, className = '', label = true) {
    return (
      <div key={f.name} className={'grid content-start gap-2 ' + className}>
        <Label htmlFor={`f-${f.name}`} className={label ? undefined : 'sr-only'}>
          {f.label}
          {'optional' in f && f.optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
        </Label>
        {input(f)}
        {'help' in f && f.help && <p className="text-sm text-muted-foreground">{f.help}</p>}
        {errorFor(f.name) && <p className="text-sm text-destructive">{errorFor(f.name)}</p>}
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className={'grid gap-6 ' + (hasSide ? 'max-w-7xl' : 'max-w-3xl')}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">{row ? (write ? `Edit ${type.singular}` : `View ${type.singular}`) : copy ? `Copy of ${String(copy[type.title])}` : `New ${type.singular}`}</h1>
        <div className="flex gap-2">
          {site && (
            <Button asChild variant="outline">
              <a href={site.href} target="_blank" rel="noreferrer">
                {site.label} <ExternalLinkIcon aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </Button>
          )}
          <Button asChild variant="ghost">
            <Link to={`/admin/${type.key}`}>← Back</Link>
          </Button>
        </div>
      </div>
      <AlertDialog open={blocker.state === 'blocked'}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>Your changes to this {type.singular} have not been saved and will be lost.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => blocker.reset?.()}>Keep editing</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => blocker.proceed?.()}>
              Leave
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {!type.sections && slugField}
      {type.sections ? (
        <fieldset disabled={!write} className="@container min-w-0">
          <div className={'grid items-start gap-4 ' + (hasSide ? '@4xl:grid-cols-[minmax(0,1fr)_20rem] @6xl:grid-cols-[minmax(0,1fr)_24rem]' : '')}>
            {(hasSide ? [false, true] : [false]).map((side) => (
              <div key={String(side)} className="grid min-w-0 gap-4">
                {type.sections!.map((sec, n) => ({ sec, n })).filter(({ sec }) => !!sec.side === side).map(({ sec, n }) => (
                  // Each card is its own container, so "half" fields pair up in a wide card and stack in the narrow side column.
                  <section key={sec.title} className={card + ' @container'} aria-labelledby={`sec-${n}`}>
                    <h2 id={`sec-${n}`} className={cardTitle}>{sec.title}</h2>
                    <div className="mt-3 grid gap-4 @md:grid-cols-2">
                      {n === 0 && slugField && <div className="@md:col-span-2">{slugField}</div>}
                      {sec.fields.flatMap((name) => type.fields.filter((f) => f.name === name)).map((f) => fieldBlock(f, sec.half?.includes(f.name) ? '' : '@md:col-span-2', sec.fields.length > 1 || f.label !== sec.title))}
                    </div>
                  </section>
                ))}
              </div>
            ))}
          </div>
        </fieldset>
      ) : (
      <fieldset disabled={!write} className="grid gap-6">
        {type.fields.map((f) => fieldBlock(f))}
      </fieldset>
      )}
      <div className={'flex gap-3' + (type.sections ? ' sticky bottom-0 z-10 -mx-1 border-t bg-background/95 px-1 py-3 backdrop-blur' : '')}>
        {write && <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : row ? 'Save changes' : `Create ${type.singular}`}
        </Button>}
        <Button asChild variant="outline">
          <Link to={`/admin/${type.key}`}>{write ? 'Cancel' : 'Back to list'}</Link>
        </Button>
      </div>
    </form>
  )
}
