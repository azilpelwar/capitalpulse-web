import type { ReactNode } from 'react';
import { BarChart, Treemap, type BarDatum, type TreemapItem } from '@/design/charts';
import { SectorIcon } from '@/design/EntityIcon';
import { Flag } from '@/design/Flag';
import { Logo } from '@/design/Logo';
import { dataColorVar, type DataSlot } from '@/design/dataColors';
import { StatusLabel } from '@/features/marketing/publicUi';

/**
 * Product previews for the public pages (homepage cards, sign-in / sign-up
 * carousel). They are the app's own shared components fed with INVENTED sample
 * data: no real companies, merchants, accounts or amounts, and no API calls.
 * Amounts are fixed sample strings, so "hide amounts" does not apply here.
 *
 * `quiet` keeps a preview near one accent (blue shades, lightest tints) for the
 * homepage; without it the preview uses the in-app data colours.
 */

interface PreviewProps {
  quiet?: boolean;
}

/** Shade of the first data colour: the homepage's stand-in for a second and third series. */
function blueShade(percent: number): string {
  return percent >= 100 ? dataColorVar(1) : `color-mix(in srgb, ${dataColorVar(1)} ${percent}%, transparent)`;
}

function PreviewLabel({ children }: { children: ReactNode }) {
  return <div className="text-[13px] font-medium text-cp-muted">{children}</div>;
}

