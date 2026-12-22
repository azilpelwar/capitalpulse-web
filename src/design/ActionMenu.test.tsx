import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ActionMenu } from '@/design/ActionMenu';

function setup() {
  const first = vi.fn();
  const second = vi.fn();
  render(
    <ActionMenu
      label="Export"
      icon={<span />}
      items={[
        { id: 'a', label: 'First', onSelect: first },
        { id: 'b', label: 'Second', onSelect: second },
        { id: 'c', label: 'Off', onSelect: vi.fn(), disabled: true },
      ]}
    />,
  );
  return { first, second, button: screen.getByRole('button', { name: 'Export' }) };
}

describe('ActionMenu', () => {
  it('is a named icon button with a tooltip, closed at first', () => {
    const { button } = setup();
    expect(button).toHaveAttribute('title', 'Export');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('opens, focuses the first action and runs the one picked', () => {
    const { button, second } = setup();
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menuitem', { name: 'First' })).toHaveFocus();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Second' }));
    expect(second).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('moves with the arrow keys, skipping disabled actions, and closes on Escape', () => {
    const { button } = setup();
    fireEvent.keyDown(button, { key: 'ArrowDown' });
    const menu = screen.getByRole('menu');
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(screen.getByRole('menuitem', { name: 'Second' })).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(screen.getByRole('menuitem', { name: 'First' })).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'End' });
    expect(screen.getByRole('menuitem', { name: 'Second' })).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('closes on a press outside', () => {
    const { button } = setup();
    fireEvent.click(button);
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
