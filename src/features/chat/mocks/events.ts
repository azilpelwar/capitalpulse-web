import type {
  DoneEvent,
  KnownStreamErrorCode,
  MetaEvent,
  StreamEvent,
} from '@/features/chat/contract';
import {
  allocationPieChart,
  emptySeriesChart,
  fxRateChart,
  holdingPriceChart,
  holdingsBarChart,
  largeInrChart,
  makePendingAction,
  netWorthChart,
  netWorthVsBenchmarkChart,
  singlePointChart,
  spendingByMerchantChart,
  spendingTrendChart,
} from '@/features/chat/mocks/fixtures';

/** Page-3 fixed tool labels used by mock scenarios. */
export const TOOL_LABELS = {
  get_portfolio_summary: 'Summarizing your portfolio',
  get_holdings: 'Reading your holdings',
  get_price_history: 'Fetching price history',
  get_net_worth_history: 'Loading net worth history',
  get_fx_rates: 'Checking exchange rates',
  get_transactions: 'Reading transactions',
  get_spending: 'Reading your spending',
  get_spending_trend: 'Reading spending by month',
  search_transactions: 'Searching transactions',
  get_watchlist: 'Reading your watchlist',
  propose: 'Preparing a change for you to confirm',
  render_chart: 'Drawing a chart',
  search_knowledge: 'Searching the help library',
} as const;

const META: MetaEvent = {
  type: 'meta',
  seq: 0,
  conversationId: 'conv-mock-0001',
  messageId: 'msg-mock-0001',
  model: 'mock-model',
};

function usage(seq: number): StreamEvent {
  return {
    type: 'usage',
    seq,
    inputTokens: 120,
    outputTokens: 80,
    costUsd: 0.0042,
  };
}

function done(seq: number, stopReason: DoneEvent['stopReason']): StreamEvent {
  return {
    type: 'done',
    seq,
    stopReason,
  };
}

/** Markdown answer with a heartbeat mid-stream. */
export const text: StreamEvent[] = [
  META,
  {
    type: 'text_delta',
    seq: 1,
    text: '# Portfolio snapshot\n\nHere is a **quick look** at your holdings:\n\n',
  },
  {
    type: 'text_delta',
    seq: 2,
    text: '- Cash is healthy\n- Equities are mixed\n- FX exposure is modest\n\n',
  },
  { type: 'heartbeat', seq: 3 },
  {
    type: 'text_delta',
    seq: 4,
    text:
      'Try `get_holdings` for details.\n\n' +
      '| Symbol | Weight |\n| --- | --- |\n| ACME | 12% |\n| BETA | 8% |\n\n' +
      '_Figures are illustrative only._',
  },
  usage(5),
  done(6, 'end_turn'),
];

/** Single tool call that succeeds. */
export const tools: StreamEvent[] = [
  META,
  {
    type: 'tool_start',
    seq: 1,
    toolCallId: 'tool-1',
    name: 'get_holdings',
    label: TOOL_LABELS.get_holdings,
  },
  {
    type: 'tool_end',
    seq: 2,
    toolCallId: 'tool-1',
    status: 'ok',
    ms: 42,
  },
  {
    type: 'text_delta',
    seq: 3,
    text: 'I read your holdings. ACME is your largest position.',
  },
  usage(4),
  done(5, 'end_turn'),
];

/** Two tools; ends arrive in reverse order; one errors. */
export const parallelTools: StreamEvent[] = [
  META,
  {
    type: 'tool_start',
    seq: 1,
    toolCallId: 'tool-a',
    name: 'get_holdings',
    label: TOOL_LABELS.get_holdings,
  },
  {
    type: 'tool_start',
    seq: 2,
    toolCallId: 'tool-b',
    name: 'get_fx_rates',
    label: TOOL_LABELS.get_fx_rates,
  },
  {
    type: 'tool_end',
    seq: 3,
    toolCallId: 'tool-b',
    status: 'error',
    ms: 18,
  },
  {
    type: 'tool_end',
    seq: 4,
    toolCallId: 'tool-a',
    status: 'ok',
    ms: 55,
  },
  {
    type: 'text_delta',
    seq: 5,
    text: 'Holdings loaded; FX rates were unavailable.',
  },
  usage(6),
  done(7, 'end_turn'),
];

