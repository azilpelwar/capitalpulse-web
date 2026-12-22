/**
 * Chat API contract types (plain TypeScript).
 *
 * Source of truth: Notion page 3 ("API Contract"). When page 3 and Backend's
 * `portfolio-ai-backend/src/agent/contract.ts` differ, page 3 wins.
 *
 * Diff 1 (StopReason): page 3 uses
 * `'end_turn' | 'max_tokens' | 'content_filtered' | 'error'`.
 * `tool_use` is not valid in `done` (tracked backend #11).
 *
 * Diff 2 (ApiError.error): page 3 adds optional
 * `decision?: 'confirmed' | 'cancelled'` and
 * `result?: { outcome: ConfirmOutcome; summary: string } | null`
 * for `ACTION_ALREADY_DECIDED` (decided on page 3 §2a / backend #26).
 */

export type DisplayCurrency = 'USD' | 'CAD' | 'INR';

export type ActionType =
  | 'add_to_watchlist'
  | 'remove_from_watchlist'
  | 'save_memory'
  | 'forget_memory';

/**
 * Final `done.stopReason` values (page 3 / backend #11).
 * `tool_use` is never a final value and must not appear here.
 * Runtime payloads may still send other strings; the client treats unknowns as `end_turn`.
 */
export type StopReason = 'end_turn' | 'max_tokens' | 'content_filtered' | 'error';

/**
 * Known stream `error.code` values (page 3). Backend keeps `code` as a plain string,
 * so the open type below also accepts any other string without rejecting the event.
 */
export type KnownStreamErrorCode =
  | 'TURN_TIMEOUT'
  | 'MODEL_ERROR'
  | 'TOOL_LIMIT'
  | 'INTERNAL';

/** Open error code: known literals for autocomplete, any string accepted. */
export type StreamErrorCode = KnownStreamErrorCode | (string & {});

export type KnownPreStreamErrorCode =
  | 'INVALID_INPUT'
  | 'UNAUTHORIZED'
  | 'CONVERSATION_NOT_FOUND'
  | 'USAGE_LIMIT'
  | 'CHAT_DISABLED'
  | 'UNKNOWN_SYMBOL'
  | 'AMBIGUOUS_SYMBOL';

/** Open pre-stream error code: known literals for autocomplete, any string accepted. */
export type PreStreamErrorCode = KnownPreStreamErrorCode | (string & {});

export function isKnownStreamErrorCode(code: string): code is KnownStreamErrorCode {
  switch (code) {
    case 'TURN_TIMEOUT':
    case 'MODEL_ERROR':
    case 'TOOL_LIMIT':
    case 'INTERNAL':
      return true;
    default:
      return false;
  }
}

/** Page-3 chart kinds; open so unknown kinds still render by `type`. */
export type KnownChartKind =
  | 'net_worth'
  | 'holding_price'
  | 'holding_value'
  | 'allocation'
  | 'holdings_bar'
  | 'fx_rate'
  | 'net_worth_vs_benchmark';

export type ChartKind = KnownChartKind | (string & {});

/** Page-3 chart types; open so unknown types get a fallback card. */
export type KnownChartType = 'line' | 'bar' | 'pie';

export type ChartType = KnownChartType | (string & {});

/** Page-3 ranges; open so unknown ranges leave no button pressed. */
export type KnownChartRange = '1W' | '1M' | '3M' | '6M' | '1Y';

export type ChartRange = KnownChartRange | (string & {});

/** Page-3 value formats; unknown → treat as currency at render time. */
export type KnownValueFormat = 'currency' | 'percent';

export type ValueFormat = KnownValueFormat | (string & {});

/** page 3; matches backend contract.ts. Unions stay open (Flagged for Ankur). */
export type KnownChartErrorCode = 'INVALID_INPUT' | 'UNKNOWN_SYMBOL';

export type ChartErrorCode = KnownChartErrorCode | (string & {});

