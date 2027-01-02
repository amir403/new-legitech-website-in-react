import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { useSiteSettings } from '@/lib/site-settings'

type Notice = { title: string; description: string; intro: string; updated: string; other: { to: string; label: string }; sections: [string, string][] }

// Copy updated from legacy-static/ because the form now sends enquiries to our database and email.
// TODO(owner): review before launch, and add a retention period and a contact address for data requests.
const privacy: Notice = {
  title: 'Privacy notice',
  description: 'How the LegiTech.io website handles the information you send through the contact and checkout forms.',
  intro: 'How this website handles the information you send us.',
  updated: '2026-12-31',
  other: { to: '/terms', label: 'Website terms' },
  sections: [
    ['About this notice', 'This notice describes this website and its contact form. It does not describe data processing in a client project, which is covered by its own agreed documentation.'],
    ['What we collect', 'When you send the contact form we receive your name, email address, company (if given), the service you are interested in, your budget and timeline choices, and your project description.'],
    ['How we use it', 'We store your enquiry in our website database and email it to our team so we can reply and discuss your project. We do not sell it or use it for advertising.'],
    ['Online payments', 'When you buy a package, bundle, add-on or shop item we record your name, email address, company (if given), any notes, the order and any discount code used. Payment is handled by Stripe: card details, and Klarna details if you choose Klarna, go directly to them and are never sent to or stored by us. We receive confirmation of the payment and its reference. For a monthly plan, Stripe also keeps your card to take the monthly payments, and makes your invoices; we keep the plan, its status and its dates.'],
    ['Shop briefs and files', 'For shop items we store the answers you give in your brief (for example your company name, colours, contact details for a business card or email signature), the files you upload on your order page (such as a sketch or your current logo) and the finished files we deliver. They are kept privately with your order and can only be opened with the link in your order emails, or by our team. We keep these files while we may need them for your project and its aftercare, and delete them when you ask us to; the order record itself is kept as described below.'],
    ['Your account', 'When you sign in to My account we email you a one-time code and keep your email address, name and company (if given), so we can show your orders. A cookie that is only used to keep you signed in and to protect the forms is set. If you ask to cancel an order, we store your request and its reason with the order.'],
    ['How long we keep it', 'We keep enquiries only as long as we need them to respond and to manage any project that follows. You can ask us to delete your enquiry at any time. Order and payment records are kept for six years, as UK tax rules require.'],
    ['Copying and downloading', 'Copy brief places the text on your device clipboard, and Download brief saves a text file to your device. Neither sends anything to us.'],
    ['Website services', 'Fonts are served from this website, not from a third party. Your light or dark theme choice and the contents of your cart are saved in your browser’s local storage. What you type at checkout is kept in the browser tab until you pay or close it, so you do not lose it if you leave the page. Your email address stays until you close the tab, so you do not have to type it again to sign in to My account. The website does not use analytics or advertising trackers. Our hosting provider may keep standard technical logs. If you use the WhatsApp button, your chat is handled by WhatsApp under its own privacy terms.'],
    ['Your choices', 'You can ask to see, correct or delete the information you sent us. Please leave passwords, payment details and other sensitive information out of your enquiry.'],
  ],
}

