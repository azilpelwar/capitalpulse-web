import type { GmailStatus } from './contract';

export const CATALOG: GmailStatus['catalog'] = [
  { id: 'rbc', name: 'RBC Royal Bank', country: 'CA', parser: true },
  { id: 'sbi', name: 'State Bank of India', country: 'IN', parser: true },
  { id: 'hdfc', name: 'HDFC Bank', country: 'IN', parser: false },
  { id: 'td', name: 'TD', country: 'CA', parser: false, knownSenders: false },
];

export function gmailStatus(over: Partial<GmailStatus> = {}): GmailStatus {
  return {
    enabled: true,
    connected: false,
    email: null,
    status: null,
    banks: [],
    extraSenders: [],
    lastSyncAt: null,
    lastSuccessAt: null,
    backfill: { status: 'pending', processed: 0 },
    counts: { parsed: 0, unmatched: 0, ignored: 0 },
    catalog: CATALOG,
    ...over,
  };
}
