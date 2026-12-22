import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { useChatPrefill } from '@/features/chat/prefill';
import { CHAT_PREFILL_MAX_LENGTH, chatPrefillHref, readChatPrefill } from '@/utils/chatPrefill';

function Composer() {
  const [value, setValue] = useState('');
  const location = useLocation();
  useChatPrefill(setValue);
  return (
    <div>
      <input aria-label="Message" value={value} onChange={(event) => setValue(event.target.value)} />
      <span data-testid="search">{location.search}</span>
    </div>
  );
}

describe('chat prefill', () => {
  it('builds a chat link that carries the question', () => {
    const href = chatPrefillHref('Why did my spending go up?');
    expect(href).toBe('/chat?q=Why+did+my+spending+go+up%3F');
    expect(readChatPrefill(new URLSearchParams(href.split('?')[1]))).toBe('Why did my spending go up?');
  });

  it('falls back to plain /chat for an empty question and caps long ones', () => {
    expect(chatPrefillHref('   ')).toBe('/chat');
    const long = 'a'.repeat(CHAT_PREFILL_MAX_LENGTH + 50);
    const params = new URLSearchParams(chatPrefillHref(long).split('?')[1]);
    expect(readChatPrefill(params)).toHaveLength(CHAT_PREFILL_MAX_LENGTH);
    expect(readChatPrefill(new URLSearchParams(''))).toBeNull();
  });

  it('puts the question in the composer and removes it from the URL, keeping other params', async () => {
    render(
      <MemoryRouter initialEntries={['/chat?q=What%20changed%3F&mockChat=text']}>
        <Composer />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByLabelText('Message')).toHaveValue('What changed?'));
    await waitFor(() => expect(screen.getByTestId('search')).toHaveTextContent('?mockChat=text'));
  });

  it('leaves the composer alone when there is no question', () => {
    render(
      <MemoryRouter initialEntries={['/chat']}>
        <Composer />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText('Message')).toHaveValue('');
  });
});
