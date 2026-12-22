/**
 * Suggested follow-ups (M10). Three chips, no model call.
 * Wording is a proposed rule table — page 2 does not list the chip text.
 * See docs/agent-build-log.md "Questions for Ankur".
 */

const BY_TOOL: Record<string, string> = {
  get_net_worth_history: 'How does that compare with a market benchmark?',
  get_holdings: 'Which holding is the largest share of the portfolio?',
  get_allocation: 'What would a more even allocation look like?',
  get_transactions: 'Which of those moves changed my net worth the most?',
  get_spending: 'Which merchants make up most of it?',
  get_spending_trend: 'Which category has grown the most?',
  get_fx_rates: 'How much of this change is just the exchange rate?',
  get_watchlist: 'What changed on my watchlist?',
  propose_add_to_watchlist: 'What else should I watch?',
  propose_remove_from_watchlist: 'What is still on my watchlist?',
  propose_save_memory: 'What else do you remember about me?',
  propose_forget_memory: 'What do you still remember about me?',
  search_knowledge: 'What is not supported yet?',
  get_supported_institutions: 'What if my bank fails to connect?',
  get_connection_status: 'What updates by itself, and what do I need to sync?',
  render_chart: 'Show this in another currency',
};

/** Tools that answer from card spending. Their follow-ups stay on spending. */
const SPENDING_TOOLS: ReadonlySet<string> = new Set(['get_spending', 'get_spending_trend']);

/** After a spending answer: next questions about spending, not the portfolio. */
const SPENDING_FALLBACKS = [
  'Show my spending by category',
  'How does this month compare with my usual month?',
  'What were my largest purchases?',
] as const;

/** Offered after a chart, but spending is never converted between currencies. */
const NOT_FOR_SPENDING: ReadonlySet<string> = new Set(['render_chart']);

const FALLBACKS = [
  'How does that compare with a market benchmark?',
  'Show my allocation by sector',
  'What is on my watchlist?',
] as const;

export function followUpsForTools(
  toolNames: readonly string[],
  lastUserMessage?: string,
): string[] {
  const picked: string[] = [];
  const seen = new Set<string>();
  const excluded = lastUserMessage ? normalizeFollowUpText(lastUserMessage) : '';

  function add(text: string): void {
    if (picked.length >= 3 || seen.has(text)) {
      return;
    }
    if (excluded && normalizeFollowUpText(text) === excluded) {
      return;
    }
    seen.add(text);
    picked.push(text);
  }

  const aboutSpending = toolNames.some((name) => SPENDING_TOOLS.has(name));
  for (const name of toolNames) {
    if (aboutSpending && NOT_FOR_SPENDING.has(name)) {
      continue;
    }
    const text = BY_TOOL[name];
    if (text) {
      add(text);
    }
  }
  if (aboutSpending) {
    for (const text of SPENDING_FALLBACKS) {
      add(text);
    }
  }
  for (const text of FALLBACKS) {
    add(text);
  }
  for (const text of Object.values(BY_TOOL)) {
    add(text);
  }
  return picked;
}

/** Lowercase, trim, and strip punctuation so a chip can be compared to the question just asked. */
export function normalizeFollowUpText(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