const TOOL_LIMIT_NAMES = [
  'get_portfolio_summary',
  'get_holdings',
  'get_price_history',
  'get_net_worth_history',
  'get_fx_rates',
  'get_transactions',
  'search_transactions',
  'get_watchlist',
  'search_knowledge',
] as const;

/** Nine tool rows; the 9th ends with error. */
export const toolLimit: StreamEvent[] = (() => {
  const events: StreamEvent[] = [META];
  let seq = 1;
  for (let i = 0; i < TOOL_LIMIT_NAMES.length; i += 1) {
    const name = TOOL_LIMIT_NAMES[i]!;
    const toolCallId = `tool-limit-${i + 1}`;
    const label =
      name === 'search_knowledge'
        ? TOOL_LABELS.search_knowledge
        : TOOL_LABELS[name];
    events.push({
      type: 'tool_start',
      seq,
      toolCallId,
      name,
      label,
    });
    seq += 1;
    events.push({
      type: 'tool_end',
      seq,
      toolCallId,
      status: i === TOOL_LIMIT_NAMES.length - 1 ? 'error' : 'ok',
      ms: 10 + i,
    });
    seq += 1;
  }
  events.push({
    type: 'text_delta',
    seq,
    text: 'I hit the tool limit and answered with what I had.',
  });
  seq += 1;
  events.push(usage(seq));
  seq += 1;
  events.push(done(seq, 'end_turn'));
  return events;
})();

function chartScenario(
  chartPayload: typeof netWorthChart,
  text: string,
  messageId = 'msg-mock-0001',
): StreamEvent[] {
  return [
    {
      type: 'meta',
      seq: 0,
      conversationId: 'conv-mock-0001',
      messageId,
      model: 'mock-model',
    },
    {
      type: 'tool_start',
      seq: 1,
      toolCallId: 'tool-chart-1',
      name: 'render_chart',
      label: TOOL_LABELS.render_chart,
    },
    {
      type: 'tool_end',
      seq: 2,
      toolCallId: 'tool-chart-1',
      status: 'ok',
      ms: 33,
    },
    {
      type: 'chart',
      seq: 3,
      chart: chartPayload,
    },
    {
      type: 'text_delta',
      seq: 4,
      text,
    },
    usage(5),
    done(6, 'end_turn'),
  ];
}

/** Chart event with net_worth series in all currencies. */
export const chart: StreamEvent[] = chartScenario(
  netWorthChart,
  'Here is your net worth over the last three months.',
);

export const chartPie: StreamEvent[] = chartScenario(
  allocationPieChart,
  'Here is your allocation by sector.',
  'msg-mock-chart-pie',
);

export const chartBar: StreamEvent[] = chartScenario(
  holdingsBarChart,
  'Here are your top 10 holdings by value.',
  'msg-mock-chart-bar',
);

export const chartFx: StreamEvent[] = chartScenario(
  fxRateChart,
  'Here is the USD/INR rate over three months.',
  'msg-mock-chart-fx',
);

export const chartEmpty: StreamEvent[] = chartScenario(
  emptySeriesChart,
  'No history is available for this range yet.',
  'msg-mock-chart-empty',
);

export const chartSinglePoint: StreamEvent[] = chartScenario(
  singlePointChart,
  'Only one data point is available in this range.',
  'msg-mock-chart-single',
);

export const chartInrLarge: StreamEvent[] = chartScenario(
  largeInrChart,
  'Net worth in INR with crore-scale values.',
  'msg-mock-chart-inr',
);

