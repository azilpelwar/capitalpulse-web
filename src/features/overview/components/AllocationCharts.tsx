import { useMemo } from 'react';
import {
  AllocationLegend,
  ALLOCATION_COLORS,
  DonutChart,
  formatChartMoney,
} from '@/design/charts';
import { useDisplayCurrency } from '@/hooks/useDisplayCurrency';
import type {
  AccountTypeSlice,
  Allocation,
  BrokerSlice,
  CurrencySlice,
} from '@/types/analytics';
import type { CurrencyCode } from '@/types/currency';
import { convertAllocationForDisplay } from '@/utils/currencyTotals';
import { formatAllocationLabel, type AllocationLabelKind } from './allocationLabel';

interface AllocationChartsProps {
  allocation?: Allocation | null;
  currency?: CurrencyCode;
}

type AllocationPanelItem =
  | { title: string; data: CurrencySlice[]; nameKey: 'currency' }
  | { title: string; data: BrokerSlice[]; nameKey: 'broker' }
  | { title: string; data: AccountTypeSlice[]; nameKey: 'type' };

const AllocationCharts = ({ allocation, currency }: AllocationChartsProps) => {
  const { displayCurrency, convertAmount } = useDisplayCurrency(currency);

  const converted = useMemo(
    () => convertAllocationForDisplay(allocation, displayCurrency, convertAmount),
    [allocation, displayCurrency, convertAmount]
  );

  if (!converted) return null;

  const { byCurrency, byBroker, byAccountType } = converted;

  const panels: AllocationPanelItem[] = [];
  if (byCurrency && byCurrency.length > 0) {
    panels.push({ title: 'By Currency', data: byCurrency, nameKey: 'currency' });
  }
  if (byBroker && byBroker.length > 0) {
    panels.push({ title: 'By Broker', data: byBroker, nameKey: 'broker' });
  }
  if (byAccountType && byAccountType.length > 0) {
    panels.push({ title: 'By Account Type', data: byAccountType, nameKey: 'type' });
  }

  if (!panels.length) return null;

  return (
    <div className="bg-cp-card rounded-cp-md border border-cp-border p-6">
      <div className="mb-6">
        <h2 className="text-xl font-medium text-cp-text tracking-tight">Allocation Breakdown</h2>
        <p className="text-[14px] text-cp-muted mt-1">
          Where your capital sits — hover a slice for detail
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {panels.map((panel) => {
          switch (panel.nameKey) {
            case 'currency':
              return (
                <AllocationPanel
                  key={panel.title}
                  title={panel.title}
                  data={panel.data}
                  nameKey="currency"
                  displayCurrency={displayCurrency}
                />
              );
            case 'broker':
              return (
                <AllocationPanel
                  key={panel.title}
                  title={panel.title}
                  data={panel.data}
                  nameKey="broker"
                  displayCurrency={displayCurrency}
                />
              );
            case 'type':
              return (
                <AllocationPanel
                  key={panel.title}
                  title={panel.title}
                  data={panel.data}
                  nameKey="type"
                  displayCurrency={displayCurrency}
                />
              );
            default: {
              const _exhaustive: never = panel;
              return _exhaustive;
            }
          }
        })}
      </div>
    </div>
  );
};

interface AllocationPanelProps<T extends object> {
  title: string;
  data: T[];
  nameKey: keyof T;
  displayCurrency: string;
}

function AllocationPanel<T extends object>({
  title,
  data,
  nameKey,
  displayCurrency,
}: AllocationPanelProps<T>) {
  const displayData = data.map(
    (row) =>
      ({
        ...row,
        [nameKey]: formatAllocationLabel(row[nameKey], nameKey as AllocationLabelKind),
      }) as T,
  );

  return (
    <div>
      <h3 className="text-[13px] font-medium text-cp-muted uppercase tracking-[0.06em] mb-4">
        {title}
      </h3>
      <div className="flex flex-col items-center gap-5">
        <DonutChart
          data={displayData}
          nameKey={nameKey}
          valueKey={'value' as keyof T}
          colors={ALLOCATION_COLORS}
          formatValue={(value) => formatChartMoney(value, displayCurrency)}
        />
        <AllocationLegend
          data={displayData}
          nameKey={nameKey}
          valueKey={'value' as keyof T}
          colors={ALLOCATION_COLORS}
          formatValue={(value) => formatChartMoney(value, displayCurrency)}
        />
      </div>
    </div>
  );
}

export default AllocationCharts;
