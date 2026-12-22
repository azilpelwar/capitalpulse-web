/**
 * Holdings page preview data: the shared invented portfolio, with the extra
 * per-holding fields the Holdings page can use.
 *
 *   /dev/app/portfolio                  sectors, asset types, accounts and day changes present
 *   /dev/app/portfolio?scenario=plain   only the fields an older GET /portfolio sends (no sector,
 *                                       no asset type, no price key) and no sparklines endpoint:
 *                                       their controls, and the 30-day lines, must not appear
 *   /dev/app/portfolio?scenario=empty   no holdings
 *
 * Everything here is made up.
 */
import type { Holding, PortfolioResponse } from '@/types/portfolio';
import type { FixtureRequest } from '@/dev/fixtureFetch';
import { HOLDINGS } from '@/dev/fixtures/portfolio';
import { samplePriceKey } from '@/dev/fixtures/sparklines';

interface Extra {
  sector?: string;
  accountName?: string;
  /** Today's move in percent. */
  day?: number;
}

const EXTRA: Record<string, Extra> = {
  NWT: { sector: 'Technology', accountName: 'TFSA', day: 2.9 },
  AIDX: { sector: 'ETFs and funds', accountName: 'TFSA', day: 0.4 },
  BRB: { sector: 'Banks and finance', accountName: 'RRSP', day: -0.6 },
  MLE: { sector: 'Energy', accountName: 'Margin', day: -1.8 },
  CSH: { sector: 'Health care', accountName: 'Margin', day: 0.7 },
  HCG: { sector: 'Consumer', day: -3.1 },
  SMTI: { sector: 'Industrials', accountName: 'RRSP', day: 1.2 },
  ERT: { sector: 'Real estate', accountName: 'Margin', day: 0 },
  GLBD: { sector: 'ETFs and funds', accountName: 'RRSP', day: 0.1 },
  LOTUSIT: { sector: 'Technology', day: 1.1 },
  GANGAFIN: { sector: 'Banks and finance', day: -0.2 },
  INDIGRO: {},
  SAHYAEN: { day: -2.4 },
};

function withExtras(holding: Holding): Holding {
  const extra = EXTRA[holding.symbol] ?? {};
  const value = holding.currentValue ?? 0;
  const dayChange =
    extra.day === undefined ? null : Math.round((value - value / (1 + extra.day / 100)) * 100) / 100;
  return {
    ...holding,
    sector: extra.sector ?? null,
    accountName: extra.accountName,
    dayChange,
    dayChangePercent: extra.day ?? null,
    // Key of the holding's 30-day line (`sparklines.ts`); funds have none.
    priceKey: samplePriceKey(holding),
  };
}

const first = HOLDINGS[0];
/** The first security again in another account, so "held in 2+ accounts" has something to show. */
const SECOND_ACCOUNT: Holding[] = first
  ? [
      {
        ...first,
        shares: 30,
        averagePurchasePrice: 131.5,
        totalInvested: 3945,
        currentValue: Math.round(30 * (first.currentPrice ?? 0) * 100) / 100,
        pnl: Math.round((30 * (first.currentPrice ?? 0) - 3945) * 100) / 100,
        institutionName: 'Harbour Direct Investing',
      },
    ]
  : [];

const RICH: Holding[] = [...HOLDINGS, ...SECOND_ACCOUNT].map((holding, index) => ({
  ...withExtras(holding),
  ...(index === HOLDINGS.length ? { accountName: 'Margin' } : {}),
}));

/** What the API sends today: no sector, no asset type. */
const PLAIN: Holding[] = RICH.map((holding) => {
  const plain: Holding = { ...holding };
  delete plain.sector;
  delete plain.assetType;
  delete plain.priceKey;
  return plain;
});

/** GET /portfolio */
export function holdingsPortfolioFixture({ scenario }: FixtureRequest): PortfolioResponse {
  const data = scenario === 'empty' ? [] : scenario === 'plain' ? PLAIN : RICH;
  return { success: true, data, timestamp: new Date().toISOString() };
}

/** POST /portfolio, PUT and DELETE /portfolio/:symbol: accepted, nothing is stored. */
export function holdingsWriteFixture(): PortfolioResponse {
  return { success: true, data: [], timestamp: new Date().toISOString() };
}
