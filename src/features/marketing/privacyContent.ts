/**
 * Copy for the public privacy policy at /privacy.
 * Keep this true to what is deployed: if a provider or data type changes,
 * update the text and PRIVACY_LAST_UPDATED in the same PR.
 */
export const PRIVACY_LAST_UPDATED = 'December 20, 2026';

/** Mailbox for privacy and deletion requests. Must be a monitored address. */
export const PRIVACY_CONTACT_EMAIL = 'privacy@capitalpulse.app';

export interface PrivacyLink {
  label: string;
  href: string;
}

export interface PrivacySection {
  id: string;
  title: string;
  paragraphs?: string[];
  bullets?: string[];
  links?: PrivacyLink[];
}

export const privacyIntro =
  'CapitalPulse shows your investments and card spending in one place. This page explains, in plain language, what data we collect, why, who processes it for us, and how you can have it deleted.';

export const privacySections: PrivacySection[] = [
  {
    id: 'what-we-collect',
    title: 'What we collect',
    bullets: [
      'Account details: your name, email address and profile picture, from the sign-in method you choose.',
      'Financial data from accounts you connect: account names and types, balances, holdings, and transactions (date, amount, merchant, category).',
      'Data you enter yourself: holdings, watchlists, and preferences.',
      'AI assistant conversations: the messages you send, the answers, and anything you ask the assistant to remember.',
      'Basic technical logs: request times, error details and IP address, kept to run and secure the service.',
    ],
  },
  {
    id: 'what-we-do-not-collect',
    title: 'What we do not collect',
    bullets: [
      'Your bank or brokerage username and password. You enter those with the provider (Plaid or your broker), never with us.',
      'Advertising or cross-site tracking data. We run no ad trackers and no third-party analytics scripts.',
    ],
  },
  {
    id: 'how-we-use-it',
    title: 'How we use your data',
    paragraphs: [
      'We use your data only to provide CapitalPulse to you: to show your portfolio and spending, convert currencies, build charts, answer your questions in the AI assistant, and keep your account secure.',
      'We do not sell your data. We do not share it for advertising. We do not use it to train AI models.',
    ],
  },
  {
    id: 'google-sign-in',
    title: 'Signing in with Google',
    paragraphs: [
      'If you sign in with Google, we receive your name, email address and profile picture from your Google account. We use them only to create your CapitalPulse account and sign you in. We do not request access to your Gmail, Drive, Calendar or any other Google data.',
    ],
  },
  {
    id: 'plaid',
    title: 'Connecting accounts with Plaid',
    paragraphs: [
      'We use Plaid to connect your bank, card and brokerage accounts. You sign in to your institution inside Plaid. Plaid then gives us read-only access to the account, balance, holdings and transaction data described above. We cannot move money or place trades.',
      'Plaid processes your data under its own End User Privacy Policy. You can disconnect an account at any time on the Connections page, which stops further syncing from that institution.',
    ],
    links: [{ label: 'Plaid End User Privacy Policy', href: 'https://plaid.com/legal/#end-user-privacy-policy' }],
  },
  {
    id: 'service-providers',
    title: 'Who processes data for us',
    paragraphs: ['We share data only with the providers needed to run the service:'],
    bullets: [
      'Clerk: sign-in, sessions and account management.',
      'Google: only if you choose Google sign-in.',
      'Plaid: connecting bank, card and brokerage accounts.',
      'Zerodha Kite: only if you connect a Zerodha account.',
      'Amazon Web Services (AWS): hosting, the database, and the AI models behind the assistant (Amazon Bedrock). Your data is stored in AWS data centres in the United States.',
      'Cloudflare: delivering the website and protecting it from attacks.',
    ],
  },
  {
    id: 'ai-assistant',
    title: 'The AI assistant',
    paragraphs: [
      'When you ask the assistant a question, your message and the relevant parts of your portfolio or spending data are sent to an AI model running on Amazon Bedrock inside our AWS account. Conversations are saved so you can return to them. The assistant only changes your data after you confirm the change.',
    ],
  },
  {
    id: 'cookies',
    title: 'Cookies and browser storage',
    paragraphs: [
      'We use only what is needed for the app to work: sign-in session cookies set by Clerk, and browser storage for settings such as your light or dark theme. We do not use advertising cookies.',
    ],
  },
  {
    id: 'security',
    title: 'How we protect it',
    paragraphs: [
      'Data is encrypted in transit. Access to your data requires your signed-in session, and connections to your institutions are read-only. No system is perfectly secure, so if we ever learn of a breach affecting your data we will tell you.',
    ],
  },
  {
    id: 'retention-and-deletion',
    title: 'Keeping and deleting your data',
    paragraphs: [
      'We keep your data for as long as your account is open. You can disconnect any linked account whenever you like. To delete your account and all data tied to it, email us from the address you signed up with and we will delete it within 30 days. You can also ask for a copy of your data or for a correction.',
    ],
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    paragraphs: [
      'If we change how we handle your data, we will update this page and the date at the top. For significant changes we will also notify you by email or in the app.',
    ],
  },
];
