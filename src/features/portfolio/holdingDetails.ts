/**
 * One security as the details panel shows it: every row of it (the same
 * security can sit in several accounts) added up. Pure.
 *
 * Nothing here knows a specific security, exchange or site: the links are
 * whatever the server sent for the holding.
 */
import type { QuoteLink } from '@/types/portfolio';
import { securityKey } from '@/lib/portfolio/portfolioStats';
import type { HoldingRow } from '@/features/portfolio/holdingsModel';

/** The same for one security in every account: the server's key, or symbol and currency on older servers. */
export function securityKeyOf(row: HoldingRow): string {
  return row.holding.securityKey || securityKey(row.symbol, row.currency);
}

export function rowsOfSecurity(rows: readonly HoldingRow[], key: string | null): HoldingRow[] {
  return key === null ? [] : rows.filter((row) => securityKeyOf(row) === key);
}

export interface SecurityAccountLine {
  id: string;
  label: string;
  shares: number;
  valueBase: number;
  /** Null: what was paid in this account is not on record. */
  gainBase: number | null;
  gainPercent: number | null;
}

export interface SecurityDetails {
  key: string;
  title: string;
  subtitle: string | null;
  name: string;
  logoUrl: string | null;
  /** The currency the security trades in: of the price and the average cost. */
  currency: string;
  /** Latest price of one share or unit. Null: not known. */
  price: number | null;
  dayPercent: number | null;
  /** Today's change of the whole position, in the display currency. */
  dayChangeBase: number | null;
  shares: number;
  valueBase: number;
  /** In the security's own currency. */
  value: number;
  /** Percent of all holdings. */
  share: number;
  /** False when what was paid is not on record for any part of the position: no cost, no gain. */
  costKnown: boolean;
  /** Per share, in the security's own currency. */
  averageCost: number | null;
  gainBase: number | null;
  gainPercent: number | null;
  priceKey: string | null;
  sector: string | null;
  /** One line per account, largest first. */
  accounts: SecurityAccountLine[];
  /** The rows whose cost is not on record (the edit form adds it). */
  costMissing: HoldingRow[];
  /** Public pages, the main one first. Empty: nowhere to send the user. */
  links: QuoteLink[];
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** Only links that are safe to put in an `href`: https, with a name. */
export function usableLinks(links: readonly QuoteLink[] | null | undefined): QuoteLink[] {
  if (!Array.isArray(links)) return [];
  const seen = new Set<string>();
  return links.filter((link) => {
    if (!link || typeof link.url !== 'string' || typeof link.label !== 'string' || link.label.trim() === '') return false;
    if (!/^https:\/\//i.test(link.url) || seen.has(link.url)) return false;
    seen.add(link.url);
    return true;
  });
}

/** Null when there is no row. */
export function summarizeSecurity(rows: readonly HoldingRow[]): SecurityDetails | null {
  const first = rows[0];
  if (!first) return null;
  const shares = sum(rows.map((row) => Number(row.holding.shares) || 0));
  const costMissing = rows.filter((row) => !row.costKnown || row.cost === null);
  const costKnown = costMissing.length === 0;
  const cost = costKnown ? sum(rows.map((row) => row.cost ?? 0)) : null;
  const gain = costKnown ? sum(rows.map((row) => row.gain ?? 0)) : null;
  const dayChanges = rows.map((row) => row.dayChangeBase).filter((value): value is number => value !== null);
  const priced = rows.find((row) => row.holding.currentPrice != null && Number.isFinite(Number(row.holding.currentPrice)));
  const withLinks = rows.find((row) => usableLinks(row.holding.quoteLinks).length > 0);
  return {
    key: securityKeyOf(first),
    title: first.title,
    subtitle: first.subtitle,
    name: first.name,
    logoUrl: rows.find((row) => row.holding.logoUrl)?.holding.logoUrl ?? null,
    currency: first.currency,
    price: priced ? Number(priced.holding.currentPrice) : null,
    dayPercent: rows.find((row) => row.dayPercent !== null)?.dayPercent ?? null,
    dayChangeBase: dayChanges.length > 0 ? sum(dayChanges) : null,
    shares,
    valueBase: sum(rows.map((row) => row.valueBase)),
    value: sum(rows.map((row) => row.value)),
    share: sum(rows.map((row) => row.share)),
    costKnown,
    averageCost: cost !== null && shares > 0 ? cost / shares : null,
    gainBase: costKnown ? sum(rows.map((row) => row.gainBase ?? 0)) : null,
    gainPercent: cost !== null && gain !== null && cost > 0 ? (gain / cost) * 100 : null,
    priceKey: rows.find((row) => row.priceKey)?.priceKey ?? null,
    sector: first.sector,
    accounts: rows
      .map((row) => ({
        id: row.id,
        label: row.account.label,
        shares: Number(row.holding.shares) || 0,
        valueBase: row.valueBase,
        gainBase: row.gainBase,
        gainPercent: row.gainPercent,
      }))
      .sort((a, b) => b.valueBase - a.valueBase),
    costMissing,
    links: usableLinks(withLinks?.holding.quoteLinks),
  };
}

/** The question "Ask AI about X" puts in the composer. Names only, never amounts. */
export function askAboutQuestion(details: Pick<SecurityDetails, 'title' | 'name'>): string {
  const named = details.name && details.name !== details.title ? `${details.title} (${details.name})` : details.title;
  return `What should I know about my ${named} position?`;
}

/* ------------------------------------------------------------------ chart */

export interface PriceChartGeometry {
  /** The price line. */
  path: string;
  /** The same line closed down to the floor, for the soft fill. */
  area: string;
  /** Height of the average cost line, or null when it is not drawn. */
  costY: number | null;
  /** Where the cost sits when it is outside the prices drawn. */
  costOff: 'above' | 'below' | null;
  min: number;
  max: number;
  last: { x: number; y: number };
}

/**
 * Where the price line and the average cost line go in a `width` by `height`
 * box. The cost joins the scale when it is near the prices; a cost far outside
 * them (a share bought long ago) would flatten the line, so it is then left
 * out and said in words.
 */
export function priceChartGeometry(
  closes: readonly number[],
  cost: number | null,
  width: number,
  height: number,
  pad = 6,
): PriceChartGeometry | null {
  const list = closes.filter((value) => Number.isFinite(value));
  if (list.length < 2) return null;
  let min = Math.min(...list);
  let max = Math.max(...list);
  const span = max - min || Math.abs(max) || 1;
  let costOff: PriceChartGeometry['costOff'] = null;
  let costIn = false;
  if (cost !== null && Number.isFinite(cost) && cost > 0) {
    if (cost > max + span) costOff = 'above';
    else if (cost < min - span) costOff = 'below';
    else {
      costIn = true;
      min = Math.min(min, cost);
      max = Math.max(max, cost);
    }
  }
  const range = max - min || 1;
  const innerW = Math.max(0, width - pad * 2);
  const innerH = Math.max(0, height - pad * 2);
  const round = (value: number) => Number(value.toFixed(2));
  const yOf = (value: number) => round(pad + innerH - ((value - min) / range) * innerH);
  const points = list.map((value, index) => ({ x: round(pad + (innerW * index) / (list.length - 1)), y: yOf(value) }));
  const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ');
  const firstPoint = points[0] as { x: number; y: number };
  const last = points[points.length - 1] as { x: number; y: number };
  return {
    path,
    area: `${path} L${last.x},${height} L${firstPoint.x},${height} Z`,
    costY: costIn && cost !== null ? yOf(cost) : null,
    costOff,
    min,
    max,
    last,
  };
}