const terms: Notice = {
  title: 'Website terms',
  description: 'Information about using the LegiTech.io website and its illustrative content.',
  intro: 'Information about using this website and its illustrative content.',
  updated: '2026-12-31',
  other: { to: '/privacy', label: 'Privacy notice' },
  sections: [
    ['Website information', 'This website introduces the services and working approach of LegiTech.io. Descriptions are general information; project scope, fees, timelines, ownership and support are agreed separately before work begins.'],
    ['Illustrative concepts', 'The solution concepts and interface examples are demonstrations. They are not client endorsements, completed-project case studies or claims of measured results. Example data in these interfaces is fictional.'],
    ['Enquiries', 'Sending an enquiry starts a conversation. It does not book a service or create a project agreement.'],
    // TODO(owner): drafted against the UK Consumer Contracts Regulations 2013 (14-day cancellation for services bought online). Have them checked before taking live payments.
    ['Online payments', 'Buying a package, bundle or add-on online charges its listed starting price in GBP, processed securely by Stripe. No VAT is charged. After payment we agree the detailed scope with you; anything beyond what the item covers is quoted and agreed before any further payment.'],
    ['Shop items', 'Shop items (such as a logo, business card, letterhead or email signature design) are digital design work made to order from the brief you give at checkout. You pay the price of the option you choose, times the quantity. Delivery times start once we have your brief, and you get the finished files by email or on your order page, as you chose at checkout. The revisions included are those listed for your option; further changes are quoted first. Once you accept the final design, you own it.'],
    // TODO(owner): draft; have the monthly plan terms (renewal, cancelling, 14-day right) checked under UK consumer law before selling plans.
    ['Monthly plans', 'A monthly plan is charged at its listed price in GBP on the day you subscribe, and then every month until you cancel. No VAT is charged. You can cancel at any time in your account: the plan then runs to the end of the month you have paid for and no more payments are taken. If we change the price of a plan, the new price is for new subscribers only. If a payment fails we try it again, and the plan ends if it still cannot be taken. If you buy as a consumer, you can also cancel within 14 days of subscribing; email us, and we refund the payment minus a fair charge for the service already provided.'],
    ['Discount codes', 'A discount code can be used once per order, only while it is valid and for the items it applies to, and cannot be exchanged for cash. If an order paid with a code is refunded, the refund is the amount you actually paid. We may withdraw a code at any time, but not from an order already paid.'],
    ['Changing your mind', 'If you buy as a consumer, you can cancel within 14 days of your payment without giving a reason. We do not start work during those 14 days unless you ask us to. To cancel, email us or use the contact form, quoting your order reference. For shop items, work starts when you ask us to by sending your brief at checkout, so the cancellation right ends once we deliver the finished files.'],
    ['Refunds', 'If you cancel before we have started work, we refund the full amount. If you asked us to start within the 14 days and then cancel, we refund the amount paid minus a fair charge for the work already done, which we explain to you. Business customers can cancel and receive a full refund before work starts; after that, the refund is the amount paid minus the work already done. Refunds go back to the original payment method (or through Klarna, if you paid with Klarna) within 14 days of your cancellation.'],
    ['If something goes wrong', 'If a delivered item does not match what was agreed, tell us and we will put it right. If we cannot, you are entitled to a refund for the part that was not delivered as agreed. This does not affect your statutory rights.'],
    ['Articles and resources', 'Insights provide general product-planning perspectives. The needs of a particular project may differ, and any implementation should be assessed against its own requirements.'],
    ['Third-party services', 'A project may depend on external platforms, tools or licences. Their terms, charges and limitations should be considered as part of the agreed scope.'],
  ],
}

const pad = (n: number) => String(n).padStart(2, '0')

function NoticePage({ notice }: { notice: Notice }) {
  const { contact_email: email } = useSiteSettings()
  const toc = useRef<HTMLDetailsElement>(null)
  // Folded on phones, where the list would push the text down.
  useEffect(() => {
    if (toc.current) toc.current.open = !window.matchMedia('(max-width: 900px)').matches
  }, [notice])
  return (
    <>
      <title>{`${notice.title} | LegiTech.io`}</title>
      <meta name="description" content={notice.description} />
      <section className="page-hero section">
        <p className="eyebrow">WEBSITE INFORMATION</p>
        <h1>{notice.title}</h1>
        <p className="intro">{notice.intro}</p>
        <p className="article-meta">
          Last updated <time dateTime={notice.updated}>{new Date(notice.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</time>
        </p>
      </section>
      <div className="article-layout section notice">
        <aside>
          <details ref={toc} className="article-toc" open>
            <summary className="eyebrow">Contents ({notice.sections.length})</summary>
            <nav aria-label="Contents">
              <ol>
                {notice.sections.map(([heading], i) => (
                  <li key={heading}>
                    <a href={`#part-${i}`}>
                      <span>{pad(i + 1)}</span> {heading}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </details>
        </aside>
        <article className="prose">
          {notice.sections.map(([heading, body], i) => (
            <section key={heading} id={`part-${i}`}>
              <span className="prose-number" aria-hidden="true">
                {pad(i + 1)}
              </span>
              <h2>{heading}</h2>
              <p>{body}</p>
            </section>
          ))}
          <div className="article-end">
            <div className="article-cta">
              <h2>Questions about this?</h2>
              <p>
                {email ? (
                  <>
                    Email us at <a href={`mailto:${email}`}>{email}</a>, or send a message through the contact page. We reply by email.
                  </>
                ) : (
                  'Send us a message through the contact page and we will reply by email.'
                )}
              </p>
              <Link className="pill" to="/contact">
                Contact us <span aria-hidden="true">↗</span>
              </Link>
            </div>
            <Link className="under-link" to={notice.other.to}>
              Read the {notice.other.label.toLowerCase()} ↗
            </Link>
          </div>
        </article>
      </div>
    </>
  )
}

export const Privacy = () => <NoticePage notice={privacy} />
export const Terms = () => <NoticePage notice={terms} />
