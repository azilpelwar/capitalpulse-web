import type { AppIconName } from '@/design/Icons';

export interface GetStartedOption {
  icon: AppIconName;
  title: string;
  description: string;
  cta: string;
  to: string;
}

export const GET_STARTED_OPTIONS: GetStartedOption[] = [
  {
    icon: 'plus',
    title: 'Add holdings yourself',
    description:
      'Enter a symbol, quantity and buy price. Works for stocks and ETFs listed in the US, Canada and India.',
    cta: 'Add a holding',
    to: '/portfolio?add=1',
  },
  {
    icon: 'brokers',
    title: 'Connect a broker',
    description:
      'Read-only sync from Zerodha (Kite) or US and Canadian brokerages (via Plaid). We never see your password and cannot trade.',
    cta: 'Connect a broker',
    to: '/connections?add=1',
  },
  {
    icon: 'receipt',
    title: 'Track spending',
    description:
      'Link your bank accounts and credit cards (read-only, via Plaid) to see where your money goes each month.',
    cta: 'Connect an account',
    to: '/connections?add=1',
  },
];
