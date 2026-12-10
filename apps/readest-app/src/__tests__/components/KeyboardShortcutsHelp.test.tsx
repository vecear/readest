// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { KeyboardShortcutsHelp } from '@/components/KeyboardShortcutsHelp';

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string) => key,
}));
vi.mock('@/services/environment', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/environment')>()),
  isMacPlatform: () => false,
}));
// The dialog's sheet and scrolling aren't under test: just its content.
vi.mock('@/components/Dialog', () => ({
  default: ({ isOpen, children }: { isOpen: boolean; children: React.ReactNode }) =>
    isOpen ? <div role='dialog'>{children}</div> : null,
}));
vi.mock('@/components/Link', () => ({ default: () => null }));

afterEach(cleanup);

describe('KeyboardShortcutsHelp rows', () => {
  it('wrap a long run of keys instead of crushing the description', () => {
    render(<KeyboardShortcutsHelp />);
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', shiftKey: true }));
    });
    const description = screen.getByText('Move Annotation (When Selected)');
    expect(description.className).toContain('min-w-0');
    const keys = description.nextElementSibling as HTMLElement;
    expect(keys.querySelectorAll('kbd')).toHaveLength(8);
    expect(keys.className).toContain('flex-wrap');
    expect(keys.className).toContain('justify-end');
    expect(keys.className).toContain('max-w-[60%]');
  });
});
