import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { AppIcon } from '@/design/Icons';
import { ConnectionRow } from '@/features/connections/ConnectionTable';
import { friendlyError } from './friendlyError';
import { gmailService } from '@/services/gmail';
import { BankPicker } from './BankPicker';
import { MapEmailPanel } from './MapEmailPanel';
import { FindSenderPanel } from './FindSenderPanel';
import type { GmailReview, GmailReviewGroup, GmailSelection, GmailStatus } from './contract';
import { gmailMessageUrl, selectionIsEmpty } from './contract';

interface GmailSpendingCardProps {
  /** Bumped by the page to reload (after Refresh or a new connection). */
  refreshTrigger: number;
  /** Start the Gmail connect flow again (Add connection → Gmail). */
  onReconnect: () => void;
}

function timeAgo(iso: string | null): string {
  if (!iso) return 'never';
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} h ago`;
  return new Date(iso).toLocaleDateString();
}

function bankNames(status: GmailStatus): string {
  const names = status.banks.map((id) => status.catalog.find((b) => b.id === id)?.name ?? id);
  return [...names, ...status.extraSenders].join(', ') || 'none';
}

function backfillText(b: GmailStatus['backfill']): string | null {
  if (b.status === 'done') return null;
  if (b.status === 'error') return 'Past emails could not be read. New alerts still come in.';
  return `Reading past alert emails (up to 2 years): ${b.processed} so far. This runs in the background and can take a few hours.`;
}

function groupKey(g: Pick<GmailReviewGroup, 'sender' | 'subjectKey' | 'held'>): string {
  return `${g.sender}\n${g.subjectKey}\n${g.held ?? ''}`;
}

const HELD_LABEL = { spam: 'Found in Spam', unverified: 'Sender not verified' } as const;

/** Gmail bank-alert connection: one row on the Connections page (shown once connected). */
export function GmailSpendingCard({ refreshTrigger, onReconnect }: GmailSpendingCardProps) {
  const [status, setStatus] = useState<GmailStatus | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [editing, setEditing] = useState<GmailSelection | null>(null);
  const [saving, setSaving] = useState(false);
  const [review, setReview] = useState<GmailReview | null>(null);
  const [busyGroup, setBusyGroup] = useState<string | null>(null);
  const [mappingGroup, setMappingGroup] = useState<string | null>(null);
  const [findingBank, setFindingBank] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [deleteData, setDeleteData] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      setStatus(await gmailService.getGmailStatus(signal));
    } catch {
      if (!signal?.aborted) setStatus(null);
    }
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    void (async () => {
      await Promise.resolve();
      await load(ctrl.signal);
    })();
    return () => ctrl.abort();
  }, [load, refreshTrigger]);

  if (!status?.connected) {
    // Connected once, then disconnected: keep a row so the user knows it existed.
    const gone = status?.disconnected;
    if (!gone) return null;
    return (
      <ConnectionRow
        testId="gmail-card"
        name="Bank alert emails"
        via={`Gmail · ${gone.email}`}
        icon="mail"
        status="not-connected"
        statusLabel="Disconnected"
        action={{ label: 'Reconnect', onClick: onReconnect }}
      >
        <p className="mb-3 text-sm text-cp-muted">
          Disconnected on {new Date(gone.at).toLocaleDateString()}. CapitalPulse no longer reads your bank alert emails.
        </p>
        <Button type="button" size="sm" icon={<AppIcon name="mail" size={14} />} onClick={onReconnect}>
          Connect Gmail again
        </Button>
      </ConnectionRow>
    );
  }

  const run = async (fn: () => Promise<void>, fallback: string) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
    } catch (e: unknown) {
      setError(friendlyError(e, fallback));
    }
  };

  const syncNow = () =>
    run(async () => {
      setSyncing(true);
      try {
        const r = await gmailService.syncGmail();
        setNotice(
          r.fetched === 0
            ? 'No new bank emails.'
            : `Checked ${r.fetched} email(s): ${r.parsed} transaction(s) added${r.unmatched ? `, ${r.unmatched} to review` : ''}.`,
        );
        await load();
      } finally {
        setSyncing(false);
      }
    }, "Couldn't check Gmail. Try again.");

  const saveBanks = () =>
    run(async () => {
      if (!editing) return;
      setSaving(true);
      try {
        setStatus(await gmailService.updateGmailBanks(editing));
        setEditing(null);
        setNotice('Banks saved. Past emails from new banks are read on the next checks.');
      } finally {
        setSaving(false);
      }
    }, "Couldn't save your banks.");

  const openReview = () =>
    run(async () => {
      setReview(await gmailService.getGmailReview());
    }, "Couldn't load emails to review.");

  const onMapped = async (group: GmailReviewGroup, r: { parsed: number; remaining: number }) => {
    const key = groupKey(group);
    setMappingGroup(null);
    setReview((rv) => (rv ? { total: Math.max(0, rv.total - r.parsed), groups: rv.groups.filter((g) => groupKey(g) !== key) } : rv));
    setNotice(
      `Read ${r.parsed} email(s) as transactions. Later emails like these are read automatically.` +
        (r.remaining > 0 ? ` ${r.remaining} more will be read on the next check.` : ''),
    );
    await load();
  };

  const clearGroup = (group: GmailReviewGroup, remember: boolean) =>
    run(async () => {
      const key = groupKey(group);
      setBusyGroup(key);
      try {
        const updated = await gmailService.ignoreGmailReviewGroup(group, remember);
        setReview((r) =>
          r ? { total: Math.max(0, r.total - updated), groups: r.groups.filter((g) => groupKey(g) !== key) } : r,
        );
        setNotice(
          remember
            ? `Ignored ${updated} email(s). Future emails like these will be skipped.`
            : `Dismissed ${updated} email(s).`,
        );
        await load();
      } finally {
        setBusyGroup(null);
      }
    }, "Couldn't update these emails.");

  const confirmGroup = (group: GmailReviewGroup, held: 'spam' | 'unverified') =>
    run(async () => {
      const key = groupKey(group);
      setBusyGroup(key);
      try {
        const r = await gmailService.confirmGmailReviewGroup({ ...group, held });
        setNotice(
          `Counted ${r.counted} email(s).` +
            (r.needsMapping > 0 ? ` ${r.needsMapping} couldn't be read: use It's a transaction on them.` : '') +
            (r.remaining > 0 ? ` ${r.remaining} still to go: choose These are real again.` : ''),
        );
        await load();
        setReview(await gmailService.getGmailReview());
      } finally {
        setBusyGroup(null);
      }
    }, "Couldn't count these emails.");

  const disconnect = () =>
    run(async () => {
      setDisconnecting(true);
      try {
        await gmailService.disconnectGmail(deleteData);
        setConfirmDisconnect(false);
        setStatus(null);
        await load();
      } finally {
        setDisconnecting(false);
      }
    }, "Couldn't disconnect Gmail.");

  const backfill = backfillText(status.backfill);
  const bankTotal = status.banks.length + status.extraSenders.length;
  const needsUser = status.status === 'reconnect' || status.status === 'error';

  return (
    <ConnectionRow
      testId="gmail-card"
      name="Bank alert emails"
      via={`Gmail · ${status.email ?? ''}`}
      icon="mail"
      accounts={`${bankTotal} bank${bankTotal === 1 ? '' : 's'}`}
      lastSynced={timeAgo(status.lastSyncAt)}
      lastSyncedAt={status.lastSyncAt}
      action={status.status === 'reconnect' ? { label: 'Reconnect', onClick: onReconnect } : undefined}
      status={needsUser ? 'attention' : 'connected'}
      statusLabel={status.status === 'reconnect' ? 'Reconnect needed' : status.status === 'error' ? 'Last check failed' : undefined}
      defaultOpen={status.status === 'reconnect'}
    >
      {status.status === 'reconnect' ? (
        <div className="mb-4 rounded-cp border border-cp-border bg-cp-canvas p-3">
          <p className="text-sm text-cp-loss">Gmail access has expired or was removed. Reconnect to keep alerts coming in.</p>
          <Button type="button" size="sm" className="mt-2" onClick={onReconnect}>
            Reconnect Gmail
          </Button>
        </div>
      ) : null}

      {status.connected && (status.needsSender ?? []).length > 0 ? (
        <div className="mb-4 rounded-cp border border-cp-border bg-cp-canvas p-3" role="note" aria-label="Banks without a sender">
          {(status.needsSender ?? []).map((id) => {
            const bank = status.catalog.find((b) => b.id === id);
            if (!bank) return null;
            return (
              <div key={id} className="mb-2 last:mb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-cp-text">
                    Pick which emails are {bank.name} alerts. Until then none of its emails are read.
                  </p>
                  {findingBank !== id ? (
                    <Button type="button" size="sm" onClick={() => setFindingBank(id)} aria-label={`Find ${bank.name} alerts in Gmail`}>
                      Find in my Gmail
                    </Button>
                  ) : null}
                </div>
                {findingBank === id ? (
                  <FindSenderPanel
                    bank={bank}
                    status={status}
                    onClose={() => setFindingBank(null)}
                    onSaved={(next) => {
                      setFindingBank(null);
                      setStatus(next);
                      setNotice(`Saved. ${bank.name} alert emails are read from the next check.`);
                    }}
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {(status.drift ?? []).length > 0 ? (
        <div className="mb-4 rounded-cp border border-cp-border bg-cp-canvas p-3" role="note" aria-label="Alert format changed">
          {(status.drift ?? []).map((d) => (
            <p key={d.sender} className="text-sm text-cp-loss">
              {d.bankName ?? d.sender} alerts may have changed format: {d.unmatchedRecent} recent email(s) couldn't be
              read. Open the review list and choose "It's a transaction" on one to teach CapitalPulse the new layout.
            </p>
          ))}
        </div>
      ) : null}

      <dl className="space-y-1 text-sm">
        <div className="flex gap-2">
          <dt className="text-cp-muted">Banks:</dt>
          <dd className="text-cp-text">{bankNames(status)}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-cp-muted">Last checked:</dt>
          <dd className="text-cp-text">
            {status.lastSyncAt ? new Date(status.lastSyncAt).toLocaleString() : 'never'}
            {status.status === 'error' ? <span className="ml-2 text-cp-loss">(last check failed)</span> : null}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-cp-muted">Transactions found:</dt>
          <dd className="text-cp-text">{status.counts.parsed}</dd>
        </div>
      </dl>
      {backfill ? <p className="mt-2 text-xs leading-relaxed text-cp-muted">{backfill}</p> : null}

      {status.counts.unmatched > 0 ? (
        <button
          type="button"
          onClick={() => void openReview()}
          className="mt-3 text-sm text-cp-accent underline underline-offset-2"
        >
          {status.counts.unmatched} email(s) we couldn't read
        </button>
      ) : null}

      {review ? (
        <div className="mt-3 rounded-cp border border-cp-border bg-cp-canvas p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium text-cp-text">Emails to review</p>
            <button type="button" className="text-xs text-cp-muted hover:text-cp-text" onClick={() => setReview(null)}>
              Close
            </button>
          </div>
          <p className="mb-2 text-xs leading-relaxed text-cp-muted">
            These came from your banks but CapitalPulse couldn't read them. They're grouped by sender and subject.
            Open one in Gmail to check it. If it's a real transaction, choose It's a transaction and pick the amount,
            date and card once: the group and later emails like it are then read automatically. Emails found in Spam,
            or whose sender Gmail couldn't verify, are never counted until you choose These are real. Always ignore
            clears the group and skips future emails like it; Dismiss these clears only the ones here now.
          </p>
          {review.groups.length === 0 ? (
            <p className="text-sm text-cp-muted">Nothing to review.</p>
          ) : (
            <ul className="divide-y divide-cp-border" aria-label="Emails to review">
              {review.groups.map((group) => {
                const key = groupKey(group);
                const busy = busyGroup === key;
                const suggestIgnore = group.suggestion === 'ignore';
                return (
                  <li key={key} className="py-2.5">
                    <p className="truncate text-sm text-cp-text">{group.sample || '(no subject)'}</p>
                    {group.held ? (
                      <p className="text-xs font-medium text-cp-loss">
                        {HELD_LABEL[group.held]}: not counted until you confirm. Check it in Gmail first.
                      </p>
                    ) : null}
                    <p className="truncate text-xs text-cp-muted">
                      {group.count} email(s) · {group.bankName ?? group.sender}
                      {group.latestAt ? ` · latest ${new Date(group.latestAt).toLocaleDateString()}` : ''}
                      {suggestIgnore ? ' · looks like a notice, not a transaction' : ''}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {group.held ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void confirmGroup(group, group.held!)}
                          aria-label={`These are real: count emails like ${group.sample || 'this'}`}
                        >
                          These are real
                        </Button>
                      ) : group.latestId && !suggestIgnore ? (
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() => setMappingGroup(mappingGroup === key ? null : key)}
                          aria-label={`Read emails like ${group.sample || 'this'}`}
                        >
                          It's a transaction
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        variant={suggestIgnore ? 'primary' : 'ghost'}
                        disabled={busy}
                        onClick={() => void clearGroup(group, true)}
                        aria-label={`Always ignore emails like ${group.sample || 'this'}`}
                      >
                        Always ignore
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void clearGroup(group, false)}
                        aria-label={`Dismiss these ${group.count} email(s)`}
                      >
                        Dismiss these
                      </Button>
                      {group.latestId ? (
                        <a
                          href={gmailMessageUrl(group.latestId, status.email)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="self-center text-xs text-cp-accent underline underline-offset-2"
                          aria-label={`Open the newest ${group.sample || 'email'} in Gmail`}
                        >
                          Open in Gmail
                        </a>
                      ) : null}
                    </div>
                    {mappingGroup === key && group.latestId ? (
                      <MapEmailPanel
                        messageId={group.latestId}
                        onClose={() => setMappingGroup(null)}
                        onSaved={(r) => void onMapped(group, r)}
                      />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}

      {editing ? (
        <div className="mt-4 rounded-cp border border-cp-border bg-cp-canvas p-3">
          <BankPicker catalog={status.catalog} value={editing} onChange={setEditing} disabled={saving} />
          <div className="mt-3 flex gap-2">
            <Button type="button" size="sm" loading={saving} disabled={selectionIsEmpty(editing)} onClick={() => void saveBanks()}>
              Save banks
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {confirmDisconnect ? (
        <div className="mt-4 rounded-cp border border-cp-border bg-cp-canvas p-3">
          <p className="text-sm text-cp-text">Disconnect Gmail? CapitalPulse stops reading alerts and Google access is removed.</p>
          <label className="mt-2 flex items-center gap-2 text-sm text-cp-muted">
            <input
              type="checkbox"
              checked={deleteData}
              onChange={(e) => setDeleteData(e.target.checked)}
              className="accent-cp-accent"
            />
            Also delete the transactions found in Gmail
          </label>
          <div className="mt-3 flex gap-2">
            <Button type="button" size="sm" variant="danger" loading={disconnecting} onClick={() => void disconnect()}>
              Disconnect
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDisconnect(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {notice ? (
        <p role="status" className="mt-3 text-sm text-cp-text">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}

      {!editing && !confirmDisconnect ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            loading={syncing}
            disabled={status.status === 'reconnect'}
            icon={<AppIcon name="sync" size={16} />}
            onClick={() => void syncNow()}
          >
            Check now
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            icon={<AppIcon name="edit" size={16} />}
            onClick={() => setEditing({ banks: status.banks, extraSenders: status.extraSenders })}
          >
            Edit banks
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            icon={<AppIcon name="trash" size={16} />}
            onClick={() => {
              setDeleteData(false);
              setConfirmDisconnect(true);
            }}
          >
            Disconnect
          </Button>
        </div>
      ) : null}
    </ConnectionRow>
  );
}
