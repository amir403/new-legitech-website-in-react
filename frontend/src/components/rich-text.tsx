import { Fragment, type ReactNode } from 'react'

/**
 * The small formatting the admin offers in long text: **bold**, [a link](https://…) and lines starting with "- " as a list.
 * Blank lines start a new paragraph; single line breaks are kept. Built as React elements, never as HTML, so text can't inject markup.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks = text.split(/\n\s*\n/).map((b) => b.replace(/^\n+|\n+$/g, '')).filter(Boolean)
  return blocks.map((block, i) => {
    const rows = block.split('\n')
    if (rows.every((r) => /^\s*[-•]\s+/.test(r)))
      return (
        <ul key={i} className={className}>
          {rows.map((r, j) => <li key={j}>{inline(r.replace(/^\s*[-•]\s+/, ''))}</li>)}
        </ul>
      )
    return (
      <p key={i} className={className}>
        {rows.map((r, j) => (
          <Fragment key={j}>
            {j > 0 && <br />}
            {inline(r)}
          </Fragment>
        ))}
      </p>
    )
  })
}

// Links may go to the site itself, the web or email; anything else (javascript:, data:) stays plain text.
const SAFE_URL = /^(https?:\/\/|mailto:|\/(?!\/))/

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = []
  const pattern = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g
  let last = 0
  for (const m of text.matchAll(pattern)) {
    if (m.index > last) out.push(text.slice(last, m.index))
    if (m[1] !== undefined) out.push(<strong key={m.index}>{m[1]}</strong>)
    else if (SAFE_URL.test(m[3])) {
      const external = !m[3].startsWith('/')
      out.push(
        <a key={m.index} href={m[3]} className="under-link" {...(external && { target: '_blank', rel: 'noreferrer' })}>
          {m[2]}
          {external && <span className="sr-only"> (opens in a new tab)</span>}
        </a>,
      )
    } else out.push(m[0])
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}
