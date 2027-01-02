import { Link, useLoaderData, useSearchParams } from 'react-router'
import { ProjectForm, type EnquiryOptions } from '@/components/project-form'
import { get, whatsappLink } from '@/lib/api'
import { useSiteSettings } from '@/lib/site-settings'
import { HeroRotator } from '@/components/live'

export const loader = ({ request }: { request: Request }) => get<EnquiryOptions>('/enquiry-options', request.signal)

const rotator = ['Starts right here.', 'Gets a clear reply.', 'Takes shape.']

export default function Contact() {
  const options = useLoaderData<typeof loader>()
  const site = useSiteSettings()
  // Pricing "Get started" links pre-fill the service and the start of the brief.
  const [params] = useSearchParams()
  const presetService = options.services.find((s) => s === params.get('service'))
  const interest = params.get('interest')
  // What the visitor ticked on a service page.
  const needs = params.getAll('need').slice(0, 12)

  return (
    <>
      <title>Start a project | LegiTech.io</title>
      <meta name="description" content="Tell LegiTech.io about your software, website or app project." />
      <section className="page-hero section">
        <p className="eyebrow">START A CONVERSATION</p>
        <h1>
          Your next idea.
          <br />
          <span>
            <HeroRotator lines={rotator} />
          </span>
        </h1>
        <p className="intro">Tell us what you have in mind. A few clear details are all you need to shape the first conversation.</p>
      </section>
      <section className="section contact-layout">
        <aside>
          <p className="eyebrow">LET’S GET THE BASICS RIGHT</p>
          <h2>
            What would
            <br />
            you like to build?
          </h2>
          <p>A new product, a better website or a simpler way to work. Start with the challenge and we can take it from there.</p>
          <div className="contact-note">
            <h3>We reply by email.</h3>
            <p>Sending this form shares your details with our team so we can respond. You can also copy or download the brief to keep a copy.</p>
          </div>
          <p className="small-copy">Please leave out passwords, payment information and other sensitive details.</p>
        </aside>
        <ProjectForm options={options} presetService={presetService} interest={interest} needs={needs} />
        {/* After the form on phones; beside it (under the intro) on wide screens. */}
        <div className="contact-extras">
            {(site.contact_email || site.phone || site.whatsapp) && (
              <div className="contact-direct">
                <h3>Prefer to talk directly?</h3>
                <ul>
                  {site.contact_email && <li><span>Email</span><a href={`mailto:${site.contact_email}`}>{site.contact_email}</a></li>}
                  {site.phone && <li><span>Phone</span><a href={`tel:${site.phone.replace(/[^\d+]/g, '')}`}>{site.phone}</a></li>}
                  {site.whatsapp && <li><span>WhatsApp</span><a href={whatsappLink(site.whatsapp)} target="_blank" rel="noreferrer">{site.whatsapp} <span className="sr-only">(opens in a new tab)</span></a></li>}
                </ul>
              </div>
            )}
            <div className="contact-next">
              <h3>What happens next</h3>
              <ol>
                <li>
                  <span aria-hidden="true">1</span>
                  <div>
                    <b>We read your brief</b>
                    <p>Someone from the team looks at what you need and where you want to get to.</p>
                  </div>
                </li>
                <li>
                  <span aria-hidden="true">2</span>
                  <div>
                    <b>We reply by email</b>
                    <p>With any questions, and a few times for a short call if it helps.</p>
                  </div>
                </li>
                <li>
                  <span aria-hidden="true">3</span>
                  <div>
                    <b>You get a clear proposal</b>
                    <p>Scope, timeline and price, agreed with you before any work starts.</p>
                  </div>
                </li>
              </ol>
            </div>
            <Link className="contact-pricing" to="/pricing">
              <span>
                <b>Know what you need?</b> Website and online store packages have fixed prices you can buy online.
              </span>
              <span aria-hidden="true">↗</span>
            </Link>
        </div>
      </section>
    </>
  )
}
