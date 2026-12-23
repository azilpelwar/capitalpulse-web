import { round2 } from '@/utils/number';
import { useState } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import Papa from 'papaparse';
import { ActionMenu, type ActionMenuItem } from '@/design/ActionMenu';
import { AppIcon } from '@/design/Icons';
import { useDisplayCurrency } from '@/hooks/useDisplayCurrency';
import { getErrorMessage } from '@/lib/api/errors';
import { portfolioService } from '@/services/portfolio';
import type { AnalyticsBundle } from '@/types/analytics';
import type { CurrencyCode } from '@/types/currency';
import type { Holding } from '@/types/portfolio';
import { convertMixedCurrencyTotals } from '@/utils/currencyTotals';
import { formatBrokerLabel, formatCurrencyCode } from '@/utils/labels';

interface ExportButtonsProps {
  analyticsData: AnalyticsBundle | null;
  currency?: CurrencyCode;
  /**
   * More actions for the same menu, listed after the exports. With these the
   * button becomes a "More actions" overflow (the phone header); without, it
   * is the "Export" menu.
   */
  extraItems?: readonly ActionMenuItem[];
}

interface ExportRow {
  symbol: string;
  company: string;
  shares: number;
  avgPrice: number;
  currentPrice: number;
  nativeCurrency: string;
  nativeValue: number;
  value: number;
  invested: number;
  pnl: number;
  pnlPct: number;
  broker: string;
}

/**
 * Export the holdings as CSV or PDF: one icon button with a menu, so the page
 * header stays one tidy row.
 */
