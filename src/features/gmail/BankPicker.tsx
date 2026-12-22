import { useState } from 'react';
import type { GmailBankId, GmailBankOption, GmailSelection } from './contract';

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const MAX_EXTRA = 10;

interface BankPickerProps {
  catalog: GmailBankOption[];
  value: GmailSelection;
  onChange: (next: GmailSelection) => void;
  disabled?: boolean;
}

const COUNTRY: Record<string, string | undefined> = { CA: 'Canada', IN: 'India', US: 'United States' };

/**
 * Pick the banks whose alert emails to read. Only these senders are searched,
 * so nothing else in the inbox is touched. "Other bank" takes a sender address.
 */
export function BankPicker({ catalog, value, onChange, disabled }: BankPickerProps) {
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState<string | null>(null);

  const toggle = (id: GmailBankId) => {
    const banks = value.banks.includes(id) ? value.banks.filter((b) => b !== id) : [...value.banks, id];
    onChange({ ...value, banks });
  };

  const addSender = () => {
    const s = draft.trim().toLowerCase();
    if (!EMAIL.test(s)) {
      setDraftError('Enter the address your bank sends alerts from, like alerts@yourbank.com.');
      return;
    }
    if (value.extraSenders.length >= MAX_EXTRA) {
      setDraftError(`Up to ${MAX_EXTRA} extra addresses.`);
      return;
    }
    setDraftError(null);
    setDraft('');
    if (!value.extraSenders.includes(s)) onChange({ ...value, extraSenders: [...value.extraSenders, s] });
  };

  const countries = [...new Set(catalog.map((b) => b.country))];

  return (
    <div className="space-y-4">
      {countries.map((country) => (
        <fieldset key={country}>
          <legend className="mb-2 text-[13px] font-medium text-cp-muted">{COUNTRY[country] ?? country}</legend>
          <div className="flex flex-wrap gap-2">
            {catalog
              .filter((b) => b.country === country)
              .map((b) => {
                const checked = value.banks.includes(b.id);
                return (
                  <label
                    key={b.id}
                    className={`flex cursor-pointer items-center gap-2 rounded-cp border px-3 py-2 text-sm transition-colors ${
                      checked ? 'border-cp-accent text-cp-text' : 'border-cp-border text-cp-muted hover:border-cp-border-strong'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => toggle(b.id)}
                      className="accent-cp-accent"
                    />
                    <span>{b.name}</span>
                    {b.knownSenders === false ? (
                      <span className="text-[11px] text-cp-muted" title="After connecting, you pick this bank's alert emails in your Gmail once.">
                        (find sender)
                      </span>
                    ) : !b.parser ? (
                      <span className="text-[11px] text-cp-muted" title="Emails are collected for review until CapitalPulse can read this bank's format.">
                        (review)
                      </span>
                    ) : null}
                  </label>
                );
              })}
          </div>
        </fieldset>
      ))}

      <div>
        <label htmlFor="gmail-extra-sender" className="mb-2 block text-[13px] font-medium text-cp-muted">
          Other bank: alert sender address
        </label>
        <div className="flex gap-2">
          <input
            id="gmail-extra-sender"
            type="email"
            value={draft}
            disabled={disabled}
            placeholder="alerts@yourbank.com"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addSender();
              }
            }}
            className="min-w-0 flex-1 rounded-cp border border-cp-border bg-cp-canvas px-3 py-2 text-sm text-cp-text placeholder:text-cp-muted focus:border-cp-accent focus:outline-none"
          />
          <button
            type="button"
            onClick={addSender}
            disabled={disabled}
            className="rounded-cp border border-cp-border px-3 py-2 text-sm text-cp-text hover:border-cp-border-strong"
          >
            Add
          </button>
        </div>
        {draftError ? (
          <p role="alert" className="mt-1 text-xs text-cp-loss">
            {draftError}
          </p>
        ) : null}
        {value.extraSenders.length > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-2" aria-label="Other senders">
            {value.extraSenders.map((s) => (
              <li key={s} className="flex items-center gap-1 rounded-md border border-cp-border px-2 py-1 text-xs text-cp-text">
                {s}
                <button
                  type="button"
                  aria-label={`Remove ${s}`}
                  disabled={disabled}
                  onClick={() => onChange({ ...value, extraSenders: value.extraSenders.filter((x) => x !== s) })}
                  className="text-cp-muted hover:text-cp-text"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="mt-2 text-xs leading-relaxed text-cp-muted">
          Emails from other senders are collected for review until CapitalPulse can read their format.
        </p>
      </div>
    </div>
  );
}
