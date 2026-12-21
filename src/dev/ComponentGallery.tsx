/**
 * DEV-only gallery of the shared redesign components (`/dev/app/components`),
 * with invented data. Also what `npm run ui:check` exercises for these pieces.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { PageShell } from '@/design/PageShell';
import { Logo } from '@/design/Logo';
import { Flag } from '@/design/Flag';
import { Segmented } from '@/design/Segmented';
import { CategoryIcon, SectorIcon } from '@/design/EntityIcon';
import { InsightList } from '@/design/InsightList';
import type { Insight } from '@/design/insights';
import { createDataColorScale, dataColorVar } from '@/design/dataColors';
import { BarChart, Treemap, formatChartMoney, type TreemapItem } from '@/design/charts';
import { formatCurrency } from '@/utils/formatters';
import { useInsightPreferences } from '@/hooks/useInsightPreferences';

const SECTORS: [name: string, value: number, change: number][] = [
  ['Technology', 61200, 2.9],
  ['Financials', 38400, 0.6],
  ['Funds and ETFs', 26150, 0.2],
  ['Energy', 13840, -1.8],
  ['Health Care', 10770, 1.1],
  ['Consumer Goods', 7485, -4.2],
  ['Industrials', 10280, 3.4],
  ['Real Estate', 6550, -0.3],
  ['Utilities', 4200, 0.0],
  ['Quantum Widgets', 1800, 0.4],
];

const CATEGORIES = ['Groceries', 'Dining', 'Transport', 'Housing', 'Subscriptions', 'Shopping', 'Travel', 'Health', 'Income', 'Zorbing'];

const RANGES = [
  { value: '1M', label: '1M' },
  { value: '3M', label: '3M' },
  { value: '6M', label: '6M' },
  { value: '1Y', label: '1Y' },
  { value: 'ALL', label: 'All' },
] as const;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="rounded-cp-md border border-cp-border bg-cp-card p-4 sm:p-5">
      <h2 className="m-0 text-base font-medium tracking-tight text-cp-text">{title}</h2>
      {note && <p className="m-0 mt-1 text-[13px] text-cp-muted">{note}</p>}
      <div className="mt-4 min-w-0">{children}</div>
    </section>
  );
}

export function ComponentGallery() {
  const [range, setRange] = useState<(typeof RANGES)[number]['value']>('3M');
  const [tone, setTone] = useState<'change' | 'sector'>('change');
  const [hideSmall, setHideSmall] = useState<'all' | 'large'>('all');
  const preferences = useInsightPreferences();

  // Built once from the full list: filtering below never repaints a survivor.
  const scale = useMemo(() => createDataColorScale(SECTORS.map(([name]) => name)), []);
  const shownSectors = hideSmall === 'large' ? SECTORS.filter(([, value]) => value >= 10000) : SECTORS;

  const tiles: TreemapItem[] = shownSectors.map(([name, value, change]) => ({
    id: name,
    value,
    label: name,
    sublabel: tone === 'change' ? `${change > 0 ? '+' : ''}${change.toFixed(1)}%` : formatCurrency(value, 'CAD'),
    tone: tone === 'change' ? { kind: 'change', percent: change } : { kind: 'data', slot: scale.slot(name) },
    logoUrl: null,
    tooltip: `${formatCurrency(value, 'CAD')} in this sector`,
  }));

  const daily = Array.from({ length: 30 }, (_, index) => ({
    key: `day-${index + 1}`,
    label: String(index + 1),
    title: `Day ${index + 1}`,
    value: index % 6 === 0 ? 0 : 30 + ((index * 37) % 140),
  }));
  const monthly = MONTHS.map((label, index) => ({
    key: label,
    label,
    title: `${label} this year`,
    value: 1800 + ((index * 613) % 1400),
    compare: 1600 + ((index * 421) % 1300),
  }));

  const insights: Insight[] = [
    {
      id: 'sample-concentration',
      kind: 'concentration',
      title: 'Top 5 holdings are 41% of the total',
      sentence: <>The largest one alone is worth {formatCurrency(61200, 'CAD')}.</>,
      icon: 'chart',
      action: { label: 'See concentration', to: '/portfolio' },
      askAi: 'Are my top 5 holdings too large a share of my portfolio?',
    },
    {
      id: 'sample-fx',
      kind: 'fx-exposure',
      title: 'Half your money moves with one currency',
      sentence: <>A 2% move changes your net worth by about {formatCurrency(3800, 'CAD')}.</>,
      icon: 'globe',
      askAi: 'How exposed am I to currency moves?',
    },
    {
      id: 'sample-drawdown',
      kind: 'drawdown',
      title: '4 holdings are down more than 10%',
      sentence: <>Together they sit {formatCurrency(2960, 'CAD')} below cost.</>,
      icon: 'arrowDown',
      action: { label: 'Review them', to: '/portfolio' },
    },
  ];

  return (
    <PageShell
      title="Shared components"
      description="Building blocks for the redesign, with invented data. Toggle hide amounts and the theme in the header."
    >
      <div className="flex min-w-0 flex-col gap-5">
        <Section title="Data colours" note="Slots 1 to 8 in fixed order, then neutral Other. Marks only, always with a label.">
          <ul className="m-0 grid list-none gap-2 p-0 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">
            {SECTORS.map(([name]) => (
              <li key={name} className="flex min-w-0 items-center gap-2 text-[13px] text-cp-text">
                <i aria-hidden="true" className="h-3 w-3 shrink-0 rounded-sm" style={{ background: scale.color(name) }} />
                <span className="truncate">{name}</span>
                <span className="ml-auto text-cp-muted">{scale.slot(name)}</span>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="SectorIcon and CategoryIcon" note="Icon by keyword on the name; unknown names get the neutral icon and colour.">
          <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {SECTORS.map(([name]) => (
                <li key={name} className="flex items-center gap-2 text-[13px] text-cp-text">
                  <SectorIcon name={name} slot={scale.slot(name)} />
                  {name}
                </li>
              ))}
            </ul>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {CATEGORIES.map((name, index) => (
                <li key={name} className="flex items-center gap-2 text-[13px] text-cp-text">
                  <CategoryIcon name={name} slot={index < 8 ? ((index + 1) as 1) : 'other'} size={index % 3 === 0 ? 'lg' : 'md'} />
                  {name}
                </li>
              ))}
            </ul>
          </div>
        </Section>

        <Section title="Logo" note="Image when the URL loads, initial otherwise. Outlined is the quiet variant for public pages.">
          <div className="flex flex-wrap items-center gap-4 text-[13px] text-cp-text">
            {(['xs', 'sm', 'md', 'lg'] as const).map((size) => (
              <span key={size} className="inline-flex items-center gap-2">
                <Logo name="Northwind Technologies" size={size} />
                {size}
              </span>
            ))}
            <span className="inline-flex items-center gap-2">
              <Logo name="Maple Brokerage" outlined />
              outlined
            </span>
            <span className="inline-flex items-center gap-2">
              <Logo name="Broken Link Co" src="https://logos.invalid/missing.png" />
              broken URL
            </span>
          </div>
        </Section>

        <Section title="Flag" note="6px dot plus label. The tone colours the dot only.">
          <div className="flex flex-wrap gap-2">
            <Flag>Renews in 19 days</Flag>
            <Flag tone="accent">Price went up</Flag>
            <Flag tone="gain">Synced</Flag>
            <Flag tone="loss">Sign-in needed</Flag>
            <Flag dot={false}>Optional</Flag>
          </div>
        </Section>

        <Section title="Segmented" note="Radio group: arrow keys move and select. Scrolls inside itself on narrow screens.">
          <div className="flex flex-col items-start gap-3">
            <Segmented ariaLabel="Range" options={RANGES} value={range} onChange={setRange} />
            <Segmented
              ariaLabel="Treemap colour"
              size="sm"
              options={[
                { value: 'change', label: 'Day change', icon: 'holdings' },
                { value: 'sector', label: 'Sector', icon: 'chart' },
              ]}
              value={tone}
              onChange={setTone}
            />
            <Segmented
              ariaLabel="Tiles shown"
              fullWidth
              options={[
                { value: 'all', label: 'All sectors' },
                { value: 'large', label: 'Large only' },
              ]}
              value={hideSmall}
              onChange={setHideSmall}
            />
          </div>
        </Section>

        <Section title="Treemap" note="Area by value. Hover, focus or tap a tile for the tooltip. Use the controls above to recolour and filter.">
          <Treemap ariaLabel="Holdings by sector" items={tiles} height={300} />
          <ul className="m-0 mt-3 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-cp-muted">
            {tone === 'sector' ? (
              shownSectors.map(([name]) => (
                <li key={name} className="inline-flex items-center gap-1.5">
                  <i aria-hidden="true" className="h-2 w-2 rounded-sm" style={{ background: scale.color(name) }} />
                  {name}
                </li>
              ))
            ) : (
              <>
                <li className="inline-flex items-center gap-1.5">
                  <i aria-hidden="true" className="h-2 w-2 rounded-sm bg-cp-gain" /> Up today
                </li>
                <li className="inline-flex items-center gap-1.5">
                  <i aria-hidden="true" className="h-2 w-2 rounded-sm bg-cp-loss" /> Down today
                </li>
              </>
            )}
          </ul>
        </Section>

        <Section title="BarChart" note="Daily and monthly bars. The axis and tooltip go through the masking formatter.">
          <div className="grid min-w-0 gap-6 lg:grid-cols-2">
            <BarChart
              ariaLabel="Spending by day"
              data={daily}
              formatValue={(value) => formatChartMoney(value, 'CAD')}
              seriesLabel="This month"
            />
            <BarChart
              ariaLabel="Spending by month"
              data={monthly}
              formatValue={(value) => formatChartMoney(value, 'CAD')}
              seriesLabel="This year"
              compareLabel="Last year"
              color={dataColorVar(3)}
            />
          </div>
        </Section>

        <Section title="InsightList" note="Dismiss hides one card; the overflow menu mutes the whole kind. Saved through /insights/preferences.">
          <InsightList
            insights={insights}
            empty={<p className="m-0 text-[13px] text-cp-muted">Nothing new to show.</p>}
          />
          {(preferences.dismissed.length > 0 || preferences.muted.length > 0) && (
            <button
              type="button"
              className="mt-3 inline-flex min-h-9 items-center rounded-cp border border-cp-border bg-transparent px-3 text-[13px] font-medium text-cp-text"
              onClick={() => {
                preferences.dismissed.forEach((id) => void preferences.restore(id));
                preferences.muted.forEach((kind) => void preferences.unmute(kind));
              }}
            >
              Restore all
            </button>
          )}
        </Section>
      </div>
    </PageShell>
  );
}
