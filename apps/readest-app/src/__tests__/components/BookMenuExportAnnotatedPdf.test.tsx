import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_SYSTEM_SETTINGS } from '@/services/constants';
import { useBookDataStore } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useSidebarStore } from '@/store/sidebarStore';
import type { BookNote } from '@/types/book';
import { createTextboxNote } from '@/services/textbox/notes';

vi.mock('@/helpers/settings', () => ({ saveViewSettings: vi.fn() }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ envConfig: {}, appService: {} }) }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/app/reader/hooks/useBooksManager', () => ({
  default: () => ({ openParallelView: vi.fn() }),
}));

// eslint-disable-next-line import/first
import BookMenu from '@/app/reader/components/sidebar/BookMenu';

const textbox = createTextboxNote({
  id: 'tb1',
  page: 0,
  x: 0.1,
  y: 0.1,
  fontSize: 0.02,
  color: '#1f6feb',
  text: 'typed',
  cfi: 'epubcfi(/6/4!)',
  now: 1,
});

const setPdf = (booknotes: BookNote[]) => {
  (useReaderStore.setState as unknown as (state: unknown) => void)({
    bookKeys: ['book1'],
    viewStates: { book1: { viewSettings: {} } },
  });
  (useBookDataStore.setState as unknown as (state: unknown) => void)({
    booksData: {
      book1: {
        id: 'book1',
        book: { hash: 'h', title: 'T', format: 'PDF' },
        file: null,
        config: { booknotes },
        bookDoc: {},
      },
    },
  });
};

beforeEach(() => {
  (useSettingsStore.setState as unknown as (state: unknown) => void)({
    settings: DEFAULT_SYSTEM_SETTINGS,
  });
  useSidebarStore.setState({ sideBarBookKey: 'book1' });
});

afterEach(() => {
  cleanup();
});

// Like "Clear Annotations", the entry is greyed out when there is nothing it
// would write, instead of answering a click with "nothing to export".
describe('BookMenu Export Annotated PDF', () => {
  it('is disabled when the book has no text boxes or drawings', () => {
    setPdf([]);
    render(<BookMenu />);
    // A disabled MenuItem drops its menuitem role, so find it by its label.
    const item = screen.getByText('Export Annotated PDF').closest('button')!;
    expect(item.disabled).toBe(true);
  });

  it('is enabled when the book has a text box', () => {
    setPdf([textbox]);
    render(<BookMenu />);
    const item = screen.getByRole('menuitem', {
      name: 'Export Annotated PDF',
    }) as HTMLButtonElement;
    expect(item.disabled).toBe(false);
  });
});
