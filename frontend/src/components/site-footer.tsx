import { Link } from 'react-router'
import { Logo, navLinks } from '@/components/site-header'
import { whatsappLink } from '@/lib/api'
import { useNavServices, useSiteSettings } from '@/lib/site-settings'

const footerServices = [
  { to: '/services/custom-software', label: 'Custom software development' },
  { to: '/services/web-development', label: 'Website & web app development' },
  { to: '/services/mobile-apps', label: 'Mobile app development' },
  { to: '/services/saas-products', label: 'SaaS product development' },
]

/** The cyan "Have something in mind?" band shown above the footer on most pages. */
export function ContactBand() {
  return (
    <section className="contact section">
      <div>
        <p className="eyebrow">HAVE SOMETHING IN MIND?</p>
        <h2>
          Let’s make
          <br />
          your next move.
        </h2>
      </div>
      <Link className="round-cta" to="/contact" aria-label="Start a project enquiry">
        ↗
      </Link>
      <div className="contact-bottom">
        <p>Big ambition. Clear direction. Let’s start there.</p>
        <Link to="/contact">Start a conversation ↗</Link>
      </div>
    </section>
  )
}

const socials = [
  ['linkedin_url', 'LinkedIn'],
  ['instagram_url', 'Instagram'],
  ['x_url', 'X'],
  ['facebook_url', 'Facebook'],
] as const

/**
 * Dark footer that glows cyan at the bottom: a large contact line, four link columns,
 * and the LegiTech wordmark across the full width (an SVG so it always fits the width exactly).
 */
export function SiteFooter() {
  const s = useSiteSettings()
  const services = useNavServices()
  // Leave out a service that is hidden in the admin: its page is a 404.
  const shownServices = footerServices.filter((l) => !services.length || services.some((x) => l.to === `/services/${x.slug}`))
  const links = socials.filter(([key]) => s[key])
  const company = s.company_name || 'LegiTech.io'
  return (
    <footer className="site-footer">
      <div className="footer-top">
        <Link to="/" aria-label="LegiTech.io home" className="footer-logo">
          <Logo />
        </Link>
        {s.contact_email ? (
          <a className="footer-hello" href={`mailto:${s.contact_email}`}>
            {s.contact_email}
          </a>
        ) : (
          <Link className="footer-hello" to="/contact">
            Start a project ↗
          </Link>
        )}
        <p className="footer-tagline">{s.footer_tagline || 'Clear thinking. Exceptional software.'}</p>
      </div>
      <div className="footer-main">
        <nav aria-label="Footer">
          <h3>Explore</h3>
          {navLinks.map((l) => (
            <Link key={l.to} to={l.to}>
              {l.label}
            </Link>
          ))}
          <Link to="/account">My account</Link>
        </nav>
        <div>
          <h3>What we do</h3>
          {shownServices.map((l) => (
            <Link key={l.to} to={l.to}>
              {l.label}
            </Link>
          ))}
        </div>
        <div>
          <h3>{links.length ? 'Elsewhere' : 'Get in touch'}</h3>
          {links.length > 0 ? (
            links.map(([key, label]) => (
              <a key={key} href={s[key]!} target="_blank" rel="noreferrer">
                {label} <span className="sr-only">(opens in a new tab)</span>
              </a>
            ))
          ) : (
            <Link to="/contact">Start a conversation</Link>
          )}
          {s.phone && <a href={`tel:${s.phone.replace(/[^\d+]/g, '')}`}>{s.phone}</a>}
          {s.whatsapp && (
            <a href={whatsappLink(s.whatsapp)} target="_blank" rel="noreferrer">
              WhatsApp <span className="sr-only">(opens in a new tab)</span>
            </a>
          )}
          {s.address && <p>{s.address}</p>}
        </div>
        <div>
          <p className="footer-copy">
            © {new Date().getFullYear()} {company}. All rights reserved.
          </p>
          <Link to="/privacy">Privacy notice</Link>
          <Link to="/terms">Website terms</Link>
          <a href="#top">Back to top ↑</a>
        </div>
      </div>
      <svg className="footer-wordmark" viewBox="0 0 1000 205" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="footer-wordmark-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".72" />
            <stop offset="1" stopColor="#fff" stopOpacity=".22" />
          </linearGradient>
        </defs>
        <text x="0" y="198" textLength="1000" lengthAdjust="spacingAndGlyphs" fill="url(#footer-wordmark-fill)">
          LegiTech
        </text>
      </svg>
    </footer>
  )
}