export const chartBenchmark: StreamEvent[] = chartScenario(
  netWorthVsBenchmarkChart,
  'Here is net worth versus the benchmark.',
  'msg-mock-chart-benchmark',
);

/** text → line chart → text → pie → text */
/** "Why is Dining up?": the spending lookup, then the merchants and the months. */
export const chartSpending: StreamEvent[] = [
  {
    type: 'meta',
    seq: 0,
    conversationId: 'conv-mock-0001',
    messageId: 'msg-mock-chart-spending',
    model: 'mock-model',
  },
  {
    type: 'tool_start',
    seq: 1,
    toolCallId: 'tool-spending-1',
    name: 'get_spending',
    label: TOOL_LABELS.get_spending,
  },
  { type: 'tool_end', seq: 2, toolCallId: 'tool-spending-1', status: 'ok', ms: 41 },
  {
    type: 'tool_start',
    seq: 3,
    toolCallId: 'tool-spending-2',
    name: 'render_chart',
    label: TOOL_LABELS.render_chart,
  },
  { type: 'tool_end', seq: 4, toolCallId: 'tool-spending-2', status: 'ok', ms: 30 },
  {
    type: 'text_delta',
    seq: 5,
    text: 'Dining is higher than at this point last month, mostly from two places:\n\n',
  },
  { type: 'chart', seq: 6, chart: spendingByMerchantChart },
  {
    type: 'tool_start',
    seq: 7,
    toolCallId: 'tool-spending-3',
    name: 'render_chart',
    label: TOOL_LABELS.render_chart,
  },
  { type: 'tool_end', seq: 8, toolCallId: 'tool-spending-3', status: 'ok', ms: 27 },
  { type: 'text_delta', seq: 9, text: '\n\nMonth by month:\n\n' },
  { type: 'chart', seq: 10, chart: spendingTrendChart },
  { type: 'text_delta', seq: 11, text: '\n\nFigures are illustrative only.' },
  usage(12),
  done(13, 'end_turn'),
];

export const chartMulti: StreamEvent[] = [
  {
    type: 'meta',
    seq: 0,
    conversationId: 'conv-mock-0001',
    messageId: 'msg-mock-chart-multi',
    model: 'mock-model',
  },
  {
    type: 'text_delta',
    seq: 1,
    text: 'First, your net worth trend:\n\n',
  },
  {
    type: 'tool_start',
    seq: 2,
    toolCallId: 'tool-chart-multi-1',
    name: 'render_chart',
    label: TOOL_LABELS.render_chart,
  },
  {
    type: 'tool_end',
    seq: 3,
    toolCallId: 'tool-chart-multi-1',
    status: 'ok',
    ms: 28,
  },
  {
    type: 'chart',
    seq: 4,
    chart: netWorthChart,
  },
  {
    type: 'text_delta',
    seq: 5,
    text: '\n\nAnd here is allocation by sector:\n\n',
  },
  {
    type: 'tool_start',
    seq: 6,
    toolCallId: 'tool-chart-multi-2',
    name: 'render_chart',
    label: TOOL_LABELS.render_chart,
  },
  {
    type: 'tool_end',
    seq: 7,
    toolCallId: 'tool-chart-multi-2',
    status: 'ok',
    ms: 31,
  },
  {
    type: 'chart',
    seq: 8,
    chart: allocationPieChart,
  },
  {
    type: 'text_delta',
    seq: 9,
    text: '\n\nFigures are illustrative only.',
  },
  usage(10),
  done(11, 'end_turn'),
];

/** Extra chart fixtures shipped with the chart scenario pack. */
export const chartFixtures = {
  holdingPrice: holdingPriceChart,
  emptySeries: emptySeriesChart,
  singlePoint: singlePointChart,
  allocationPie: allocationPieChart,
  holdingsBar: holdingsBarChart,
  fxRate: fxRateChart,
  largeInr: largeInrChart,
  netWorthVsBenchmark: netWorthVsBenchmarkChart,
};

