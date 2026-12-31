import { useEffect, useEffectEvent } from 'react'

/** Runs when Back (e.g. from Stripe) brings this page out of the browser's memory exactly as it was left, "Starting payment…" included. */
export function usePageRestored(reset: () => void) {
  const onRestored = useEffectEvent(reset)
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => e.persisted && onRestored()
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [])
}
