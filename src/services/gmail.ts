/**
 * Gmail bank alerts and statement import endpoints. Thin wrappers over apiRequest.
 */
import { apiRequest } from '@/lib/api/client';
import type {
  GmailReviewItem,
  GmailSelection,
  GmailStatus,
  GmailSyncResult,
  PdfJobStatus,
  SpendingAccount,
  StatementAccountInput,
  StatementImportResult,
  StatementRow,
} from '@/features/gmail/contract';

function required<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message);
  return value;
}

export async function getGmailStatus(signal?: AbortSignal): Promise<GmailStatus> {
  const res = await apiRequest<GmailStatus>('/gmail/status', {
    signal,
    fallbackMessage: 'Failed to load Gmail status',
  });
  return required(res, 'Failed to load Gmail status');
}

/** Google consent URL for the chosen banks. The page then navigates there. */
export async function getGmailAuthUrl(selection: GmailSelection): Promise<string> {
  const res = await apiRequest<{ authUrl: string }>('/gmail/auth-url', {
    method: 'POST',
    body: selection,
    fallbackMessage: "Couldn't start the Gmail connection",
  });
  return required(res, "Couldn't start the Gmail connection").authUrl;
}

export async function connectGmail(code: string, state: string): Promise<GmailStatus> {
  const res = await apiRequest<GmailStatus>('/gmail/connect', {
    method: 'POST',
    body: { code, state },
    fallbackMessage: "Couldn't finish connecting Gmail",
  });
  return required(res, "Couldn't finish connecting Gmail");
}

export async function updateGmailBanks(selection: GmailSelection): Promise<GmailStatus> {
  const res = await apiRequest<GmailStatus>('/gmail/banks', {
    method: 'PUT',
    body: selection,
    fallbackMessage: "Couldn't save your banks",
  });
  return required(res, "Couldn't save your banks");
}

export async function syncGmail(): Promise<GmailSyncResult> {
  const res = await apiRequest<GmailSyncResult>('/gmail/sync', {
    method: 'POST',
    fallbackMessage: "Couldn't check Gmail",
  });
  return required(res, "Couldn't check Gmail");
}

export async function getGmailReview(): Promise<GmailReviewItem[]> {
  const res = await apiRequest<{ items: GmailReviewItem[] }>('/gmail/review', {
    fallbackMessage: "Couldn't load emails to review",
  });
  return required(res, "Couldn't load emails to review").items;
}

export async function dismissGmailReview(id: string): Promise<void> {
  await apiRequest<{ dismissed: boolean }>(`/gmail/review/${encodeURIComponent(id)}/dismiss`, {
    method: 'POST',
    fallbackMessage: "Couldn't dismiss the email",
  });
}

export async function disconnectGmail(deleteData: boolean): Promise<void> {
  await apiRequest<{ disconnected: boolean }>('/gmail/connection', {
    method: 'DELETE',
    query: { deleteData },
    fallbackMessage: "Couldn't disconnect Gmail",
  });
}

export async function listSpendingAccounts(): Promise<SpendingAccount[]> {
  const res = await apiRequest<{ accounts: SpendingAccount[] }>('/spending/accounts', {
    fallbackMessage: "Couldn't load your accounts",
  });
  return required(res, "Couldn't load your accounts").accounts;
}

export async function importStatement(
  account: StatementAccountInput,
  rows: StatementRow[],
): Promise<StatementImportResult> {
  const res = await apiRequest<StatementImportResult>('/spending/statements/import', {
    method: 'POST',
    body: { account, rows },
    fallbackMessage: "Couldn't import the statement",
  });
  return required(res, "Couldn't import the statement");
}

export async function uploadStatementPdf(fileName: string, dataBase64: string): Promise<string> {
  const res = await apiRequest<{ jobId: string }>('/spending/statements/pdf', {
    method: 'POST',
    body: { fileName, dataBase64 },
    fallbackMessage: "Couldn't upload the PDF",
  });
  return required(res, "Couldn't upload the PDF").jobId;
}

export async function getStatementPdfJob(jobId: string, signal?: AbortSignal): Promise<PdfJobStatus> {
  const res = await apiRequest<PdfJobStatus>(`/spending/statements/pdf/${encodeURIComponent(jobId)}`, {
    signal,
    fallbackMessage: "Couldn't read the PDF",
  });
  return required(res, "Couldn't read the PDF");
}

export const gmailService = {
  getGmailStatus,
  getGmailAuthUrl,
  connectGmail,
  updateGmailBanks,
  syncGmail,
  getGmailReview,
  dismissGmailReview,
  disconnectGmail,
  listSpendingAccounts,
  importStatement,
  uploadStatementPdf,
  getStatementPdfJob,
};
