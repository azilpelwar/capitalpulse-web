import { useCallback, useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { portfolioService } from '@/services/portfolio';
import { usePortfolio } from '@/contexts/usePortfolio';
import { getErrorMessage } from '@/lib/api/errors';
import HoldingForm from '@/features/portfolio/HoldingForm';
import { HoldingsWorkspace } from '@/features/portfolio/HoldingsWorkspace';
import { accountOf } from '@/features/portfolio/holdingsModel';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { PageShell } from '@/design/PageShell';
import { AppIcon } from '@/design/Icons';
import EmptyState from '@/components/ui/EmptyState';
import type { Holding, HoldingInput } from '@/types/portfolio';

const PortfolioPage = () => {
  const { portfolioData, isLoading, error, loadPortfolio, refreshPortfolio } = usePortfolio();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  // `?add=1` (from the Get started panel) opens the add form straight away.
  const [showAddForm, setShowAddForm] = useState(() => searchParams.get('add') === '1');
  const [editingHolding, setEditingHolding] = useState<Holding | null>(null);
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

  const handleDeleteHolding = useCallback(
    async (symbol: string) => {
      if (window.confirm(`Are you sure you want to delete ${symbol}?`)) {
        try {
          await portfolioService.deleteHolding(symbol);
          await refreshPortfolio(); // Reload portfolio data
        } catch (error: unknown) {
          alert('Failed to delete holding: ' + getErrorMessage(error, ''));
        }
      }
    },
    [refreshPortfolio],
  );

  const handleSetSector = useCallback(
    async (symbol: string, sector: string | null) => {
      try {
        await portfolioService.setHoldingSector(symbol, sector);
        await refreshPortfolio();
      } catch (error: unknown) {
        alert('Failed to set the sector: ' + getErrorMessage(error, ''));
      }
    },
    [refreshPortfolio],
  );

  const handleEditHolding = useCallback((holding: Holding) => {
    setEditingHolding(holding);
  }, []);

  const holdingsCount = portfolioData?.holdings?.length ?? 0;
  const accountsCount = new Set((portfolioData?.holdings ?? []).map((h) => accountOf(h).key)).size;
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
        description={
          holdingsCount > 0
            ? `${holdingsCount} holding${holdingsCount === 1 ? '' : 's'} in ${accountsCount} account${accountsCount === 1 ? '' : 's'}. Filter, group and compare them, or add, edit and remove holdings here.`
            : 'Every stock and ETF you own. Add, edit or remove holdings here.'
        }
        actions={
          <>
            {/* LAUNCH-HIDDEN: PortfolioSelector only shows one hardcoded "My Growth Portfolio"; multiple portfolios aren't built. */}
            <Button
              variant="secondary"
              size="sm"
              className="min-h-10 md:min-h-0"
              onClick={refreshPortfolio}
              disabled={isLoading}
              icon={<AppIcon name="sync" size={16} className={isLoading ? 'animate-spin' : ''} />}
            >
              Refresh
            </Button>
            <Button
              size="sm"
              className="min-h-10 md:min-h-0"
              onClick={() => setShowAddForm(true)}
              icon={<AppIcon name="plus" size={16} color="currentColor" />}
            >
              Add Holding
            </Button>
          </>
        }
      >
        {error && (
          <div className="mb-4">
            <Alert variant="error">{error}</Alert>
          </div>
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
              className="min-h-10 md:min-h-0"
                    onClick={() => setShowAddForm(true)}
                    icon={<AppIcon name="plus" size={16} color="currentColor" />}
                  >
                    Add your first holding
                  </Button>
                  <Button size="sm" variant="secondary" className="min-h-10 md:min-h-0" onClick={() => navigate('/connections?add=1')}>
                    Connect an account
                  </Button>
                </div>
              }
            />
          </div>
        ) : (
          <HoldingsWorkspace
            holdings={portfolioData === null ? null : portfolioData.holdings}
            isLoading={isLoading}
            onEdit={handleEditHolding}
            onDelete={handleDeleteHolding}
            onSetSector={handleSetSector}
          />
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
