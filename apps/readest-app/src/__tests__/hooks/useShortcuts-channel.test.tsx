// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import useShortcuts, { KeyActionHandlers } from '@/hooks/useShortcuts';
import { eventDispatcher } from '@/utils/event';

const Harness = ({
  actions,
  channel,
  onUnhandledKey,
}: {
  actions: KeyActionHandlers;
  channel?: string;
  onUnhandledKey?: (key: { key: string }) => boolean;
}) => {
  useShortcuts(actions, [], { ...(channel ? { iframeChannel: channel } : {}), onUnhandledKey });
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

  it('offers a key no action took to onUnhandledKey, which can claim it', () => {
    const onToggleTextMode = vi.fn(() => true);
    const onUnhandledKey = vi.fn((key: { key: string }) => key.key === 'q');
    render(
      <Harness
        actions={{ onToggleTextMode }}
        channel='iframe-page-turn-keydown'
        onUnhandledKey={onUnhandledKey}
      />,
    );
    const send = (key: string) =>
      eventDispatcher.dispatchSync('iframe-page-turn-keydown', {
        bookKey: 'b',
        event: frameKey(key),
      });
    expect(send('x')).toBe(true);
    expect(onUnhandledKey).not.toHaveBeenCalled();
    expect(send('q')).toBe(true);
    expect(send('w')).toBe(false);
    expect(onUnhandledKey).toHaveBeenCalledTimes(2);

    const windowKey = new KeyboardEvent('keydown', { key: 'q', cancelable: true });
    window.dispatchEvent(windowKey);
    expect(windowKey.defaultPrevented).toBe(true);
  });
});
