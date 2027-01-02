import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A page hero's second line that cycles through `lines` once and settles back on the first, all within
 * about five seconds (so it needs no pause control). Screen readers and reduced motion only get lines[0].
 */
export function HeroRotator({ lines }: { lines: string[] }) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    if (reducedMotion()) return
    const timers = lines.slice(1).concat(lines[0]).map((_, i) => window.setTimeout(() => setStep((i + 1) % lines.length), 1300 * (i + 1)))
    return () => timers.forEach(clearTimeout)
  }, [lines])
  return (
    <>
      <span className="sr-only">{lines[0]}</span>
      <span className="hero-rotator" aria-hidden="true">
        {lines.map((line, i) => (
          <span key={line} className={i === step ? 'is-on' : undefined}>
            {line}
          </span>
        ))}
      </span>
    </>
  )
}

/** The cyan strip of words that scrolls sideways (pauses under the pointer). The repeat is hidden from screen readers. */
export function Marquee({ items }: { items: string[] }) {
  if (!items.length) return null
  return (
    <div className="discipline">
      {[0, 1].map((copy) => (
        <div key={copy} className="discipline-track" aria-hidden={copy === 1 || undefined}>
          {items.map((item) => (
            <span key={item}>
              {item} <b>✳</b>
            </span>
          ))}
        </div>
      ))}
    </div>
  )
}

/** Counts every number in an element's text up from zero ("£1,500 – £2,500", "08", "£4.2k"), keeping its format. */
export function countUp(el: Element, ms = 1100) {
  const nodes: Text[] = []
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) nodes.push(walker.currentNode as Text)
  nodes.forEach((node) => {
    const text = node.textContent ?? ''
    const numbers = [...text.matchAll(/\d[\d,]*(\.\d+)?/g)].map((m) => m[0])
    if (!numbers.length) return
    const start = performance.now()
    let written = text
    const tick = (now: number) => {
      // Changed by a click in the meantime: leave the new number alone.
      if (node.textContent !== written) return
      const t = Math.min((now - start) / ms, 1)
      const ease = 1 - (1 - t) ** 3
      let i = 0
      node.textContent = text.replace(/\d[\d,]*(\.\d+)?/g, () => {
        const num = numbers[i++]
        const decimals = num.split('.')[1]?.length ?? 0
        const value = parseFloat(num.replace(/,/g, '')) * ease
        if (num.includes(',')) return Math.round(value).toLocaleString('en-GB')
        const s = value.toFixed(decimals)
        return decimals ? s : s.padStart(num.length, '0')
      })
      if (t < 1) requestAnimationFrame(tick)
      else node.textContent = text
      written = node.textContent ?? ''
    }
    requestAnimationFrame(tick)
  })
}

/** Cards that get a soft cyan light following the pointer. */
const SPOT = '.service-card,.article-card,.project-card,.industry-grid a,.related-links a,.principles article,.process-grid article,.feature-grid article,.deliverables article,.values-grid article,.stack-grid article,.package-card,.team-grid article,.featured-insight'

/**
 * Site-wide live touches, run once per page: numbers marked `data-count` count up the first time they scroll
 * into view, and cards follow the pointer with a light. Reduced motion skips the counting.
 */
export function useLiveEffects() {
  const { pathname } = useLocation()

  useEffect(() => {
    if (reducedMotion() || !('IntersectionObserver' in window) || document.visibilityState === 'hidden') return
    // Wait a frame so the new page's content is in the DOM.
    let observer: IntersectionObserver | undefined
    const frame = requestAnimationFrame(() => {
      const items = document.querySelectorAll('main [data-count]')
      observer = new IntersectionObserver(
        (entries) =>
          entries.forEach((e) => {
            if (!e.isIntersecting) return
            observer?.unobserve(e.target)
            countUp(e.target)
          }),
        { threshold: 0.6 },
      )
      items.forEach((el) => observer?.observe(el))
    })
    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
    }
  }, [pathname])

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const card = (e.target as Element | null)?.closest?.(SPOT) as HTMLElement | null
      if (!card) return
      const r = card.getBoundingClientRect()
      card.style.setProperty('--mx', `${e.clientX - r.left}px`)
      card.style.setProperty('--my', `${e.clientY - r.top}px`)
    }
    document.addEventListener('pointermove', onMove, { passive: true })
    return () => document.removeEventListener('pointermove', onMove)
  }, [])
}