/** Pending action for add_to_watchlist. */
export function pendingAction(nowMs: number = Date.now()): StreamEvent[] {
  const pending = makePendingAction({
    expiresAt: new Date(nowMs + 10 * 60 * 1000).toISOString(),
  });
  return [
    META,
    {
      type: 'tool_start',
      seq: 1,
      toolCallId: 'tool-propose-1',
      name: 'propose_add_to_watchlist',
      label: TOOL_LABELS.propose,
    },
    {
      type: 'tool_end',
      seq: 2,
      toolCallId: 'tool-propose-1',
      status: 'ok',
      ms: 21,
    },
    {
      type: 'pending_action',
      seq: 3,
      ...pending,
    },
    {
      type: 'text_delta',
      seq: 4,
      text: 'I prepared a change for you to confirm.',
    },
    usage(5),
    done(6, 'end_turn'),
  ];
}

/** Pending action with an unknown actionType (generic card). */
export function pendingActionUnknown(nowMs: number = Date.now()): StreamEvent[] {
  const pending = makePendingAction({
    actionType: 'future_action_type',
    summary: 'Do a future action the client does not know yet.',
    pendingActionId: 'pending-action-unknown-1',
    expiresAt: new Date(nowMs + 10 * 60 * 1000).toISOString(),
  });
  return [
    {
      type: 'meta',
      seq: 0,
      conversationId: 'conv-mock-0001',
      messageId: 'msg-mock-unknown-action',
      model: 'mock-model',
    },
    {
      type: 'pending_action',
      seq: 1,
      ...pending,
    },
    {
      type: 'text_delta',
      seq: 2,
      text: 'Please confirm when ready.',
    },
    usage(3),
    done(4, 'end_turn'),
  ];
}

/** Several pending actions in one turn (page 5). */
export function pendingActionMulti(nowMs: number = Date.now()): StreamEvent[] {
  const expiresAt = new Date(nowMs + 10 * 60 * 1000).toISOString();
  return [
    META,
    {
      type: 'text_delta',
      seq: 1,
      text: 'I prepared a few changes for you to confirm.',
    },
    {
      type: 'pending_action',
      seq: 2,
      ...makePendingAction({
        actionType: 'add_to_watchlist',
        summary: 'Add DEMO to your watchlist so you can track it later.',
        pendingActionId: 'pending-action-multi-add',
        expiresAt,
      }),
    },
    {
      type: 'pending_action',
      seq: 3,
      ...makePendingAction({
        actionType: 'remove_from_watchlist',
        summary: 'Remove DEMO from your watchlist.',
        pendingActionId: 'pending-action-multi-remove',
        expiresAt,
      }),
    },
    {
      type: 'pending_action',
      seq: 4,
      ...makePendingAction({
        actionType: 'future_action_type',
        summary: 'Do a future action the client does not know yet.',
        pendingActionId: 'pending-action-multi-unknown',
        expiresAt,
      }),
    },
    {
      type: 'tool_start',
      seq: 5,
      toolCallId: 'tool-multi-1',
      name: 'get_watchlist',
      label: TOOL_LABELS.get_watchlist,
    },
    {
      type: 'tool_end',
      seq: 6,
      toolCallId: 'tool-multi-1',
      status: 'ok',
      ms: 12,
    },
    usage(7),
    done(8, 'end_turn'),
  ];
}

/** Pending action expiring in 20 seconds (countdown demo). */
export function pendingActionExpiring(nowMs: number = Date.now()): StreamEvent[] {
  const pending = makePendingAction({
    pendingActionId: 'pending-action-expiring-1',
    expiresAt: new Date(nowMs + 20_000).toISOString(),
  });
  return [
    META,
    {
      type: 'pending_action',
      seq: 1,
      ...pending,
    },
    {
      type: 'text_delta',
      seq: 2,
      text: 'This confirmation expires soon.',
    },
    usage(3),
    done(4, 'end_turn'),
  ];
}

