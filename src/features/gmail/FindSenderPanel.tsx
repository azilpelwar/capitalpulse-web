import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { gmailService } from '@/services/gmail';
import { friendlyError } from './friendlyError';
import type { GmailBankOption, GmailSenderSuggestion, GmailStatus } from './contract';

interface FindSenderPanelProps {
  bank: GmailBankOption;
  status: GmailStatus;
  onSaved: (next: GmailStatus) => void;
  onClose: () => void;
}

/**
 * Find a bank's alert sender in the user's own Gmail. Only sender, subject and
 * date of recent matching emails are read, nothing is stored until the user
 * ticks addresses and saves; those are then searched for this bank.
 */
export function FindSenderPanel({ bank, status, onSaved, onClose }: FindSenderPanelProps) {
  const [senders, setSenders] = useState<GmailSenderSuggestion[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [words, setWords] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [busy, setBusy] = useState(true);

  const apply = useCallback((found: GmailSenderSuggestion[]) => {
    setSenders(found);
    const mine = found.filter((s) => s.selected).map((s) => s.address);
    const first = found[0];
    setPicked(mine.length ? mine : first?.looksLikeAlerts ? [first.address] : []);
  }, []);

  useEffect(() => {
    let alive = true;
    gmailService
      .findGmailSenders(bank.id)
      .then((found) => {
        if (alive) apply(found);
      })
      .catch((e: unknown) => {
        if (alive) setError(friendlyError(e, "Couldn't search your Gmail."));
      })
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [bank.id, apply]);

  const search = async (q: string) => {
    setBusy(true);
    setError(null);
    try {
      apply(await gmailService.findGmailSenders(bank.id, q));
    } catch (e: unknown) {
      setError(friendlyError(e, "Couldn't search your Gmail."));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await gmailService.updateGmailBanks({
        banks: status.banks,
        extraSenders: status.extraSenders,
        bankSenders: { ...(status.bankSenders ?? {}), [bank.id]: picked },
      });
      onSaved(next);
    } catch (e: unknown) {
      setError(friendlyError(e, "Couldn't save the sender."));
    } finally {
      setBusy(false);
    }
  };

  const toggle = (address: string) =>
    setPicked((p) => (p.includes(address) ? p.filter((a) => a !== address) : [...p, address]));

  return (
    <div className="mt-2 rounded-cp border border-cp-border bg-cp-card p-3" data-testid="find-sender">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-medium text-cp-text">Which emails are {bank.name} alerts?</p>
        <button type="button" className="text-xs text-cp-muted hover:text-cp-text" onClick={onClose}>
          Cancel
        </button>
      </div>
      <p className="mb-2 text-xs leading-relaxed text-cp-muted">
        Senders in your Gmail from the last year that look like {bank.name}. Only the sender and subject are read, and
        only the addresses you tick are saved.
      </p>
      {error ? (
        <p role="alert" className="mb-2 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}
      {senders === null && !error ? <p className="text-sm text-cp-muted">Searching your Gmail…</p> : null}
      {senders && senders.length === 0 ? (
        <p className="text-sm text-cp-muted">Nothing found. Try other words, like the name on the alert emails.</p>
      ) : null}
      {senders && senders.length > 0 ? (
        <ul className="mb-3 space-y-1" aria-label={`${bank.name} senders`}>
          {senders.map((s) => (
            <li key={s.address}>
              <label className="flex cursor-pointer items-start gap-2 text-sm text-cp-text">
                <input
                  type="checkbox"
                  className="mt-1 accent-cp-accent"
                  checked={picked.includes(s.address)}
                  disabled={busy}
                  onChange={() => toggle(s.address)}
                />
                <span>
                  {s.address}
                  <span className="block text-xs text-cp-muted">
                    {s.count} email(s){s.latestSubject ? ` · latest: ${s.latestSubject}` : ''}
                    {s.looksLikeAlerts ? ' · looks like alerts' : ''}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="mb-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (words.trim().length >= 2) void search(words.trim());
        }}
      >
        <input
          type="text"
          value={words}
          maxLength={60}
          disabled={busy}
          placeholder="Search other words, like the bank's email name"
          aria-label="Search words"
          onChange={(e) => setWords(e.target.value)}
          className="min-w-0 flex-1 rounded-cp border border-cp-border bg-cp-canvas px-3 py-1.5 text-sm text-cp-text placeholder:text-cp-muted focus:border-cp-accent focus:outline-none"
        />
        <Button type="submit" size="sm" variant="ghost" disabled={busy || words.trim().length < 2}>
          Search
        </Button>
      </form>
      <Button type="button" size="sm" loading={busy} disabled={picked.length === 0} onClick={() => void save()}>
        Use {picked.length || ''} sender(s) for {bank.name}
      </Button>
    </div>
  );
}
