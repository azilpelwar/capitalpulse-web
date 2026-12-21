/**
 * Chat, conversations and memories for the DEV preview. These reuse the mock
 * transports the chat and settings features already ship for `?mockChat=` and
 * `?mockMemories=`, so there is one set of chat sample data.
 */
import { createMockFetch } from '@/features/chat/mocks/mockFetch';
import { createMemoryMockFetch } from '@/features/settings/memoryMock';
import type { FixtureHandler } from '@/dev/fixtureFetch';

const chatMock = createMockFetch('text', { chunking: 'lines', delayMs: 40 });
const memoryMock = createMemoryMockFetch('list');

/** /chat, /chat/confirm, /chart, /conversations... */
export const chatFixture: FixtureHandler = ({ input, init }) => chatMock(input, init);

/** /memories... */
export const memoriesFixture: FixtureHandler = ({ input, init }) => memoryMock(input, init);
