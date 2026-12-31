import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ApiError } from '@/lib/api/errors';
import type { CasStatus } from './contract';

const svc = vi.hoisted(() => ({
  getCasStatus: vi.fn(),
  saveCasIdentity: vi.fn(),
  deleteCasIdentity: vi.fn(),
  createCamsPassword: vi.fn(),
  saveOwnCamsPassword: vi.fn(),
  setCasAccountCoverage: vi.fn(),
  uploadCasStatement: vi.fn(),
  syncCasEmail: vi.fn(),
  dismissCasImport: vi.fn(),
}));
vi.mock('@/services/cas', () => ({ casService: svc }));

import { CasCard } from './CasCard';
import { ConnectionTable } from '@/features/connections/ConnectionTable';

// Synthetic identifier in the right shape.
const PAN = 'ABCDE1234F';

function status(over: Partial<CasStatus> = {}): CasStatus {
  return {
    identity: { panLast4: '234F', holds: 'both', hasDob: false, hasCamsPassword: false },
    gmail: { connected: true, needsReconnect: false, backfillDone: true },
    accounts: [
      { id: 1, kind: 'demat', depository: 'CDSL', brokerName: 'Example Broker', accountLast4: '1371', coveredBy: 'cas', suggested: null, lastStatementDate: '2026-11-30', holdings: 4 },
      { id: 2, kind: 'mf_folios', depository: null, brokerName: null, accountLast4: null, coveredBy: 'cas', suggested: null, lastStatementDate: '2026-11-30', holdings: 3 },
    ],
    imports: [],
    otherInvestorStatements: 2,
    running: false,
    lastStatementDate: '2026-11-30',
    attention: [],
    ...over,
  };
}

const renderCard = (onChanged = vi.fn()) =>
  render(
    <ConnectionTable label="t">
      <CasCard onChanged={onChanged} />
    </ConnectionTable>,
  );

const open = () => fireEvent.click(screen.getByText('India investments'));

