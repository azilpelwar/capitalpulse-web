import { useContext, useId, useState, type ReactNode } from 'react';
import { AppIcon, type AppIconName } from '@/design/Icons';
import { Logo } from '@/design/Logo';
import {
  ConnectionBucketContext,
  useConnectionLogo,
  useReportConnectionLoading,
  useReportConnectionRow,
  type ConnectionBucket,
} from '@/features/connections/connectionSummary';

export type ConnectionRowStatus = 'connected' | 'not-connected' | 'attention' | 'connecting';

const STATUS_STYLE: Record<ConnectionRowStatus, { dot: string; text: string; label: string }> = {
  connected: { dot: 'bg-cp-gain', text: 'text-cp-gain', label: 'Connected' },
  'not-connected': { dot: 'bg-cp-muted', text: 'text-cp-muted', label: 'Not connected' },
  attention: { dot: 'bg-cp-loss', text: 'text-cp-loss', label: 'Needs attention' },
  connecting: { dot: 'bg-cp-accent', text: 'text-cp-accent', label: 'Connecting' },
};

export function ConnectionStatusBadge({ status, label }: { status: ConnectionRowStatus; label?: string }) {
  const s = STATUS_STYLE[status];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium ${s.text}`}>
      <span aria-hidden className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${s.dot}`} />
      {label ?? s.label}
    </span>
  );
}

const COLS = 5;

/**
 * Compact list of connections: one line each, details open on click.
 * Rows come from each source's own component (Plaid, Kite, Questrade, Gmail).
 */
