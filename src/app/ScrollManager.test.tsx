import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { ScrollManager } from '@/app/ScrollManager';

function Home() {
  const navigate = useNavigate();
  return (
    <div>
      <Link to="/privacy">Privacy</Link>
      <Link to="/privacy#contact">Contact</Link>
      <Link to="/?filter=a">Filter</Link>
      <Link to="#faq">Faq</Link>
      <button type="button" onClick={() => navigate(-1)}>
        Back
      </button>
    </div>
  );
}

function Privacy() {
  const navigate = useNavigate();
  return (
    <div>
      <h1>Privacy Policy</h1>
      <section id="contact">Contact section</section>
      <button type="button" onClick={() => navigate(-1)}>
        Back
      </button>
    </div>
  );
}

function renderApp() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <ScrollManager />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/privacy" element={<Privacy />} />
      </Routes>
    </MemoryRouter>,
  );
}

function userScrollsTo(top: number) {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: top });
  fireEvent.scroll(window);
}

describe('ScrollManager', () => {
  const scrollTo = vi.fn();
  const scrollIntoView = vi.fn();

  beforeEach(() => {
    scrollTo.mockReset();
    scrollIntoView.mockReset();
    vi.stubGlobal('scrollTo', scrollTo);
    Element.prototype.scrollIntoView = scrollIntoView;
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('leaves the first page where the browser put it', () => {
    renderApp();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('starts a new page at the top, however far the last one was scrolled', () => {
    renderApp();
    userScrollsTo(4200);
    fireEvent.click(screen.getByRole('link', { name: 'Privacy' }));
    expect(screen.getByRole('heading', { name: 'Privacy Policy' })).toBeTruthy();
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
  });

  it('goes to the section when the link to a new page names one', () => {
    renderApp();
    fireEvent.click(screen.getByRole('link', { name: 'Contact' }));
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(screen.getByText('Contact section'));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('does not move the page for a query or hash change on the same page', () => {
    renderApp();
    userScrollsTo(900);
    fireEvent.click(screen.getByRole('link', { name: 'Filter' }));
    fireEvent.click(screen.getByRole('link', { name: 'Faq' }));
    expect(scrollTo).not.toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('returns to where the previous page was left on back', async () => {
    renderApp();
    // A first move gives the home entry its own history key.
    fireEvent.click(screen.getByRole('link', { name: 'Filter' }));
    userScrollsTo(4200);
    fireEvent.click(screen.getByRole('link', { name: 'Privacy' }));
    userScrollsTo(0);
    scrollTo.mockClear();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    });
    expect(screen.queryByRole('heading', { name: 'Privacy Policy' })).toBeNull();
    expect(scrollTo).toHaveBeenCalledWith({ top: 4200, left: 0, behavior: 'instant' });
  });
});
