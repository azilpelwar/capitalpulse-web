import type { CarouselSlide } from '@/features/auth/PreviewCarousel';
import {
  ChatPreview,
  HoldingsMapPreview,
  NetWorthPreview,
  PreviewCard,
  SpendingPreview,
} from '@/features/marketing/previews';

/** What the sign-in and sign-up pages show beside the form. Sample data only; every screen named here is live. */
export const AUTH_SLIDES: CarouselSlide[] = [
  {
    id: 'net-worth',
    title: 'One net worth, in your currency',
    body: 'Every broker and bank converted with real exchange rates, with the trend and what you put in.',
    render: () => <NetWorthPreview chartHeight={64} />,
  },
  {
    id: 'holdings',
    title: 'See what moves your money',
    body: 'Every holding on one map. Size is its share of your portfolio, colour is how it moved.',
    render: () => (
      <PreviewCard label="Holdings map · today">
        <HoldingsMapPreview height={280} />
      </PreviewCard>
    ),
  },
  {
    id: 'spending',
    title: 'Spending, with what a statement hides',
    body: 'By category and by day, with price increases, double charges and fees pointed out.',
    render: () => (
      <PreviewCard>
        <SpendingPreview />
      </PreviewCard>
    ),
  },
  {
    id: 'chat',
    title: 'Ask your portfolio anything',
    body: 'Answers and charts come from your own holdings. It never places trades.',
    render: () => (
      <PreviewCard label="AI Chat">
        <ChatPreview followUps />
      </PreviewCard>
    ),
  },
];
