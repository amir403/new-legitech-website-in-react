import { useEffect } from 'react'

/** Section headings, card grids' items and other blocks that fade up as they scroll into view. */
const TARGETS = [
  'main .section-heading',
  'main .detail-intro',
  'main .concept-section',
  'main .featured-insight',
  'main .pricing-teaser',
  'main .service-guide',
  'main .delivery-route',
  'main .service-shelf',
  ...[
    'expanded-services', 'project-grid', 'industry-grid', 'article-grid', 'process-grid', 'principles', 'stack-grid',
    'feature-grid', 'related-links', 'ways-grid', 'order-steps', 'team-grid',
    'values-grid', 'reading-path', 'lost-links', 'bundle-list', 'cart-picks',
  ].map((grid) => `main .${grid} > *`),
].join(',')

const STEP = 60 // ms between items revealed together
const MAX_DELAY = 300

/**
 * Scroll reveal for the public site, run once per page. Only content that starts below the fold is hidden
 * (so nothing visible ever flashes), each item reveals once, and the classes are removed afterwards so
 * hover transitions keep their own speed. Reduced motion is handled in CSS (fade only).
 */
export function useReveal(key: string) {
  useEffect(() => {
    // A page opened in a background tab doesn't render, so the observer would not fire: show everything as is.
    if (!('IntersectionObserver' in window) || document.visibilityState === 'hidden') return
    const fold = window.innerHeight * 0.92
    const items = [...document.querySelectorAll<HTMLElement>(TARGETS)].filter((el) => el.getBoundingClientRect().top > fold)
    if (!items.length) return

    items.forEach((el) => el.classList.add('reveal-pending'))
    const timers: number[] = []
    const observer = new IntersectionObserver(
      (entries) => {
        const shown = entries.filter((e) => e.isIntersecting).map((e) => e.target as HTMLElement)
        shown.forEach((el, i) => {
          observer.unobserve(el)
          const delay = Math.min(i * STEP, MAX_DELAY)
          el.style.setProperty('--reveal-delay', `${delay}ms`)
          el.classList.add('reveal-in')
          timers.push(window.setTimeout(() => {
            el.classList.remove('reveal-pending', 'reveal-in')
            el.style.removeProperty('--reveal-delay')
          }, delay + 650))
        })
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    items.forEach((el) => observer.observe(el))

    return () => {
      observer.disconnect()
      timers.forEach(clearTimeout)
      // Leaving the page early: never leave anything hidden.
      items.forEach((el) => el.classList.remove('reveal-pending', 'reveal-in'))
    }
  }, [key])
}
