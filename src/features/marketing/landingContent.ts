import type { AppIconName } from '@/design/Icons';

export interface LandingFeature {
  title: string;
  desc: string;
  icon: AppIconName;
  brokers?: string[];
  comingSoon?: boolean;
}

export interface LandingMetric {
  label: string;
  value: string;
  isGain?: boolean;
}

export const heroCurrencies = [
  { code: 'USD', label: 'US dollars', amount: '$210,400' },
  { code: 'CAD', label: 'Canadian dollars', amount: 'C$142,880' },
  { code: 'INR', label: 'Indian rupees', amount: '₹8,04,600' },
] as const;

export const breakdown = [
  { code: 'USD', label: 'US brokers via Plaid', amount: '$210,400', pct: '43%' },
  { code: 'CAD', label: 'Wealthsimple + Questrade', amount: 'C$142,880', pct: '30%' },
  { code: 'INR', label: 'International accounts', amount: '₹8,04,600', pct: '27%' },
] as const;

export const features: LandingFeature[] = [
  {
    title: 'Multi-currency tracking',
    desc: 'Every holding converted and totalled in the currency you think in, updated with real exchange rates.',
    icon: 'pulse',
  },
  {
    title: 'Real broker sync',
    desc: 'Direct, read-only connections — not manual entry.',
    icon: 'sync',
    brokers: ['W', 'Q', 'Z', 'M', 'P'],
  },
  {
    title: 'Ask your portfolio anything',
    desc: '"What\'s my best performer this month?" — answered from your actual data, not a template.',
    icon: 'chat',
  },
  {
    title: 'Family wealth view',
    desc: 'Consolidated household net worth, with per-member views and privacy controls on each portfolio.',
    icon: 'group',
    comingSoon: true,
  },
  {
    title: 'Withdrawal advisor',
    desc: 'Need $50k? Get three strategies that raise it without wrecking your diversification.',
    icon: 'wallet',
    comingSoon: true,
  },
  {
    title: 'Spending & transactions',
    desc: 'Bank alerts and CSV statements parsed, categorized, deduplicated — cash flow beside investments.',
    icon: 'receipt',
    comingSoon: true,
  },
];

export const steps = [
  {
    n: '01',
    title: 'Connect your brokers',
    desc: 'Connect Wealthsimple, Questrade, and US brokers via Plaid, plus supported international brokers. Read-only, no credentials stored.',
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
  { name: 'You', detail: 'Questrade · Wealthsimple · 3 currencies', amount: 'C$482,310', pct: '61%' },
  { name: 'Spouse', detail: 'Wealthsimple · 2 currencies', amount: 'C$236,540', pct: '30%' },
  { name: 'Kids (2)', detail: 'RESP · educational mode', amount: 'C$71,120', pct: '9%' },
] as const;

export const prompts = [
  'Why is my tech allocation so high?',
  'What was my best performer this quarter?',
  'How do I raise $20k without selling AAPL?',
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
  'Stocks & ETFs, with underlying holdings breakdown',
  'Mutual funds, bonds, and fixed income',
  'Crypto, REITs, and commodities',
  'Cash: brokerage, chequing, savings — in every currency you hold',
] as const;

export const metrics: LandingMetric[] = [
  { label: 'Sharpe ratio', value: '1.24' },
  { label: 'Portfolio beta', value: '0.91' },
  { label: 'Top-holding concentration', value: '18%' },
  { label: 'vs. S&P 500 YTD', value: '+2.4%', isGain: true },
];

export const roadmap = [
  {
    tag: 'Live now',
    title: 'Portfolio core + AI chat',
    items:
      'Multi-currency dashboard, holdings management, performance and allocation charts, CSV/PDF export, and AI chat that answers from your real positions.',
  },
  {
    tag: 'In progress',
    title: 'Family & deeper intelligence',
    items:
      'Family wealth view, live broker sync, withdrawal advisor with portfolio-impact previews, risk scoring and rebalancing, news sentiment on your holdings, stock deep dives.',
  },
  {
    tag: 'Next',
    title: 'Spending intelligence',
    items:
      'Bank-alert and statement parsing, automatic categorization, recurring-charge detection, budgets, and cash-flow projections alongside investments.',
  },
] as const;

export const faqs = [
  {
    question: 'Is my data secure?',
    answer:
      'Yes. Connections use the broker’s own OAuth login with bank-level encryption. We never store your broker passwords, and access is read-only — we cannot execute trades.',
  },
  {
    question: 'Which brokers do you support?',
    answer:
      '15,000+ brokers worldwide via Plaid (US/Canada) and Kite (India), including Wealthsimple, Questrade, TD Ameritrade, Charles Schwab, Fidelity, Zerodha, and more.',
  },
  {
    question: 'What currencies are supported?',
    answer:
      'USD, CAD, and INR with real-time exchange rates today. We’re expanding to 50+ currencies based on waitlist demand.',
  },
  {
    question: 'Is the AI assistant available?',
    answer:
      'Yes. AI chat on your real positions is live in beta: it answers from your holdings, draws charts, and asks you to confirm before it changes anything. It never places trades.',
  },
  {
    question: 'How does CapitalPulse use my Google data?',
    answer:
      'Only for what you turn on. Google sign-in gives us your name, email and profile picture to create your account. If you choose to connect Gmail for banks Plaid can’t link, we get read-only access to your bank’s transaction alert emails. Fixed rules in our code read them, not an AI model, and they’re used only to show your own spending. Google data is never sold, shared for ads, or used to train AI. You can disconnect any time. Details are in our Privacy Policy.',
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