/** Card frame for a preview that fills its slot (the carousel slides). */
export function PreviewCard({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col justify-center rounded-cp-md border border-cp-border bg-cp-card p-5 sm:p-6">
      {label && <div className="mb-3"><PreviewLabel>{label}</PreviewLabel></div>}
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Net worth

const NET_WORTH_ROWS: { code: string; label: string; amount: string; pct: number; slot: DataSlot }[] = [
  { code: 'USD', label: 'United States', amount: '$210,400', pct: 43, slot: 1 },
  { code: 'CAD', label: 'Canada', amount: 'C$142,880', pct: 30, slot: 3 },
  { code: 'INR', label: 'India', amount: '₹8,04,600', pct: 27, slot: 2 },
];

const NET_WORTH_LINE = 'M0 70 L40 66 L80 68 L120 56 L160 52 L200 44 L240 46 L280 30 L320 26 L360 14 L400 10';

/** Net worth card: one number, the trend against what was put in, and the currency split. */
export function NetWorthPreview({ chartHeight = 96 }: { chartHeight?: number }) {
  return (
    <div className="relative overflow-hidden rounded-cp-md border border-cp-border bg-cp-card p-5 sm:p-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-[70px] -top-[70px] h-[220px] w-[220px] rounded-full bg-cp-accent opacity-[0.06]"
      />
      <div className="relative flex items-center justify-between gap-3">
        <PreviewLabel>Net worth · CAD</PreviewLabel>
        <StatusLabel status="live" label="Synced" />
      </div>
      <div className="relative mt-1 text-[34px] font-medium leading-tight tracking-[-0.02em] text-cp-text sm:text-[40px]">
        C$482,310
      </div>
      <div className="text-[13px] font-medium text-cp-gain">▲ C$6,140 (1.3%) this month</div>
      <svg
        viewBox="0 0 400 90"
        preserveAspectRatio="none"
        className="mb-3 mt-3.5 block w-full"
        style={{ height: chartHeight }}
        aria-hidden="true"
      >
        <path d={`${NET_WORTH_LINE} L400 90 L0 90 Z`} fill="var(--cp-data-1)" opacity="0.12" />
        <path d={NET_WORTH_LINE} fill="none" stroke="var(--cp-data-1)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <path
          d="M0 76 L400 48"
          fill="none"
          stroke="var(--cp-text-muted)"
          strokeWidth="1.5"
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-cp-muted">
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="h-0.5 w-3 bg-cp-data-1" />
          Net worth
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden="true" className="w-3 border-t border-dashed border-cp-muted" />
          What you put in
        </span>
      </div>
      <div aria-hidden="true" className="mb-1.5 flex h-2 gap-0.5 overflow-hidden rounded-[3px]">
        {NET_WORTH_ROWS.map((row) => (
          <div key={row.code} style={{ width: `${row.pct}%`, background: dataColorVar(row.slot) }} />
        ))}
      </div>
      <ul className="m-0 list-none p-0">
        {NET_WORTH_ROWS.map((row) => (
          <li
            key={row.code}
            className="flex items-center gap-2.5 border-b border-cp-border py-2 text-[13px] last:border-b-0 last:pb-0"
          >
            <i
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-sm"
              style={{ background: dataColorVar(row.slot) }}
            />
            <span className="inline-flex h-[22px] w-[30px] shrink-0 items-center justify-center rounded-md border border-cp-border bg-cp-canvas text-[9px] font-medium text-cp-muted">
              {row.code}
            </span>
            <span className="min-w-0 flex-1 truncate text-cp-muted">{row.label}</span>
            <span className="font-medium text-cp-text">{row.amount}</span>
            <span className="w-8 text-right text-xs text-cp-muted">{row.pct}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Holdings map

const HOLDINGS: { id: string; name: string; share: number; change: number }[] = [
  { id: 'NRTH', name: 'Northwind Systems', share: 11.2, change: 2.9 },
  { id: 'FLEX', name: 'Flexi Cap Fund', share: 8.4, change: 0.3 },
  { id: 'MAPL', name: 'Maple Commerce', share: 6.1, change: -1.8 },
  { id: 'HIMA', name: 'Himalaya Bank', share: 5.2, change: 1.1 },
  { id: 'VIDX', name: 'Broad Index ETF', share: 4.8, change: 0.4 },
  { id: 'INDG', name: 'Indigo Software', share: 4.1, change: -0.2 },
  { id: 'VOLT', name: 'Voltline Motors', share: 3.4, change: -3.1 },
];

function signedPercent(value: number): string {
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(1)}%`;
}

const HOLDING_TILES: TreemapItem[] = HOLDINGS.map((h) => ({
  id: h.id,
  value: h.share,
  label: h.id,
  // The day's move only: the tile's size already is the share, and both do not fit a small tile.
  sublabel: signedPercent(h.change),
  tone: { kind: 'change', percent: h.change },
  tooltip: h.name,
}));

/** With these steps every tile stays on the lightest gain / loss tint. */
const QUIET_STEPS = [1000, 2000] as const;

export function HoldingsMapPreview({ quiet = false, height = 220 }: PreviewProps & { height?: number }) {
  return (
    <Treemap
      ariaLabel="Sample holdings map: size is the share of the portfolio, colour is the day's move"
      items={HOLDING_TILES}
      height={height}
      changeSteps={quiet ? QUIET_STEPS : undefined}
    />
  );
}

// ---------------------------------------------------------------------------
// Spending

const SPENDING_DAYS: BarDatum[] = [86, 124, 48, 212, 95, 61, 178, 73, 139, 118, 54, 160].map((value, index) => ({
  key: `d${index + 1}`,
  label: String(index + 1),
  title: `Day ${index + 1}`,
  value,
}));

const formatSample = (value: number) => `C$${Math.round(value)}`;

export function SpendingBarsPreview({ height = 90 }: { height?: number }) {
  return (
    <BarChart
      ariaLabel="Sample spending by day"
      data={SPENDING_DAYS}
      formatValue={formatSample}
      height={height}
      color={dataColorVar(1)}
    />
  );
}

/** One spending flag, as the Spending page words it. */
export function PriceFlagPreview() {
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-lg border border-cp-border bg-cp-card px-2.5 py-2">
      <Logo name="Streaming plan" size="sm" outlined />
      <div className="min-w-[150px] flex-1 text-xs">
        <div className="font-medium text-cp-text">Streaming plan is now C$23.99</div>
        <div className="text-[11px] text-cp-muted">C$36 more a year</div>
      </div>
      <Flag tone="accent">Price went up</Flag>
    </div>
  );
}

export function SpendingPreview() {
  return (
    <div className="flex h-full flex-col justify-center gap-3">
      <div>
        <PreviewLabel>Spending · this month</PreviewLabel>
        <div className="mt-2 text-[32px] font-medium leading-tight tracking-[-0.02em] text-cp-text">C$3,634</div>
        <div className="text-[13px] font-medium text-cp-gain">▼ C$286 less than last month</div>
      </div>
      <SpendingBarsPreview height={96} />
      <PriceFlagPreview />
    </div>
  );
}

// ---------------------------------------------------------------------------
// AI chat

const SECTORS: { name: string; pct: number; slot: DataSlot; shade: number }[] = [
  { name: 'ETFs and funds', pct: 38, slot: 3, shade: 30 },
  { name: 'Technology', pct: 27, slot: 1, shade: 100 },
  { name: 'Banks and finance', pct: 14, slot: 2, shade: 55 },
  { name: 'Energy', pct: 7, slot: 4, shade: 75 },
  { name: 'Consumer', pct: 6, slot: 5, shade: 42 },
];

const CHAT_FOLLOW_UPS = ['Which sector grew most?', 'Show my top 5'];

/** A question and the allocation answer the assistant draws from the person's own holdings. */
export function ChatPreview({ quiet = false, rows = SECTORS.length, followUps = false }: PreviewProps & { rows?: number; followUps?: boolean }) {
  const shown = SECTORS.slice(0, rows);
  const rest = 100 - shown.reduce((sum, sector) => sum + sector.pct, 0);
  const colour = (sector: (typeof SECTORS)[number]) => (quiet ? blueShade(sector.shade) : dataColorVar(sector.slot));
  return (
    <div className="flex flex-col">
      <div className="mb-2 flex justify-end">
        <span className="rounded-cp bg-cp-accent-soft px-2.5 py-1.5 text-xs text-cp-text">
          Show my allocation by sector
        </span>
      </div>
      <div aria-hidden="true" className="mb-1.5 flex h-2 gap-0.5 overflow-hidden rounded-[3px]">
        {shown.map((sector) => (
          <div key={sector.name} style={{ width: `${sector.pct}%`, background: colour(sector) }} />
        ))}
        <div style={{ width: `${rest}%`, background: 'var(--cp-data-other)' }} />
      </div>
      <ul className="m-0 list-none p-0">
        {shown.map((sector) => (
          <li key={sector.name} className="flex items-center gap-2 py-[3px] text-xs text-cp-text">
            <i aria-hidden="true" className="h-2 w-2 shrink-0 rounded-sm" style={{ background: colour(sector) }} />
            <SectorIcon name={sector.name} slot={quiet ? 1 : sector.slot} size="sm" />
            <span className="min-w-0 flex-1 truncate">{sector.name}</span>
            <span className="font-medium">{sector.pct}%</span>
          </li>
        ))}
      </ul>
      {followUps && (
        <div className="mt-3 flex flex-wrap gap-2">
          {CHAT_FOLLOW_UPS.map((prompt) => (
            <span
              key={prompt}
              className="inline-flex rounded-full border border-cp-border bg-cp-card px-2.5 py-1 text-xs text-cp-muted"
            >
              {prompt}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
