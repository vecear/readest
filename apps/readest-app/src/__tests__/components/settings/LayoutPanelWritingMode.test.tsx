// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';

import { DEFAULT_BOOK_LAYOUT, DEFAULT_VIEW_CONFIG } from '@/services/constants';
import type { ViewSettings } from '@/types/book';

/**
 * Readest CCL (FORK_WRITING_MODE_TOGGLE): every Writing Mode button goes
 * through applyWritingMode, which rebuilds the viewer. Upstream rebuilt only
 * around the right-to-left modes, so Default <-> Horizontal on a vertical book
 * restyled the live view and broke its pagination.
 */

const applyWritingMode = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const recreateViewer = vi.hoisted(() => vi.fn());
const viewSettings = { ...DEFAULT_BOOK_LAYOUT, ...DEFAULT_VIEW_CONFIG } as ViewSettings;

vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig: {}, appService: { isMobileApp: false } }),
}));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (s: string) => s }));
vi.mock('@/hooks/useResetSettings', () => ({ useResetViewSettings: () => vi.fn() }));
vi.mock('@/utils/misc', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/misc')>()),
  isCJKEnv: () => true,
}));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({
    getView: () => null,
    getViewSettings: () => viewSettings,
    getGridInsets: () => null,
    setViewSettings: vi.fn(),
    recreateViewer,
  }),
}));
vi.mock('@/store/bookDataStore', () => ({ useBookDataStore: () => ({ getBookData: () => null }) }));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({ settings: { globalViewSettings: viewSettings } }),
}));
vi.mock('@/helpers/settings', () => ({ saveViewSettings: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/helpers/displayProfile', () => ({ rememberProfileLayout: vi.fn() }));
vi.mock('@/app/reader/utils/writingMode', () => ({ applyWritingMode }));

import LayoutPanel from '@/components/settings/LayoutPanel';

beforeEach(() => {
  viewSettings.writingMode = 'auto';
  viewSettings.vertical = true;
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('LayoutPanel writing mode', () => {
  it.each([
    ['auto', 'Horizontal Direction', 'horizontal-tb'],
    ['horizontal-tb', 'Default', 'auto'],
    ['vertical-rl', 'Default', 'auto'],
    ['auto', 'Vertical Direction', 'vertical-rl'],
  ] as const)('switches %s via "%s" through applyWritingMode', async (from, title, to) => {
    viewSettings.writingMode = from;
    render(<LayoutPanel bookKey='book-1' onRegisterReset={() => {}} />);
    fireEvent.click(screen.getByTitle(title));
    await waitFor(() => expect(applyWritingMode).toHaveBeenCalledWith({}, 'book-1', to));
    expect(recreateViewer).not.toHaveBeenCalled();
  });
});
