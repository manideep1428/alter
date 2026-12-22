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
      <a className="legal-brand" href="/" aria-label="MyAlter home">
        <BrandLogo size={20} />
        <span>my alter</span>
      </a>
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
    heading: '1. The website and waitlist',
    paragraphs: [
      'When you join the waitlist, we use your name, email address, country and verification details to confirm your address and manage invitations. Resend delivers verification emails. We store waitlist records and referral activity in Cloudflare D1. These records may include your IP address, browser details, referring page and referral parameters. The website stores your theme, referral preferences and a flag to check for an existing session in your browser.',
      'A waitlist referral does not give access to an account. A private invitation links you to a MyAlter account. We use a secure browser cookie for sign-in and the desktop uses encrypted local storage for its own session.',
      'When a member invites a friend, we use the email address to deliver a private link through Resend. We store a hash of the address and link token, the inviting account, the invitation dates and, on acceptance, the new account ID. This lets us prevent reuse and count successful invitations.',
      'We use support requests and diagnostic details such as crash reports to troubleshoot problems and improve reliability. We do not sell your personal information.',
    ],
  },
  {
    heading: '2. What happens on your computer',
    paragraphs: [
      'MyAlter can keep chat history, notes, drawings, to-do lists, Focus rules, dictation history and app settings on this device. Other people using the same computer profile may see this information. Signing out leaves local files and history in place.',
      'Microphone access enables dictation and voice tasks. Installed dictation models can transcribe locally. Voice mode and requests that need cloud transcription send audio for processing. Screen and computer features can use screenshots, app context, keyboard shortcuts and mouse actions. Focus uses selected app paths or website addresses to enforce the blocks you set.',
    ],
  },
  {
    heading: '3. Cloud tasks and service providers',
    paragraphs: [
      'Depending on your request, MyAlter may transmit prompts, relevant conversation history, transcripts, audio, screenshots, selected files, connected app results and task instructions to the services below. Review what is visible on screen and avoid sharing unrelated private information.',
    ],
    items: [
      'WorkOS handles Google and email sign-in. After you confirm an invitation, we share the email you enter with WorkOS to set up sign-in. We link your verified WorkOS user ID and a hash of your email to your MyAlter account. We do not receive your Google password.',
      'Vercel hosts the website and forwards account requests. Cloudflare hosts the MyAlter service and stores account identifiers, session records, task state and results, and connected app identifiers and status.',
      'OpenAI processes requests for features such as chat, transcription, live voice and computer assistance. If you choose a separate model provider or plugin, data used by that feature may go to that service under its own terms.',
      'E2B provides temporary cloud computers for tasks that need them. Files and instructions needed for a task may be copied there. A workspace can run for up to 24 hours.',
      'Composio manages authorization credentials for connected apps. When you request a task, the connected service can receive your instructions and return data. Review proposed changes before approving them. Connections belong to your account and are available on your signed-in devices.',
    ],
  },
  {
    heading: '4. Retention and your choices',
    paragraphs: [
      'Email invitations from friends expire after three days. Private sign-in codes issued by MyAlter expire after seven days. Both work once. Browser sessions last up to 30 days and desktop sessions up to 90 days. Session expiry ends access. It does not delete task results or revoke a connected app.',
      'We retain waitlist records to manage access and task results so you can return to your work. Removing a local chat does not necessarily remove a stored cloud result. Connected services and model providers may also keep records according to their own policies.',
      'You can sign out, revoke device permissions, disconnect an app from Connections or revoke access directly with the provider. Disconnecting prevents future access through that connection. It cannot undo actions you already approved.',
    ],
  },
  {
    heading: '5. Contact and deletion requests',
    paragraphs: [
      <>To ask about your data, correct it, leave the waitlist or request deletion of your account and cloud records, contact <a href="mailto:support@myalter.dev">support@myalter.dev</a>. We may need to verify your identity. Please do not send invitation codes or access credentials.</>,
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
      updated="December 22, 2026"
      intro="This policy covers the MyAlter website, the waitlist and the MyAlter desktop app for Windows and macOS."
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
