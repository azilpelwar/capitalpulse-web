import { useMemo } from 'react';
import { useCurrency } from '@/contexts/useCurrency';
import { AppIcon, type AppIconName } from '@/design/Icons';
import { IconWell } from '@/design/IconWell';
import { HideAmountsToggle } from '@/design/HideAmountsToggle';
import { usePalette } from '@/contexts/useTheme';
import { useDisplayCurrency } from '@/hooks/useDisplayCurrency';
import type { Allocation, AnalyticsSummary, Performance } from '@/types/analytics';
import type { CurrencyCode } from '@/types/currency';
import { formatDisplayDate } from '@/utils/date';
import { formatCurrency, formatPercent } from '@/utils/formatters';
import { convertMixedCurrencyTotals } from '@/utils/currencyTotals';

/** Matches `IconWell` tone prop (not exported from design). */
type IconWellTone = 'accent' | 'muted' | 'success';

interface SummaryStatsCardsProps {
  summary?: AnalyticsSummary | null;
  allocation?: Allocation;
  performance?: Performance | null;
  currency?: CurrencyCode;
}

interface StatCardConfig {
  title: string;
  value: string | number;
  change?: number;
  changePercent?: number | null;
  subtitle?: string;
  icon: AppIconName;
  tone: IconWellTone;
  iconColor: string;
  valueClass?: string;
  showCurrency?: boolean;
  /** Eye button beside the value (headline card only). */
  privacyToggle?: boolean;
}

const SummaryStatsCards = ({
  summary,
  allocation,
  performance,
  currency,
}: SummaryStatsCardsProps) => {
  const { ratesAsOf } = useCurrency();
  const { displayCurrency, convertAmount } = useDisplayCurrency(currency);
  const p = usePalette();

  const convertedValues = useMemo(
    () =>
      convertMixedCurrencyTotals({
        summary: summary ?? undefined,
        allocation,
        performance,
        displayCurrency,
        convertAmount,
      }),
    [summary, allocation, performance, displayCurrency, convertAmount]
  );

  const convertedTotalValue = convertedValues.totalValue;
  const convertedTotalPnl = convertedValues.totalPnl;
  const convertedTotalInvested = convertedValues.totalInvested;
  const pnlUp = convertedTotalPnl >= 0;
  const returnUp = convertedValues.returnPercentage >= 0;

  if (!summary) return null;

  const freshness = buildFreshnessLine(summary, ratesAsOf);

  const hasCash = (allocation?.cash?.accounts?.length ?? 0) > 0;
  const netWorth = convertedValues.netWorth;
  // Day change comes from holdings; as a share of net worth once cash is in.
  const netWorthDayPercent = hasCash
    ? netWorth - convertedValues.dayChange !== 0
      ? (convertedValues.dayChange / (netWorth - convertedValues.dayChange)) * 100
      : 0
    : convertedValues.dayChangePercentage;

  const cards: StatCardConfig[] = [
    {
      title: hasCash ? 'Net Worth' : 'Total Value',
      value: formatCurrency(hasCash ? netWorth : convertedTotalValue, displayCurrency),
      change: convertedValues.dayChange,
      changePercent: netWorthDayPercent,
      subtitle: hasCash
        ? `Investments ${formatCurrency(convertedTotalValue, displayCurrency)} · Cash ${formatCurrency(convertedValues.cashValue, displayCurrency)}`
        : undefined,
      icon: 'wallet',
      tone: 'accent',
      iconColor: p.accent,
      showCurrency: true,
      privacyToggle: true,
    },
    {
      title: 'Total P&L',
      value: formatCurrency(convertedTotalPnl, displayCurrency),
      subtitle: `${formatPercent(convertedValues.returnPercentage)} return`,
      icon: 'pulse',
      tone: pnlUp ? 'success' : 'muted',
      iconColor: pnlUp ? p.gain : p.loss,
      valueClass: pnlUp ? 'text-cp-gain' : 'text-cp-loss',
      showCurrency: true,
    },
    {
      title: 'Total Return',
      value: formatPercent(convertedValues.returnPercentage),
      subtitle: `On ${formatCurrency(convertedTotalInvested, displayCurrency)} invested`,
      icon: 'chart',
      tone: returnUp ? 'success' : 'muted',
      iconColor: returnUp ? p.gain : p.loss,
      valueClass: returnUp ? 'text-cp-gain' : 'text-cp-loss',
    },
    {
      title: 'Holdings',
      value: summary.holdingsCount || 0,
      subtitle: `${summary.currenciesCount || 0} ${(summary.currenciesCount || 0) === 1 ? 'currency' : 'currencies'}, ${summary.brokersCount || 0} ${(summary.brokersCount || 0) === 1 ? 'broker' : 'brokers'}`,
      icon: 'briefcase',
      tone: 'muted',
      iconColor: p.textSecondary,
    },
  ];

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      {cards.map((card, index) => (
        <div
          key={index}
          className="bg-cp-card border border-cp-border rounded-cp-md p-6 animate-fade-in"
          style={{ animationDelay: `${index * 100}ms` }}
        >
          <div className="flex items-start gap-4">
            <IconWell palette={p} tone={card.tone} size={36} radius={9}>
              <AppIcon name={card.icon} color={card.iconColor} size={18} />
            </IconWell>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-3 mb-1">
                <h3 className="text-[13px] font-medium text-cp-muted truncate">{card.title}</h3>
                {card.changePercent !== undefined && card.changePercent !== null && (
                  <div
                    className={`flex items-center shrink-0 text-sm font-medium tabular-nums ${
                      card.changePercent >= 0 ? 'text-cp-gain' : 'text-cp-loss'
                    }`}
                  >
                    {card.changePercent >= 0 ? '+' : ''}
                    {formatPercent(card.changePercent)}
                  </div>
                )}
              </div>
              <p
                className={`text-2xl font-medium tracking-tight tabular-nums ${
                  card.valueClass || 'text-cp-text'
                }`}
              >
                {card.value}
                {card.showCurrency && (
                  <span className="ml-1.5 text-xs font-medium text-cp-muted align-middle">
                    {displayCurrency}
                  </span>
                )}
                {card.privacyToggle && (
                  <HideAmountsToggle variant="inline" size={16} className="ml-1 align-middle" />
                )}
              </p>
              {card.subtitle && (
                <p className="text-sm text-cp-muted mt-1">{card.subtitle}</p>
              )}
            </div>
          </div>
        </div>
      ))}
      </div>
      {freshness && <p className="mt-4 text-sm text-cp-muted">{freshness}</p>}
    </>
  );
};

function buildFreshnessLine(summary: AnalyticsSummary, ratesAsOf: string | null): string | null {
  if (summary.pricesAsOf == null) return null;

  const fxDate = ratesAsOf ?? summary.fxAsOf ?? null;
  const parts = [
    `Prices as of ${formatDisplayDate(summary.pricesAsOf)}`,
    `FX as of ${fxDate ? formatDisplayDate(fxDate) : '—'}`,
  ];

  const stale = summary.stalePriceCount ?? 0;
  if (stale > 0) {
    parts.push(
      stale === 1 ? '1 holding has outdated prices' : `${stale} holdings have outdated prices`,
    );
  }
  if (summary.lastSync?.status === 'failed') {
    parts.push('last price update failed');
  }

  return parts.join(' · ');
}

export default SummaryStatsCards;
