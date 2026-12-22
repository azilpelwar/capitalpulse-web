/**
 * Gmail bank alerts and statement import endpoints. Thin wrappers over apiRequest.
 */
import { apiRequest } from '@/lib/api/client';
import type {
  GmailEmailPreview,
  GmailFieldMapping,
  GmailReview,
  GmailSenderSuggestion,
  GmailReviewGroup,
  GmailSelection,
  GmailStatus,
  GmailSyncResult,
  PdfJobStatus,
  SpendingAccount,
  StatementAccountInput,
  StatementImportResult,
  StatementRow,
} from '@/features/gmail/contract';
import type { CsvShape } from '@/features/gmail/bankProfiles';
import type { CsvMapping } from '@/features/gmail/statementCsv';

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

/** Senders in the user's Gmail that look like this bank (headers only, nothing stored). */
export async function findGmailSenders(bankId: string, words?: string): Promise<GmailSenderSuggestion[]> {
  const params = new URLSearchParams({ bank: bankId });
  if (words) params.set('q', words);
  const res = await apiRequest<{ senders: GmailSenderSuggestion[] }>(`/gmail/senders?${params.toString()}`, {
    fallbackMessage: "Couldn't search your Gmail",
  });
  return required(res, "Couldn't search your Gmail").senders;
}

export async function syncGmail(): Promise<GmailSyncResult> {
  const res = await apiRequest<GmailSyncResult>('/gmail/sync', {
    method: 'POST',
    fallbackMessage: "Couldn't check Gmail",
  });
  return required(res, "Couldn't check Gmail");
}

export async function getGmailReview(): Promise<GmailReview> {
  const res = await apiRequest<GmailReview>('/gmail/review', {
    fallbackMessage: "Couldn't load emails to review",
  });
  const body = required(res, "Couldn't load emails to review");
  return { total: body.total ?? 0, groups: Array.isArray(body.groups) ? body.groups : [] };
}

/** One review email with its candidate fields (fetched from Gmail on request, never stored). */
export async function getGmailReviewPreview(id: string): Promise<GmailEmailPreview> {
  const res = await apiRequest<GmailEmailPreview>(`/gmail/review/${encodeURIComponent(id)}/preview`, {
    fallbackMessage: "Couldn't load this email",
  });
  return required(res, "Couldn't load this email");
}

/** Save which value is which for this sender + subject pattern; the group is re-read. */
export async function mapGmailReview(
  id: string,
  mapping: GmailFieldMapping,
): Promise<{ parsed: number; remaining: number }> {
  const res = await apiRequest<{ parsed: number; remaining: number }>(`/gmail/review/${encodeURIComponent(id)}/map`, {
    method: 'POST',
    body: mapping,
    fallbackMessage: "Couldn't save the mapping",
  });
  return required(res, "Couldn't save the mapping");
}

/**
 * Clear every email in a group. remember=true also ignores future emails like
 * these; false dismisses only the ones there now.
 */
export async function ignoreGmailReviewGroup(
  group: Pick<GmailReviewGroup, 'sender' | 'subjectKey'>,
  remember: boolean,
): Promise<number> {
  const res = await apiRequest<{ updated: number }>('/gmail/review/groups/ignore', {
    method: 'POST',
    body: { sender: group.sender, subjectKey: group.subjectKey, remember },
    fallbackMessage: "Couldn't update these emails",
  });
  return required(res, "Couldn't update these emails").updated;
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

export interface SavedCsvMapping {
  formatKey: string;
  bankName: string;
  mapping: CsvMapping;
}

export async function listCsvMappings(): Promise<SavedCsvMapping[]> {
  const res = await apiRequest<{ mappings: SavedCsvMapping[] }>('/spending/statements/mappings', {
    fallbackMessage: "Couldn't load saved column mappings",
  });
  return required(res, "Couldn't load saved column mappings").mappings;
}

export async function saveCsvMapping(formatKey: string, bankName: string, mapping: CsvMapping): Promise<void> {
  await apiRequest<{ saved: boolean }>('/spending/statements/mappings', {
    method: 'PUT',
    body: { formatKey, bankName, mapping },
    fallbackMessage: "Couldn't save the column mapping",
  });
}

/** Sends header names and masked shapes only (see features/gmail/bankProfiles.ts). */
export async function suggestCsvMapping(headers: string[], shapes: CsvShape[]): Promise<CsvMapping> {
  const res = await apiRequest<{ mapping: CsvMapping }>('/spending/statements/map-columns', {
    method: 'POST',
    body: { headers, shapes },
    fallbackMessage: "Couldn't work out the columns",
  });
  return required(res, "Couldn't work out the columns").mapping;
}

export const gmailService = {
  listCsvMappings,
  saveCsvMapping,
  suggestCsvMapping,
  getGmailStatus,
  getGmailAuthUrl,
  connectGmail,
  updateGmailBanks,
  findGmailSenders,
  syncGmail,
  getGmailReview,
  ignoreGmailReviewGroup,
  getGmailReviewPreview,
  mapGmailReview,
  disconnectGmail,
  listSpendingAccounts,
  importStatement,
  uploadStatementPdf,
  getStatementPdfJob,
};
