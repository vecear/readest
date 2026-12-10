// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TextboxHeaderButton from '@/app/reader/components/textbox/TextboxHeaderButton';
import DrawHeaderButton from '@/app/reader/components/tools/DrawHeaderButton';
import { useTextModeStore } from '@/app/reader/components/textbox/textModeStore';
import { saveShortcuts, loadShortcuts } from '@/helpers/shortcuts';

const h = vi.hoisted(() => ({ drawing: false }));

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string, params?: Record<string, string>) =>
    key.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => params?.[name] ?? ''),
}));
vi.mock('@/hooks/useResponsiveSize', () => ({ useResponsiveSize: (n: number) => n }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: { isMobile: false } }) }));
vi.mock('@/services/environment', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/environment')>()),
  isMacPlatform: () => false,
}));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: (selector?: (s: unknown) => unknown) => {
    const state = { viewStates: { 'book-1': { drawingEnabled: h.drawing } } };
    return selector ? selector(state) : state;
  },
}));
vi.mock('@/store/bookDataStore', () => ({
  useBookData: () => ({ isFixedLayout: true }),
}));

beforeEach(() => {
  h.drawing = false;
  localStorage.clear();
  useTextModeStore.setState({ modes: {}, optionsRequests: {} });
});
afterEach(cleanup);

describe('header Instant Draw button', () => {
  it('reports its on state to assistive tech, as the T button does', () => {
    const { unmount } = render(<DrawHeaderButton bookKey='book-1' />);
    expect(screen.getByRole('button', { name: 'Instant Draw' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
    unmount();
    h.drawing = true;
    render(<DrawHeaderButton bookKey='book-1' />);
    expect(screen.getByRole('button', { name: 'Instant Draw' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('stays unpressed in text mode, which is the T button', () => {
    h.drawing = true;
    useTextModeStore.getState().setTextMode('book-1', true);
    render(<DrawHeaderButton bookKey='book-1' />);
    expect(screen.getByRole('button', { name: 'Instant Draw' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });
});

describe('header tool tooltips', () => {
  it('name the current shortcut of each tool', () => {
    render(
      <>
        <TextboxHeaderButton bookKey='book-1' />
        <DrawHeaderButton bookKey='book-1' />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Text Box' }).title).toBe('Text Box (X)');
    expect(screen.getByRole('button', { name: 'Instant Draw' }).title).toBe(
      'Instant Draw (Shift+D)',
    );
  });

  it('follow a rebound key', () => {
    render(<TextboxHeaderButton bookKey='book-1' />);
    act(() => {
      const shortcuts = loadShortcuts();
      shortcuts.onToggleTextMode = { ...shortcuts.onToggleTextMode, keys: ['ctrl+t'] };
      saveShortcuts(shortcuts);
    });
    expect(screen.getByRole('button', { name: 'Text Box' }).title).toBe('Text Box (Ctrl+T)');
  });

  it('show the name alone when the tool has no key', () => {
    const shortcuts = loadShortcuts();
    shortcuts.onToggleDrawingTools = { ...shortcuts.onToggleDrawingTools, keys: [] };
    saveShortcuts(shortcuts);
    render(<DrawHeaderButton bookKey='book-1' />);
    expect(screen.getByRole('button', { name: 'Instant Draw' }).title).toBe('Instant Draw');
  });
});
