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
    title: 'Connect an investment account',
    description:
      'Link US and Canadian brokerages through Plaid, or Zerodha in India through Kite. Read-only: we never see your password and cannot trade.',
    cta: 'Connect investments',
    to: '/connections?add=1',
  },
  {
    icon: 'receipt',
    title: 'Track spending',
    description:
      'Link chequing, savings and credit cards through Plaid (read-only) to see where your money goes each month.',
    cta: 'Connect a bank or card',
    to: '/connections?add=1',
  },
];
