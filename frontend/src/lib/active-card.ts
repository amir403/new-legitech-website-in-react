import { useEffect, useRef, useState } from 'react'

/**
 * For stacked sticky cards: the index of the last card whose top has passed the middle of the screen.
 * Measured on every scroll (not an observer) because stuck cards never re-cross the middle on the way back up.
 * `key` resets it when the set of cards changes.
 */
export function useActiveCard(key?: unknown) {
  const [active, setActive] = useState(0)
  const cards = useRef<(HTMLElement | null)[]>([])

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const middle = window.innerHeight / 2
      let current = 0
      cards.current.forEach((el, i) => el && el.getBoundingClientRect().top < middle && (current = i))
      setActive(current)
    }
    const onScroll = () => void (frame ||= requestAnimationFrame(update))
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [key])

  return { active, setActive, ref: (i: number) => (el: HTMLElement | null) => void (cards.current[i] = el) }
}
