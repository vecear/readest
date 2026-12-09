// @vitest-environment happy-dom
import { bookDataStoreHooks } from '@/__tests__/helpers/book-data-store-mock';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import ExportMarkdownDialog from '@/app/reader/components/annotator/ExportMarkdownDialog';
import { createTextboxNote } from '@/services/textbox/notes';
import type { BooknoteGroup } from '@/types/book';

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string, params?: Record<string, string>) =>
    key.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => params?.[name] ?? ''),
}));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ envConfig: {}, appService: {} }) }));
vi.mock('@/store/settingsStore', () => ({ useSettingsStore: () => ({ settings: {} }) }));
vi.mock('@/store/bookDataStore', () => ({
  ...bookDataStoreHooks(() => ({ getBookData: () => undefined })),
}));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({ getViewSettings: () => undefined }),
}));
vi.mock('@/helpers/settings', () => ({ saveViewSettings: vi.fn() }));
vi.mock('@/services/annotation/context', () => ({
  getAnnotationContexts: vi.fn(async () => ({})),
}));
vi.mock('@/components/Dialog', () => ({
  __esModule: true,
  default: ({ title, children }: { title?: string; children: React.ReactNode }) => (
    <div role='dialog' aria-label={title}>
      {children}
    </div>
  ),
}));

afterEach(cleanup);

const groups: Record<string, BooknoteGroup> = {
  '': {
    id: 0,
    href: '',
    label: '',
    booknotes: [
      createTextboxNote({
        id: 'tb1',
        page: 2,
        x: 0.1,
        y: 0.2,
        fontSize: 0.022,
        color: '#1a1a1a',
        text: '頁邊的打字筆記',
        cfi: 'epubcfi(/6/6!)',
        now: 1000,
      }),
    ],
  },
};

describe('text boxes in the notes export', () => {
  it('exports the box text and its page number', () => {
    const onExport = vi.fn();
    render(
      <ExportMarkdownDialog
        bookKey='book-1'
        isOpen
        bookHash='hash'
        bookTitle='Title'
        bookAuthor='Author'
        bookFormat='PDF'
        booknoteGroups={groups}
        onCancel={vi.fn()}
        onExport={onExport}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    const markdown = onExport.mock.calls[0]![0] as string;
    expect(markdown).toContain('頁邊的打字筆記');
    expect(markdown).toContain('Page: 3');
  });
});
