/** Empty-state starter questions (page 8 / #18). Exact strings, fixed order. */
export const STARTER_QUESTIONS = [
  "What's my net worth in CAD?",
  'How has my money grown this month?',
  'Show my allocation by sector',
  'What did I spend last week?',
] as const;

/**
 * Shown instead when the user has no holdings yet: general questions the
 * knowledge base can answer without portfolio data.
 */
export const STARTER_QUESTIONS_NO_HOLDINGS = [
  'What is a TFSA?',
  'How do I connect my bank or broker?',
  "What's the difference between NRE and NRO accounts?",
  'What can you help me with?',
] as const;

export type StarterQuestion = (typeof STARTER_QUESTIONS)[number];
