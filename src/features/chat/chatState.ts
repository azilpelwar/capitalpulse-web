import {
  isKnownStreamErrorCode,
  type ActionType,
  type ChartPayload,
  type ChatPageContext,
  type StopReason,
  type StreamErrorCode,
  type StreamEvent,
} from '@/features/chat/contract';
import {
  ChartNormalizeError,
  normalizeChart,
} from '@/features/chat/charts/normalizeChart';
import type { ChatStreamEvent } from '@/services/chat';

const GENERIC_ERROR_NOTICE = 'Something went wrong. Try again.';

export type TextSegment = {
  kind: 'text';
  text: string;
};

export type ChartSegment = {
  kind: 'chart';
  chart: ChartPayload;
};

/** Stream chart missing chartId/type — render ChartErrorFallback in order. */
export type ChartErrorSegment = {
  kind: 'chart_error';
  title: string;
  asOf: string;
};

export type PendingActionSegment = {
  kind: 'pending_action';
  pendingActionId: string;
  actionType: ActionType | (string & {});
  summary: string;
  expiresAt: string;
};

export type AssistantSegment =
  | TextSegment
  | ChartSegment
  | ChartErrorSegment
  | PendingActionSegment;

function chartErrorMeta(raw: unknown): { title: string; asOf: string } {
  if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
    const record = raw as Record<string, unknown>;
    const title =
      typeof record.title === 'string' && record.title.trim().length > 0
        ? record.title.trim()
        : 'Chart';
    const asOf =
      typeof record.asOf === 'string' ? record.asOf.trim() : '';
    return { title, asOf };
  }
  return { title: 'Chart', asOf: '' };
}

/** Page 3 known values plus open string so unknown statuses still render. */
export type ToolTraceStatus = 'running' | 'ok' | 'error' | (string & {});

export type ToolTraceRow = {
  toolCallId: string;
  name: string;
  label: string;
  status: ToolTraceStatus;
  ms?: number;
};

export type AssistantStatus =
  | 'streaming'
  | 'done'
  | 'stopped'
  | 'connection_lost'
  | 'error';

export type StreamErrorInfo = {
  code: StreamErrorCode;
  message: string;
};

export type UsageInfo = {
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
};

export type UserMessage = {
  id: string;
  role: 'user';
  text: string;
  createdAt: number;
  /** What was open when the question was asked ("Asked on Spending · ..."). */
  context?: ChatPageContext;
};

export type AssistantMessage = {
  id: string;
  role: 'assistant';
  status: AssistantStatus;
  segments: AssistantSegment[];
  toolTrace: ToolTraceRow[];
  streamError?: StreamErrorInfo;
  stopReason?: StopReason;
  usage?: UsageInfo;
  notice?: string;
  /** Original user text for this turn (used by retry). */
  requestText: string;
  /**
   * Per-run counter keyed with `id` for UI state (e.g. tool-trace toggle).
   * Starts at 0; bumped by `resetAssistantForRetry`.
   */
  attempt: number;
  createdAt: number;
};

export type ChatUiMessage = UserMessage | AssistantMessage;

export type ChatTurnState = {
  conversationId?: string;
  messageId?: string;
  model?: string;
  lastSeq: number;
  assistant: AssistantMessage;
};

export function createAssistantMessage(
  id: string,
  requestText: string,
  createdAt: number = Date.now(),
): AssistantMessage {
  return {
    id,
    role: 'assistant',
    status: 'streaming',
    segments: [],
    toolTrace: [],
    requestText,
    attempt: 0,
    createdAt,
  };
}

export function createTurnState(
  assistant: AssistantMessage,
  conversationId?: string,
): ChatTurnState {
  return {
    conversationId,
    // Backend numbers from 0 (`meta` is seq 0). 0 would drop that event.
    lastSeq: -1,
    assistant,
  };
}

