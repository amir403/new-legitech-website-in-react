import { ChevronLeftIcon, ChevronRightIcon, ExternalLinkIcon, ImagePlusIcon, Maximize2Icon, XIcon } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useCallback, useEffect, useId, useRef, useState, type DragEvent } from 'react'
import { Link, useLoaderData, useOutletContext, useRevalidator, type LoaderFunctionArgs } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { adminFetch, adminUpload, apiError, canAccess, type Admin } from './api'
import type { TablePage } from './table-pagination'
import { ConfirmButton } from './confirm-button'

export type Media = { id: number; url: string; thumb_url: string; original_name: string; alt: string | null; width: number; height: number; size: number; created_at: string }

const ACCEPT = 'image/jpeg,image/png,image/webp'
const MAX_BYTES = 5 * 1024 * 1024
const kb = (bytes: number) => (bytes < 1024 * 1024 ? Math.round(bytes / 1024) + ' KB' : (bytes / 1024 / 1024).toFixed(1) + ' MB')

const list = (page = 1, q = '') => adminFetch<TablePage<Media>>('GET', `/media?${new URLSearchParams({ page: String(page), per_page: '24', ...(q ? { q } : {}) })}`)

export const loader = ({ request }: LoaderFunctionArgs) => {
  const params = new URL(request.url).searchParams
  return list(Number(params.get('page')) || 1, params.get('q') ?? '')
}

/** Uploads files one by one (checked here first for type and size, then again by the server). */
async function uploadFiles(files: FileList | File[]) {
  const done: Media[] = []
  for (const file of Array.from(files)) {
    if (!ACCEPT.split(',').includes(file.type)) {
      toast.error(`${file.name}: only JPG, PNG and WebP images can be uploaded.`)
      continue
    }
    if (file.size > MAX_BYTES) {
      toast.error(`${file.name}: images can be up to 5 MB.`)
      continue
    }
    const body = new FormData()
    body.append('file', file)
    try {
      done.push((await adminUpload<{ data: Media }>('/media', body)).data)
    } catch (err) {
      toast.error(`${file.name}: ${apiError(err)}`)
    }
  }
  if (done.length) toast.success(done.length === 1 ? 'Image uploaded' : `${done.length} images uploaded`)
  return done
}

/** A drop zone plus a file button. */
function UploadZone({ onUploaded }: { onUploaded: (media: Media[]) => void }) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)

  async function handle(files: FileList | File[] | null) {
    if (!files?.length) return
    setBusy(true)
    onUploaded(await uploadFiles(files))
    setBusy(false)
    if (input.current) input.current.value = ''
  }

  function drop(event: DragEvent) {
    event.preventDefault()
    setOver(false)
    void handle(event.dataTransfer.files)
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={'grid place-items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center text-sm transition-colors ' + (over ? 'border-primary bg-primary/10' : 'border-border')}
    >
      <ImagePlusIcon aria-hidden="true" className="size-7 text-muted-foreground" />
      <p>{busy ? 'Uploading…' : 'Drag images here, or'}</p>
      <input ref={input} id={id} type="file" aria-label="Upload images" accept={ACCEPT} multiple className="sr-only" onChange={(e) => void handle(e.target.files)} disabled={busy} />
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>Choose files</Button>
      <p className="text-xs text-muted-foreground">JPG, PNG or WebP, up to 5 MB. Saved as WebP, up to 1600px wide.</p>
    </div>
  )
}

