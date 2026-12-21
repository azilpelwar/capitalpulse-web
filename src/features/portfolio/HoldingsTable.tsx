import type { ReactNode } from 'react';
import { maskAmount } from '@/design/amountVisibility';
import { formatCurrency as formatCurrencyUtil } from '@/utils/formatters';
import { AppIcon } from '@/design/Icons';
import SecurityAvatar from '@/components/ui/SecurityAvatar';
import { lightPalette } from '@/design/tokens';
import type { Holding, HoldingsSortKey } from '@/types/portfolio';
import { holdingMetrics } from '@/features/portfolio/holdingMetrics';
import {
  nextSortBy,
  sortColumnFromKey,
  sortDirectionFromKey,
  type HoldingsSortColumn,
} from '@/features/portfolio/holdingsSelectors';
import { formatBrokerLabel, formatCurrencyCode } from '@/utils/labels';

interface HoldingsTableProps {
  holdings: Holding[] | null | undefined;
  onEdit: (holding: Holding) => void;
  onDelete: (symbol: string) => void;
  isLoading?: boolean;
  /** Controlled sort from PortfolioPage filters (BUG-01). */
  sortBy: HoldingsSortKey;
  onSortChange: (sortBy: HoldingsSortKey) => void;
}

const HoldingsTable = ({
  holdings,
  onEdit,
  onDelete,
  isLoading,
  sortBy,
  onSortChange,
}: HoldingsTableProps) => {
  const p = lightPalette;
  const activeColumn = sortColumnFromKey(sortBy);
  const activeDirection = sortDirectionFromKey(sortBy);

  const formatCurrency = (
    amount: number | null | undefined,
    currency: string,
    options: { showCode?: boolean } = {},
  ) => {
    return formatCurrencyUtil(amount, currency, options);
  };

  const formatPercentage = (value: number | null | undefined): ReactNode => {
    if (value === null || value === undefined) return 'N/A';
    const num = parseFloat(String(value));
    if (isNaN(num)) return 'N/A';

    const color = num >= 0 ? 'text-cp-gain' : 'text-cp-loss';
    const iconName = num >= 0 ? 'arrowUp' : 'arrowDown';

    return (
      <span className={`flex items-center gap-1 tabular-nums ${color}`}>
        <AppIcon name={iconName} size={14} color={num >= 0 ? p.gain : p.loss} />
        {Math.abs(num).toFixed(2)}%
      </span>
    );
  };

  const handleSort = (column: HoldingsSortColumn) => {
    onSortChange(nextSortBy(sortBy, column));
  };

  const getSortIcon = (column: HoldingsSortColumn) => {
    if (activeColumn !== column) {
      return <AppIcon name="sort" size={16} color={p.textSecondary} />;
    }
    return activeDirection === 'asc' ? (
      <AppIcon name="arrowUp" size={16} color={p.accent} />
    ) : (
      <AppIcon name="arrowDown" size={16} color={p.accent} />
    );
  };

  if (isLoading) {
    return (
      <div className="bg-cp-card rounded-cp-md border border-cp-border overflow-hidden">
        <div className="px-6 py-4 border-b border-cp-border">
          <h3 className="text-lg font-medium text-cp-text tracking-tight">Portfolio Holdings</h3>
        </div>
        <div className="flex items-center justify-center py-12">
          <AppIcon name="spinner" size={24} color={p.accent} className="animate-spin" />
          <span className="ml-2 text-cp-muted">Loading holdings...</span>
        </div>
      </div>
    );
  }

  if (!holdings || holdings.length === 0) {
    return (
      <div className="bg-cp-card rounded-cp-md border border-cp-border overflow-hidden">
        <div className="px-6 py-4 border-b border-cp-border">
          <h3 className="text-lg font-medium text-cp-text tracking-tight">Portfolio Holdings</h3>
        </div>
        <div className="text-center py-12">
          <div className="text-cp-muted mb-2">No holdings match these filters</div>
          <div className="text-sm text-cp-muted">Clear the search or pick a different asset type or currency.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-cp-md border border-cp-border bg-cp-card animate-fade-in">
      <div className="px-6 py-4 border-b border-cp-border">
        <h3 className="text-lg font-medium text-cp-text tracking-tight">Portfolio Holdings</h3>
        <p className="text-sm text-cp-muted mt-1">
          {holdings.length} holding{holdings.length !== 1 ? 's' : ''} · Click column headers to sort
        </p>
        <p className="text-sm text-cp-muted mt-1">Values shown in each holding's own currency</p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-max divide-y divide-cp-border xl:min-w-0">
          <thead className="bg-cp-canvas">
            <tr>
              <th
                className="sticky left-0 z-20 min-w-[7.5rem] bg-cp-canvas px-3 py-3 text-left text-xs font-medium text-cp-muted uppercase tracking-wider cursor-pointer hover:bg-cp-card transition-colors md:static xl:px-4"
                onClick={() => handleSort('symbol')}
              >
                <div className="flex items-center gap-2">
                  Symbol
                  {getSortIcon('symbol')}
                </div>
              </th>
              <th className="hidden px-3 py-3 text-left text-xs font-medium text-cp-muted uppercase tracking-wider xl:table-cell xl:px-4">
                Company
              </th>
              <th
                className="px-3 py-3 xl:px-4 text-left text-xs font-medium text-cp-muted cursor-pointer hover:bg-cp-card uppercase tracking-wider transition-colors"
                onClick={() => handleSort('shares')}
              >
                <div className="flex items-center gap-2">
                  Shares
                  {getSortIcon('shares')}
                </div>
              </th>
              <th
                className="px-3 py-3 xl:px-4 text-left text-xs font-medium text-cp-muted cursor-pointer hover:bg-cp-card uppercase tracking-wider transition-colors"
                onClick={() => handleSort('avg-price')}
              >
                <div className="flex items-center gap-2">
                  Avg Price
                  {getSortIcon('avg-price')}
                </div>
              </th>
              <th
                className="px-3 py-3 xl:px-4 text-left text-xs font-medium text-cp-muted cursor-pointer hover:bg-cp-card uppercase tracking-wider transition-colors"
                onClick={() => handleSort('value')}
              >
                <div className="flex items-center gap-2">
                  Current Value
                  {getSortIcon('value')}
                </div>
              </th>
              <th
                className="px-3 py-3 xl:px-4 text-left text-xs font-medium text-cp-muted cursor-pointer hover:bg-cp-card uppercase tracking-wider transition-colors"
                onClick={() => handleSort('gain')}
              >
                <div className="flex items-center gap-2">
                  Gain/Loss
                  {getSortIcon('gain')}
                </div>
              </th>
              <th className="hidden px-3 py-3 text-left text-xs font-medium text-cp-muted uppercase tracking-wider lg:table-cell xl:px-4">
                Currency
              </th>
              <th className="hidden px-3 py-3 text-left text-xs font-medium text-cp-muted uppercase tracking-wider lg:table-cell xl:px-4">
                Broker
              </th>
              <th className="sticky right-0 z-10 bg-cp-canvas px-3 py-3 text-left text-xs font-medium text-cp-muted uppercase tracking-wider xl:px-4">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="bg-cp-card divide-y divide-cp-border">
            {holdings.map((holding, index) => {
              const { currentValue, gainLoss, gainLossPercent } = holdingMetrics(holding);

              return (
                <tr
                  key={index}
                  className="group hover:bg-cp-canvas transition-colors duration-200"
                >
                  <td className="sticky left-0 z-20 min-w-[7.5rem] whitespace-nowrap bg-cp-card px-3 py-4 group-hover:bg-cp-canvas md:static xl:px-4">
                    <div className="flex items-center gap-3">
                      <SecurityAvatar symbol={holding.symbol} logoUrl={holding.logoUrl} />
                      <div>
                        <span className="block whitespace-nowrap text-sm font-medium text-cp-text">
                          {holding.symbol}
                        </span>
                        <span className="block max-w-[10rem] truncate text-xs text-cp-muted xl:hidden">
                          {holding.companyName || holding.symbol}
                        </span>
                        <span className="block text-xs text-cp-muted lg:hidden">
                          {formatCurrencyCode(holding.currency)}
                          {' · '}
                          {holding.broker ? formatBrokerLabel(holding.broker) : 'Manual'}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="hidden px-3 py-4 whitespace-nowrap xl:table-cell xl:px-4">
                    <div className="text-sm text-cp-text max-w-32 truncate" title={holding.companyName || holding.symbol}>
                      {holding.companyName || holding.symbol}
                    </div>
                  </td>
                  <td className="px-3 py-4 xl:px-4 whitespace-nowrap">
                    <div className="text-sm text-cp-text font-medium tabular-nums">{maskAmount(holding.shares.toLocaleString())}</div>
                  </td>
                  <td className="px-3 py-4 xl:px-4 whitespace-nowrap">
                    <div className="text-sm text-cp-text font-medium tabular-nums">
                      {formatCurrency(holding.averagePurchasePrice, holding.currency)}
                    </div>
                  </td>
                  <td className="px-3 py-4 xl:px-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-cp-text tabular-nums">
                      {formatCurrency(currentValue, holding.currency)}
                    </div>
                  </td>
                  <td className="px-3 py-4 xl:px-4 whitespace-nowrap">
                    <div className="text-sm">
                      <div
                        className={`font-medium tabular-nums ${
                          gainLoss >= 0 ? 'text-cp-gain' : 'text-cp-loss'
                        }`}
                      >
                        {formatCurrency(gainLoss, holding.currency)}
                      </div>
                      <div className="text-xs">
                        {formatPercentage(gainLossPercent)}
                      </div>
                    </div>
                  </td>
                  <td className="hidden whitespace-nowrap px-3 py-4 lg:table-cell xl:px-4">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-cp-canvas text-cp-muted border border-cp-border">
                      {formatCurrencyCode(holding.currency)}
                    </span>
                  </td>
                  <td className="hidden whitespace-nowrap px-3 py-4 lg:table-cell xl:px-4">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-cp-canvas text-cp-muted border border-cp-border">
                      {holding.broker ? formatBrokerLabel(holding.broker) : 'Manual'}
                    </span>
                  </td>
                  <td className="sticky right-0 z-10 whitespace-nowrap bg-cp-card px-3 py-4 text-sm font-medium group-hover:bg-cp-canvas xl:px-4">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => onEdit(holding)}
                        className="text-cp-muted hover:text-cp-accent p-2 rounded-cp transition-colors"
                        title="Edit holding"
                      >
                        <AppIcon name="edit" size={16} />
                      </button>
                      <button
                        onClick={() => onDelete(holding.symbol)}
                        className="text-cp-muted hover:text-cp-loss p-2 rounded-cp transition-colors"
                        title="Delete holding"
                      >
                        <AppIcon name="trash" size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {holdings.some((h) => h.logoUrl) && (
        <p className="border-t border-cp-border px-6 py-2 text-right text-xs text-cp-muted">
          <a href="https://logo.dev" target="_blank" rel="noopener noreferrer" className="hover:text-cp-text">
            Logos provided by Logo.dev
          </a>
        </p>
      )}
    </div>
  );
};

export default HoldingsTable;
