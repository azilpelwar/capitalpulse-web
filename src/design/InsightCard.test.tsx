import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { InsightCard } from '@/design/InsightCard';
import { setAmountsHidden } from '@/design/amountVisibility';
import { formatCurrency } from '@/utils/formatters';

function renderCard(props: Partial<Parameters<typeof InsightCard>[0]> = {}) {
  return render(
    <MemoryRouter>
      <InsightCard
        title="Top 5 holdings are 41% of the total"
        sentence={<>Together they are worth {formatCurrency(128000, 'CAD')}.</>}
        {...props}
      />
    </MemoryRouter>,
  );
}

afterEach(() => setAmountsHidden(false));

describe('InsightCard', () => {
  it('keeps the controls on the title row and gives the sentence and links the full width', () => {
    renderCard({ action: { label: 'See them', to: '/portfolio' }, askAi: 'Why?', onDismiss: () => {}, onMute: () => {} });
    const card = screen.getByRole('article');
    const titleRow = screen.getByRole('heading', { level: 3 }).parentElement as HTMLElement;
    // Title row: icon, title, menu and dismiss.
    expect(titleRow).toContainElement(screen.getByRole('button', { name: 'More options' }));
    expect(titleRow).toContainElement(screen.getByRole('button', { name: 'Dismiss' }));
    // The sentence and the links sit under the title row (in a wrapper that takes no box of its own),
    // not in a column beside the icon.
    const sentence = screen.getByText(/Together they are worth/);
    expect(sentence.parentElement).toHaveClass('contents');
    expect(sentence.parentElement?.parentElement).toBe(card);
    expect(titleRow).not.toContainElement(sentence);
    expect(titleRow).not.toContainElement(screen.getByRole('link', { name: 'See them' }));
  });

  it('shows the title and the sentence', () => {
    renderCard();
    expect(screen.getByRole('article', { name: 'Top 5 holdings are 41% of the total' })).toBeInTheDocument();
    expect(screen.getByText(/Together they are worth/)).toHaveTextContent('C$128,000.00');
  });

  it('masks amounts in the sentence when amounts are hidden', () => {
    setAmountsHidden(true);
    renderCard();
    expect(screen.getByText(/Together they are worth/)).toHaveTextContent('C$••••');
  });

  it('renders the primary action as a link or a button', () => {
    const onClick = vi.fn();
    const { unmount } = renderCard({ action: { label: 'See concentration', to: '/portfolio' } });
    expect(screen.getByRole('link', { name: 'See concentration' })).toHaveAttribute('href', '/portfolio');
    unmount();
    renderCard({ action: { label: 'Review them', onClick } });
    fireEvent.click(screen.getByRole('button', { name: 'Review them' }));
    expect(onClick).toHaveBeenCalled();
  });

  it('links "Ask AI" to chat with the question prefilled', () => {
    renderCard({ askAi: 'Why are my top 5 holdings so large?' });
    expect(screen.getByRole('link', { name: 'Ask AI' })).toHaveAttribute(
      'href',
      '/chat?q=Why+are+my+top+5+holdings+so+large%3F',
    );
  });

  it('dismisses', () => {
    const onDismiss = vi.fn();
    renderCard({ onDismiss });
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('mutes the kind from the overflow menu, which closes on Escape', () => {
    const onMute = vi.fn();
    renderCard({ onMute });
    const more = screen.getByRole('button', { name: 'More options' });
    expect(more).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(more);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(more);
    fireEvent.click(screen.getByRole('menuitem', { name: "Don't show this kind again" }));
    expect(onMute).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('hides the controls that have no handler', () => {
    renderCard();
    expect(screen.queryByRole('button', { name: 'Dismiss' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'More options' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Ask AI' })).toBeNull();
  });
});
