type Notice = { title: string; description: string; intro: string; sections: [string, string][] }

// Copy updated from legacy-static/ because the form now sends enquiries to our database and email.
// TODO(owner): review before launch, and add a retention period and a contact address for data requests.
const privacy: Notice = {
  title: 'Privacy notice',
  description: 'How the LegiTech.io website handles the information you send through the contact and checkout forms.',
  intro: 'How this website handles the information you send us.',
  sections: [
    ['About this notice', 'This notice describes this website and its contact form. It does not describe data processing in a client project, which is covered by its own agreed documentation.'],
    ['What we collect', 'When you send the contact form we receive your name, email address, company (if given), the service you are interested in, your budget and timeline choices, and your project description.'],
    ['How we use it', 'We store your enquiry in our website database and email it to our team so we can reply and discuss your project. We do not sell it or use it for advertising.'],
    ['Online payments', 'When you buy a package, bundle or add-on we record your name, email address, company (if given), any notes and the order. Payment is handled by Stripe: card details, and Klarna details if you choose Klarna, go directly to them and are never sent to or stored by us. We receive confirmation of the payment and its reference.'],
    ['How long we keep it', 'We keep enquiries only as long as we need them to respond and to manage any project that follows. You can ask us to delete your enquiry at any time. Order and payment records are kept for six years, as UK tax rules require.'],
    ['Copying and downloading', 'Copy brief places the text on your device clipboard, and Download brief saves a text file to your device. Neither sends anything to us.'],
    ['Website services', 'Fonts are served from this website, not from a third party. Your light or dark theme choice and the contents of your cart are saved in your browser’s local storage. The website does not use analytics or advertising trackers. Our hosting provider may keep standard technical logs.'],
    ['Your choices', 'You can ask to see, correct or delete the information you sent us. Please leave passwords, payment details and other sensitive information out of your enquiry.'],
  ],
}

const terms: Notice = {
  title: 'Website terms',
  description: 'Information about using the LegiTech.io website and its illustrative content.',
  intro: 'Information about using this website and its illustrative content.',
  sections: [
    ['Website information', 'This website introduces the services and working approach of LegiTech.io. Descriptions are general information; project scope, fees, timelines, ownership and support are agreed separately before work begins.'],
    ['Illustrative concepts', 'The solution concepts and interface examples are demonstrations. They are not client endorsements, completed-project case studies or claims of measured results. Example data in these interfaces is fictional.'],
    ['Enquiries', 'Sending an enquiry starts a conversation. It does not book a service or create a project agreement.'],
    // TODO(owner): drafted against the UK Consumer Contracts Regulations 2013 (14-day cancellation for services bought online). Have them checked before taking live payments.
    ['Online payments', 'Buying a package, bundle or add-on online charges its listed starting price in GBP, processed securely by Stripe. No VAT is charged. After payment we agree the detailed scope with you; anything beyond what the item covers is quoted and agreed before any further payment.'],
    ['Changing your mind', 'If you buy as a consumer, you can cancel within 14 days of your payment without giving a reason. We do not start work during those 14 days unless you ask us to. To cancel, email us or use the contact form, quoting your order reference.'],
    ['Refunds', 'If you cancel before we have started work, we refund the full amount. If you asked us to start within the 14 days and then cancel, we refund the amount paid minus a fair charge for the work already done, which we explain to you. Business customers can cancel and receive a full refund before work starts; after that, the refund is the amount paid minus the work already done. Refunds go back to the original payment method (or through Klarna, if you paid with Klarna) within 14 days of your cancellation.'],
    ['If something goes wrong', 'If a delivered item does not match what was agreed, tell us and we will put it right. If we cannot, you are entitled to a refund for the part that was not delivered as agreed. This does not affect your statutory rights.'],
    ['Articles and resources', 'Insights provide general product-planning perspectives. The needs of a particular project may differ, and any implementation should be assessed against its own requirements.'],
    ['Third-party services', 'A project may depend on external platforms, tools or licences. Their terms, charges and limitations should be considered as part of the agreed scope.'],
  ],
}

function NoticePage({ notice }: { notice: Notice }) {
  return (
    <>
      <title>{`${notice.title} | LegiTech.io`}</title>
      <meta name="description" content={notice.description} />
      <section className="page-hero section">
        <p className="eyebrow">WEBSITE INFORMATION</p>
        <h1>{notice.title}</h1>
        <p className="intro">{notice.intro}</p>
      </section>
      <section className="section prose notice">
        {notice.sections.map(([heading, body]) => (
          <section key={heading}>
            <h2>{heading}</h2>
            <p>{body}</p>
          </section>
        ))}
      </section>
    </>
  )
}

export const Privacy = () => <NoticePage notice={privacy} />
export const Terms = () => <NoticePage notice={terms} />
