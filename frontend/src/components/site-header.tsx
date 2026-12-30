import { useEffect, useState } from 'react'
import { ShoppingBag } from 'lucide-react'
import { Link, NavLink, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { useCart } from '@/lib/cart'
import { useNavServices } from '@/lib/site-settings'

/**
 * Desktop "Services" menu: opens on hover or keyboard focus (CSS :hover / :focus-within) and lists every service
 * with its one-line summary. The Services link itself still goes to /services; phones get the plain link.
 */
function ServicesMenu() {
  const services = useNavServices()
  // After a click the pointer is still over the menu; keep it shut until the pointer leaves.
  const [held, setHeld] = useState(false)
  const close = () => {
    setHeld(true)
    ;(document.activeElement as HTMLElement | null)?.blur()
  }
  return (
    <div className={held ? 'nav-services is-held' : 'nav-services'} onMouseLeave={() => setHeld(false)}>
      <NavLink to="/services">Services</NavLink>
      {services.length > 0 && (
        <div className="mega" onClick={(e) => (e.target as HTMLElement).closest('a') && close()}>
          <ul>
            {services.map((s) => (
              <li key={s.slug}>
                <Link to={`/services/${s.slug}`}>
                  <span aria-hidden="true">{s.number}</span>
                  <b>{s.name}</b>
                  <small>{s.summary}</small>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mega-aside">
            <p>Not sure which you need?</p>
            <small>Tell us the problem and we will suggest the simplest way to solve it.</small>
            <Link className="pill" to="/contact">
              Start a project <span aria-hidden="true">↗</span>
            </Link>
            <Link className="under-link" to="/services">
              All services ↗
            </Link>
            <Link className="under-link" to="/pricing">
              Fixed-price packages ↗
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}

/** Shown only once something is in the cart, so the header stays as designed for everyone else. */
function CartLink() {
  const count = useCart().length
  if (!count) return null
  return (
    <Link className="cart-link" to="/checkout" aria-label={`Cart, ${count} ${count === 1 ? 'item' : 'items'}`}>
      <ShoppingBag aria-hidden="true" size={18} />
      <span className="cart-label">Cart</span>
      <span className="cart-count">{count}</span>
    </Link>
  )
}

export const navLinks = [
  { to: '/services', label: 'Services' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/shop', label: 'Shop' },
  { to: '/work', label: 'Our work' },
  { to: '/about', label: 'About' },
  { to: '/industries', label: 'Industries' },
  { to: '/insights', label: 'Insights' },
]

export const Logo = () => <img className="site-logo" src="/legitech-logo.png" alt="LegiTech.io" width={270} height={68} />

/** index.html sets the `dark` class before first paint (saved choice, else system preference); this only flips and saves it. */
function ThemeToggle() {
  const [isLight, setIsLight] = useState(() => !document.documentElement.classList.contains('dark'))
  const toggle = () => {
    const light = !isLight
    document.documentElement.classList.toggle('dark', !light)
    try {
      localStorage.setItem('legitech-theme', light ? 'light' : 'dark')
    } catch {
      // Storage can be blocked (private mode); the theme still applies for this visit.
    }
    setIsLight(light)
  }
  return (
    <Button
      type="button"
      variant="ghost"
      className="theme-toggle"
      aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
      onClick={toggle}
    >
      {isLight ? '☾' : '☀'} <span>{isLight ? 'Dark' : 'Light'}</span>
    </Button>
  )
}

export function SiteHeader() {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return (
    <header className="nav">
      <Link className="logo-link" to="/" aria-label="LegiTech.io home">
        <Logo />
      </Link>
      <nav id="main-nav" aria-label="Main navigation" className={open ? 'is-open' : undefined} onClick={(e) => (e.target as HTMLElement).closest('a') && setOpen(false)}>
        {navLinks.map((l) =>
          l.to === '/services' ? (
            <ServicesMenu key={l.to} />
          ) : (
            <NavLink key={l.to} to={l.to}>
              {l.label}
            </NavLink>
          ),
        )}
        <NavLink className="mobile-account" to="/account">
          My account
        </NavLink>
        <Link className="mobile-contact" to="/contact">
          Start a project ↗
        </Link>
      </nav>
      <Button asChild className="nav-cta">
        <Link to="/contact">
          Let’s talk <span>↗</span>
        </Link>
      </Button>
      <CartLink />
      <ThemeToggle />
      <Button
        type="button"
        variant="ghost"
        className="menu-toggle"
        aria-expanded={open}
        aria-controls="main-nav"
        aria-label={open ? 'Close navigation' : 'Open navigation'}
        onClick={() => setOpen((o) => !o)}
      >
        <span></span>
        <span></span>
      </Button>
    </header>
  )
}
