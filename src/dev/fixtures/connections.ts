/** Invented linked accounts for the DEV preview. Institutions and people are made up. */
import type { ApiInstitution } from '@/features/connections/catalog';
import type { CasStatus } from '@/features/cas/contract';
import type { GmailStatus } from '@/features/gmail/contract';
import type { CaptureReviewItem, CaptureTokenInfo } from '@/features/iphone/contract';
import type { QuestradeStatus } from '@/features/questrade/contract';
import type { BrokerStatusResponse, PlaidInstitutionsResponse } from '@/types/broker';
import { json, type FixtureRequest } from '@/dev/fixtureFetch';
import { isoTimeAgo } from '@/dev/fixtures/dates';
import { logo } from '@/dev/fixtures/publicInstitutions';

const institution = (
  row: Partial<ApiInstitution> & Pick<ApiInstitution, 'id' | 'name' | 'group' | 'method'>,
): ApiInstitution => ({
  country: 'CA',
  aliases: [],
  hint: null,
  fallback: null,
  statementProfile: null,
  statementSteps: [],
  statementNote: null,
  gmail: false,
  gmailParser: false,
  logoUrl: null,
  ...row,
});

export const CATALOG: ApiInstitution[] = [
  // One bank with a logo and one without, so both the image and the initial show where a card or account is listed.
  institution({ id: 'northgate', name: 'Northgate Bank', group: 'ca-banks', method: 'plaid-spending', aliases: ['northgate visa'], logoUrl: logo('#1f6feb', 'circle') }),
  institution({ id: 'juniper', name: 'Juniper Card Services', group: 'ca-banks', method: 'plaid-spending', statementSteps: ['Sign in on a computer.', 'Open Statements and choose CSV.'] }),
  institution({ id: 'tidewater', name: 'Tidewater Credit Union', group: 'ca-banks', method: 'plaid-spending' }),
  institution({ id: 'saffron', name: 'Saffron National Bank', group: 'in-banks', method: 'alerts', country: 'IN', gmail: true, gmailParser: true }),
  institution({ id: 'monsoon', name: 'Monsoon Bank', group: 'in-banks', method: 'alerts', country: 'IN', gmail: true }),
  institution({ id: 'maple', name: 'Maple Brokerage', group: 'brokers', method: 'plaid-investments', aliases: ['tfsa', 'rrsp'] }),
  institution({ id: 'harbour', name: 'Harbour Direct Investing', group: 'brokers', method: 'plaid-investments' }),
  institution({ id: 'kite-sample', name: 'Sample India Broker', group: 'brokers', method: 'kite', country: 'IN', hint: "You'll sign in on the broker's own page." }),
];

/** GET /connections/catalog */
export const catalogFixture = () => ({ institutions: CATALOG });

/** GET /broker/status */
export function brokerStatusFixture({ scenario }: FixtureRequest): BrokerStatusResponse {
  if (scenario === 'empty') return { brokers: {} };
  return {
    brokers: {
      kite: { connected: true, lastSyncAt: isoTimeAgo(7), userName: 'Alex Morgan', connectedAt: isoTimeAgo(24 * 60) },
      plaid: { connected: true, lastSyncAt: isoTimeAgo(6) },
    },
  };
}

const PLAID: PlaidInstitutionsResponse = {
  institutions: [
    {
      item_id: 'item-maple',
      institution_name: 'Maple Brokerage',
      purpose: 'investments',
      last_synced: isoTimeAgo(6),
      status: 'active',
      accounts: [
        { name: 'TFSA', type: 'investment', subtype: 'tfsa', mask: '1182' },
        { name: 'RRSP', type: 'investment', subtype: 'rrsp', mask: '1190' },
      ],
    },
    {
      item_id: 'item-harbour',
      institution_name: 'Harbour Direct Investing',
      purpose: 'investments',
      last_synced: isoTimeAgo(30),
      status: 'login_required',
      accounts: [{ name: 'Non-registered', type: 'investment', subtype: 'brokerage', mask: '5521' }],
    },
    {
      item_id: 'item-northgate',
      institution_name: 'Northgate Bank',
      purpose: 'spending',
      last_synced: isoTimeAgo(3),
      status: 'active',
      accounts: [
        { name: 'Cashback Visa', type: 'credit', subtype: 'credit card', mask: '4410' },
        { name: 'Everyday Chequing', type: 'depository', subtype: 'checking', mask: '0042' },
      ],
    },
    {
      item_id: 'item-juniper',
      institution_name: 'Juniper Card Services',
      purpose: 'spending',
      last_synced: isoTimeAgo(4),
      status: 'active',
      accounts: [{ name: 'Rewards Mastercard', type: 'credit', subtype: 'credit card', mask: '8821' }],
    },
  ],
  disconnected: [
    {
      ref: 'gone-1',
      institution_name: 'Tidewater Credit Union',
      purpose: 'spending',
      connected_at: isoTimeAgo(24 * 200),
      disconnected_at: isoTimeAgo(24 * 30),
    },
  ],
};

