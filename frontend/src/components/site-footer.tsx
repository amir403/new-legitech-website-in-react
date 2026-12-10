import { Link } from 'react-router'
import { Logo, navLinks } from '@/components/site-header'
import { useSiteSettings } from '@/lib/site-settings'

const footerServices = [
  { to: '/services/custom-software', label: 'Custom software development' },
  { to: '/services/web-development', label: 'Website & web app development' },
  { to: '/services/mobile-apps', label: 'Mobile app development' },
  { to: '/services/saas-products', label: 'SaaS product development' },
]

/** The lime "Have something in mind?" band shown above the footer on most pages. */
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

export function SiteFooter() {
  const s = useSiteSettings()
  const links = socials.filter(([key]) => s[key])
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div>
          <Link to="/" aria-label="LegiTech.io home">
            <Logo />
          </Link>
          {s.footer_tagline ? (
            <p>{s.footer_tagline}</p>
          ) : (
            <p>
              Clear thinking.
              <br />
              Exceptional software.
            </p>
          )}
          {links.length > 0 && (
            <ul className="footer-social" aria-label="Social media">
              {links.map(([key, label]) => (
                <li key={key}>
                  <a href={s[key]!} target="_blank" rel="noreferrer">
                    {label} <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3>Explore</h3>
          {navLinks.map((l) => (
            <Link key={l.to} to={l.to}>
              {l.label}
            </Link>
          ))}
        </div>
        <div>
          <h3>What we do</h3>
          {footerServices.map((l) => (
            <Link key={l.to} to={l.to}>
              {l.label}
            </Link>
          ))}
        </div>
        <div>
          <h3>Let’s build something.</h3>
          <p>
            Your next idea starts
            <br />
            with a conversation.
          </p>
          <Link className="footer-cta" to="/contact">
            Start a project ↗
          </Link>
          {(s.contact_email || s.phone) && (
            <p className="footer-contact">
              {s.contact_email && <a href={`mailto:${s.contact_email}`}>{s.contact_email}</a>}
              {s.phone && <a href={`tel:${s.phone.replace(/[^\d+]/g, '')}`}>{s.phone}</a>}
            </p>
          )}
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} {s.company_name || 'LegiTech.io'}</span>
        <div>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Website terms</Link>
        </div>
        <a href="#top">Back to top ↑</a>
      </div>
    </footer>
  )
}
