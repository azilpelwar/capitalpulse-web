/**
 * AI-written insights.
 *
 * Backend contract (its `src/agent/insights/smart.ts`):
 *   POST /insights/smart { page, topic, currency, items, savedOnly? } -> SmartInsightsResponse
 *
 * The page sends the facts it already worked out (a "fact pack"); a model
 * picks the few that matter, connects them and suggests a next step. The
 * model never writes a number: its text carries marks such as `{v3}`, and the
 * answer says which value each mark stands for. The page prints those values
 * with its own formatters, so "hide amounts" masks them like any other amount.
 *
 * `status: 'none'`, a missing endpoint and any error all mean the same thing
 * to the page: keep the rule-based insights.
 */
import { apiRequest } from '@/lib/api/client';

export type FactValueType = 'money' | 'percent' | 'count' | 'number' | 'date' | 'text';

export interface FactValue {
  /** What the value is, in a few words ("spent last month"). */
  label: string;
  type: FactValueType;
  value: number | string;
  /** ISO currency of a money value. */
  currency?: string;
  /**
   * True when the value moves with market prices or exchange rates alone. Such
   * values do not count as a change that is worth new insights before the
   * saved ones are a day old.
   */
  volatile?: boolean;
}

export interface FactItem {
  /** Stable id (letters, digits and `_ - . :`). A rule's fact uses its insight id. */
  id: string;
  /** Rule or fact kind, lower-case words joined by `_`. */
  kind: string;
  /** One line of plain words about the item. */
  note: string;
  /** True for a rule that fired; false for background the model may draw on. */
  flagged: boolean;
  /** True when the whole item exists or changes only because prices moved. */
  volatile?: boolean;
  values: FactValue[];
}

export type FactTopic = 'investments' | 'spending' | 'general';

export interface FactPack {
  /** Free label of the page ("overview"). A new page needs no backend change. */
  page: string;
  topic: FactTopic;
  currency: string;
  items: FactItem[];
}

export interface SmartValue {
  type: FactValueType;
  value: number | string;
  currency?: string;
}

export interface SmartInsight {
  /** The first item it is about. */
  itemId: string;
  kind: string;
  /** Every item it draws on. */
  itemIds: string[];
  title: string;
  body: string;
  step: string | null;
  values: Record<string, SmartValue>;
}

export interface SmartInsightsResponse {
  status: 'ready' | 'stale' | 'none';
  reason?: string;
  generatedAt: string | null;
  insights: SmartInsight[];
  /** Only on a `savedOnly` call: a normal call would write new insights now. */
  refreshDue?: boolean;
}

export const SMART_INSIGHTS_PATH = '/insights/smart';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

function normalizeInsight(raw: unknown): SmartInsight | null {
  if (!isRecord(raw)) return null;
  const { itemId, kind, title, body } = raw;
  if (typeof itemId !== 'string' || typeof kind !== 'string' || typeof title !== 'string' || typeof body !== 'string') return null;
  if (!itemId || !kind || !title.trim() || !body.trim()) return null;
  const values: Record<string, SmartValue> = {};
  if (isRecord(raw.values)) {
    for (const [ref, value] of Object.entries(raw.values)) {
      if (!isRecord(value) || typeof value.type !== 'string') continue;
      if (typeof value.value !== 'number' && typeof value.value !== 'string') continue;
      values[ref] = {
        type: value.type as FactValueType,
        value: value.value,
        ...(typeof value.currency === 'string' ? { currency: value.currency } : {}),
      };
    }
  }
  const itemIds = Array.isArray(raw.itemIds) ? raw.itemIds.filter((id): id is string => typeof id === 'string') : [];
  return {
    itemId,
    kind,
    itemIds: itemIds.includes(itemId) ? itemIds : [itemId, ...itemIds],
    title,
    body,
    step: typeof raw.step === 'string' && raw.step.trim() ? raw.step : null,
    values,
  };
}

/** Coerce the API answer; anything unexpected becomes "no AI insights". */
export function normalizeSmartInsights(raw: unknown): SmartInsightsResponse {
  const record = isRecord(raw) ? raw : {};
  const status = record.status === 'ready' || record.status === 'stale' ? record.status : 'none';
  const insights = Array.isArray(record.insights)
    ? record.insights.map(normalizeInsight).filter((insight): insight is SmartInsight => insight !== null)
    : [];
  return {
    status,
    ...(typeof record.reason === 'string' ? { reason: record.reason } : {}),
    generatedAt: typeof record.generatedAt === 'string' ? record.generatedAt : null,
    insights: status === 'none' ? [] : insights,
    ...(record.refreshDue === true ? { refreshDue: true } : {}),
  };
}

export const NO_SMART_INSIGHTS: SmartInsightsResponse = { status: 'none', generatedAt: null, insights: [] };

/**
 * Never throws (except when aborted): a failure is "no AI insights".
 *
 * `savedOnly`: answer at once with what the server has stored, never waiting
 * for a model; `refreshDue` in the answer says a normal call would write new
 * insights.
 */
export async function getSmartInsights(
  pack: FactPack,
  options: { savedOnly?: boolean; signal?: AbortSignal } = {},
): Promise<SmartInsightsResponse> {
  const { savedOnly = false, signal } = options;
  try {
    const res = await apiRequest<unknown>(SMART_INSIGHTS_PATH, {
      method: 'POST',
      body: savedOnly ? { ...pack, savedOnly: true } : pack,
      signal,
      fallbackMessage: 'Failed to load insights',
    });
    return normalizeSmartInsights(res);
  } catch (error: unknown) {
    if (signal?.aborted) throw error;
    return NO_SMART_INSIGHTS;
  }
}
