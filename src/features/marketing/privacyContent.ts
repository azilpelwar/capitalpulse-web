import type { AppIconName } from '@/design/Icons';

/**
 * Copy for the public privacy policy at /privacy.
 * Keep this true to what is deployed: if a provider or data type changes,
 * update the text and PRIVACY_LAST_UPDATED in the same PR.
 */
export const PRIVACY_LAST_UPDATED = 'December 21, 2026';

/** Mailbox for privacy and deletion requests. Must be a monitored address. */
export const PRIVACY_CONTACT_EMAIL = 'privacy@capitalpulse.app';

export interface PrivacyLink {
  label: string;
  href: string;
}

export interface PrivacySection {
  id: string;
  title: string;
  /** Applies only if the person turns the feature on; shown as an "Optional" tag beside the title. */
  optional?: boolean;
  /** Icon beside the title. Leave it out for the neutral document icon. */
  icon?: AppIconName;
  paragraphs?: string[];
  bullets?: string[];
  links?: PrivacyLink[];
}

export const privacyIntro =
  'CapitalPulse shows your investments and card spending in one place. This page explains, in plain language, what data we collect, why, who processes it for us, and how you can have it deleted.';

export interface PrivacySummaryItem {
  title: string;
  text: string;
  icon: AppIconName;
  /**
   * Phrases copied word for word from the sections below that back this item.
   * The summary may only restate the policy: a test fails if a phrase is no longer in it.
   */
  sources: string[];
}

/** "The short version". Every line restates something the full policy says; it adds nothing. */
export const privacySummary: PrivacySummaryItem[] = [
  {
    title: 'Read-only connections',
    text: 'Connections to your institutions are read-only. We cannot move money or place trades.',
    icon: 'lock',
    sources: ['connections to your institutions are read-only', 'We cannot move money or place trades.'],
  },
  {
    title: 'We never see your bank password',
    text: 'You enter it with Plaid or your broker, never with us.',
    icon: 'eyeOff',
    sources: ['You enter those with the provider (Plaid or your broker), never with us.'],
  },
  {
    title: 'No selling, no ads, no AI training',
    text: 'We do not sell your data, share it for advertising, or use it to train AI models.',
    icon: 'shield',
    sources: [
      'We do not sell your data. We do not share it for advertising. We do not use it to train AI models.',
    ],
  },
  {
    title: 'Delete it when you want',
    text: 'Disconnect an account on the Connections page, or delete your whole account in Settings. No need to write to us.',
    icon: 'trash',
    sources: [
      'You can disconnect an account at any time on the Connections page',
      'You can delete your account and all data tied to it yourself in Settings, at any time, without writing to us.',
    ],
  },
];