/** Pending action already past expiry. */
export function pendingActionExpired(nowMs: number = Date.now()): StreamEvent[] {
  const pending = makePendingAction({
    pendingActionId: 'pending-action-expired-1',
    expiresAt: new Date(nowMs - 60_000).toISOString(),
  });
  return [
    META,
    {
      type: 'pending_action',
      seq: 1,
      ...pending,
    },
    {
      type: 'text_delta',
      seq: 2,
      text: 'This confirmation has already expired.',
    },
    usage(3),
    done(4, 'end_turn'),
  ];
}

/** Pending action with an unparseable expiresAt (D5). */
export function pendingActionBadExpiry(nowMs: number = Date.now()): StreamEvent[] {
  void nowMs;
  const pending = makePendingAction({
    pendingActionId: 'pending-action-bad-expiry-1',
    expiresAt: 'not-a-date',
  });
  return [
    META,
    {
      type: 'pending_action',
      seq: 1,
      ...pending,
    },
    {
      type: 'text_delta',
      seq: 2,
      text: 'Confirm when ready — expiry is unavailable.',
    },
    usage(3),
    done(4, 'end_turn'),
  ];
}

/** M8 sample: save_memory pending action. */
export function pendingActionMemory(nowMs: number = Date.now()): StreamEvent[] {
  const pending = makePendingAction({
    actionType: 'save_memory',
    summary: 'Remember that you prefer answers in INR.',
    pendingActionId: 'pending-action-memory-1',
    expiresAt: new Date(nowMs + 10 * 60 * 1000).toISOString(),
  });
  return [
    META,
    {
      type: 'tool_start',
      seq: 1,
      toolCallId: 'tool-propose-memory-1',
      name: 'propose_save_memory',
      label: TOOL_LABELS.propose,
    },
    {
      type: 'tool_end',
      seq: 2,
      toolCallId: 'tool-propose-memory-1',
      status: 'ok',
      ms: 15,
    },
    {
      type: 'pending_action',
      seq: 3,
      ...pending,
    },
    {
      type: 'text_delta',
      seq: 4,
      text: 'I can remember that preference if you confirm.',
    },
    usage(5),
    done(6, 'end_turn'),
  ];
}

/** max_tokens path: cut-short note as text_delta, no error event. */
export const maxTokens: StreamEvent[] = [
  META,
  {
    type: 'text_delta',
    seq: 1,
    text: 'Your portfolio looks balanced across three currencies. The largest',
  },
  {
    type: 'text_delta',
    seq: 2,
    text: '\n\n_(Answer was cut short. Ask me to continue.)_',
  },
  usage(3),
  done(4, 'max_tokens'),
];

/** content_filtered path: can't-help note as text_delta. */
export const contentFiltered: StreamEvent[] = [
  META,
  {
    type: 'text_delta',
    seq: 1,
    text: '*(I can\'t help with that one.)*',
  },
  usage(2),
  done(3, 'content_filtered'),
];

/** Stream error then done with stopReason error. */
export function streamError(code: KnownStreamErrorCode): StreamEvent[] {
  const messages: Record<KnownStreamErrorCode, string> = {
    TURN_TIMEOUT: 'This turn took too long. Try again.',
    MODEL_ERROR: 'The model failed on this turn. Try again.',
    TOOL_LIMIT: 'Too many tools were used on this turn.',
    INTERNAL: 'Something went wrong on the server. Try again.',
  };
  return [
    META,
    {
      type: 'text_delta',
      seq: 1,
      text: 'I started looking into that…',
    },
    {
      type: 'error',
      seq: 2,
      code,
      message: messages[code],
    },
    usage(3),
    done(4, 'error'),
  ];
}

/** Unknown stream error code — client must not reject; notice falls back to generic. */
export function streamErrorUnknown(code: string = 'FUTURE_ERROR_CODE'): StreamEvent[] {
  return [
    META,
    {
      type: 'text_delta',
      seq: 1,
      text: 'I started looking into that…',
    },
    {
      type: 'error',
      seq: 2,
      code,
      message: 'Server said something new.',
    },
    usage(3),
    done(4, 'error'),
  ];
}

