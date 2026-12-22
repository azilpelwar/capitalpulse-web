import { describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DeleteAccountModal } from '@/features/settings/DeleteAccountModal';
import { DELETE_REASONS } from '@/features/settings/deleteReasons';
import { ApiError } from '@/lib/api/errors';
import type { DeleteAccountRequest } from '@/services/account';

function deferred() {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setup(onDelete: (request: DeleteAccountRequest) => Promise<void> = vi.fn(async () => undefined)) {
  const onClose = vi.fn();
  const user = userEvent;
  render(
    <div>
      <button type="button">outside</button>
      <DeleteAccountModal open onClose={onClose} onDelete={onDelete} />
    </div>,
  );
  const dialog = screen.getByRole('dialog', { name: 'Delete your account and data?' });
  return {
    user,
    onClose,
    onDelete,
    dialog,
    confirm: within(dialog).getByLabelText('Type DELETE to confirm'),
    submit: within(dialog).getByRole('button', { name: 'Delete everything' }),
    keep: within(dialog).getByRole('button', { name: 'Keep my account' }),
    comment: within(dialog).getByLabelText(/anything else you want us to know/i),
  };
}

describe('DeleteAccountModal', () => {
  it('renders nothing while closed', () => {
    render(<DeleteAccountModal open={false} onClose={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a labelled modal dialog that says what gets removed', () => {
    const { dialog } = setup();
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(/holdings, spending, connections and memories/i);
    expect(dialog).toHaveAccessibleDescription(/cannot be undone/i);
  });

  it('offers every backend reason code exactly once', () => {
    const { dialog } = setup();
    expect(DELETE_REASONS.map((r) => r.code).sort()).toEqual(
      [
        'data_problems',
        'missing_features',
        'no_longer_needed',
        'other',
        'privacy_concerns',
        'switched_service',
        'too_complicated',
      ].sort(),
    );
    for (const reason of DELETE_REASONS) {
      expect(within(dialog).getByRole('button', { name: reason.label })).toHaveAttribute('aria-pressed', 'false');
    }
  });

  it('keeps Delete everything off until the box holds exactly DELETE', async () => {
    const { user, confirm, submit, onDelete } = setup();
    expect(submit).toBeDisabled();
    await user.type(confirm, 'delete');
    expect(submit).toBeDisabled();
    await user.clear(confirm);
    await user.type(confirm, 'DELET');
    expect(submit).toBeDisabled();
    await user.type(confirm, 'E');
    expect(submit).toBeEnabled();
    await user.type(confirm, 'D');
    expect(submit).toBeDisabled();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('does not submit on Enter before the word matches', async () => {
    const { user, confirm, onDelete } = setup();
    await user.type(confirm, 'nope{Enter}');
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('sends nothing optional when the reason and comment are skipped', async () => {
    const { user, confirm, submit, onDelete } = setup();
    await user.type(confirm, 'DELETE');
    await user.click(submit);
    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
    expect(onDelete).toHaveBeenCalledWith({});
  });

  it('sends the chosen reason code and the trimmed comment; a second click unselects a reason', async () => {
    const { user, dialog, confirm, submit, comment, onDelete } = setup();
    const privacy = within(dialog).getByRole('button', { name: 'Privacy concerns' });
    const other = within(dialog).getByRole('button', { name: 'Something else' });
    await user.click(other);
    expect(other).toHaveAttribute('aria-pressed', 'true');
    await user.click(other);
    expect(other).toHaveAttribute('aria-pressed', 'false');
    await user.click(other);
    await user.click(privacy);
    expect(other).toHaveAttribute('aria-pressed', 'false');
    expect(privacy).toHaveAttribute('aria-pressed', 'true');
    await user.type(comment, '  not for me ');
    await user.type(confirm, 'DELETE');
    await user.click(submit);
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith({ reason: 'privacy_concerns', comment: 'not for me' }));
  });

  it('counts the comment and stops at 500 characters', async () => {
    const { user, dialog, comment } = setup();
    expect(within(dialog).getByText('0 / 500')).toBeInTheDocument();
    await user.type(comment, 'hello');
    expect(within(dialog).getByText('5 / 500')).toBeInTheDocument();
    await user.clear(comment);
    await user.paste(comment, 'y'.repeat(650));
    expect((comment as HTMLTextAreaElement).value).toHaveLength(500);
    expect(within(dialog).getByText('500 / 500')).toBeInTheDocument();
    expect(comment).toHaveAttribute('maxlength', '500');
  });

  it('closes on Escape, on Keep my account and on the backdrop', async () => {
    const { user, onClose, keep } = setup();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(keep);
    expect(onClose).toHaveBeenCalledTimes(2);
    await user.click(screen.getByTestId('delete-account-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('does not close when the dialog itself is clicked', async () => {
    const { user, onClose, dialog } = setup();
    await user.click(within(dialog).getByRole('heading'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps Tab and Shift+Tab inside the dialog', async () => {
    const { user, dialog } = setup();
    const outside = screen.getByRole('button', { name: 'outside' });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    for (let i = 0; i < 30; i += 1) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    for (let i = 0; i < 30; i += 1) {
      await user.tab({ shift: true });
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    expect(outside).not.toHaveFocus();
  });

  it('shows progress and cannot be closed while the delete is running', async () => {
    const run = deferred();
    const onDelete = vi.fn(() => run.promise);
    const { user, onClose, dialog, confirm, submit, keep, comment } = setup(onDelete);
    await user.type(confirm, 'DELETE');
    await user.click(submit);

    expect(await within(dialog).findByRole('button', { name: 'Deleting…' })).toBeDisabled();
    expect(dialog).toHaveAttribute('aria-busy', 'true');
    expect(within(dialog).getByRole('status')).toHaveTextContent(/deleting your account and data/i);
    expect(keep).toBeDisabled();
    expect(confirm).toBeDisabled();
    expect(comment).toBeDisabled();

    await user.keyboard('{Escape}');
    await user.click(screen.getByTestId('delete-account-backdrop'));
    expect(onClose).not.toHaveBeenCalled();
    // A double submit while running is ignored.
    expect(onDelete).toHaveBeenCalledTimes(1);

    await act(async () => {
      run.resolve();
      await run.promise;
    });
  });

  it.each([
    [503, 'ACCOUNT_DELETE_UNAVAILABLE', /not available right now/i],
    [404, undefined, /not available yet/i],
    [500, undefined, /something went wrong and nothing was deleted/i],
  ])('stays open with a clear message on %s and lets the user retry', async (status, code, text) => {
    const onDelete = vi
      .fn<(request: DeleteAccountRequest) => Promise<void>>()
      .mockRejectedValueOnce(
        new ApiError('raw body text', { status, body: code ? { error: { code, message: 'raw' } } : undefined }),
      )
      .mockResolvedValueOnce(undefined);
    const { user, onClose, dialog, confirm } = setup(onDelete);
    await user.type(confirm, 'DELETE');
    await user.click(within(dialog).getByRole('button', { name: 'Delete everything' }));

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(text);
    expect(alert).not.toHaveTextContent('raw');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // What was typed is kept, and the buttons work again.
    expect(confirm).toHaveValue('DELETE');
    const retry = within(dialog).getByRole('button', { name: 'Delete everything' });
    expect(retry).toBeEnabled();
    expect(within(dialog).getByRole('button', { name: 'Keep my account' })).toBeEnabled();
    await user.click(retry);
    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument());
  });

  it('shows a network failure without closing', async () => {
    const onDelete = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const { user, onClose, dialog, confirm, submit } = setup(onDelete);
    await user.type(confirm, 'DELETE');
    await user.click(submit);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/couldn't reach capitalpulse/i);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('locks page scrolling while open and gives it back after', () => {
    const { rerender } = render(<DeleteAccountModal open onClose={vi.fn()} onDelete={vi.fn()} />);
    expect(document.body.style.overflow).toBe('hidden');
    rerender(<DeleteAccountModal open={false} onClose={vi.fn()} onDelete={vi.fn()} />);
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('starts clean each time it opens', async () => {
    const user = userEvent;
    const { rerender } = render(<DeleteAccountModal open onClose={vi.fn()} onDelete={vi.fn()} />);
    await user.type(screen.getByLabelText('Type DELETE to confirm'), 'DELETE');
    await user.click(screen.getByRole('button', { name: 'Privacy concerns' }));
    rerender(<DeleteAccountModal open={false} onClose={vi.fn()} onDelete={vi.fn()} />);
    rerender(<DeleteAccountModal open onClose={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByLabelText('Type DELETE to confirm')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Privacy concerns' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Delete everything' })).toBeDisabled();
  });
});
