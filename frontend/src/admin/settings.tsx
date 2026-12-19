import { useState, type FormEvent } from 'react'
import { useLoaderData, useOutletContext, useRevalidator } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AdminValidationError, adminFetch, apiError, canAccess, type Admin } from './api'
import { card, cardTitle } from './details'

type Field = { key: string; label: string; group: string; public: boolean }
type Settings = { values: Record<string, string | null>; fields: Field[] }

export const loader = async () => (await adminFetch<{ data: Settings }>('GET', '/settings')).data

const help: Record<string, string> = {
  enquiry_email: 'Contact form enquiries and paid orders are emailed here. Empty uses the address set on the server.',
  whatsapp: 'For example +44 7700 900123. Adds a WhatsApp button to every page of the website.',
  footer_tagline: 'Shown under the logo in the footer.',
  availability: 'Shown as a badge on the home page, for example “Taking on two new projects this month”. Leave empty to hide it, and keep it true.',
}
const types: Record<string, string> = { enquiry_email: 'email', contact_email: 'email', phone: 'tel', whatsapp: 'tel' }

export function SettingsPage() {
  const { values, fields } = useLoaderData<typeof loader>()
  const write = canAccess(useOutletContext<Admin>(), 'settings', true)
  const { revalidate } = useRevalidator()
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const groups = [...new Set(fields.map((f) => f.group))]

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setErrors({})
    try {
      await adminFetch('PUT', '/settings', Object.fromEntries(new FormData(event.currentTarget)))
      toast.success('Settings saved')
      revalidate()
    } catch (err) {
      if (err instanceof AdminValidationError) setErrors(Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v[0]])))
      toast.error(apiError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-7xl">
      <h1 className="mb-2 text-2xl font-bold">Site settings</h1>
      <p className="mb-6 text-muted-foreground">Contact details and links used across the website. Leave a field empty to hide it.</p>
      <form onSubmit={submit} className="grid gap-4">
        <div className="grid items-start gap-4 xl:grid-cols-2">
        {groups.map((group) => (
          <fieldset key={group} disabled={!write} className={card + ' grid gap-4 sm:grid-cols-2'}>
            <legend className={cardTitle + ' float-left mb-1 w-full sm:col-span-2'}>{group}</legend>
            {fields.filter((f) => f.group === group).map((f) => (
              <div key={f.key} className="grid content-start gap-2">
                <Label htmlFor={'setting-' + f.key}>
                  {f.label}
                  {!f.public && <span className="font-normal text-muted-foreground"> (not shown on the site)</span>}
                </Label>
                <Input
                  id={'setting-' + f.key}
                  name={f.key}
                  type={types[f.key] ?? (f.key.endsWith('_url') ? 'url' : 'text')}
                  defaultValue={values[f.key] ?? ''}
                  placeholder={f.key.endsWith('_url') ? 'https://' : undefined}
                  aria-invalid={errors[f.key] ? true : undefined}
                  aria-describedby={errors[f.key] || help[f.key] ? 'setting-' + f.key + '-help' : undefined}
                />
                {(errors[f.key] || help[f.key]) && (
                  <p id={'setting-' + f.key + '-help'} className={errors[f.key] ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
                    {errors[f.key] ?? help[f.key]}
                  </p>
                )}
              </div>
            ))}
          </fieldset>
        ))}
        </div>
        {write && (
          <div className="sticky bottom-0 z-10 -mx-1 border-t bg-background/95 px-1 py-3 backdrop-blur">
            <Button disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</Button>
          </div>
        )}
      </form>
    </div>
  )
}
