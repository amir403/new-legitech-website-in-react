import type { ReactNode } from 'react'

/** The cards inside an open order or enquiry row. */
export const card = 'flex min-w-0 flex-col rounded-lg border bg-background p-4'
export const cardTitle = 'text-xs font-semibold tracking-wide text-muted-foreground uppercase'

/**
 * The open row's content. Its grids follow its own width (container queries), and it is sticky
 * and capped to the screen so a table wider than a phone does not push it off-screen.
 */
export function DetailsShell({ children }: { children: ReactNode }) {
  return <div className="@container sticky left-0 grid max-w-[calc(100vw-3.5rem)] gap-3 md:max-w-[calc(100vw-var(--sidebar-width,16rem)-6.5rem)]">{children}</div>
}

/** A strip of key facts at the top of an open row. */
export function Facts({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-2 gap-2 @xl:grid-cols-3 @4xl:grid-cols-6">{children}</dl>
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border bg-background px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate text-sm font-medium">{children}</dd>
    </div>
  )
}
