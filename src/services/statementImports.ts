/**
 * Statement import batches: many files, reviewed before saving, undoable.
 * Thin wrappers over apiRequest.
 */
import { apiRequest } from '@/lib/api/client';
import type {
  AccountAnswer,
  AccountCoverage,
  AccountKind,
  DetectedAccountInput,
  ImportSummary,
  StatementImport,
} from '@/features/statements/contract';

function required<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message);
  return value;
}

const id = encodeURIComponent;

export async function listAccountKinds(): Promise<AccountKind[]> {
  const res = await apiRequest<{ kinds: AccountKind[] }>('/spending/account-kinds', {
    fallbackMessage: "Couldn't load the kinds of account",
  });
  return required(res, "Couldn't load the kinds of account").kinds;
}

export async function listImports(signal?: AbortSignal): Promise<{ imports: ImportSummary[]; coverage: AccountCoverage[] }> {
  const res = await apiRequest<{ imports: ImportSummary[]; coverage: AccountCoverage[] }>('/spending/imports', {
    signal,
    fallbackMessage: "Couldn't load your imported statements",
  });
  return required(res, "Couldn't load your imported statements");
}

export async function createImport(): Promise<string> {
  const res = await apiRequest<{ id: string }>('/spending/imports', {
    method: 'POST',
    fallbackMessage: "Couldn't start the import",
  });
  return required(res, "Couldn't start the import").id;
}

export async function getImport(importId: string, signal?: AbortSignal): Promise<StatementImport> {
  const res = await apiRequest<StatementImport>(`/spending/imports/${id(importId)}`, {
    signal,
    fallbackMessage: "Couldn't load the import",
  });
  return required(res, "Couldn't load the import");
}

export async function addCsvFile(importId: string, fileName: string, accounts: DetectedAccountInput[]): Promise<string> {
  const res = await apiRequest<{ fileId: string }>(`/spending/imports/${id(importId)}/files`, {
    method: 'POST',
    body: { fileName, format: 'csv', accounts },
    fallbackMessage: "Couldn't add the file",
  });
  return required(res, "Couldn't add the file").fileId;
}

/** `password` is sent once to open a locked PDF and is not kept. */
export async function addPdfFile(importId: string, fileName: string, dataBase64: string, password?: string): Promise<string> {
  const res = await apiRequest<{ fileId: string }>(`/spending/imports/${id(importId)}/files`, {
    method: 'POST',
    body: password ? { fileName, format: 'pdf', dataBase64, password } : { fileName, format: 'pdf', dataBase64 },
    fallbackMessage: "Couldn't upload the PDF",
  });
  return required(res, "Couldn't upload the PDF").fileId;
}

export async function removeFile(importId: string, fileId: string): Promise<void> {
  await apiRequest<{ removed: boolean }>(`/spending/imports/${id(importId)}/files/${id(fileId)}`, {
    method: 'DELETE',
    fallbackMessage: "Couldn't remove the file",
  });
}

export async function answerAccount(importId: string, partIds: string[], answer: AccountAnswer): Promise<void> {
  await apiRequest<{ saved: boolean }>(`/spending/imports/${id(importId)}/accounts`, {
    method: 'PUT',
    body: { partIds, ...answer },
    fallbackMessage: "Couldn't save your answer",
  });
}

export async function startPreview(importId: string): Promise<void> {
  await apiRequest<{ started: boolean }>(`/spending/imports/${id(importId)}/preview`, {
    method: 'POST',
    fallbackMessage: "Couldn't check the import",
  });
}

export async function startApply(importId: string): Promise<void> {
  await apiRequest<{ started: boolean }>(`/spending/imports/${id(importId)}/apply`, {
    method: 'POST',
    fallbackMessage: "Couldn't import the statements",
  });
}

export async function undoImport(importId: string): Promise<void> {
  await apiRequest<{ undone: boolean }>(`/spending/imports/${id(importId)}/undo`, {
    method: 'POST',
    fallbackMessage: "Couldn't undo the import",
  });
}

export async function changeAccountKind(accountId: string, kind: string): Promise<void> {
  await apiRequest<{ saved: boolean }>(`/spending/accounts/${id(accountId)}/kind`, {
    method: 'PUT',
    body: { kind },
    fallbackMessage: "Couldn't change the kind of account",
  });
}

export const statementImportService = {
  listAccountKinds,
  listImports,
  createImport,
  getImport,
  addCsvFile,
  addPdfFile,
  removeFile,
  answerAccount,
  startPreview,
  startApply,
  undoImport,
  changeAccountKind,
};
