import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { friendlyError } from '@/features/gmail/friendlyError';
import { casService } from '@/services/cas';
import { PAN_PATTERN, type CasHolds } from './contract';

const field =
  'rounded-cp border border-cp-border bg-cp-card px-3 py-2 text-sm text-cp-text focus:border-cp-accent focus:outline-none';

interface CasSetupFormProps {
  /** Present when editing: the PAN is typed again, never shown. */
  current?: { panLast4: string; holds: CasHolds; hasDob: boolean } | null;
  onSaved: (r: { panChanged: boolean }) => void;
  onCancel?: () => void;
}

/**
 * One PAN per CapitalPulse user. An HUF, a spouse or a parent gets their own
 * CapitalPulse account; their statements in this inbox are skipped.
 */
export function CasSetupForm({ current, onSaved, onCancel }: CasSetupFormProps) {
  const [pan, setPan] = useState('');
  const [dob, setDob] = useState('');
  const [holds, setHolds] = useState<CasHolds>(current?.holds ?? 'both');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const normalized = pan.replace(/\s+/g, '').toUpperCase();
  const valid = PAN_PATTERN.test(normalized);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      const r = await casService.saveCasIdentity({ pan: normalized, holds, ...(dob ? { dob } : {}) });
      setPan('');
      setDob('');
      onSaved(r);
    } catch (err: unknown) {
      setError(friendlyError(err, "Couldn't save. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="rounded-cp border border-cp-border bg-cp-canvas p-4" data-testid="cas-setup">
      <p className="text-sm text-cp-text">
        CDSL, NSDL, CAMS and KFintech email a Consolidated Account Statement (CAS) with every share and mutual fund held
        under one PAN. CapitalPulse reads those PDFs from your connected Gmail, or from files you upload.
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-cp-muted">
        <li>The PAN opens the statements (they are locked with it). It is stored encrypted and never shown again.</li>
        <li>
          Only statements for this PAN are read. If an HUF, a spouse or a parent shares your inbox, their statements are
          skipped; they can add their own CapitalPulse account.
        </li>
        <li>No AI reads your statements.</li>
      </ul>
      {current ? (
        <p className="mt-3 text-xs text-cp-muted">
          Saved PAN ends in <strong>{current.panLast4}</strong>. Type it again to change the other details. A different PAN
          removes everything imported for the old one.
        </p>
      ) : null}
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-xs text-cp-muted">
          PAN
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="ABCDE1234F"
            value={pan}
            onChange={(e) => setPan(e.target.value)}
            className={`${field} font-mono uppercase`}
            aria-invalid={pan.length > 0 && !valid}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-cp-muted">
          Date of birth (optional)
          <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className={field} />
          <span className="text-[11px]">Some statements use PAN + date of birth as the password.</span>
        </label>
        <label className="flex flex-col gap-1 text-xs text-cp-muted">
          What do you hold?
          <select value={holds} onChange={(e) => setHolds(e.target.value as CasHolds)} className={field}>
            <option value="both">Shares in demat and mutual funds</option>
            <option value="demat">Shares in demat only</option>
            <option value="mf">Mutual funds only (no demat)</option>
            <option value="unknown">Not sure</option>
          </select>
        </label>
      </div>
      {pan.length > 0 && !valid ? <p className="mt-2 text-xs text-cp-loss">A PAN looks like ABCDE1234F.</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={busy} disabled={!valid}>
          Save
        </Button>
        {onCancel ? (
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-cp-loss">
          {error}
        </p>
      ) : null}
    </form>
  );
}