const ExportButtons = ({ analyticsData, currency, extraItems }: ExportButtonsProps) => {
  const { displayCurrency, convertAmount, canConvert } = useDisplayCurrency(currency);
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  if (!analyticsData) return null;

  const loadHoldings = async (): Promise<Holding[]> => {
    const response = await portfolioService.getPortfolio();
    const holdings = Array.isArray(response?.data) ? response.data : [];
    if (holdings.length === 0) {
      throw new Error('No holdings to export');
    }
    return holdings;
  };

  const rowsForExport = (holdings: Holding[]) => {
    const totals = convertMixedCurrencyTotals({
      summary: analyticsData.summary,
      allocation: analyticsData.allocation,
      performance: analyticsData.performance,
      displayCurrency,
      convertAmount,
      canConvert,
    });

    const mapped: ExportRow[] = holdings.map((holding) => {
      const nativeCurrency = formatCurrencyCode(holding.currency) || 'USD';
      const nativeValue = Number(holding.currentValue ?? holding.totalInvested) || 0;
      const invested =
        Number(holding.totalInvested) ||
        Number(holding.shares || 0) * Number(holding.averagePurchasePrice || 0);
      const pnl = holding.pnl != null ? Number(holding.pnl) : nativeValue - invested;
      const pnlPct = invested > 0 ? (pnl / invested) * 100 : 0;

      return {
        symbol: holding.symbol || '',
        company: holding.companyName || '',
        shares: Number(holding.shares) || 0,
        avgPrice: Number(holding.averagePurchasePrice) || 0,
        currentPrice: Number(holding.currentPrice) || 0,
        nativeCurrency,
        nativeValue,
        value: convertAmount(nativeValue, nativeCurrency, displayCurrency),
        invested: convertAmount(invested, nativeCurrency, displayCurrency),
        pnl: convertAmount(pnl, nativeCurrency, displayCurrency),
        pnlPct,
        broker: holding.institutionName || (holding.broker ? formatBrokerLabel(holding.broker) : ''),
      };
    });

    mapped.sort((a, b) => b.value - a.value);
    return { rows: mapped, totals };
  };

  const exportToCSV = async () => {
    setExportError(null);
    setExporting('csv');
    try {
      const holdings = await loadHoldings();
      const { rows } = rowsForExport(holdings);
      const csvRows: Record<string, string | number>[] = rows.map((row) => ({
        Symbol: row.symbol,
        Company: row.company,
        Shares: row.shares,
        'Avg Price': round2(row.avgPrice),
        'Current Price': round2(row.currentPrice),
        'Native Currency': row.nativeCurrency,
        'Native Value': round2(row.nativeValue),
        [`Value (${displayCurrency})`]: round2(row.value),
        [`Invested (${displayCurrency})`]: round2(row.invested),
        [`P&L (${displayCurrency})`]: round2(row.pnl),
        'P&L %': round2(row.pnlPct),
        Broker: row.broker,
      }));
      const csv = Papa.unparse(csvRows);
      downloadBlob(csv, `portfolio-holdings-${today()}.csv`, 'text/csv');
    } catch (error: unknown) {
      console.error('CSV export failed:', error);
      setExportError(getErrorMessage(error, 'CSV export failed'));
    } finally {
      setExporting(null);
    }
  };

  const exportToPDF = async () => {
    setExportError(null);
    setExporting('pdf');
    try {
      const holdings = await loadHoldings();
      const { rows, totals } = rowsForExport(holdings);
      const summary = analyticsData.summary || {};
      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      const date = new Date().toLocaleDateString();

      doc.setFontSize(16);
      doc.setTextColor(20, 22, 26);
      doc.text('Portfolio holdings', 40, 36);
      doc.setFontSize(10);
      doc.setTextColor(92, 98, 112);
      doc.text(`Generated ${date}  -  ${rows.length} holdings  -  ${displayCurrency}`, 40, 52);

      let cursorY = 66;
      autoTable(doc, {
        startY: cursorY,
        didDrawPage: (hook) => {
          if (hook.cursor?.y != null) cursorY = hook.cursor.y;
        },
        head: [['Metric', 'Value']],
        body: [
          ['Total value', pdfMoney(totals.totalValue, displayCurrency)],
          ['Total P&L', pdfMoney(totals.totalPnl, displayCurrency)],
          ['Return', `${totals.returnPercentage.toFixed(2)}%`],
          ['Holdings', String(rows.length)],
          ['Currencies', String(summary.currenciesCount || 0)],
          ['Brokers', String(summary.brokersCount || 0)],
        ],
        theme: 'plain',
        styles: { fontSize: 9, cellPadding: 4 },
        headStyles: { fillColor: [24, 27, 33], textColor: 255, fontStyle: 'bold' },
        columnStyles: { 0: { cellWidth: 140 } },
      });

      autoTable(doc, {
        startY: cursorY + 18,
        head: [
          [
            'Symbol',
            'Company',
            'Shares',
            'Native',
            `Value (${displayCurrency})`,
            `P&L (${displayCurrency})`,
            'P&L %',
            'Broker',
          ],
        ],
        body: rows.map((row) => [
          row.symbol,
          row.company,
          String(row.shares),
          `${pdfMoney(row.nativeValue, row.nativeCurrency)}`,
          pdfMoney(row.value, displayCurrency),
          pdfMoney(row.pnl, displayCurrency),
          `${row.pnlPct.toFixed(2)}%`,
          row.broker,
        ]),
        theme: 'striped',
        styles: { fontSize: 8, cellPadding: 3, overflow: 'linebreak' },
        headStyles: { fillColor: [24, 27, 33], textColor: 255, fontStyle: 'bold' },
        columnStyles: {
          0: { cellWidth: 70 },
          1: { cellWidth: 130 },
          2: { cellWidth: 50, halign: 'right' },
          4: { halign: 'right' },
          5: { halign: 'right' },
          6: { halign: 'right', cellWidth: 50 },
        },
      });

      doc.save(`portfolio-holdings-${today()}.pdf`);
    } catch (error: unknown) {
      console.error('PDF export failed:', error);
      setExportError(getErrorMessage(error, 'PDF export failed'));
    } finally {
      setExporting(null);
    }
  };

  const overflow = (extraItems?.length ?? 0) > 0;
  const items: ActionMenuItem[] = [
    { id: 'csv', label: 'Export CSV', icon: <AppIcon name="csv" size={16} color="currentColor" />, onSelect: () => void exportToCSV(), disabled: !!exporting },
    { id: 'pdf', label: 'Export PDF', icon: <AppIcon name="file" size={16} color="currentColor" />, onSelect: () => void exportToPDF(), disabled: !!exporting },
    ...(extraItems ?? []),
  ];

  return (
    <>
      <ActionMenu
        label={overflow ? 'More actions' : 'Export'}
        icon={<AppIcon name={overflow ? 'more' : 'download'} size={18} color="currentColor" />}
        items={items}
        busy={!!exporting}
      />
      {exportError && (
        <p role="alert" className="m-0 basis-full text-xs text-cp-loss sm:text-right">
          {exportError}
        </p>
      )}
    </>
  );
};

function today() {
  return new Date().toISOString().split('T')[0];
}


function pdfMoney(value: number, currency: string) {
  const amount = (Number(value) || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${amount} ${currency}`;
}

function downloadBlob(content: string, filename: string, type: string) {
  const blob = new Blob([content], { type });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.URL.revokeObjectURL(url);
}

export default ExportButtons;
