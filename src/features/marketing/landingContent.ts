/**
 * Copy for the public homepage. Rules:
 * - Only claim what is live; anything else carries `status: 'soon'`.
 * - Do not name data providers here ("secure, read-only connections" instead).
 *   The Privacy Policy is the one place that names every processor.
 * - Figures in the previews are invented sample data.
 */

export type FeatureStatus = 'live' | 'soon';

export interface LandingFeature {
  title: string;
  desc: string;
  status: FeatureStatus;
}

export interface LandingMetric {
  label: string;
  value: string;
  isGain?: boolean;
}

export interface ProductCard {
  id: 'holdings' | 'spending' | 'chat';
  title: string;
  desc: string;
}

/**
 * Names shown in the "Connects to" row, to identify accounts people can link.
 * Marketing copy, so a named list is fine here (and only here). No logo images:
 * the row draws the shared `Logo` initial in its outlined style.
 */
export const connectsTo = ['Wealthsimple', 'Questrade', 'Zerodha', 'RBC', 'MBNA', 'PC Financial'] as const;
export const connectsToMore = 'and thousands more';

/** Footer note for every public page that shows institution names or logos. */
export const TRADEMARK_NOTE =
  'Company names and logos are trademarks of their owners and are shown only to identify the accounts you can connect. CapitalPulse is not affiliated with or endorsed by them.';
export const LOGO_PROVIDER = { label: 'Logo.dev', href: 'https://logo.dev' } as const;

export const heroTrustLine = 'Read-only connections · no passwords stored · USD, CAD and INR';

export const productCards: ProductCard[] = [
  {
    id: 'holdings',
    title: 'See what moves your money',
    desc: 'Every holding from every broker on one map. Size is its share, colour is how it moved.',
  },
  {
    id: 'spending',
    title: 'Spending, with what a statement hides',
    desc: 'Cards and bank accounts by category and by day, with price increases, double charges and fees pointed out.',
  },
  {
    id: 'chat',
    title: 'Ask your portfolio anything',
    desc: 'Answers and charts come from your own holdings. It asks before it saves anything and never places trades.',
  },
];

export const features: LandingFeature[] = [
  {
    title: 'Multi-currency tracking',
    desc: 'Every holding converted and totalled in the currency you think in, with real exchange rates.',
    status: 'live',
  },
  {
    title: 'Real broker sync',
    desc: 'Direct, read-only connections. No manual entry.',
    status: 'live',
  },
  {
    title: 'Spending and transactions',
    desc: 'Bank alerts and statements parsed, categorized and deduplicated.',
    status: 'live',
  },
  {
    title: 'Family wealth view',
    desc: 'Consolidated household net worth with per-member privacy.',
    status: 'soon',
  },
  {
    title: 'Withdrawal advisor',
    desc: 'Need $50k? Three strategies that keep your diversification.',
    status: 'soon',
  },
  {
    title: 'Risk and rebalancing',
    desc: 'Concentration, exposure and what to trim.',
    status: 'soon',
  },
];

export const steps = [
  {
    n: '01',
    title: 'Connect your accounts',
    desc: 'Link your brokers, banks and cards through secure, read-only connections. Your passwords are never stored with us.',
  },
  {
    n: '02',
    title: 'Everything reconciles',
    desc: 'Holdings, cash, and bank balances sync automatically. Live prices and FX rates convert it all into one base currency.',
  },
  {
    n: '03',
    title: 'Ask and act',
    desc: 'Query your portfolio in plain language and see allocation, performance and net-worth charts across every currency.',
  },
] as const;

export const familyRows = [
  { name: 'You', detail: '2 brokers · 3 currencies', amount: 'C$482,310', pct: '61%' },
  { name: 'Spouse', detail: '1 broker · 2 currencies', amount: 'C$236,540', pct: '30%' },
  { name: 'Kids (2)', detail: 'RESP · educational mode', amount: 'C$71,120', pct: '9%' },
] as const;

export const prompts = [
  'Why is my tech allocation so high?',
  'What was my best performer this quarter?',
  'Am I over-exposed to one currency?',
  'What changed in my portfolio this week?',
] as const;

export const aiCaps = [
  {
    title: 'Grounded in your own data',
    desc: 'Answers retrieved from your real holdings and history, not generated from a generic template.',
  },
  {
    title: 'Asks before it changes anything',
    desc: 'Adding to your watchlist or saving a memory shows a confirm card first. It never places trades.',
  },
  {
    title: 'Charts built from your numbers',
    desc: 'Net worth, allocation and price charts are computed server-side from your data — the model never invents figures.',
  },
  {
    title: 'Honest about its limits',
    desc: "When something can't be calculated — final tax treatment, for instance — it says so and points you to an advisor.",
  },
] as const;

export const coverage = [
  'Stocks and ETFs from every connected broker',
  'Mutual funds, including Indian funds from your consolidated statements',
  'Bonds and crypto, where your broker reports them',
  'Cash in brokerage and bank accounts, in USD, CAD and INR',
] as const;

export const metrics: LandingMetric[] = [
  { label: 'Largest sector', value: '27%' },
  { label: 'Top-holding concentration', value: '18%' },
  { label: 'Held outside your base currency', value: '70%' },
  { label: 'vs. benchmark, year to date', value: '+2.4%', isGain: true },
];

export const roadmap = [
  {
    tag: 'Live now',
    title: 'Portfolio, spending and AI chat',
    items:
      'Multi-currency dashboard, live broker sync, holdings management, performance and allocation charts, CSV/PDF export, card and bank spending by category, and AI chat that answers from your real positions.',
  },
  {
    tag: 'In progress',
    title: 'Family & deeper intelligence',
    items:
      'Family wealth view, withdrawal advisor with portfolio-impact previews, risk scoring and rebalancing, news sentiment on your holdings, stock deep dives.',
  },
  {
    tag: 'Next',
    title: 'Budgets and cash flow',
    items: 'Budgets and cash-flow projections alongside your investments.',
  },
] as const;

export const faqs = [
  {
    question: 'Is my data secure?',
    answer:
      'Yes. You sign in on your bank’s or broker’s own secure screen, so we never see or store those passwords. Access is read-only: we cannot move money or place trades.',
  },
  {
    question: 'Which brokers do you support?',
    answer:
      'Thousands of banks and brokers in the US and Canada, plus supported brokers in India, all through secure, read-only connections. Search for yours when you connect an account.',
  },
  {
    question: 'What currencies are supported?',
    answer:
      'USD, CAD and INR today, converted with current exchange rates. More currencies will follow based on demand.',
  },
  {
    question: 'Is the AI assistant available?',
    answer:
      'Yes. AI chat on your real positions is live in beta: it answers from your holdings, draws charts, and asks you to confirm before it changes anything. It never places trades.',
  },
  {
    question: 'How does CapitalPulse use my Google data?',
    answer:
      'Only for what you turn on. Google sign-in gives us your name, email and profile picture to create your account. If you choose to connect Gmail for banks we can’t link directly, we get read-only access to your bank’s transaction alert emails. Fixed rules in our code read them, not an AI model, and they’re used only to show your own spending. Google data is never sold, shared for ads, or used to train AI. You can disconnect any time. Details are in our Privacy Policy.',
  },
  {
    question: 'Can I track my family’s portfolios?',
    answer:
      'Not yet — the family view is in progress. It will let you add a spouse and children, see consolidated household net worth, and keep privacy controls per portfolio.',
  },
  {
    question: 'How often does data sync?',
    answer:
      'Automatically on a regular cadence, plus anytime you sync manually. Live market prices and FX rates keep values current.',
  },
] as const;

