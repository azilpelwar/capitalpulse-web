import type { ReactNode } from 'react';
import { features, productCards, type ProductCard } from '@/features/marketing/landingContent';
import {
  ChatPreview,
  HoldingsMapPreview,
  PriceFlagPreview,
  SpendingBarsPreview,
} from '@/features/marketing/previews';
import { Eyebrow, StatusLabel, sectionClass } from '@/features/marketing/publicUi';

const PREVIEWS: Record<ProductCard['id'], () => ReactNode> = {
  holdings: () => <HoldingsMapPreview quiet height={150} />,
  spending: () => (
    <div className="flex flex-col gap-2.5">
      <SpendingBarsPreview height={70} />
      <PriceFlagPreview />
    </div>
  ),
  chat: () => <ChatPreview quiet rows={3} />,
};

/** Three product cards (the app's own components, sample data), then the feature list with live / coming-soon status. */
export function WhatItDoes() {
  return (
    <section aria-labelledby="what-it-does-title" className={`${sectionClass} pb-20 pt-14 sm:pt-[72px]`}>
      <Eyebrow>What it does</Eyebrow>
      <h2
        id="what-it-does-title"
        className="mb-7 mt-2.5 text-pretty text-[26px] font-medium leading-tight tracking-[-0.01em] sm:text-[30px]"
      >
        The same screens you will use.
      </h2>

      <div className="grid gap-5 md:grid-cols-3">
        {productCards.map((card) => (
          <article
            key={card.id}
            className="flex min-w-0 flex-col gap-3.5 rounded-cp-md border border-cp-border bg-cp-card p-5 sm:p-6"
          >
            <div className="flex min-h-[180px] flex-col justify-center rounded-cp border border-cp-border bg-cp-canvas p-3.5">
              {PREVIEWS[card.id]()}
            </div>
            <div>
              <StatusLabel status="live" />
              <h3 className="mb-1 mt-1.5 text-lg font-medium tracking-[-0.01em]">{card.title}</h3>
              <p className="m-0 text-sm leading-[1.6] text-cp-muted">{card.desc}</p>
            </div>
          </article>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-cp-muted">Previews show sample data.</p>

      <ul className="m-0 mt-10 grid list-none gap-x-8 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((feature) => (
          <li key={feature.title} className="border-t border-cp-border py-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[15px] font-medium">{feature.title}</span>
              <StatusLabel status={feature.status} />
            </div>
            <p className="m-0 mt-1 text-[13px] leading-[1.6] text-cp-muted">{feature.desc}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
