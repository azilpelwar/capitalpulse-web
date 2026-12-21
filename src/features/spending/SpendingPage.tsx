import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PageShell } from '@/design/PageShell';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { AppIcon } from '@/design/Icons';
import type { SpendingCategory, SpendingMoneyIn, SpendingSource, SpendingSummary } from '@/features/spending/contract';
import { CardBreakdown, CategoryBars, DailyBarChart } from '@/features/spending/SpendingCharts';
import { RecentTransactions } from '@/features/spending/RecentTransactions';
import { formatAgo, formatMonthDelta, formatMoney, formatShortDate } from '@/features/spending/format';
import { hasSpendingData } from '@/features/spending/freshness';
import { useSpendingSummary } from '@/features/spending/useSpendingSummary';
import { spendingService } from '@/services/spending';
import { HideAmountsToggle } from '@/design/HideAmountsToggle';
import { formatCurrencyCode } from '@/utils/labels';

function sourceLine(source: SpendingSource, now: number): string {
  if (source.status === 'login_required') return `${source.institution} (Plaid): reconnect needed`;
  if (source.status === 'error') return `${source.institution} (Plaid): last sync failed`;
  return `${source.institution} (Plaid): synced ${formatAgo(source.lastSyncAt, now)}`;
}

function Panel({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 bg-cp-card border border-cp-border rounded-cp-md p-5 md:p-6 ${className}`}>
      <h2 className="text-base font-medium text-cp-text tracking-tight mb-4">{title}</h2>
      {children}
    </section>
  );
}

/** Deposits and other money in. Shown apart from spend; never subtracted from it. */
function MoneyIn({ moneyIn, currency }: { moneyIn: SpendingMoneyIn; currency: string }) {
  return (
    <div data-testid="money-in">
      <p className="text-2xl font-medium text-cp-text tabular-nums">{formatMoney(moneyIn.month.total, currency)}</p>
      <p className="mb-3 text-xs text-cp-muted">
        {moneyIn.month.count} deposit(s) this month. Transfers between your own accounts and card payments are left
        out, and none of this is subtracted from spending.
        {moneyIn.otherCurrencies.length > 0
          ? ` Also: ${moneyIn.otherCurrencies
              .map((o) => `${formatMoney(o.monthTotal, o.currency)} ${formatCurrencyCode(o.currency)}`)
              .join(', ')}.`
          : ''}
      </p>
      {moneyIn.recent.length > 0 ? (
        <ul className="divide-y divide-cp-border" aria-label="Money in">
          {moneyIn.recent.map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="w-16 shrink-0 text-xs text-cp-muted">{formatShortDate(r.date)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-cp-text">{r.description || 'Deposit'}</span>
                <span className="block truncate text-xs text-cp-muted">{r.accountLabel}</span>
              </span>
              <span className="tabular-nums text-cp-gain">{formatMoney(r.amount, r.currency)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Totals({ summary }: { summary: SpendingSummary }) {
  const { currency } = summary;
  const delta = formatMonthDelta(summary.month.total, summary.month.previousMonthToDateTotal, currency);
  return (
    <section
      className="bg-cp-card border border-cp-border rounded-cp-md p-5 md:p-6 grid gap-6 md:grid-cols-[2fr_1fr_1fr]"
      aria-label="Spending totals"
    >
      <div>
        <div className="text-[13px] font-medium text-cp-muted">{summary.month.label} so far</div>
        <div className="mt-1 flex items-center gap-2">
          <div className="text-[40px] md:text-[48px] font-medium text-cp-text tracking-tight tabular-nums" data-testid="month-total">
            {formatMoney(summary.month.total, currency)}
          </div>
          <HideAmountsToggle variant="inline" size={20} />
        </div>
        {delta ? (
          <div
            className={`text-sm tabular-nums ${delta.direction === 'more' ? 'text-cp-loss' : 'text-cp-muted'}`}
            data-testid="month-delta"
          >
            {delta.text}
          </div>
        ) : null}
      </div>
      <div>
        <div className="text-[13px] font-medium text-cp-muted">Today</div>
        <div className="mt-1 text-2xl font-medium text-cp-text tabular-nums" data-testid="today-total">
          {formatMoney(summary.today.total, currency)}
        </div>
        <div className="text-xs text-cp-muted">
          {summary.today.count} {summary.today.count === 1 ? 'purchase' : 'purchases'}
        </div>
      </div>
      <div>
        <div className="text-[13px] font-medium text-cp-muted">Last 7 days</div>
        <div className="mt-1 text-2xl font-medium text-cp-text tabular-nums" data-testid="week-total">
          {formatMoney(summary.week.total, currency)}
        </div>
        <div className="text-xs text-cp-muted">
          {summary.week.count} {summary.week.count === 1 ? 'purchase' : 'purchases'}
        </div>
      </div>
    </section>
  );
}

/**
 * Spending dashboard: where the money is going this month, by category and account.
 * Data comes from Plaid transactions on cards and chequing/savings accounts, refreshed a few times a day.
 */
export default function SpendingPage() {
  const { summary, loading, error, refetch } = useSpendingSummary();
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  const handleSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await spendingService.syncSpendingTransactions();
      setSyncMessage(`Synced: ${res.added} new, ${res.modified} updated, ${res.removed} removed.`);
      await refetch();
    } catch {
      setSyncMessage("Sync didn't finish. Your bank may be slow; try again later.");
    } finally {
      setSyncing(false);
    }
  };

  const handleCategoryChange = async (merchant: string, category: SpendingCategory) => {
    await spendingService.setMerchantCategory(merchant, category);
    await refetch();
  };

  const actions = (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        loading={syncing}
        icon={<AppIcon name="sync" size={16} />}
        onClick={() => void handleSync()}
      >
        Sync now
      </Button>
      <Link
        to="/connections"
        className="inline-flex items-center gap-2 rounded-cp border border-cp-border px-3 py-1.5 text-sm font-medium text-cp-text transition-colors hover:bg-cp-canvas"
      >
        <AppIcon name="brokers" size={16} />
        Manage accounts
      </Link>
    </>
  );

  return (
    <PageShell
      title="Spending"
      description="Where your money is going this month, across your cards and bank accounts. Transfers and card payments aren't counted. Data can be a few hours behind your bank."
      actions={actions}
    >
      <div className="space-y-6">
        {syncMessage ? (
          <p className="text-sm text-cp-muted" role="status">
            {syncMessage}
          </p>
        ) : null}

        {error ? (
          <Alert
            muted
            withIcon
            action={
              <button
                type="button"
                onClick={() => void refetch()}
                className="text-sm text-cp-accent hover:opacity-80 font-medium mt-1"
              >
                Try again
              </button>
            }
          >
            {error}
          </Alert>
        ) : null}

        {loading && !summary ? (
          <div className="flex justify-center py-16">
            <LoadingSpinner />
          </div>
        ) : null}

        {summary && !hasSpendingData(summary) ? (
          <div className="bg-cp-card border border-cp-border rounded-cp-md" data-testid="spending-empty">
            <EmptyState
              iconName="receipt"
              title="No spending yet"
              description="Link a bank account or credit card on Connections to see today's, this week's and this month's spending by category."
            />
            <div className="pb-8 text-center">
              <Link to="/connections?add=1" className="text-sm font-medium text-cp-accent hover:opacity-80">
                Add an account
              </Link>
            </div>
          </div>
        ) : null}

        {summary && hasSpendingData(summary) ? (
          <>
            {summary.sources.length > 0 ? (
              <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-cp-muted" aria-label="Data sources">
                {summary.sources.map((s) => (
                  <li key={`${s.source}-${s.institution}`} className="flex items-center gap-1.5">
                    <span
                      aria-hidden
                      className={`inline-block w-1.5 h-1.5 rounded-full ${
                        s.status === 'ok' ? 'bg-cp-gain' : 'bg-cp-loss'
                      }`}
                    />
                    {sourceLine(s, now)}
                  </li>
                ))}
              </ul>
            ) : null}

            <Totals summary={summary} />

            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="By category">
                <CategoryBars items={summary.byCategory} currency={summary.currency} />
              </Panel>
              <Panel title="By account">
                <CardBreakdown cards={summary.byCard} currency={summary.currency} />
              </Panel>
            </div>

            <Panel title="Last 30 days">
              <DailyBarChart days={summary.daily} currency={summary.currency} />
            </Panel>

            <Panel title="Recent purchases">
              <p className="-mt-2 mb-3 text-xs text-cp-muted">
                Changing a category applies to every purchase from that merchant.
              </p>
              <RecentTransactions
                transactions={summary.recent}
                currency={summary.currency}
                onCategoryChange={handleCategoryChange}
              />
            </Panel>

            {summary.moneyIn && (summary.moneyIn.month.count > 0 || summary.moneyIn.recent.length > 0) ? (
              <Panel title="Money in this month">
                <MoneyIn moneyIn={summary.moneyIn} currency={summary.currency} />
              </Panel>
            ) : null}

            {summary.otherCurrencies.length > 0 ? (
              <p className="text-xs text-cp-muted" data-testid="other-currencies">
                Not included above:{' '}
                {summary.otherCurrencies
                  .map((o) => `${formatMoney(o.monthTotal, o.currency)} ${formatCurrencyCode(o.currency)}`)
                  .join(', ')}{' '}
                this month in other currencies.
              </p>
            ) : null}
          </>
        ) : null}
      </div>
    </PageShell>
  );
}
