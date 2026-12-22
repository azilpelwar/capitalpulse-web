/**
 * Turn GET /conversations/{id}/messages into chat UI messages.
 * Charts, tool trace, and a still-valid confirm card are restored (page 5 Writes).
 */
import { normalizeChart, ChartNormalizeError } from '@/features/chat/charts/normalizeChart';
import type {
  AssistantSegment,
  ChatUiMessage,
  ToolTraceRow,
} from '@/features/chat/chatState';
import type { ChartPayload, HistoryMessage, HistoryPendingAction } from '@/features/chat/contract';

function createdAtMs(value: string, fallback: number): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** True when the action has not reached expiresAt. */
export function isPendingActionRestorable(
  action: HistoryPendingAction,
  now: number,
): boolean {
  const expires = Date.parse(action.expiresAt);
  return Number.isFinite(expires) && expires > now;
}

function chartSegment(raw: unknown): AssistantSegment {
  try {
    const chart: ChartPayload = normalizeChart(raw);
    return { kind: 'chart', chart };
  } catch (error: unknown) {
    if (error instanceof ChartNormalizeError) {
      const record =
        typeof raw === 'object' && raw !== null
          ? (raw as { title?: unknown; asOf?: unknown })
          : {};
      const title =
        typeof record.title === 'string' && record.title.trim().length > 0
          ? record.title.trim()
          : 'Chart';
      const asOf = typeof record.asOf === 'string' ? record.asOf : '';
      return { kind: 'chart_error', title, asOf };
    }
    throw error;
  }
}

export function messagesFromHistory(
  messages: HistoryMessage[],
  now: number = Date.now(),
): ChatUiMessage[] {
  const ui: ChatUiMessage[] = [];
  let lastUserText = '';

  for (const message of messages) {
    const createdAt = createdAtMs(message.createdAt, now);
    if (message.role === 'user') {
      lastUserText = message.text;
      ui.push({
        id: message.id,
        role: 'user',
        text: message.text,
        createdAt,
        ...(message.context ? { context: message.context } : {}),
      });
      continue;
    }

    const segments: AssistantSegment[] = [];
    if (message.text.length > 0) {
      segments.push({ kind: 'text', text: message.text });
    }
    for (const chart of message.charts) {
      segments.push(chartSegment(chart));
    }
    if (
      message.pendingAction &&
      isPendingActionRestorable(message.pendingAction, now)
    ) {
      segments.push({
        kind: 'pending_action',
        pendingActionId: message.pendingAction.pendingActionId,
        actionType: message.pendingAction.actionType,
        summary: message.pendingAction.summary,
        expiresAt: message.pendingAction.expiresAt,
      });
    }

    const toolTrace: ToolTraceRow[] = message.toolTrace.map((row, index) => ({
      toolCallId: `${message.id}:tool:${index}`,
      name: row.name,
      label: row.label,
      status: row.status,
    }));

    ui.push({
      id: message.id,
      role: 'assistant',
      status: 'done',
      // Persisted turns finished normally. The list payload has no stopReason.
      stopReason: 'end_turn',
      segments,
      toolTrace,
      requestText: lastUserText,
      attempt: 0,
      createdAt,
    });
  }

  return ui;
}