function isKnownStreamType(type: string): type is StreamEvent['type'] {
  switch (type) {
    case 'meta':
    case 'text_delta':
    case 'tool_start':
    case 'tool_end':
    case 'chart':
    case 'pending_action':
    case 'heartbeat':
    case 'usage':
    case 'error':
    case 'done':
      return true;
    default:
      return false;
  }
}

function asStreamEvent(event: ChatStreamEvent): StreamEvent | null {
  if (!isKnownStreamType(event.type)) {
    return null;
  }
  return event as StreamEvent;
}

function appendText(assistant: AssistantMessage, text: string): AssistantMessage {
  const segments = [...assistant.segments];
  const last = segments[segments.length - 1];
  if (last?.kind === 'text') {
    segments[segments.length - 1] = { kind: 'text', text: last.text + text };
  } else {
    segments.push({ kind: 'text', text });
  }
  return { ...assistant, segments };
}

function upsertToolStart(
  assistant: AssistantMessage,
  row: { toolCallId: string; name: string; label: string },
): AssistantMessage {
  const toolTrace = [...assistant.toolTrace];
  const index = toolTrace.findIndex((item) => item.toolCallId === row.toolCallId);
  if (index === -1) {
    toolTrace.push({
      toolCallId: row.toolCallId,
      name: row.name,
      label: row.label,
      status: 'running',
    });
  } else {
    const existing = toolTrace[index]!;
    toolTrace[index] = {
      ...existing,
      name: row.name,
      label: row.label,
      status: existing.status === 'running' ? 'running' : existing.status,
    };
  }
  return { ...assistant, toolTrace };
}

function upsertToolEnd(
  assistant: AssistantMessage,
  row: { toolCallId: string; status: ToolTraceStatus; ms: number },
): AssistantMessage {
  const toolTrace = [...assistant.toolTrace];
  const index = toolTrace.findIndex((item) => item.toolCallId === row.toolCallId);
  if (index === -1) {
    toolTrace.push({
      toolCallId: row.toolCallId,
      name: '',
      label: '',
      status: row.status,
      ms: row.ms,
    });
  } else {
    toolTrace[index] = {
      ...toolTrace[index]!,
      status: row.status,
      ms: row.ms,
    };
  }
  return { ...assistant, toolTrace };
}

/** Map done.stopReason; unknown values (incl. tool_use) → end_turn. */
function normalizeStopReason(stopReason: string): StopReason {
  switch (stopReason) {
    case 'end_turn':
    case 'max_tokens':
    case 'content_filtered':
    case 'error':
      return stopReason;
    default:
      return 'end_turn';
  }
}

function noticeForStreamError(code: string, message: string): string {
  if (isKnownStreamErrorCode(code) && message.trim().length > 0) {
    return message;
  }
  return GENERIC_ERROR_NOTICE;
}

/**
 * Apply one NDJSON stream event to the current turn.
 * Unknown types are ignored; seq ≤ lastSeq is dropped.
 */
