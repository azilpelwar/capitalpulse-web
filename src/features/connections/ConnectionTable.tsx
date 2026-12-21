import { useId, useState, type ReactNode } from 'react';
import { AppIcon, type AppIconName } from '@/design/Icons';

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
  emptyHint,
  children,
}: {
  label: string;
  /** Shown only when no source renders a row (CSS :only-child, so sources stay independent). */
  emptyHint?: ReactNode;
  children: ReactNode;
}) {
  // Below `md` the layout is automatic and the name column is the flexible one
  // (`w-full max-w-0`), so a long name wraps instead of widening the page.
  // `overflow-x-auto` + `relative` are the safety net: anything that still does not
  // fit scrolls inside the card, including the visually hidden header text.
  return (
    <div className="relative overflow-x-auto rounded-cp-md border border-cp-border bg-cp-card">
      <table className="w-full text-left text-sm md:table-fixed" aria-label={label}>
        <thead className="border-b border-cp-border bg-cp-canvas text-xs text-cp-muted">
          <tr>
            <th scope="col" className="px-4 py-2 font-medium max-md:w-full max-md:max-w-0">
              Connection
            </th>
            <th scope="col" className="hidden px-4 py-2 font-medium sm:table-cell md:w-[18%]">
              Accounts
            </th>
            <th scope="col" className="hidden px-4 py-2 font-medium md:table-cell md:w-[16%]">
              Last synced
            </th>
            <th scope="col" className="px-2 py-2 font-medium sm:px-4 md:w-[18%]">
              Status
            </th>
            <th scope="col" className="w-10 px-2 py-2">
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
  );
}

interface ConnectionRowProps {
  name: string;
  /** How it connects, e.g. "Plaid", "Kite", "Gmail alerts". */
  via: string;
  icon?: AppIconName;
  /** Short letter badge instead of an icon (Kite's "K"). */
  logo?: { text: string; className: string };
  accounts?: ReactNode;
  lastSynced?: ReactNode;
  status: ConnectionRowStatus;
  statusLabel?: string;
  /** Start expanded, e.g. when the connection needs the user. */
  defaultOpen?: boolean;
  testId?: string;
  /** Shown under the row when it is opened. */
  children: ReactNode;
}

export function ConnectionRow({
  name,
  via,
  icon = 'bank',
  logo,
  accounts,
  lastSynced,
  status,
  statusLabel,
  defaultOpen = false,
  testId,
  children,
}: ConnectionRowProps) {
  const [open, setOpen] = useState(defaultOpen);
  const detailsId = useId();
  const toggle = () => setOpen((o) => !o);

  return (
    <>
      <tr
        data-testid={testId}
        onClick={toggle}
        className={`cursor-pointer transition-colors hover:bg-cp-canvas ${open ? 'bg-cp-canvas' : ''}`}
      >
        <td className="px-4 py-2.5 max-md:w-full max-md:max-w-0">
          <div className="flex min-w-0 items-center gap-3">
            {logo ? (
              <span
                aria-hidden
                className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-cp text-xs font-medium text-white ${logo.className}`}
              >
                {logo.text}
              </span>
            ) : (
              <span
                aria-hidden
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-cp border border-cp-border bg-cp-canvas"
              >
                <AppIcon name={icon} size={16} className="text-cp-muted" />
              </span>
            )}
            <div className="min-w-0">
              <button
                type="button"
                aria-expanded={open}
                aria-controls={detailsId}
                onClick={(e) => {
                  e.stopPropagation();
                  toggle();
                }}
                className="block max-w-full truncate text-left font-medium text-cp-text focus:outline-none focus-visible:underline max-md:whitespace-normal max-md:break-words"
              >
                {name}
              </button>
              <p className="truncate text-xs text-cp-muted">via {via}</p>
            </div>
          </div>
        </td>
        <td className="hidden px-4 py-2.5 text-cp-muted sm:table-cell">{accounts ?? '—'}</td>
        <td className="hidden px-4 py-2.5 text-cp-muted md:table-cell">{lastSynced ?? '—'}</td>
        <td className="px-2 py-2.5 sm:px-4">
          <ConnectionStatusBadge status={status} label={statusLabel} />
        </td>
        <td className="px-2 py-2.5 text-cp-muted">
          <AppIcon
            name="chevronDown"
            size={16}
            className={`transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </td>
      </tr>
      {open ? (
        <tr id={detailsId} className="bg-cp-canvas">
          <td colSpan={COLS} className="px-4 pb-4 pt-1">
            <div className="rounded-cp border border-cp-border bg-cp-card p-4">{children}</div>
          </td>
        </tr>
      ) : null}
    </>
  );
}

/** Placeholder line while a source loads. */
export function ConnectionSkeletonRow({ label }: { label: string }) {
  return (
    <tr role="status">
      <td colSpan={COLS} className="px-4 py-3">
        <span className="sr-only">{label}</span>
        <div aria-hidden className="flex animate-pulse items-center gap-3">
          <div className="h-8 w-8 rounded-cp bg-cp-canvas" />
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