/** page 3; matches backend contract.ts. Unions stay open (Flagged for Ankur). */
export type GetChartQuery = {
  kind: string;
  range?: string;
  symbol?: string;
  groupBy?: string;
  /** Spending charts (spending_by_category, spending_by_merchant, spending_trend). */
  period?: string;
  from?: string;
  to?: string;
  months?: number;
  category?: string;
  merchant?: string;
  /** IANA time zone, so "this month" means the user's month. */
  tz?: string;
};

/**
 * Page 3 confirm outcomes; open union so unknown outcomes still render.
 * Known literals are unchanged from page 3.
 */
export type ConfirmOutcome =
  | 'added'
  | 'removed'
  | 'already_exists'
  | 'not_found'
  | 'saved'
  | 'forgotten'
  | (string & {});

/** Client-sent only; keep closed. */
export type ConfirmDecision = 'confirm' | 'cancel';

/**
 * Page 3 confirm statuses; open union so unknown 200 statuses map to failed.
 * Known literals are unchanged from page 3.
 */
export type ConfirmStatus = 'confirmed' | 'cancelled' | (string & {});

export type SeriesPoint = {
  x: string;
  y: number;
  /**
   * Comparison value for the same x. net_worth_vs_benchmark: benchmark %.
   * Spending charts: the previous period's amount, when history reaches it.
   */
  b?: number;
};

// page 3; matches backend contract.ts. Unions stay open (Flagged for Ankur).
export type ChartPayload = {
  chartId: string;
  kind: ChartKind;
  type: ChartType;
  title: string;
  range: ChartRange | null;
  rangeOptions: ChartRange[];
  params: {
    symbol?: string;
    groupBy?: string;
    /** Spending charts: what GET /chart needs to build the same chart again. */
    period?: string;
    from?: string;
    to?: string;
    months?: number;
    /** Category key (built-in or the user's own). */
    category?: string;
    merchant?: string;
  };
  defaultCurrency: DisplayCurrency | (string & {});
  /** Page 3 keys USD/CAD/INR; unknown keys are shown by their key. */
  series: Record<string, SeriesPoint[]>;
  valueFormat: ValueFormat;
  asOf: string;
  footnotes: string[];
};

/**
 * What the user had open when they asked: the page and a few labelled facts
 * (tab, period, filters, the selected item). Labels only, never amounts.
 */
export type ChatPageContext = {
  page: 'overview' | 'holdings' | 'spending' | 'connections' | 'settings' | 'other';
  items: { label: string; value: string }[];
};

export type ChatRequest = {
  conversationId?: string;
  message: string;
  displayCurrency?: DisplayCurrency;
  context?: ChatPageContext;
  /** IANA time zone of this device, so spending answers use the user's "today". */
  timezone?: string;
};

export type ConfirmResult = {
  outcome: ConfirmOutcome;
  summary: string;
};

// page 3; matches backend contract.ts. Unions stay open (Flagged for Ankur).
export type ConfirmRequest = {
  pendingActionId: string;
  decision: ConfirmDecision;
};

// page 3; matches backend contract.ts. Unions stay open (Flagged for Ankur).
export type ConfirmResponse = {
  status: ConfirmStatus;
  /** Present on confirm; null/omitted when cancelled. */
  result: ConfirmResult | null;
};

// page 3; matches backend contract.ts. Unions stay open (Flagged for Ankur).
export type GetChartResponse = {
  chart: ChartPayload;
};

export type ApiErrorBody = {
  error: {
    /** Backend publishes `code` as a plain string; do not validate strictly. */
    code: PreStreamErrorCode | StreamErrorCode | (string & {});
    message: string;
    resetAt?: string;
    /** Present only for ACTION_ALREADY_DECIDED (Diff 2). */
    decision?: ConfirmStatus;
    /** Present only for ACTION_ALREADY_DECIDED (Diff 2). null when cancelled. */
    result?: ConfirmResult | null;
  };
  requestId: string;
};

// page 3; matches backend contract.ts. Unions stay open (Flagged for Ankur).
export type MetaEvent = {
  type: 'meta';
  seq: number;
  conversationId: string;
  messageId: string;
  model: string;
};

