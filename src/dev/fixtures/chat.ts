/**
 * Chat, conversations and memories for the DEV preview. These reuse the mock
 * transports the chat and settings features already ship for `?mockChat=` and
 * `?mockMemories=`, so there is one set of chat sample data.
 *
 * `?scenario=` on the chat page picks the reply: chartPie, chartBar, chart, chartSpending,
 * tools, pendingAction, ... (any name `parseMockChatParam` knows). Default: text.
 */
import { createMockFetch, parseMockChatParam } from '@/features/chat/mocks/mockFetch';
import { createMemoryMockFetch } from '@/features/settings/memoryMock';
import { json, type FixtureHandler } from '@/dev/fixtureFetch';
import { isoTimeAgo } from '@/dev/fixtures/dates';

const chatMocks = new Map<string, typeof fetch>();

function chatMockFor(scenario: string | null): typeof fetch {
  const target = (scenario ? parseMockChatParam(scenario) : null) ?? 'text';
  const key = typeof target === 'string' ? target : 'text';
  let mock = chatMocks.get(key);
  if (!mock) {
    mock = createMockFetch(typeof target === 'string' ? target : 'text', { chunking: 'lines', delayMs: 40 });
    chatMocks.set(key, mock);
  }
  return mock;
}

const memoryMock = createMemoryMockFetch('list');

/** Hours ago for the sample conversations, so the list shows Today, Earlier this week and Older. */
const SAMPLE_AGES_HOURS = [0.5, 30, 12 * 24, 40 * 24];

/**
 * The age of one sample. The newest one must stay inside today, so just after
 * midnight it is at most half the time since midnight.
 */
function sampleAgeHours(index: number): number {
  const age = SAMPLE_AGES_HOURS[Math.min(index, SAMPLE_AGES_HOURS.length - 1)]!;
  if (index > 0) return age;
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const hoursSinceMidnight = (Date.now() - midnight.getTime()) / (60 * 60 * 1000);
  return Math.min(age, hoursSinceMidnight / 2);
}

/** /chat, /chat/confirm, /chart, /conversations... */
export const chatFixture: FixtureHandler = async ({ input, init, method, path, scenario }) => {
  const response = await chatMockFor(scenario)(input, init);
  // The shared mock has fixed dates; make the list look recent.
  if (method === 'GET' && path === '/conversations' && response.ok) {
    const body = (await response.json()) as { items?: { updatedAt: string }[] };
    const stale = Date.now() - 24 * 60 * 60 * 1000 * 30;
    const items = (body.items ?? []).map((item, index) =>
      Date.parse(item.updatedAt) < stale
        ? { ...item, updatedAt: isoTimeAgo(sampleAgeHours(index)) }
        : item,
    );
    return json({ ...body, items });
  }
  return response;
};

/** /memories... */
export const memoriesFixture: FixtureHandler = ({ input, init }) => memoryMock(input, init);