export function ConnectionTable({
  label,
  bucket = null,
  emptyHint,
  children,
}: {
  label: string;
  /** Which section these rows count under in the summary strip. */
  bucket?: ConnectionBucket | null;
  /** Shown only when no source renders a row (CSS :only-child, so sources stay independent). */
  emptyHint?: ReactNode;
  children: ReactNode;
}) {
  // Below `md` the layout is automatic and the name column is the flexible one
  // (`w-full max-w-0`), so a long name wraps instead of widening the page.
  // `overflow-x-auto` + `relative` are the safety net: anything that still does not
  // fit scrolls inside the card, including the visually hidden header text.
  return (
    <ConnectionBucketContext.Provider value={bucket}>
      <div className="relative overflow-x-auto rounded-cp-md border border-cp-border bg-cp-card">
        <table className="w-full text-left text-[13px] md:table-fixed" aria-label={label}>
          <thead className="border-b border-cp-border bg-cp-canvas text-[11px] uppercase tracking-[0.05em] text-cp-muted">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium max-md:w-full max-md:max-w-0">
                Connection
              </th>
              <th scope="col" className="hidden px-3 py-2.5 font-medium sm:table-cell md:w-[20%]">
                Accounts
              </th>
              <th scope="col" className="hidden px-3 py-2.5 font-medium md:table-cell md:w-[14%]">
                Last synced
              </th>
              <th scope="col" className="px-2 py-2.5 font-medium sm:px-3 md:w-[27%]">
                Status
              </th>
              <th scope="col" className="w-10 px-2 py-2.5">
                <span className="sr-only">Details</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-cp-border">
            {children}
            {emptyHint ? (
              <tr data-testid="connections-empty" className="hidden only:table-row">
                <td colSpan={COLS} className="px-4 py-3 text-sm text-cp-muted">
                  {emptyHint}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </ConnectionBucketContext.Provider>
  );
}

interface ConnectionRowProps {
  name: string;
  /** How it connects, e.g. "Plaid", "Kite", "Gmail alerts". */
  via: string;
  icon?: AppIconName;
  /**
   * Institution logo URL. Without one the row looks its name up in the
   * connections catalog, then falls back to `icon` or the name's initial.
   */
  logoUrl?: string | null;
  accounts?: ReactNode;
  /** For the summary strip: how many accounts this connection has, when the source reports it. */
  accountCount?: number;
  lastSynced?: ReactNode;
  /** For the summary strip: ISO time of the last sync. */
  lastSyncedAt?: string | null;
  status: ConnectionRowStatus;
  statusLabel?: string;
  /**
   * One inline action beside the status (e.g. "Reconnect") for a row that needs
   * the user. Without `onClick` it opens the row, where the reconnect steps are.
   */
  action?: { label: string; onClick?: () => void; loading?: boolean };
  /**
   * false keeps the row out of the summary strip: a source that was never
   * connected and only shows its "Set up" line.
   */
  countInSummary?: boolean;
  /** Start expanded, e.g. when the connection needs the user. */
  defaultOpen?: boolean;
  testId?: string;
  /** Shown under the row when it is opened. */
  children: ReactNode;
}

export function ConnectionRow({
  name,
  via,
  icon,
  logoUrl,
  accounts,
  accountCount,
  lastSynced,
  lastSyncedAt,
  status,
  statusLabel,
  action,
  countInSummary = true,
  defaultOpen = false,
  testId,
  children,
}: ConnectionRowProps) {
  const [open, setOpen] = useState(defaultOpen);
  const detailsId = useId();
  const rowId = useId();
  const bucket = useContext(ConnectionBucketContext);
  const catalogLogo = useConnectionLogo(name);
  const logo = logoUrl ?? catalogLogo;
  const toggle = () => setOpen((o) => !o);
  const off = status === 'not-connected';

  useReportConnectionRow(rowId, { name, bucket, status, statusLabel, accountCount, lastSyncedAt }, countInSummary);

  return (
    <>
      <tr
        data-testid={testId}
        onClick={toggle}
        className={`cursor-pointer transition-colors hover:bg-cp-canvas ${open ? 'bg-cp-canvas' : ''}`}
      >
        <td className="px-4 py-3 max-md:w-full max-md:max-w-0">
          <div className="flex min-w-0 items-center gap-3">
            {logo || !icon ? (
              <Logo src={logo} name={name} size="md" />
            ) : (
              <span
                aria-hidden
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cp-border bg-cp-canvas"
              >
                <AppIcon name={icon} size={16} className="text-cp-muted" />
              </span>
            )}
            <div className="min-w-0">
              {/* The padding makes the name a 40px tap target without moving the line under it. */}
              <button
                type="button"
                aria-expanded={open}
                aria-controls={detailsId}
                onClick={(e) => {
                  e.stopPropagation();
                  toggle();
                }}
                className={`-my-2.5 block max-w-full truncate py-2.5 text-left text-sm font-medium focus:outline-none focus-visible:underline max-md:whitespace-normal max-md:break-words ${
                  off ? 'text-cp-muted' : 'text-cp-text'
                }`}
              >
                {name}
              </button>
              <p className="truncate text-xs text-cp-muted">via {via}</p>
            </div>
          </div>
        </td>
        <td className="hidden px-3 py-3 text-cp-muted sm:table-cell">{accounts ?? '–'}</td>
        <td className="hidden px-3 py-3 text-cp-muted md:table-cell">{lastSynced ?? '–'}</td>
        <td className="px-2 py-3 sm:px-3">
          <div className="flex flex-col items-start gap-1.5 md:flex-row md:flex-wrap md:items-center md:gap-x-3">
            <ConnectionStatusBadge status={status} label={statusLabel} />
            {action ? (
              <button
                type="button"
                disabled={action.loading}
                onClick={(e) => {
                  e.stopPropagation();
                  if (action.onClick) action.onClick();
                  else setOpen(true);
                }}
                className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-cp border border-cp-border px-3 text-[13px] font-medium text-cp-text transition-colors hover:border-primary-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-8"
              >
                {action.loading ? (
                  <AppIcon name="spinner" size={14} className="motion-safe:animate-spin" />
                ) : null}
                {action.label}
              </button>
            ) : null}
          </div>
        </td>
        <td className="px-2 py-3 text-cp-muted">
          <AppIcon
            name="chevronDown"
            size={16}
            className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          />
        </td>
      </tr>
      {open ? (
        <tr id={detailsId} className="bg-cp-canvas">
          <td colSpan={COLS} className="px-3 pb-4 pt-0 sm:px-4">
            <div className="rounded-cp border border-cp-border bg-cp-card p-4 text-sm">{children}</div>
          </td>
        </tr>
      ) : null}
    </>
  );
}

/** Placeholder line while a source loads. */
export function ConnectionSkeletonRow({ label }: { label: string }) {
  useReportConnectionLoading(useId());
  return (
    <tr role="status">
      <td colSpan={COLS} className="px-4 py-3">
        <span className="sr-only">{label}</span>
        <div aria-hidden className="flex animate-pulse items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-cp-canvas" />
          <div className="h-3 w-40 rounded bg-cp-canvas" />
        </div>
      </td>
    </tr>
  );
}

/** One muted line, e.g. "Nothing linked yet" or a load error. */
export function ConnectionNoteRow({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'error' }) {
  return (
    <tr>
      <td colSpan={COLS} className={`px-4 py-3 text-sm ${tone === 'error' ? 'text-cp-loss' : 'text-cp-muted'}`}>
        {children}
      </td>
    </tr>
  );
}

/** "Last synced" cell text: relative, full time on hover. */
export function SyncedAgo({ iso }: { iso: string | null | undefined }) {
  const [now] = useState(() => Date.now());
  if (!iso) return <>—</>;
  const mins = Math.round((now - Date.parse(iso)) / 60_000);
  let text: string;
  if (Number.isNaN(mins)) return <>—</>;
  if (mins < 1) text = 'just now';
  else if (mins < 60) text = `${mins} min ago`;
  else if (mins < 48 * 60) text = `${Math.round(mins / 60)} h ago`;
  else text = new Date(iso).toLocaleDateString();
  return <time dateTime={iso} title={new Date(iso).toLocaleString()}>{text}</time>;
}
