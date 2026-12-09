// @vitest-environment happy-dom
import { bookDataStoreHooks } from '@/__tests__/helpers/book-data-store-mock';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { afterEach, describe, expect, it, vi } from 'vitest';

import BooknoteItem from '@/app/reader/components/sidebar/BooknoteItem';
import { BooknoteTimeProvider } from '@/app/reader/components/sidebar/BooknoteTime';
import { filterBooknotes, summarizeAnnotationHub } from '@/app/reader/utils/annotatorUtil';
import { createTextboxNote, deleteTextboxNote } from '@/services/textbox/notes';

const m = vi.hoisted(() => ({ goTo: vi.fn() }));

vi.mock('@/store/notebookStore', () => ({
  useNotebookStore: () => ({
    setNotebookVisible: vi.fn(),
    setNotebookActiveTab: vi.fn(),
    setNotebookEditAnnotation: vi.fn(),
  }),
}));
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig: {}, appService: { isMobile: false, isIOSApp: false } }),
}));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({ settings: { globalReadSettings: { customHighlightColors: {} } } }),
}));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({
    getProgress: () => undefined,
    getView: () => ({ goTo: m.goTo }),
    getViewsById: () => [],
    getViewSettings: () => undefined,
  }),
}));
vi.mock('@/store/bookDataStore', () => ({
  ...bookDataStoreHooks(() => ({
    getConfig: () => ({ booknotes: [] }),
    saveConfig: vi.fn(),
    updateBooknotes: vi.fn(),
  })),
}));
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string, params?: Record<string, string>) =>
    key.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => params?.[name] ?? ''),
}));
vi.mock('@/hooks/useResponsiveSize', () => ({ useResponsiveSize: (size: number) => size }));

dayjs.extend(relativeTime);
afterEach(cleanup);

const PAGE_CFI = 'epubcfi(/6/6!)';
const textbox = (id = 'tb1', text = '頁邊的打字筆記') =>
  createTextboxNote({
    id,
    page: 2,
    x: 0.1,
    y: 0.2,
    fontSize: 0.022,
    color: '#1f6feb',
    text,
    cfi: PAGE_CFI,
    now: 1000,
  });

describe('text boxes in the annotations sidebar', () => {
  it('lists live text boxes among the annotations and finds them by their text', () => {
    const notes = [textbox('a'), deleteTextboxNote(textbox('b'), 2000)];
    const all = filterBooknotes(notes, { kind: 'all', query: '' });
    expect(all.map((n) => n.id)).toEqual(['a']);
    expect(filterBooknotes(notes, { kind: 'notes', query: '打字' }).map((n) => n.id)).toEqual([
      'a',
    ]);
    expect(summarizeAnnotationHub(notes).annotations).toBe(1);
  });

  it('shows the box text and page under a Text Box badge, and goes to its page', () => {
    render(
      <BooknoteTimeProvider>
        <ul>
          <BooknoteItem bookKey='hash1-primary' item={textbox()} inlineNoteEditing />
        </ul>
      </BooknoteTimeProvider>,
    );
    expect(screen.getByRole('img', { name: 'Text Box' })).toBeTruthy();
    expect(screen.getByText('頁邊的打字筆記')).toBeTruthy();
    expect(screen.getByText(/p 3/)).toBeTruthy();
    fireEvent.click(screen.getByText('頁邊的打字筆記'));
    expect(m.goTo).toHaveBeenCalledWith(PAGE_CFI, expect.anything());
  });
});
