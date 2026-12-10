import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act, screen, fireEvent } from '@testing-library/react';

vi.mock('@/store/themeStore', () => ({
  useThemeStore: () => ({ safeAreaInsets: { top: 0, right: 0, bottom: 0, left: 0 } }),
}));

const { Toast } = await import('@/components/Toast');
const { eventDispatcher } = await import('@/utils/event');

const showToast = async (detail: Record<string, unknown>) => {
  await act(async () => {
    await eventDispatcher.dispatch('toast', detail);
  });
  // Let the deferred `setIsVisible(true)` run.
  await act(async () => {
    vi.advanceTimersByTime(0);
  });
};

const advance = async (ms: number) => {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
};

beforeEach(() => {
  vi.useFakeTimers();
  render(<Toast />);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Toast action', () => {
  it('renders an action button and runs onClick then closes the toast', async () => {
    const onClick = vi.fn();
    await showToast({ type: 'info', message: 'Deleted', action: { label: 'Undo', onClick } });

    const button = screen.getByRole('button', { name: 'Undo' });
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);

    await advance(300);
    expect(screen.queryByText('Deleted')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('runs the action only once on a double click', async () => {
    const onClick = vi.fn();
    await showToast({ type: 'info', message: 'Deleted', action: { label: 'Undo', onClick } });

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    fireEvent.click(screen.queryByRole('button', { name: 'Undo' }) ?? document.body);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('keeps an action toast for at least 5 seconds by default', async () => {
    await showToast({
      type: 'info',
      message: 'Deleted',
      action: { label: 'Undo', onClick: () => {} },
    });

    await advance(4900);
    expect(screen.getByText('Deleted')).toBeTruthy();
    await advance(500);
    expect(screen.queryByText('Deleted')).toBeNull();
  });

  it('honours an explicit timeout on an action toast', async () => {
    await showToast({
      type: 'info',
      message: 'Deleted',
      timeout: 8000,
      action: { label: 'Undo', onClick: () => {} },
    });

    await advance(6000);
    expect(screen.getByText('Deleted')).toBeTruthy();
    await advance(2400);
    expect(screen.queryByText('Deleted')).toBeNull();
  });

  it('drops the action when a plain toast replaces an action toast', async () => {
    await showToast({
      type: 'info',
      message: 'Deleted',
      action: { label: 'Undo', onClick: () => {} },
    });
    await showToast({ type: 'info', message: 'Saved' });

    expect(screen.getByText('Saved')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });
});

describe('Toast without action', () => {
  it('renders no action button and keeps the given timeout', async () => {
    await showToast({ type: 'info', message: 'Drawing saved', timeout: 1500 });

    // The only button an info toast has is the hidden dismiss button.
    const buttons = screen.queryAllByRole('button');
    expect(buttons.every((b) => b.getAttribute('aria-label') === 'Dismiss')).toBe(true);

    await advance(1400);
    expect(screen.getByText('Drawing saved')).toBeTruthy();
    await advance(400);
    expect(screen.queryByText('Drawing saved')).toBeNull();
  });

  it('does not intercept pointer events outside its buttons', async () => {
    await showToast({ type: 'info', message: 'Drawing saved', timeout: 1500 });

    const container = document.querySelector('.toast') as HTMLElement;
    expect(container.className).toContain('pointer-events-none');
    const alert = container.querySelector('.alert') as HTMLElement;
    expect(alert.className).not.toContain('pointer-events-auto');
  });

  it('is announced as a polite live region', async () => {
    await showToast({ type: 'info', message: 'Drawing saved' });

    const status = screen.getByRole('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent).toContain('Drawing saved');
  });

  it('places the info toast at the top instead of the middle of the page', async () => {
    await showToast({ type: 'info', message: 'Drawing saved' });

    const container = document.querySelector('.toast') as HTMLElement;
    expect(container.className).not.toContain('toast-middle');
    expect(container.className).toContain('toast-top');
    expect(container.style.top).toBe('60px');
  });
});

describe('Toast action button', () => {
  it('is the interactive part and is keyboard focusable', async () => {
    await showToast({
      type: 'success',
      message: 'Deleted',
      action: { label: 'Undo', onClick: () => {} },
    });

    const button = screen.getByRole('button', { name: 'Undo' });
    expect(button.tagName).toBe('BUTTON');
    expect(button.className).toContain('pointer-events-auto');
    button.focus();
    expect(document.activeElement).toBe(button);
  });
});