/** Unknown stopReason — frontend treats as end_turn. */
export const unknownStopReason: StreamEvent[] = [
  META,
  {
    type: 'text_delta',
    seq: 1,
    text: 'Finished with an unexpected stop reason.',
  },
  usage(2),
  {
    type: 'done',
    seq: 3,
    // Fixture-only cast: unknown stopReason must be ignored as end_turn.
    stopReason: 'something_new' as DoneEvent['stopReason'],
  },
];

/**
 * Includes an unknown event type the client must ignore.
 * Typed loosely so the fixture can carry a future type.
 */
export const unknownEventType: StreamEvent[] = [
  META,
  {
    type: 'text_delta',
    seq: 1,
    text: 'Before the unknown event. ',
  },
  // Unknown type — cast at the fixture boundary only.
  { type: 'future_thing', seq: 2 } as unknown as StreamEvent,
  {
    type: 'text_delta',
    seq: 3,
    text: 'After the unknown event.',
  },
  usage(4),
  done(5, 'end_turn'),
];

/** Connection drop: meta + text, then stream closes with no done. */
export const connectionDrop: StreamEvent[] = [
  META,
  {
    type: 'text_delta',
    seq: 1,
    text: 'Partial answer before the connection dropped…',
  },
];

/**
 * Tool starts and stays running (no tool_end, no done).
 * Pair with mockFetch `holdOpen` (implied by `?mockChat=toolRunning`).
 */
export const toolRunning: StreamEvent[] = [
  META,
  {
    type: 'tool_start',
    seq: 1,
    toolCallId: 'tool-running-1',
    name: 'get_holdings',
    label: TOOL_LABELS.get_holdings,
  },
];

/** Tool start + some text, then stream closes (no tool_end, no done). */
export const toolDrop: StreamEvent[] = [
  META,
  {
    type: 'tool_start',
    seq: 1,
    toolCallId: 'tool-drop-1',
    name: 'get_holdings',
    label: TOOL_LABELS.get_holdings,
  },
  {
    type: 'text_delta',
    seq: 2,
    text: 'Still reading your holdings…',
  },
];

/** Two finished tools with multi-second durations for format checks. */
export const toolSlow: StreamEvent[] = [
  META,
  {
    type: 'tool_start',
    seq: 1,
    toolCallId: 'tool-slow-a',
    name: 'get_holdings',
    label: TOOL_LABELS.get_holdings,
  },
  {
    type: 'tool_start',
    seq: 2,
    toolCallId: 'tool-slow-b',
    name: 'get_fx_rates',
    label: TOOL_LABELS.get_fx_rates,
  },
  {
    type: 'tool_end',
    seq: 3,
    toolCallId: 'tool-slow-a',
    status: 'ok',
    ms: 1234,
  },
  {
    type: 'tool_end',
    seq: 4,
    toolCallId: 'tool-slow-b',
    status: 'ok',
    ms: 65000,
  },
  {
    type: 'text_delta',
    seq: 5,
    text: 'Both lookups finished.',
  },
  usage(6),
  done(7, 'end_turn'),
];

/** Tool error, then the model keeps answering with text. */
export const toolErrorThenText: StreamEvent[] = [
  META,
  {
    type: 'tool_start',
    seq: 1,
    toolCallId: 'tool-err-1',
    name: 'get_holdings',
    label: TOOL_LABELS.get_holdings,
  },
  {
    type: 'tool_end',
    seq: 2,
    toolCallId: 'tool-err-1',
    status: 'error',
    ms: 27,
  },
  {
    type: 'text_delta',
    seq: 3,
    text: 'Holdings data was unavailable. ',
  },
  {
    type: 'text_delta',
    seq: 4,
    text: 'I can still summarize what I know.',
  },
  usage(5),
  done(6, 'end_turn'),
];