export const privacySections: PrivacySection[] = [
  {
    id: 'what-we-collect',
    icon: 'file',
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
    icon: 'eyeOff',
    title: 'What we do not collect',
    bullets: [
      'Your bank or brokerage username and password. You enter those with the provider (Plaid or your broker), never with us.',
      'Advertising or cross-site tracking data. We run no ad trackers and no third-party analytics scripts.',
    ],
  },
  {
    id: 'how-we-use-it',
    icon: 'spark',
    title: 'How we use your data',
    paragraphs: [
      'We use your data only to provide CapitalPulse to you: to show your portfolio and spending, convert currencies, build charts, answer your questions in the AI assistant, and keep your account secure.',
      'We do not sell your data. We do not share it for advertising. We do not use it to train AI models.',
    ],
  },
  {
    id: 'google-sign-in',
    icon: 'user',
    title: 'Signing in with Google',
    paragraphs: [
      'If you sign in with Google, we receive your name, email address and profile picture from your Google account. We use them only to create your CapitalPulse account and sign you in. Signing in does not give us access to your Gmail, Drive, Calendar or any other Google data.',
    ],
  },
  {
    id: 'gmail',
    icon: 'mail',
    title: 'Bank alert emails from Gmail',
    optional: true,
    paragraphs: [
      "For banks Plaid can't connect, you can choose to let CapitalPulse read your bank's transaction alert emails in Gmail. This is a separate, read-only permission (gmail.readonly) that you grant on Google's own screen.",
      'We search only for emails from the bank sender addresses you pick. From those emails we keep the transaction details (date, amount, merchant, last 4 digits of the card or account) and, for each email, its sender, subject and date so it is not read twice. We do not store email bodies, and we never send, change or delete your email.',
      'Emails are read by fixed rules in our code, not by an AI model. Gmail data is not used for the AI assistant\'s training or for any AI model training, is not shared or sold, and is used only to show your own spending. Our use of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.',
      'You can disconnect Gmail on the Connections page at any time. That removes our Google access and, if you choose, deletes the transactions found in your email. You can also remove access in your Google Account settings.',
    ],
    links: [
      { label: 'Google API Services User Data Policy', href: 'https://developers.google.com/terms/api-services-user-data-policy' },
      { label: 'Google Account: third-party access', href: 'https://myaccount.google.com/connections' },
    ],
  },
  {
    id: 'statements',
    icon: 'csv',
    title: 'Imported statements',
    paragraphs: [
      'You can import a bank statement to fill in past transactions. A CSV file is read in your browser and only the transaction rows are sent to us; account numbers are cut to their last 4 digits first. A PDF is sent to our server and read by an AI model on Amazon Bedrock inside our AWS account to pull out the transaction rows; the PDF is deleted once it has been read.',
      'If CapitalPulse can\'t tell which CSV column is which, you can ask it to suggest the columns. That sends only the column names and a label for each column (such as "date" or "money") to the AI model, never the values. Column choices you confirm are saved so the next file from the same bank is read the same way.',
    ],
  },
  {
    id: 'iphone',
    icon: 'bell',
    title: 'Apple Pay taps and bank texts from your iPhone',
    optional: true,
    paragraphs: [
      'If you set up the Apple Shortcut, your iPhone sends each Apple Pay purchase (amount, merchant, card name) and, if you choose, each bank text alert to CapitalPulse using a phone token you create. The token can only add purchases to your account and you can revoke it at any time.',
      'Texts are read by simple rules, not AI. Sign-in codes are dropped without being stored. Texts we can\'t read are kept for you to review (up to 500 characters) until you dismiss them.',
    ],
  },
  {
    id: 'questrade',
    icon: 'brokers',
    title: 'Questrade',
    optional: true,
    paragraphs: [
      'If you connect Questrade with a personal API token, we store the token encrypted and use it only to read your accounts and positions. We never place trades. Disconnecting deletes the token and the Questrade holdings.',
    ],
  },
  {
    id: 'india-cas',
    icon: 'invoice',
    title: 'India investment statements (CAS)',
    optional: true,
    paragraphs: [
      'If you add India investments, you give us your PAN, and optionally your date of birth, because CDSL, NSDL, CAMS and KFintech lock their Consolidated Account Statements with them. Both are stored encrypted; only the last 4 characters of the PAN are shown back to you. A CAMS statement password CapitalPulse creates for you is stored encrypted too.',
      'With Gmail connected, we read only emails from those statement senders and open the PDF attached. Statements for any other PAN in the same inbox (for example a family member) are skipped and not stored. PDFs are read by an open-source parser on our servers, not by AI, and are not kept once read. We store the holdings, folio balances and mutual fund transactions they contain. Removing India investments deletes all of it.',
    ],
  },
  {
    id: 'plaid',
    icon: 'bank',
    title: 'Connecting accounts with Plaid',
    paragraphs: [
      'We use Plaid to connect your bank, card and brokerage accounts. You sign in to your institution inside Plaid. Plaid then gives us read-only access to the account, balance, holdings and transaction data described above. We cannot move money or place trades.',
      'Plaid processes your data under its own End User Privacy Policy. You can disconnect an account at any time on the Connections page, which stops further syncing from that institution.',
    ],
    links: [{ label: 'Plaid End User Privacy Policy', href: 'https://plaid.com/legal/#end-user-privacy-policy' }],
  },
  {
    id: 'service-providers',
    icon: 'building',
    title: 'Who processes data for us',
    paragraphs: ['We share data only with the providers needed to run the service:'],
    bullets: [
      'Clerk: sign-in, sessions and account management.',
      'Google: only if you choose Google sign-in or connect Gmail for bank alert emails.',
      'Plaid: connecting bank, card and brokerage accounts.',
      'Zerodha Kite: only if you connect a Zerodha account.',
      'Questrade: only if you connect a Questrade account with its API token.',
      'Amazon Web Services (AWS): hosting, the database, and the AI models behind the assistant (Amazon Bedrock). Your data is stored in AWS data centres in the United States.',
      'Cloudflare: delivering the website and protecting it from attacks.',
    ],
  },
  {
    id: 'ai-assistant',
    icon: 'bot',
    title: 'The AI assistant',
    paragraphs: [
      'When you ask the assistant a question, your message and the relevant parts of your portfolio or spending data are sent to an AI model running on Amazon Bedrock inside our AWS account. Conversations are saved so you can return to them. The assistant only changes your data after you confirm the change.',
    ],
  },
  {
    id: 'cookies',
    icon: 'monitor',
    title: 'Cookies and browser storage',
    paragraphs: [
      'We use only what is needed for the app to work: sign-in session cookies set by Clerk, and browser storage for settings such as your light or dark theme. We do not use advertising cookies.',
    ],
  },
  {
    id: 'security',
    icon: 'shield',
    title: 'How we protect it',
    paragraphs: [
      'Data is encrypted in transit. Access to your data requires your signed-in session, and connections to your institutions are read-only. No system is perfectly secure, so if we ever learn of a breach affecting your data we will tell you.',
    ],
  },
  {
    id: 'retention-and-deletion',
    icon: 'trash',
    title: 'Keeping and deleting your data',
    paragraphs: [
      'We keep your data for as long as your account is open. You can disconnect any linked account whenever you like.',
      'You can delete your account and all data tied to it yourself in Settings, at any time, without writing to us. You can also download a copy of your data there.',
      'If you would rather we do it, email us from the address you signed up with and we will delete your account and its data within 30 days. You can also ask us for a copy of your data or for a correction.',
      'When you delete your account you can choose to tell us why. This is optional. If you do, we store that feedback without your name, email address or account ID, and we keep it after your account is deleted.',
    ],
  },
  {
    id: 'changes',
    icon: 'edit',
    title: 'Changes to this policy',
    paragraphs: [
      'If we change how we handle your data, we will update this page and the date at the top. For significant changes we will also notify you by email or in the app.',
    ],
  },
];