describe('CasCard', () => {
  afterEach(() => vi.clearAllMocks());

  it('renders nothing while the feature is off', async () => {
    svc.getCasStatus.mockRejectedValue(new ApiError('x', { status: 404 }));
    const { container } = renderCard();
    await waitFor(() => expect(svc.getCasStatus).toHaveBeenCalled());
    expect(container.querySelector('[data-testid="cas-card"]')).toBeNull();
  });

  it('saves the PAN in capitals, only when it has the right shape, and asks nothing about holdings', async () => {
    svc.getCasStatus.mockResolvedValue(status({ identity: null, accounts: [], gmail: { connected: false, needsReconnect: false, backfillDone: false } }));
    svc.saveCasIdentity.mockResolvedValue({ saved: true, panChanged: false });
    const onChanged = vi.fn();
    renderCard(onChanged);
    await screen.findByText('India investments');
    open();
    const input = screen.getByLabelText('PAN');
    fireEvent.change(input, { target: { value: 'abcd1234' } });
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    fireEvent.change(input, { target: { value: ' abcde1234f ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.queryByLabelText('What do you hold?')).toBeNull();
    await waitFor(() => expect(svc.saveCasIdentity).toHaveBeenCalledWith({ pan: PAN }));
    expect(onChanged).toHaveBeenCalledWith(expect.stringContaining('Connect Gmail or upload'));
  });

  it('shows accounts masked and the skipped-statement count, never the PAN', async () => {
    svc.getCasStatus.mockResolvedValue(status());
    renderCard();
    await screen.findByText('India investments');
    open();
    expect(screen.getByText('Example Broker ••1371 (CDSL)')).toBeInTheDocument();
    expect(screen.getByText('Mutual fund folios')).toBeInTheDocument();
    expect(screen.getByText(/2 statements in your inbox for another PAN/)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(PAN);
  });

  it('asks the user to confirm a Kite-matching account and sends the choice', async () => {
    const pending = status({
      attention: ['confirm_accounts'],
      accounts: [{ id: 9, kind: 'demat', depository: 'CDSL', brokerName: 'Example Broker', accountLast4: '0001', coveredBy: 'pending', suggested: 'kite', lastStatementDate: null, holdings: 2 }],
    });
    svc.getCasStatus.mockResolvedValue(pending);
    svc.setCasAccountCoverage.mockResolvedValue(undefined);
    renderCard();
    // Opens by itself because it needs the user.
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, Kite covers it' }));
    await waitFor(() => expect(svc.setCasAccountCoverage).toHaveBeenCalledWith(9, 'kite'));
  });

  it('offers "Kite covers this" only where Kite holds some of the account, and asks when most of it is in Kite', async () => {
    const acc = (id: number, last4: string, over: object) =>
      ({ id, kind: 'demat' as const, depository: 'CDSL', brokerName: `Broker ${id}`, accountLast4: last4, coveredBy: 'cas' as const, suggested: null, lastStatementDate: '2026-09-30', holdings: 5, ...over });
    svc.getCasStatus.mockResolvedValue(
      status({
        attention: ['kite_overlap'],
        accounts: [
          acc(1, '0001', { kiteOverlap: 0.9, kiteQuestion: true }),
          acc(2, '0002', { kiteOverlap: null, kiteQuestion: false }),
          acc(3, '0003', { brokerName: null, coveredBy: 'kite' }),
        ],
      }),
    );
    svc.setCasAccountCoverage.mockResolvedValue(undefined);
    renderCard();
    // Opens by itself: the shares may be counted twice until the user answers.
    expect(await screen.findByText(/may be counted twice/)).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'India accounts' });
    const rows = within(list).getAllByRole('listitem');
    expect(within(rows[0]!).getByRole('button', { name: 'Kite covers this' })).toBeInTheDocument();
    // Kite holds none of this account: leaving it to Kite would only remove its shares from the totals.
    expect(within(rows[1]!).queryByRole('button')).toBeNull();
    // A broker name the statement didn't give in full is not shown as a wrong name.
    expect(rows[2]).toHaveTextContent('Demat account ••0003');
    expect(within(rows[2]!).getByRole('button', { name: 'Import from statement' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'No, import from statement' }));
    await waitFor(() => expect(svc.setCasAccountCoverage).toHaveBeenCalledWith(1, 'cas'));
  });

  it('tells unopened emails apart, and sets aside the ones a newer statement replaces', async () => {
    const mail = (id: string, over: object) =>
      ({ id, source: 'gmail' as const, issuer: null, status: 'wrong_password', errorCode: 'WRONG_PASSWORD', periodFrom: null, periodTo: null, receivedAt: null, createdAt: '2026-12-31T10:00:00Z', fileName: null, accounts: 0, positions: 0, ...over });
    svc.getCasStatus.mockResolvedValue(
      status({
        supersededStatements: 12,
        imports: [
          mail('up', { source: 'upload', issuer: 'CAMS', status: 'imported', errorCode: null, periodTo: '2026-12-30' }),
          mail('new', { senderDomain: 'camsonline.com', receivedAt: '2026-12-31T08:00:00Z', superseded: false }),
          mail('old1', { senderDomain: 'kfintech.com', receivedAt: '2023-03-25T08:00:00Z', superseded: true }),
          mail('old2', { senderDomain: 'camsonline.com', receivedAt: '2022-07-08T08:00:00Z', superseded: true }),
        ],
      }),
    );
    svc.dismissCasImport.mockResolvedValue(undefined);
    renderCard();
    await screen.findByText('India investments');
    open();
    const recent = screen.getByRole('list', { name: 'Recent statements', hidden: true });
    expect(within(recent).getAllByRole('listitem', { hidden: true }).map((li) => li.textContent)).toEqual([
      'CAMS to Dec 30, 2026Imported',
      "Email from camsonline.com · received Dec 31, 2026Couldn't open: password neededDismiss",
    ]);
    const older = screen.getByTestId('cas-superseded');
    expect(older).toHaveTextContent("12 older emails couldn't be opened. Nothing to do");
    expect(within(older).getByText('Email from kfintech.com · received Mar 25, 2023')).toBeInTheDocument();
    fireEvent.click(within(older).getByRole('button', { name: 'Dismiss Email from camsonline.com · received Jul 8, 2022', hidden: true }));
    await waitFor(() => expect(svc.dismissCasImport).toHaveBeenCalledWith('old2'));
  });

  it('creates a CAMS password and shows it once', async () => {
    svc.getCasStatus.mockResolvedValue(status());
    svc.createCamsPassword.mockResolvedValue('Kx7pQ2m9a#');
    renderCard();
    await screen.findByText('India investments');
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Create CAMS password' }));
    expect(await screen.findByTestId('cams-password')).toHaveTextContent('Kx7pQ2m9a#');
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith('Kx7pQ2m9a#');
    expect(screen.getByRole('link', { name: /Open CAMS/ })).toHaveAttribute('target', '_blank');
  });

  it('saves the user’s own CAMS password only when CAMS would accept it, then checks email', async () => {
    svc.getCasStatus.mockResolvedValue(status());
    svc.saveOwnCamsPassword.mockResolvedValue(undefined);
    svc.syncCasEmail.mockResolvedValue(undefined);
    renderCard();
    await screen.findByText('India investments');
    open();
    const input = screen.getByLabelText('Or save the password you used on CAMS');
    fireEvent.change(input, { target: { value: 'nodigits#' } });
    expect(screen.getByRole('button', { name: 'Save password' })).toBeDisabled();
    expect(screen.getByText(/8-15 letters and digits/)).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'Mine2026#' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
    await waitFor(() => expect(svc.saveOwnCamsPassword).toHaveBeenCalledWith('Mine2026#'));
    await waitFor(() => expect(svc.syncCasEmail).toHaveBeenCalled());
  });

  it('uploads a PDF with its password', async () => {
    svc.getCasStatus.mockResolvedValue(status());
    svc.uploadCasStatement.mockResolvedValue({ importId: 'i1' });
    const onChanged = vi.fn();
    renderCard(onChanged);
    await screen.findByText('India investments');
    open();
    const file = new File(['%PDF-1.7'], 'cas.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Statement (PDF, up to 4 MB)'), { target: { files: [file] } });
    fireEvent.change(screen.getByLabelText('Password (if not your PAN)'), { target: { value: 'Secret1#' } });
    fireEvent.click(screen.getByRole('button', { name: 'Upload' }));
    await waitFor(() =>
      expect(svc.uploadCasStatement).toHaveBeenCalledWith({ fileName: 'cas.pdf', dataBase64: btoa('%PDF-1.7'), password: 'Secret1#' }),
    );
    expect(onChanged).toHaveBeenCalledWith(expect.stringContaining('Statement uploaded'));
  });

  it('lets a statement that could not be opened be dismissed, but not one that imported', async () => {
    const row = (id: string, st: string) => ({
      id, source: 'gmail' as const, issuer: 'CDSL', status: st, errorCode: null, periodFrom: null, periodTo: '2026-10-31',
      receivedAt: '2026-11-02T08:00:00Z', createdAt: '2026-11-02T08:00:00Z', fileName: null, accounts: 0, positions: 0,
    });
    svc.getCasStatus.mockResolvedValue(status({ imports: [row('i1', 'wrong_password'), row('i2', 'imported')] }));
    svc.dismissCasImport.mockResolvedValue(undefined);
    renderCard();
    await screen.findByText('India investments');
    open();
    // The list sits in a closed <details>, so it is looked up as hidden.
    const list = await screen.findByRole('list', { name: 'Recent statements', hidden: true });
    const buttons = within(list).getAllByRole('button', { name: /^Dismiss/, hidden: true });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]!);
    await waitFor(() => expect(svc.dismissCasImport).toHaveBeenCalledWith('i1'));
  });

  it('names funds a newer statement leaves out, and a statement that does not add up', async () => {
    svc.getCasStatus.mockResolvedValue(
      status({
        attention: ['statement_mismatch', 'unconfirmed_funds'],
        mismatchedAccounts: [1],
        unconfirmedFunds: [{ name: 'Example Balanced Fund', units: 70, value: 700, lastSeen: '2025-06-30' }],
      }),
    );
    renderCard();
    const funds = await screen.findByTestId('cas-unconfirmed');
    expect(funds).toHaveTextContent('1 fund is not in your newest statement');
    expect(funds).toHaveTextContent('still counted');
    expect(funds).toHaveTextContent('Example Balanced Fund · last listed Jun 30, 2025');
    expect(screen.getByTestId('cas-mismatch')).toHaveTextContent("doesn't add up to the total printed on it");
  });

  it('explains what to do when no CAS email arrives', async () => {
    svc.getCasStatus.mockResolvedValue(status({ accounts: [], lastStatementDate: null, attention: ['no_statements_found'] }));
    renderCard();
    // Opens by itself because it needs attention.
    expect(await screen.findByTestId('cas-no-email')).toHaveTextContent('No CAS emails found in your inbox');
  });
});