/** Admin → Media library. */
export function MediaLibrary() {
  const page = useLoaderData<typeof loader>()
  const write = canAccess(useOutletContext<Admin>(), 'media', true)
  const { revalidate } = useRevalidator()
  const [viewing, setViewing] = useState<number | null>(null)
  const opener = useRef<HTMLButtonElement | null>(null)

  async function saveAlt(item: Media, alt: string) {
    if (alt === (item.alt ?? '')) return
    try {
      await adminFetch('PATCH', `/media/${item.id}`, { alt })
      toast.success('Description saved')
      revalidate()
    } catch (err) {
      toast.error(apiError(err))
    }
  }

  async function remove(item: Media) {
    try {
      await adminFetch('DELETE', `/media/${item.id}`)
      toast.success('Image deleted')
      revalidate()
    } catch (err) {
      toast.error(apiError(err))
    }
  }

  async function copy(item: Media) {
    try {
      await navigator.clipboard.writeText(item.url)
      toast.success('Link copied')
    } catch {
      toast.error('Copy is not available here. The link is ' + item.url)
    }
  }

  return (
    <>
      <h1 className="mb-2 text-2xl font-bold">Media library <span className="text-base font-normal text-muted-foreground">({page.total})</span></h1>
      <p className="mb-6 text-muted-foreground">Images for team photos and article covers. Pick them from the image fields when editing content.</p>
      {write && <div className="mb-6"><UploadZone onUploaded={() => revalidate()} /></div>}
      {page.data.length === 0 ? (
        <p className="rounded-xl border p-10 text-center text-muted-foreground">No images yet.</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-4">
          {page.data.map((item, i) => (
            <li key={item.id} className="overflow-hidden rounded-xl border bg-card">
              <button type="button" onClick={(e) => ((opener.current = e.currentTarget), setViewing(i))} className="group relative block w-full overflow-hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring" aria-label={`View ${item.original_name} full size`}>
                <img src={item.thumb_url} alt={item.alt ?? ''} width={600} height={Math.round((600 * item.height) / item.width)} loading="lazy" className="aspect-[4/3] w-full bg-muted object-cover transition-transform duration-300 motion-safe:group-hover:scale-105" />
                <span className="absolute right-2 top-2 grid size-8 place-items-center rounded-md bg-background/85 opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true"><Maximize2Icon className="size-4" /></span>
              </button>
              <div className="grid gap-2 p-3 text-sm">
                <p className="truncate font-medium" title={item.original_name}>{item.original_name}</p>
                <p className="text-xs text-muted-foreground">{item.width} × {item.height} · {kb(item.size)}</p>
                {write ? (
                  <Input aria-label={`Description of ${item.original_name}`} placeholder="Describe the image" defaultValue={item.alt ?? ''} maxLength={255} onBlur={(e) => void saveAlt(item, e.target.value)} />
                ) : (
                  item.alt && <p className="text-xs">{item.alt}</p>
                )}
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => void copy(item)}>Copy link</Button>
                  {write && <ConfirmButton variant="destructive" size="sm" title={`Delete ${item.original_name}?`} description="This cannot be undone." confirmLabel="Delete" onConfirm={() => void remove(item)}>Delete</ConfirmButton>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {page.last_page > 1 && <PageLinks current={page.current_page} last={page.last_page} />}
      <Viewer items={page.data} index={viewing} onIndex={setViewing} onClosed={() => opener.current?.focus()} />
    </>
  )
}

/** Full-screen view of one image, with the previous and next ones on this page (arrow keys too). Esc closes it. */
function Viewer({ items, index, onIndex, onClosed }: { items: Media[]; index: number | null; onIndex: (i: number | null) => void; onClosed: () => void }) {
  const item = index === null ? null : items[index]
  const step = (by: number) => index !== null && items.length > 1 && onIndex((index + by + items.length) % items.length)
  const control = 'grid size-10 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white'

  return (
    <Dialog.Root open={item !== null} onOpenChange={(open) => !open && onIndex(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/95 backdrop-blur-sm motion-safe:animate-in motion-safe:fade-in-0" />
        <Dialog.Content
          className="fixed inset-0 z-50 grid grid-rows-[auto_minmax(0,1fr)_auto] p-3 text-white outline-none sm:p-5"
          // Back to the picture that was opened, since this dialog has no Radix trigger to return to.
          onCloseAutoFocus={(e) => (e.preventDefault(), onClosed())}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') step(1)
            if (e.key === 'ArrowLeft') step(-1)
          }}
        >
          {item && (
            <>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <Dialog.Title className="truncate text-sm font-medium">{item.original_name}</Dialog.Title>
                  <Dialog.Description className="text-xs text-white/60">
                    {item.width} × {item.height} · {kb(item.size)}{items.length > 1 && ` · ${index! + 1} of ${items.length}`}
                  </Dialog.Description>
                </div>
                <div className="flex shrink-0 gap-2">
                  <a href={item.url} target="_blank" rel="noreferrer" className={control} aria-label="Open the original in a new tab"><ExternalLinkIcon className="size-4" aria-hidden="true" /></a>
                  <Dialog.Close className={control} aria-label="Close"><XIcon className="size-5" aria-hidden="true" /></Dialog.Close>
                </div>
              </div>
              <div className="relative grid min-h-0 place-items-center py-3">
                <img key={item.id} src={item.url} alt={item.alt ?? ''} className="max-h-full max-w-full rounded-md object-contain motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95" />
                {items.length > 1 && (
                  <>
                    <button type="button" onClick={() => step(-1)} className={control + ' absolute left-0 top-1/2 -translate-y-1/2'} aria-label="Previous image"><ChevronLeftIcon className="size-5" aria-hidden="true" /></button>
                    <button type="button" onClick={() => step(1)} className={control + ' absolute right-0 top-1/2 -translate-y-1/2'} aria-label="Next image"><ChevronRightIcon className="size-5" aria-hidden="true" /></button>
                  </>
                )}
              </div>
              {item.alt && <p className="text-center text-sm text-white/80">{item.alt}</p>}
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function PageLinks({ current, last }: { current: number; last: number }) {
  return (
    <nav aria-label="Pages" className="mt-6 flex items-center justify-center gap-3 text-sm">
      <Button asChild variant="outline" size="sm" className={current <= 1 ? 'pointer-events-none opacity-50' : ''}><Link to={`?page=${current - 1}`} aria-disabled={current <= 1}>Previous</Link></Button>
      <span className="tabular-nums">Page {current} of {last}</span>
      <Button asChild variant="outline" size="sm" className={current >= last ? 'pointer-events-none opacity-50' : ''}><Link to={`?page=${current + 1}`} aria-disabled={current >= last}>Next</Link></Button>
    </nav>
  )
}

/**
 * The "image" field in content forms: shows the chosen image, and opens the library to pick or upload one.
 * The value is the image URL ("/storage/media/…webp"), or null.
 */
export function ImageField({ id, value, onChange, invalid }: { id: string; value: string | null; onChange: (url: string | null) => void; invalid?: boolean }) {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Media[] | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    list().then((page) => setItems(page.data), (err) => setError(apiError(err)))
  }, [])
  useEffect(() => {
    if (open && items === null) load()
  }, [open, items, load])

  function pick(item: Media) {
    onChange(item.url)
    setOpen(false)
  }

  return (
    <div className="grid gap-3" id={id} aria-invalid={invalid}>
      {value ? (
        <div className="flex flex-wrap items-center gap-4">
          <img src={value} alt="" className="size-24 rounded-lg border bg-muted object-cover" />
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>Change image</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>Remove</Button>
          </div>
        </div>
      ) : (
        <Button type="button" variant="outline" className="justify-self-start" onClick={() => setOpen(true)}>Choose image</Button>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>Choose an image</SheetTitle>
            <SheetDescription>Pick one from the media library, or upload a new one.</SheetDescription>
          </SheetHeader>
          <div className="grid gap-4 px-4 pb-6">
            <UploadZone onUploaded={(uploaded) => {
              if (uploaded.length === 1) pick(uploaded[0])
              else if (uploaded.length) setItems((current) => [...uploaded, ...(current ?? [])])
            }} />
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {items === null && !error && <p className="text-sm text-muted-foreground">Loading images…</p>}
            {items?.length === 0 && <p className="text-sm text-muted-foreground">The library is empty. Upload an image above.</p>}
            <ul className="grid grid-cols-3 gap-3">
              {items?.map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => pick(item)} className={'block w-full overflow-hidden rounded-lg border-2 focus-visible:outline-2 ' + (value === item.url ? 'border-primary' : 'border-transparent hover:border-ring')}>
                    <img src={item.thumb_url} alt={item.alt || item.original_name} className="aspect-square w-full bg-muted object-cover" loading="lazy" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
