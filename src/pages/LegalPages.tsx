import React from 'react'
import { BrandLogo } from '../components/BrandLogo'

type LegalSection = {
  heading: string
  paragraphs: React.ReactNode[]
  items?: React.ReactNode[]
}

interface LegalDocumentProps {
  title: string
  updated: string
  intro: React.ReactNode
  sections: LegalSection[]
}

function LegalDocument({
  title,
  updated,
  intro,
  sections,
}: LegalDocumentProps) {
  return (
    <article className="legal-page" aria-labelledby="legal-title">
      <div className="legal-brand" aria-hidden="true">
        <BrandLogo size={20} />
        <span>my alter</span>
      </div>
      <h1 id="legal-title">{title}</h1>
      <p className="legal-meta">Last updated: {updated} · myalter.dev</p>
      <p className="legal-intro">{intro}</p>

      {sections.map((section) => (
        <section key={section.heading} className="legal-section">
          <h2>{section.heading}</h2>
          {section.paragraphs.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
          {section.items && (
            <ul>
              {section.items.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </article>
  )
}

const PRIVACY_SECTIONS: LegalSection[] = [
  {
    heading: '1. Information we collect',
    paragraphs: [
      'When you visit myalter.dev, join the waitlist, or contact us, we only collect what we need to respond and provide early access.',
    ],
    items: [
      'Contact details you share directly, such as your email address when joining the waitlist, inviting a friend, or writing to support@myalter.dev.',
      'Task and app context you choose to provide when using My Alter, such as prompts, voice dictation, notes, screen context for 3D explanations, and permissions for connected apps or APIs.',
      'Basic diagnostic and reliability logs (such as crash reports and performance metrics) to keep background and cloud tasks working smoothly.',
    ],
  },
  {
    heading: '2. How we use your information',
    paragraphs: [
      'We use your information strictly to run My Alter and carry out the workflows you ask for—never to sell your personal data.',
    ],
    items: [
      'Execute background tasks on your device and authorized workflows across your connected cloud apps.',
      'Manage waitlist invites, early-access testing, and customer support.',
      'Improve reliability, speed, and safety while My Alter is under active development.',
    ],
  },
  {
    heading: '3. Local & cloud processing',
    paragraphs: [
      'My Alter is designed to run tasks on your computer alongside your main work whenever possible. When a task requires cloud processing or connecting to an external app API, data is transmitted only as needed to complete the action you initiated.',
    ],
  },
  {
    heading: '4. Data retention & your choices',
    paragraphs: [
      'We keep personal information only for as long as necessary to provide the service or manage the waitlist. You can disconnect third-party integrations, revoke permissions, or ask us to delete your email and account data at any time.',
    ],
  },
  {
    heading: '5. Contact us',
    paragraphs: [
      <>
        For privacy questions or data deletion requests, email{' '}
        <a href="mailto:support@myalter.dev">support@myalter.dev</a>.
      </>,
    ],
  },
]

const TERMS_SECTIONS: LegalSection[] = [
  {
    heading: '1. Early access & service status',
    paragraphs: [
      'My Alter (myalter.dev) is currently under active development and available on an invite-only and waitlist basis. Features, supported integrations, and availability may change as we build and test.',
    ],
  },
  {
    heading: '2. Your use of My Alter',
    paragraphs: [
      'By accessing myalter.dev or using the My Alter application, you agree to use the service lawfully and responsibly.',
    ],
    items: [
      'You are responsible for reviewing permissions and actions you authorize My Alter to run on your computer or through connected app APIs.',
      'Do not use My Alter to violate applicable laws, infringe others’ rights, or abuse third-party services and rate limits.',
      'Do not attempt to disrupt, reverse-engineer, or bypass security controls of myalter.dev or its infrastructure.',
    ],
  },
  {
    heading: '3. AI outputs & automated actions',
    paragraphs: [
      'My Alter can automate workflows, draft notes, explain screen content, and trigger cloud actions. Because AI systems can occasionally make mistakes, please verify important actions—such as bookings, purchases, emails, or destructive file changes—before relying on them.',
    ],
  },
  {
    heading: '4. Content & intellectual property',
    paragraphs: [
      'You retain ownership of your prompts, files, notes, and outputs generated for your work. My Alter retains all rights to the My Alter software, brand, and website at myalter.dev.',
    ],
  },
  {
    heading: '5. Disclaimer & liability',
    paragraphs: [
      'During development and preview access, My Alter is provided on an “as is” and “as available” basis without warranties of any kind. To the fullest extent permitted by law, My Alter is not liable for indirect or consequential damages arising from use of the site or preview software.',
    ],
  },
  {
    heading: '6. Contact',
    paragraphs: [
      <>
        If you have questions about these Terms of Service, contact us at{' '}
        <a href="mailto:support@myalter.dev">support@myalter.dev</a>.
      </>,
    ],
  },
]

export function PrivacyPolicyPage() {
  return (
    <LegalDocument
      title="Privacy Policy"
      updated="December 2, 2026"
      intro="This Privacy Policy explains how My Alter (myalter.dev) collects, uses, and protects information when you visit our website, join our waitlist, or use our assistant."
      sections={PRIVACY_SECTIONS}
    />
  )
}

export function TermsOfServicePage() {
  return (
    <LegalDocument
      title="Terms of Service"
      updated="December 2, 2026"
      intro="These Terms of Service govern your access to myalter.dev and any early-access or waitlist services provided by My Alter."
      sections={TERMS_SECTIONS}
    />
  )
}