export function reduceStreamEvent(
  state: ChatTurnState,
  rawEvent: ChatStreamEvent,
): ChatTurnState {
  if (typeof rawEvent.seq !== 'number' || rawEvent.seq <= state.lastSeq) {
    return state;
  }

  const event = asStreamEvent(rawEvent);
  if (!event) {
    return { ...state, lastSeq: rawEvent.seq };
  }

  const base: ChatTurnState = { ...state, lastSeq: event.seq };

  switch (event.type) {
    case 'meta':
      return {
        ...base,
        conversationId: event.conversationId,
        messageId: event.messageId,
        model: event.model,
      };
    case 'text_delta':
      return {
        ...base,
        assistant: appendText(base.assistant, event.text),
      };
    case 'tool_start':
      return {
        ...base,
        assistant: upsertToolStart(base.assistant, {
          toolCallId: event.toolCallId,
          name: event.name,
          label: event.label,
        }),
      };
    case 'tool_end':
      return {
        ...base,
        assistant: upsertToolEnd(base.assistant, {
          toolCallId: event.toolCallId,
          status: event.status,
          ms: event.ms,
        }),
      };
    case 'chart': {
      // Missing id|type → inline fallback in stream order (#19). GET /chart
      // still keeps the previous chart via ChartNormalizeError in fetchChart.
      let chart: ChartPayload;
      try {
        chart = normalizeChart(event.chart);
      } catch (error) {
        if (error instanceof ChartNormalizeError) {
          const meta = chartErrorMeta(event.chart);
          return {
            ...base,
            assistant: {
              ...base.assistant,
              segments: [
                ...base.assistant.segments,
                {
                  kind: 'chart_error',
                  title: meta.title,
                  asOf: meta.asOf,
                },
              ],
            },
          };
        }
        throw error;
      }
      return {
        ...base,
        assistant: {
          ...base.assistant,
          segments: [
            ...base.assistant.segments,
            { kind: 'chart', chart },
          ],
        },
      };
    }
    case 'pending_action': {
      // De-dupe by pendingActionId so a repeat updates the existing card (#23).
      const nextSegment = {
        kind: 'pending_action' as const,
        pendingActionId: event.pendingActionId,
        actionType: event.actionType,
        summary: event.summary,
        expiresAt: event.expiresAt,
      };
      const segments = [...base.assistant.segments];
      const existingIndex = segments.findIndex(
        (segment) =>
          segment.kind === 'pending_action' &&
          segment.pendingActionId === event.pendingActionId,
      );
      if (existingIndex >= 0) {
        segments[existingIndex] = nextSegment;
      } else {
        segments.push(nextSegment);
      }
      return {
        ...base,
        assistant: {
          ...base.assistant,
          segments,
        },
      };
    }
    case 'heartbeat':
      return base;
    case 'usage':
      return {
        ...base,
        assistant: {
          ...base.assistant,
          usage: {
            inputTokens: event.inputTokens,
            outputTokens: event.outputTokens,
            costUsd: event.costUsd,
          },
        },
      };
    case 'error': {
      const code = String(event.code);
      const message = typeof event.message === 'string' ? event.message : '';
      return {
        ...base,
        assistant: {
          ...base.assistant,
          streamError: { code, message },
          // Unknown codes must not break the stream; fall back to generic notice.
          notice: noticeForStreamError(code, message),
        },
      };
    }
    case 'done': {
      const stopReason = normalizeStopReason(String(event.stopReason));
      const status: AssistantStatus = stopReason === 'error' ? 'error' : 'done';
      return {
        ...base,
        assistant: {
          ...base.assistant,
          status,
          stopReason,
          notice:
            status === 'error'
              ? base.assistant.notice ?? GENERIC_ERROR_NOTICE
              : base.assistant.notice,
        },
      };
    }
    default: {
      const _exhaustive: never = event;
      return _exhaustive;
    }
  }
}

export function markStopped(state: ChatTurnState): ChatTurnState {
  return {
    ...state,
    assistant: {
      ...state.assistant,
      status: 'stopped',
      notice: 'Stopped',
    },
  };
}

export function markConnectionLost(state: ChatTurnState): ChatTurnState {
  return {
    ...state,
    assistant: {
      ...state.assistant,
      status: 'connection_lost',
      notice: 'Connection lost',
    },
  };
}

export function resetAssistantForRetry(assistant: AssistantMessage): AssistantMessage {
  return {
    ...assistant,
    status: 'streaming',
    segments: [],
    toolTrace: [],
    streamError: undefined,
    stopReason: undefined,
    usage: undefined,
    notice: undefined,
    attempt: assistant.attempt + 1,
  };
}

export function assistantPlainText(assistant: AssistantMessage): string {
  return assistant.segments
    .filter((segment): segment is TextSegment => segment.kind === 'text')
    .map((segment) => segment.text)
    .join('');
}
