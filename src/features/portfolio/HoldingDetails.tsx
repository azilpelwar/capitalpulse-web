import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppIcon } from '@/design/Icons';
import { Logo } from '@/design/Logo';
import { sparklineChange, sparklineLabel, TimeSeriesChart } from '@/design/charts';
import type { NetWorthPoint } from '@/types/analytics';
import { useAmountsHidden } from '@/contexts/useAmountsHidden';
import { useAskAi } from '@/features/chat/session/askAi';
import { NO_LINE_REASON, type HoldingSparkline } from '@/hooks/usePortfolioSparklines';
import type { Holding } from '@/types/portfolio';
import { formatCurrency } from '@/utils/formatters';
import { askAboutQuestion, costPlacement, pricePoints, type SecurityDetails } from '@/features/portfolio/securityDetails';
import { percent, signedMoney, signedPercent, toneClass, wholeMoney } from '@/features/portfolio/holdingsFormat';
import { COST_UNKNOWN_HINT, quantityText } from '@/features/portfolio/holdingsRowText';
import { TodayChange } from '@/features/portfolio/HoldingRowViews';

/** "Sep 30, 2026" for a YYYY-MM-DD day, whatever the viewer's time zone. */
function statementDay(iso: string): string {
  const day = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(day.getTime()) ? iso : day.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

const CHART_H = 200;
const NOT_KNOWN = 'Not known';

const headerButton =
  'flex h-10 w-10 shrink-0 items-center justify-center rounded-cp border-0 bg-transparent text-cp-muted transition-colors hover:bg-cp-canvas hover:text-cp-text';
const linkButton =
  'inline-flex min-h-10 min-w-0 flex-1 basis-0 items-center justify-center gap-1.5 rounded-cp px-3 py-2 text-sm font-medium transition-colors';

/** "2026-01-05" as "Jan 5, 2026". */
function formatDay(isoDate: string | undefined): string {
  if (!isoDate) return '';
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/**
 * The price over the last year (or as far back as its history goes) on the
 * same chart as the net worth trend, with the user's average cost as a dashed
 * line. Hover, or tap on a phone, to read the price of a day. The price is
 * public and stays readable; the cost is the user's own, so it is left out
 * while amounts are hidden.
 */
function PriceChart({ line, details, hidden }: { line: HoldingSparkline; details: SecurityDetails; hidden: boolean }) {
  const [hovered, setHovered] = useState<NetWorthPoint | null>(null);
  const ready = line.status === 'ready' ? line : null;
  const points = useMemo(() => (ready ? pricePoints(ready.closes, ready.dates) : []), [ready]);
  // The average cost is in the security's own currency, like its prices.
  const cost = ready && !hidden && ready.currency === details.currency ? details.averageCost : null;
  const placement = ready ? costPlacement(ready.closes, cost) : null;
  const priceLine = useMemo(
    () => (placement === 'in' && cost !== null ? { value: cost, title: 'Avg cost', inScale: true } : null),
    [placement, cost],
  );

  if (line.status === 'loading') {
    return <div data-details-chart="loading" aria-hidden="true" className="rounded-cp bg-cp-canvas" style={{ height: CHART_H }} />;
  }
  if (line.status === 'none') {
    return (
      <p data-details-chart="none" className="m-0 rounded-cp bg-cp-canvas px-3 py-6 text-center text-[13px] text-cp-muted">
        {NO_LINE_REASON[line.reason]}
      </p>
    );
  }
  if (points.length < 2) return null;
  const change = sparklineChange(line.closes);
  const tone = change.direction === 'up' ? 'text-cp-gain' : change.direction === 'down' ? 'text-cp-loss' : 'text-cp-muted';
  return (
    <figure className="m-0" data-details-chart="ready">
      <figcaption className="mb-1.5 flex min-h-4 items-baseline justify-between gap-3 text-xs text-cp-muted" aria-live="off">
        {hovered ? (
          <>
            <span data-details-hover>{formatDay(hovered.time)}</span>
            <span className="tabular-nums text-cp-text">{formatCurrency(hovered.value, line.currency, { reveal: true })}</span>
          </>
        ) : (
          <>
            <span>Price, {line.period}</span>
            {change.percent !== null && <span className={`tabular-nums ${tone}`}>{signedPercent(change.percent)}</span>}
          </>
        )}
      </figcaption>
      <TimeSeriesChart
        data={points}
        height={CHART_H}
        positive={change.direction !== 'down'}
        currency={line.currency}
        publicValues
        compact
        priceLine={priceLine}
        onHover={setHovered}
        ariaLabel={`Price ${sparklineLabel(line.closes, line.period)}`}
      />
      <p className="m-0 mt-1.5 text-[11px] text-cp-muted">
        <span className="hidden [@media(hover:hover)]:inline">Hover the chart to read any day.</span>
        <span className="[@media(hover:hover)]:hidden">Tap the chart to read any day.</span>
      </p>
      {cost !== null && placement !== null && (
        <p className="m-0 mt-1.5 flex items-center gap-2 text-xs text-cp-muted" data-cost-legend>
          <svg width="18" height="2" aria-hidden="true" className="shrink-0 overflow-visible">
            <line x1="0" x2="18" y1="1" y2="1" stroke="currentColor" strokeWidth="1" strokeDasharray="4 4" />
          </svg>
          <span>
            Your average cost {formatCurrency(cost, details.currency)}
            {placement === 'above' && ', above this chart'}
            {placement === 'below' && ', below this chart'}
          </span>
        </p>
      )}
    </figure>
  );
}

function Fact({ label, children, title }: { label: string; children: ReactNode; title?: string }) {
  return (
    <div className="min-w-0" title={title}>
      <dt className="text-xs text-cp-muted">{label}</dt>
      <dd className="m-0 mt-0.5 break-words text-sm tabular-nums text-cp-text">{children}</dd>
    </div>
  );
}

function GainValue({ amount, rate, currency }: { amount: number | null; rate: number | null; currency: string }) {
  if (amount === null) return <span className="text-cp-muted">{NOT_KNOWN}</span>;
  return (
    <span className={toneClass(amount)}>
      {signedMoney(amount, currency)}
      {rate !== null && ` (${signedPercent(rate)})`}
    </span>
  );
}

export interface HoldingDetailsProps {
  details: SecurityDetails;
  line: HoldingSparkline;
  /** Display currency of the position's amounts. */
  currency: string;
  /** Name of the page behind the panel, for the phone's back arrow. */
  pageName?: string;
  onClose: () => void;
  /** Opens the edit form of a holding (to add what was paid). */
  onEdit: (holding: Holding) => void;
}

/**
 * The details of one holding, in the place beside the page that Ask AI uses:
 * docked on a wide screen, over the page on a medium one, the whole screen on
 * a phone. One of the two shows at a time; while Ask AI is open this panel
 * waits under it and the drawer offers the way back.
 *
 * News and technical charts are not rebuilt here: the buttons open the
 * security's public page on whichever sites the server sent links for.
 */
export function HoldingDetails({ details, line, currency, pageName = 'Holdings', onClose, onEdit }: HoldingDetailsProps) {
  const askAi = useAskAi();
  const setSidePanel = askAi?.setSidePanel;
  const covered = askAi?.open ?? false;
  const { hidden } = useAmountsHidden();
  const panelRef = useRef<HTMLElement | null>(null);
  const backLabel = `${details.title} details`;

  // The shell keeps the room free, and Ask AI learns where its back arrow leads.
  useEffect(() => {
    if (!setSidePanel) return undefined;
    setSidePanel({ label: backLabel, dismiss: onClose });
    return () => setSidePanel(null);
  }, [setSidePanel, backLabel, onClose]);

  useEffect(() => {
    if (covered) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [covered, onClose]);

  // A newly opened holding is announced and the keyboard lands in the panel.
  useEffect(() => {
    if (!covered) panelRef.current?.focus({ preventScroll: true });
  }, [covered, details.key]);

  if (covered) return null;

  const [primary, ...otherLinks] = details.links;
  const missing = details.costMissing[0];
  const nativeValue = details.currency !== currency ? wholeMoney(details.value, details.currency) : '';

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-label={`${details.title} details`}
      data-testid="holding-details"
      className="fixed inset-0 z-[60] flex flex-col bg-cp-card outline-none md:inset-y-0 md:left-auto md:right-0 md:top-16 md:z-40 md:w-[420px] md:max-w-full md:border-l md:border-cp-border"
    >
      <div className="flex h-14 shrink-0 items-center gap-1 border-b border-cp-border px-2">
        <button
          type="button"
          onClick={onClose}
          className="flex min-h-10 min-w-0 items-center gap-1.5 rounded-cp border-0 bg-transparent px-2 text-sm font-medium text-cp-accent md:hidden"
        >
          <AppIcon name="arrowLeft" size={18} color="currentColor" />
          <span className="truncate">{pageName}</span>
        </button>
        <h2 className="m-0 hidden min-w-0 flex-1 truncate pl-2 text-[15px] font-medium text-cp-text md:block">Holding details</h2>
        <span className="flex-1 md:hidden" />
        <button type="button" className={`${headerButton} hidden md:flex`} aria-label="Close details" title="Close" onClick={onClose}>
          <AppIcon name="close" size={18} color="currentColor" />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <div className="flex min-w-0 items-center gap-3">
          <Logo src={details.logoUrl} name={details.name} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="break-words text-[17px] font-medium leading-6 text-cp-text">{details.title}</div>
            {(details.subtitle || details.sector) && (
              <div className="line-clamp-2 break-words text-xs text-cp-muted">
                {[details.subtitle, details.sector].filter(Boolean).join(' · ')}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {details.price !== null ? (
            <>
              {/* A public price, not the user's balance: it stays readable while amounts are hidden. */}
              <span className="text-2xl font-medium tabular-nums text-cp-text" data-details-price>
                {formatCurrency(details.price, details.currency, { reveal: true })}
              </span>
              <span className="text-xs text-cp-muted">{details.currency}</span>
            </>
          ) : (
            <span className="text-sm text-cp-muted">Price not known</span>
          )}
          {details.dayPercent !== null && (
            <span className="inline-flex items-center gap-1 text-sm">
              <TodayChange value={details.dayPercent} />
              <span className="text-xs text-cp-muted">today</span>
            </span>
          )}
        </div>

        <PriceChart line={line} details={details} hidden={hidden} />

        <section aria-label="Your position" className="border-t border-cp-border pt-4">
          <h3 className="m-0 mb-3 text-[13px] font-medium text-cp-text">Your position</h3>
          <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3">
            <Fact label="Value">
              <span className="font-medium">{wholeMoney(details.valueBase, currency)}</span>
              {nativeValue && <span className="block text-xs text-cp-muted">{nativeValue}</span>}
            </Fact>
            <Fact label="Share of investments">{percent(details.share)}</Fact>
            <Fact label="Gain" title={details.costKnown ? undefined : COST_UNKNOWN_HINT}>
              <GainValue amount={details.gainBase} rate={details.gainPercent} currency={currency} />
            </Fact>
            <Fact label="Today">
              {details.dayChangeBase === null ? (
                <span className="text-cp-muted">–</span>
              ) : (
                <span className={toneClass(Math.round(details.dayChangeBase))}>{signedMoney(details.dayChangeBase, currency)}</span>
              )}
            </Fact>
            <Fact label="Quantity">{quantityText(details.shares)}</Fact>
            <Fact label="Average cost" title={details.costKnown ? undefined : COST_UNKNOWN_HINT}>
              {details.averageCost !== null ? (
                formatCurrency(details.averageCost, details.currency)
              ) : (
                <span className="text-cp-muted">Not on record</span>
              )}
            </Fact>
          </dl>
          {details.statementDate && (
            <p className="m-0 mt-3 text-xs text-cp-muted" data-testid="statement-note">
              {details.unconfirmed
                ? `Last listed on your statement of ${statementDay(details.statementDate)}. A newer statement leaves it out, and nothing on record shows a sale, so it is still counted.`
                : `Quantity as of your statement of ${statementDay(details.statementDate)}. Later trades show up with the next statement.`}
            </p>
          )}
          {missing && (
            <button
              type="button"
              onClick={() => onEdit(missing.holding)}
              className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-cp border-0 bg-transparent p-0 text-[13px] font-medium text-cp-accent hover:underline md:min-h-8"
            >
              <AppIcon name="edit" size={14} color="currentColor" />
              Add what you paid
            </button>
          )}
        </section>

        {details.accounts.length > 1 && (
          <section aria-label="By account" className="border-t border-cp-border pt-4">
            <h3 className="m-0 mb-2 text-[13px] font-medium text-cp-text">Held in {details.accounts.length} accounts</h3>
            <table className="w-full border-collapse text-[13px] tabular-nums">
              <thead>
                <tr className="text-xs text-cp-muted">
                  <th scope="col" className="py-1.5 pr-2 text-left font-medium">Account</th>
                  <th scope="col" className="px-2 py-1.5 text-right font-medium">Qty</th>
                  <th scope="col" className="px-2 py-1.5 text-right font-medium">Value</th>
                  <th scope="col" className="py-1.5 pl-2 text-right font-medium">Gain</th>
                </tr>
              </thead>
              <tbody>
                {details.accounts.map((account) => (
                  <tr key={account.id} className="border-t border-cp-border">
                    <th scope="row" className="break-words py-2 pr-2 text-left font-normal text-cp-text">{account.label}</th>
                    <td className="whitespace-nowrap px-2 py-2 text-right text-cp-text">{quantityText(account.shares)}</td>
                    <td className="whitespace-nowrap px-2 py-2 text-right text-cp-text">{wholeMoney(account.valueBase, currency)}</td>
                    <td className="whitespace-nowrap py-2 pl-2 text-right">
                      {account.gainPercent === null ? (
                        <span className="text-cp-muted" title={account.gainBase === null ? COST_UNKNOWN_HINT : undefined}>–</span>
                      ) : (
                        <span className={toneClass(account.gainBase)}>{signedPercent(account.gainPercent)}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </div>

      <div className="flex shrink-0 flex-col gap-2 border-t border-cp-border p-4" data-details-actions>
        {primary ? (
          <div className="flex min-w-0 gap-2">
            {[primary, ...otherLinks].map((link, index) => (
              <a
                key={link.id || link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                data-quote-link={link.id}
                className={`${linkButton} ${
                  index === 0
                    ? 'bg-cp-accent text-white hover:opacity-90'
                    : 'border border-cp-border bg-transparent text-cp-text hover:bg-cp-canvas'
                }`}
              >
                <span className="truncate">{link.label}</span>
                <AppIcon name="external" size={14} color="currentColor" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            ))}
          </div>
        ) : (
          <p className="m-0 text-[13px] text-cp-muted" data-no-quote-link>
            No public page to link to for this holding.
          </p>
        )}
        {askAi && (
          <button
            type="button"
            onClick={() => askAi.openDrawer(askAboutQuestion(details))}
            className={`${linkButton} flex-none border border-cp-border bg-transparent text-cp-text hover:bg-cp-canvas`}
          >
            <AppIcon name="spark" size={16} color="var(--cp-accent)" />
            <span className="truncate">Ask AI about {details.title}</span>
          </button>
        )}
      </div>
    </aside>
  );
}
