// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import useShortcuts, { KeyActionHandlers } from '@/hooks/useShortcuts';
import { eventDispatcher } from '@/utils/event';

const Harness = ({ actions, channel }: { actions: KeyActionHandlers; channel?: string }) => {
  useShortcuts(actions, [], channel ? { iframeChannel: channel } : {});
  return null;
};

const frameKey = (key: string) => new KeyboardEvent('keydown', { key, bubbles: true });

afterEach(cleanup);

describe('useShortcuts iframe channel', () => {
  it('listens for frame keys on the channel it is given', () => {
    const onToggleTextMode = vi.fn(() => true);
    render(<Harness actions={{ onToggleTextMode }} channel='iframe-page-turn-keydown' />);
    expect(
      eventDispatcher.dispatchSync('iframe-shortcut-keydown', {
        bookKey: 'b',
        event: frameKey('x'),
      }),
    ).toBe(false);
    expect(
      eventDispatcher.dispatchSync('iframe-page-turn-keydown', {
        bookKey: 'b',
        event: frameKey('x'),
      }),
    ).toBe(true);
    expect(onToggleTextMode).toHaveBeenCalledOnce();
  });

  it('uses the shortcut channel by default', () => {
    const onToggleTextMode = vi.fn(() => true);
    render(<Harness actions={{ onToggleTextMode }} />);
    expect(
      eventDispatcher.dispatchSync('iframe-shortcut-keydown', {
        bookKey: 'b',
        event: frameKey('x'),
      }),
    ).toBe(true);
  });
});
