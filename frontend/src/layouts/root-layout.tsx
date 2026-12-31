import { useEffect, useState } from 'react'
import { isRouteErrorResponse, Link, Outlet, ScrollRestoration, useLocation, useMatches, useRouteError } from 'react-router'
import { useReveal } from '@/lib/reveal'
import { useLiveEffects } from '@/components/live'
import { whatsappLink } from '@/lib/api'
import { useSiteSettings } from '@/lib/site-settings'
import { ContactBand, SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'

function WhatsAppButton() {
  const { whatsapp } = useSiteSettings()
  if (!whatsapp) return null
  return (
    <a className="whatsapp-button" href={whatsappLink(whatsapp)} target="_blank" rel="noreferrer" aria-label="Chat with us on WhatsApp (opens in a new tab)">
      <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="currentColor">
        <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.6-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.8 11.8 0 0 0 4.6 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.2c0-.1-.2-.2-.4-.3Z" />
      </svg>
    </a>
  )
}

/** Appears once the page has scrolled a screen or so; jumps back to the top (smooth scrolling comes from site.css). */
function BackToTop() {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const onScroll = () => setShown(window.scrollY > 700)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return (
    <a className={shown ? 'back-to-top is-shown' : 'back-to-top'} href="#top" aria-label="Back to top" tabIndex={shown ? undefined : -1}>
      ↑
    </a>
  )
}

/** Routes set `handle: { contactBand: false }` to hide the cyan band (contact, privacy, terms). */
function Shell({ children, band = true }: { children: React.ReactNode; band?: boolean }) {
  return (
    <div className="site">
      <a className="skip" href="#main">
        Skip to content
      </a>
      <div id="top"></div>
      {/* Gradients shared by every illustration's glass backdrop (.i-b in site.css uses url(#art-glass)). */}
      <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: 'absolute' }}>
        <defs>
          <linearGradient id="art-glass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" className="glass-top" />
            <stop offset=".55" className="glass-mid" />
            <stop offset="1" className="glass-end" />
          </linearGradient>
          <linearGradient id="art-glass-edge" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" className="glass-edge-top" />
            <stop offset="1" className="glass-edge-end" />
          </linearGradient>
        </defs>
      </svg>
      <SiteHeader />
      <main id="main">{children}</main>
      {band && <ContactBand />}
      <SiteFooter />
      <WhatsAppButton />
      <BackToTop />
      {/* Every full page load has the key "default"; without the address, a typed one would open at the last page's scroll position. */}
      <ScrollRestoration getKey={(l) => (l.key === 'default' ? l.pathname + l.search : l.key)} />
    </div>
  )
}

export function RootLayout() {
  const matches = useMatches()
  const { pathname } = useLocation()
  const band = !matches.some((m) => (m.handle as { contactBand?: boolean } | undefined)?.contactBand === false)
  useReveal(pathname)
  useLiveEffects()
  return (
    <Shell band={band}>
      {/* Keyed by path so each page plays its entrance once; the home hero has its own (see site.css, Motion). */}
      <div key={pathname} className={pathname === '/' ? undefined : 'page-enter'}>
        <Outlet />
      </div>
    </Shell>
  )
}

/** Shown on first load while the page's API data arrives, so visitors see the header and footer instead of a blank screen. */
export function LoadingShell() {
  return (
    <Shell band={false}>
      <section className="page-hero section" aria-busy="true" />
    </Shell>
  )
}

const lostLinks = [
  ['/services', 'Services', 'Websites, apps, custom software and automation.'],
  ['/pricing', 'Pricing', 'Fixed-price website and online store packages.'],
  ['/work', 'Our work', 'Product concepts and how we approach them.'],
  ['/insights', 'Insights', 'Practical guides for planning a project.'],
  ['/contact', 'Start a project', 'Tell us what you need and we will reply by email.'],
] as const

export function RouteError() {
  const error = useRouteError()
  const notFound = isRouteErrorResponse(error) && error.status === 404
  if (!notFound) console.error(error)
  return (
    <Shell>
      <title>{notFound ? 'Page not found | LegiTech.io' : 'Something went wrong | LegiTech.io'}</title>
      <meta name="robots" content="noindex" />
      <section className="page-hero section">
        <p className="eyebrow">{notFound ? '404 / PAGE NOT FOUND' : 'SOMETHING WENT WRONG'}</p>
        <h1>
          {notFound ? 'This page' : 'We could not'}
          <br />
          <span>{notFound ? 'has moved on.' : 'load this page.'}</span>
        </h1>
        <p className="intro">{notFound ? 'The page you were looking for does not exist.' : 'Please refresh, or try again in a moment.'}</p>
        <div className="hero-actions">
          <Link className="pill" to="/">
            Back to home <span>↗</span>
          </Link>
        </div>
      </section>
      {notFound && (
        <section className="section">
          <p className="eyebrow">YOU MIGHT BE LOOKING FOR</p>
          <ul className="lost-links">
            {lostLinks.map(([to, title, body]) => (
              <li key={to}>
                <Link to={to}>
                  <b>{title} ↗</b>
                  <span>{body}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Shell>
  )
}