/** Orphan tool_end with no matching tool_start. */
export const toolOrphanEnd: StreamEvent[] = [
  META,
  {
    type: 'tool_end',
    seq: 1,
    toolCallId: 'tool-orphan-1',
    status: 'ok',
    ms: 15,
  },
  {
    type: 'text_delta',
    seq: 2,
    text: 'Answer after an orphan tool_end.',
  },
  usage(3),
  done(4, 'end_turn'),
];

/** Unknown tool_end.status — client must render as warning. */
export const toolUnknownStatus: StreamEvent[] = [
  META,
  {
    type: 'tool_start',
    seq: 1,
    toolCallId: 'tool-unknown-1',
    name: 'get_holdings',
    label: TOOL_LABELS.get_holdings,
  },
  {
    type: 'tool_end',
    seq: 2,
    toolCallId: 'tool-unknown-1',
    // Fixture-only: unknown status must render as warning.
    status: 'skipped',
    ms: 11,
  },
  {
    type: 'text_delta',
    seq: 3,
    text: 'Continued after an unknown tool status.',
  },
  usage(4),
  done(5, 'end_turn'),
];

/** propose_* label only (no pending_action — that is #17). */
export const toolPropose: StreamEvent[] = [
  META,
  {
    type: 'tool_start',
    seq: 1,
    toolCallId: 'tool-propose-trace-1',
    name: 'propose_add_to_watchlist',
    label: TOOL_LABELS.propose,
  },
  {
    type: 'tool_end',
    seq: 2,
    toolCallId: 'tool-propose-trace-1',
    status: 'ok',
    ms: 19,
  },
  {
    type: 'text_delta',
    seq: 3,
    text: 'I prepared a change for you to confirm.',
  },
  usage(4),
  done(5, 'end_turn'),
];

const LONG_TOOL_LABEL =
  'Reading your holdings across every brokerage account and currency bucket so the summary stays accurate even when labels get unexpectedly long for layout checks';

/** Long label to verify wrapping at 375px (no truncation). */
export const toolLongLabel: StreamEvent[] = [
  META,
  {
    type: 'tool_start',
    seq: 1,
    toolCallId: 'tool-long-1',
    name: 'get_holdings',
    label: LONG_TOOL_LABEL,
  },
  {
    type: 'tool_end',
    seq: 2,
    toolCallId: 'tool-long-1',
    status: 'ok',
    ms: 40,
  },
  {
    type: 'text_delta',
    seq: 3,
    text: 'Done with the long-label tool.',
  },
  usage(4),
  done(5, 'end_turn'),
];

export type NamedScenario =
  | 'text'
  | 'tools'
  | 'parallelTools'
  | 'toolLimit'
  | 'chart'
  | 'chartPie'
  | 'chartBar'
  | 'chartFx'
  | 'chartEmpty'
  | 'chartSinglePoint'
  | 'chartInrLarge'
  | 'chartBenchmark'
  | 'chartMulti'
  | 'chartSpending'
  | 'pendingAction'
  | 'pendingActionUnknown'
  | 'pendingActionMulti'
  | 'pendingActionExpiring'
  | 'pendingActionExpired'
  | 'pendingActionBadExpiry'
  | 'pendingActionMemory'
  | 'maxTokens'
  | 'contentFiltered'
  | 'streamError:TURN_TIMEOUT'
  | 'streamError:MODEL_ERROR'
  | 'streamError:TOOL_LIMIT'
  | 'streamError:INTERNAL'
  | 'unknownStopReason'
  | 'unknownEventType'
  | 'connectionDrop'
  | 'toolRunning'
  | 'toolDrop'
  | 'toolSlow'
  | 'toolErrorThenText'
  | 'toolOrphanEnd'
  | 'toolUnknownStatus'
  | 'toolPropose'
  | 'toolLongLabel';