/** POST /plaid { action } */
export function plaidFixture({ body, scenario }: FixtureRequest): unknown {
  const action = (body as { action?: string } | undefined)?.action;
  switch (action) {
    case 'get_institutions':
      return scenario === 'empty' ? { institutions: [], disconnected: [] } : PLAID;
    case 'create_link_token':
      return json({ message: 'Plaid Link is not available in the preview.' }, 400);
    case 'sync_holdings':
    case 'sync_all':
      return { success: true, holdingsSynced: 9, total_holdings_synced: 9, message: 'Synced (preview).' };
    default:
      return { success: true, message: 'Done (preview).' };
  }
}

/** GET /questrade/status */
export const questradeStatusFixture = (): QuestradeStatus => ({
  connected: false,
  needsReconnect: false,
  lastSyncAt: null,
  holdings: 0,
});

/** GET /cas/status */
export function casStatusFixture({ scenario }: FixtureRequest): CasStatus {
  const none: CasStatus = {
    identity: null,
    gmail: { connected: false, needsReconnect: false, backfillDone: false },
    accounts: [],
    imports: [],
    otherInvestorStatements: 0,
    running: false,
    lastStatementDate: null,
    attention: [],
  };
  if (scenario === 'empty') return none;
  return {
    ...none,
    identity: { panLast4: '234F', holds: 'both', hasDob: true, hasCamsPassword: true },
    accounts: [
      { id: 1, kind: 'mf_folios', depository: null, brokerName: null, accountLast4: null, coveredBy: 'cas', suggested: null, lastStatementDate: isoTimeAgo(24 * 9).slice(0, 10), holdings: 1 },
      { id: 2, kind: 'demat', depository: 'CDSL', brokerName: 'Sample India Broker', accountLast4: '7741', coveredBy: 'kite', suggested: null, lastStatementDate: isoTimeAgo(24 * 9).slice(0, 10), holdings: 3 },
    ],
    imports: [
      { id: 'imp-1', source: 'upload', issuer: 'CAMS', status: 'imported', errorCode: null, periodFrom: null, periodTo: isoTimeAgo(24 * 9).slice(0, 10), receivedAt: isoTimeAgo(24 * 9), createdAt: isoTimeAgo(24 * 9), fileName: 'cas-sample.pdf', accounts: 2, positions: 4 },
      // Old emails that never opened: a newer statement replaces them, so they are set aside.
      ...[400, 610].map((days, n) => ({ id: `imp-old-${n}`, source: 'gmail' as const, issuer: null, status: 'wrong_password', errorCode: 'WRONG_PASSWORD', periodFrom: null, periodTo: null, receivedAt: isoTimeAgo(24 * days), createdAt: isoTimeAgo(24 * 9), fileName: null, accounts: 0, positions: 0, senderDomain: n ? 'fundregistrar.example' : 'statements.example', superseded: true })),
    ],
    supersededStatements: 2,
    lastStatementDate: isoTimeAgo(24 * 9).slice(0, 10),
  };
}

/** GET /gmail/status. Gmail alerts are parked: report "not enabled, not connected". */
export const gmailStatusFixture = (): GmailStatus => ({
  enabled: false,
  connected: false,
  email: null,
  status: null,
  banks: [],
  extraSenders: [],
  lastSyncAt: null,
  lastSuccessAt: null,
  backfill: { status: 'done', processed: 0 },
  counts: { parsed: 0, unmatched: 0, ignored: 0 },
  catalog: [],
  disconnected: null,
});

/** GET /spending/capture-tokens */
export function captureTokensFixture({ scenario }: FixtureRequest): { tokens: CaptureTokenInfo[]; shortcutUrl: string | null } {
  if (scenario === 'empty') return { tokens: [], shortcutUrl: null };
  return {
    tokens: [{ id: 'cap-1', label: "Alex's iPhone", createdAt: isoTimeAgo(24 * 14), lastUsedAt: isoTimeAgo(5) }],
    shortcutUrl: null,
  };
}

/** GET /spending/capture/review */
export const captureReviewFixture = (): { items: CaptureReviewItem[] } => ({ items: [] });