export type TextDeltaEvent = {
  type: 'text_delta';
  seq: number;
  text: string;
};

// page 3; matches backend contract.ts. Unions stay open (Flagged for Ankur).
export type ToolStartEvent = {
  type: 'tool_start';
  seq: number;
  toolCallId: string;
  name: string;
  label: string;
};

// page 3; matches backend contract.ts. Unions stay open (Flagged for Ankur).
export type ToolEndEvent = {
  type: 'tool_end';
  seq: number;
  toolCallId: string;
  /** Page 3 lists `ok | error`; open union so unknown statuses still render. */
  status: 'ok' | 'error' | (string & {});
  ms: number;
};

// page 3; matches backend contract.ts. Unions stay open (Flagged for Ankur).
export type ChartEvent = {
  type: 'chart';
  seq: number;
  chart: ChartPayload;
};

// page 3; matches backend contract.ts. Unions stay open (Flagged for Ankur).
export type PendingActionEvent = {
  type: 'pending_action';
  seq: number;
  pendingActionId: string;
  /** Page 3 ActionType union, open so unknown types still render a generic card. */
  actionType: ActionType | (string & {});
  summary: string;
  expiresAt: string;
};

// page 3; matches backend contract.ts. Unions stay open (Flagged for Ankur).
export type HeartbeatEvent = {
  type: 'heartbeat';
  seq: number;
};

// page 3; matches backend contract.ts. Unions stay open (Flagged for Ankur).
export type UsageEvent = {
  type: 'usage';
  seq: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
};

// page 3; matches backend contract.ts. Unions stay open (Flagged for Ankur).
export type StreamErrorEvent = {
  type: 'error';
  seq: number;
  code: StreamErrorCode;
  message: string;
};

export type DoneEvent = {
  type: 'done';
  seq: number;
  /** Known StopReason values, or any other string (treated as end_turn). */
  stopReason: StopReason | (string & {});
};

export type StreamEvent =
  | MetaEvent
  | TextDeltaEvent
  | ToolStartEvent
  | ToolEndEvent
  | ChartEvent
  | PendingActionEvent
  | HeartbeatEvent
  | UsageEvent
  | StreamErrorEvent
  | DoneEvent;

/** Known POST /chat/confirm error codes (page 3). */
export type KnownConfirmErrorCode =
  | 'ACTION_NOT_FOUND'
  | 'ACTION_EXPIRED'
  | 'ACTION_ALREADY_DECIDED';

/**
 * GET /conversations item (page 3). Backend contract.ts does not publish
 * conversation or memory list types; these fields follow page 3.
 */
export type ConversationSummary = {
  id: string;
  title: string;
  updatedAt: string;
};

export type ConversationListResponse = {
  items: ConversationSummary[];
  /** Absent or null when there is no further page. */
  nextCursor: string | null;
};

/** Tool row on GET /conversations/{id}/messages (page 3). No raw tool blocks. */
export type HistoryToolTrace = {
  name: string;
  label: string;
  status: 'ok' | 'error' | (string & {});
};

/**
 * Optional confirm card restored with a history message (page 3 `pendingAction?`).
 * Same fields as a `pending_action` stream event, without `type` / `seq`.
 */
export type HistoryPendingAction = {
  pendingActionId: string;
  actionType: ActionType | (string & {});
  summary: string;
  expiresAt: string;
};

export type HistoryMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  charts: ChartPayload[];
  toolTrace: HistoryToolTrace[];
  pendingAction?: HistoryPendingAction;
  /** User messages: what was open when the question was asked. Older servers send none. */
  context?: ChatPageContext;
  createdAt: string;
};

export type ConversationMessagesResponse = {
  messages: HistoryMessage[];
};

/** GET /memories item (page 3, M8). */
export type MemoryItem = {
  id: string;
  text: string;
  createdAt: string;
};

export type MemoryListResponse = {
  items: MemoryItem[];
};