export function getScenarioEvents(name: NamedScenario, nowMs?: number): StreamEvent[] {
  switch (name) {
    case 'text':
      return text;
    case 'tools':
      return tools;
    case 'parallelTools':
      return parallelTools;
    case 'toolLimit':
      return toolLimit;
    case 'chart':
      return chart;
    case 'chartPie':
      return chartPie;
    case 'chartBar':
      return chartBar;
    case 'chartFx':
      return chartFx;
    case 'chartEmpty':
      return chartEmpty;
    case 'chartSinglePoint':
      return chartSinglePoint;
    case 'chartInrLarge':
      return chartInrLarge;
    case 'chartBenchmark':
      return chartBenchmark;
    case 'chartMulti':
      return chartMulti;
    case 'chartSpending':
      return chartSpending;
    case 'pendingAction':
      return pendingAction(nowMs);
    case 'pendingActionUnknown':
      return pendingActionUnknown(nowMs);
    case 'pendingActionMulti':
      return pendingActionMulti(nowMs);
    case 'pendingActionExpiring':
      return pendingActionExpiring(nowMs);
    case 'pendingActionExpired':
      return pendingActionExpired(nowMs);
    case 'pendingActionBadExpiry':
      return pendingActionBadExpiry(nowMs);
    case 'pendingActionMemory':
      return pendingActionMemory(nowMs);
    case 'maxTokens':
      return maxTokens;
    case 'contentFiltered':
      return contentFiltered;
    case 'streamError:TURN_TIMEOUT':
      return streamError('TURN_TIMEOUT');
    case 'streamError:MODEL_ERROR':
      return streamError('MODEL_ERROR');
    case 'streamError:TOOL_LIMIT':
      return streamError('TOOL_LIMIT');
    case 'streamError:INTERNAL':
      return streamError('INTERNAL');
    case 'unknownStopReason':
      return unknownStopReason;
    case 'unknownEventType':
      return unknownEventType;
    case 'connectionDrop':
      return connectionDrop;
    case 'toolRunning':
      return toolRunning;
    case 'toolDrop':
      return toolDrop;
    case 'toolSlow':
      return toolSlow;
    case 'toolErrorThenText':
      return toolErrorThenText;
    case 'toolOrphanEnd':
      return toolOrphanEnd;
    case 'toolUnknownStatus':
      return toolUnknownStatus;
    case 'toolPropose':
      return toolPropose;
    case 'toolLongLabel':
      return toolLongLabel;
    default: {
      const _exhaustive: never = name;
      return _exhaustive;
    }
  }
}

/** All named scenarios for ordering/coverage tests. */
export const ALL_SCENARIO_NAMES: NamedScenario[] = [
  'text',
  'tools',
  'parallelTools',
  'toolLimit',
  'chart',
  'chartPie',
  'chartBar',
  'chartFx',
  'chartEmpty',
  'chartSinglePoint',
  'chartInrLarge',
  'chartBenchmark',
  'chartMulti',
  'chartSpending',
  'pendingAction',
  'pendingActionUnknown',
  'pendingActionMulti',
  'pendingActionExpiring',
  'pendingActionExpired',
  'pendingActionBadExpiry',
  'pendingActionMemory',
  'maxTokens',
  'contentFiltered',
  'streamError:TURN_TIMEOUT',
  'streamError:MODEL_ERROR',
  'streamError:TOOL_LIMIT',
  'streamError:INTERNAL',
  'unknownStopReason',
  'unknownEventType',
  'connectionDrop',
  'toolRunning',
  'toolDrop',
  'toolSlow',
  'toolErrorThenText',
  'toolOrphanEnd',
  'toolUnknownStatus',
  'toolPropose',
  'toolLongLabel',
];

/** Scenarios that close without `done` (drop / hold-open). */
export const SCENARIOS_WITHOUT_DONE: ReadonlySet<NamedScenario> = new Set([
  'connectionDrop',
  'toolRunning',
  'toolDrop',
]);
