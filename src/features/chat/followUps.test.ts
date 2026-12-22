import { describe, expect, it } from 'vitest';
import { followUpsForTools } from '@/features/chat/followUps';

describe('followUpsForTools', () => {
  it('picks three chips from the tools that ran, then fills from the fallbacks', () => {
    expect(
      followUpsForTools(['get_holdings', 'render_chart', 'get_fx_rates']),
    ).toEqual([
      'Which holding is the largest share of the portfolio?',
      'Show this in another currency',
      'How much of this change is just the exchange rate?',
    ]);
  });

  it('ignores unknown tools and still returns three chips', () => {
    expect(followUpsForTools(['not_a_tool'])).toEqual([
      'How does that compare with a market benchmark?',
      'Show my allocation by sector',
      'What is on my watchlist?',
    ]);
  });

  it('leads with an app-help question after an app-help answer', () => {
    expect(followUpsForTools(['get_connection_status', 'search_knowledge']).slice(0, 2)).toEqual([
      'What updates by itself, and what do I need to sync?',
      'What is not supported yet?',
    ]);
  });

  it('does not repeat a prompt that two tools share', () => {
    const chips = followUpsForTools([
      'get_net_worth_history',
      'get_net_worth_history',
    ]);
    expect(chips).toHaveLength(3);
    expect(new Set(chips).size).toBe(3);
  });

  it('drops a chip that repeats the last user message and backfills to three', () => {
    expect(
      followUpsForTools(['not_a_tool'], 'Show my allocation by sector!'),
    ).toEqual([
      'How does that compare with a market benchmark?',
      'What is on my watchlist?',
      'Which holding is the largest share of the portfolio?',
    ]);
  });
});

describe('followUpsForTools after a spending answer', () => {
  it('stays on spending and never offers a currency switch', () => {
    expect(followUpsForTools(['get_spending', 'render_chart'], 'Why is Dining up?')).toEqual([
      'Which merchants make up most of it?',
      'Show my spending by category',
      'How does this month compare with my usual month?',
    ]);
    expect(followUpsForTools(['get_spending_trend'])[0]).toBe('Which category has grown the most?');
  });

  it('still offers the currency switch after an investment chart', () => {
    expect(followUpsForTools(['render_chart'])[0]).toBe('Show this in another currency');
  });
});
