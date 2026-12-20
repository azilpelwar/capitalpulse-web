import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { portfolioService } from '@/services/portfolio';
import { usePortfolio } from '@/contexts/usePortfolio';
import { getErrorMessage } from '@/lib/api/errors';
import HoldingsTable from '@/features/portfolio/HoldingsTable';
import HoldingForm from '@/features/portfolio/HoldingForm';
import HoldingsFilters from '@/features/portfolio/HoldingsFilters';
import CurrencySwitch from '@/components/ui/CurrencySwitch';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { PageShell } from '@/design/PageShell';
import { AppIcon } from '@/design/Icons';
import EmptyState from '@/components/ui/EmptyState';
import type { Holding, HoldingInput, HoldingsFilterState } from '@/types/portfolio';
import { filterAndSortHoldings } from '@/features/portfolio/holdingsSelectors';

const PortfolioPage = () => {
  const { portfolioData, isLoading, error, loadPortfolio, refreshPortfolio } = usePortfolio();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  // `?add=1` (from the Get started panel) opens the add form straight away.
  const [showAddForm, setShowAddForm] = useState(() => searchParams.get('add') === '1');
  const [editingHolding, setEditingHolding] = useState<Holding | null>(null);
  const [filters, setFilters] = useState<HoldingsFilterState>({
    search: '',
    assetType: 'All',
    currency: 'All',
    sortBy: 'value-desc'
  });
  
  const hasLoadedPortfolio = useRef(false);

  useEffect(() => {
    if (!hasLoadedPortfolio.current) {
      hasLoadedPortfolio.current = true;
      loadPortfolio();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddHolding = async (holdingData: HoldingInput) => {
    try {
      await portfolioService.addHolding(holdingData);
      await refreshPortfolio(); // Reload portfolio data
      closeForm();
    } catch (error: unknown) {
      alert('Failed to add holding: ' + getErrorMessage(error, ''));
    }
  };

  const handleUpdateHolding = async (holdingData: HoldingInput) => {
    try {
      if (!editingHolding) return;
      await portfolioService.updateHolding(editingHolding.symbol, holdingData);
      await refreshPortfolio(); // Reload portfolio data
      setEditingHolding(null);
    } catch (error: unknown) {
      alert('Failed to update holding: ' + getErrorMessage(error, ''));
    }
  };

  const handleDeleteHolding = async (symbol: string) => {
    if (window.confirm(`Are you sure you want to delete ${symbol}?`)) {
      try {
        await portfolioService.deleteHolding(symbol);
        await refreshPortfolio(); // Reload portfolio data
      } catch (error: unknown) {
        alert('Failed to delete holding: ' + getErrorMessage(error, ''));
      }
    }
  };

  const handleEditHolding = (holding: Holding) => {
    setEditingHolding(holding);
  };

  const filteredHoldings = filterAndSortHoldings(portfolioData?.holdings, filters);
  const hasNoHoldings =
    !isLoading && portfolioData !== null && (portfolioData.holdings?.length ?? 0) === 0;

  const closeForm = () => {
    setShowAddForm(false);
    setEditingHolding(null);
    if (searchParams.has('add')) {
      searchParams.delete('add');
      setSearchParams(searchParams, { replace: true });
    }
  };

  return (
    <>
      <PageShell
        title="Holdings"
        description="Every stock and ETF you own, in its own currency. Add, edit or remove holdings here."
        actions={
          <>
            <CurrencySwitch />
            {/* LAUNCH-HIDDEN: PortfolioSelector only shows one hardcoded "My Growth Portfolio"; multiple portfolios aren't built. */}
            <Button
              variant="secondary"
              size="sm"
              onClick={refreshPortfolio}
              disabled={isLoading}
              icon={<AppIcon name="sync" size={16} className={isLoading ? 'animate-spin' : ''} />}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => setShowAddForm(true)}
              icon={<AppIcon name="plus" size={16} color="currentColor" />}
            >
              Add Holding
            </Button>
          </>
        }
      >
        {error && (
          <Alert variant="error">{error}</Alert>
        )}

        {hasNoHoldings ? (
          <div className="rounded-cp-md border border-cp-border bg-cp-card" data-testid="holdings-empty">
            <EmptyState
              iconName="holdings"
              title="No holdings yet"
              description="Holdings are the stocks and ETFs you own. Add them here by symbol, quantity and buy price, or connect an investment account to import them automatically. Prices update every weekday evening."
              action={
                <div className="flex flex-wrap justify-center gap-3">
                  <Button
                    size="sm"
                    onClick={() => setShowAddForm(true)}
                    icon={<AppIcon name="plus" size={16} color="currentColor" />}
                  >
                    Add your first holding
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => navigate('/connections?add=1')}>
                    Connect an account
                  </Button>
                </div>
              }
            />
          </div>
        ) : (
        <>
        <div className="mb-6">
          <HoldingsFilters
            filters={filters}
            onFilterChange={setFilters}
            totalHoldings={filteredHoldings.length}
            isLoading={isLoading || portfolioData === null}
          />
        </div>

        <div>
          <HoldingsTable
            holdings={filteredHoldings}
            onEdit={handleEditHolding}
            onDelete={handleDeleteHolding}
            isLoading={isLoading || portfolioData === null}
            sortBy={filters.sortBy}
            onSortChange={(sortBy) => setFilters((prev) => ({ ...prev, sortBy }))}
          />
        </div>
        </>
        )}
      </PageShell>

      {(showAddForm || editingHolding) && (
        <HoldingForm
          isOpen={showAddForm || !!editingHolding}
          mode={editingHolding ? 'edit' : 'add'}
          initialValues={editingHolding}
          onClose={closeForm}
          onSubmit={editingHolding ? handleUpdateHolding : handleAddHolding}
          isLoading={isLoading}
        />
      )}
    </>
  );
};

export default PortfolioPage;
