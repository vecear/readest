// @vitest-environment node
// Readest CCL (FORK_WRITING_MODE_TOGGLE): the shared writing mode switch.
import { beforeEach, describe, expect, test, vi } from 'vitest';

const mockSaveViewSettings = vi.fn().mockResolvedValue(undefined);
const mockRecreateViewer = vi.fn();
const view = { book: { dir: 'rtl' as string }, renderer: { setStyles: vi.fn() } };
const viewSettings = { writingMode: 'auto', vertical: true } as {
  writingMode: string;
  vertical: boolean;
};

vi.mock('@/helpers/settings', () => ({
  saveViewSettings: (...args: unknown[]) => mockSaveViewSettings(...args),
}));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: {
    getState: () => ({
      getViewSettings: () => viewSettings,
      getView: () => view,
      recreateViewer: mockRecreateViewer,
    }),
  },
}));

import {
  applyWritingMode,
  getToggledWritingMode,
  isVerticalText,
} from '@/app/reader/utils/writingMode';

describe('isVerticalText / getToggledWritingMode', () => {
  test.each([
    ['auto', true, true],
    ['auto', false, false],
    ['vertical-rl', false, true],
    ['horizontal-tb', true, false],
    ['horizontal-rl', true, false],
  ] as const)('%s with vertical=%s reads as vertical: %s', (writingMode, vertical, expected) => {
    expect(isVerticalText({ writingMode, vertical })).toBe(expected);
    expect(getToggledWritingMode({ writingMode, vertical })).toBe(
      expected ? 'horizontal-tb' : 'vertical-rl',
    );
  });
});

describe('applyWritingMode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    viewSettings.writingMode = 'auto';
    viewSettings.vertical = true;
    view.book.dir = 'rtl';
  });

  // Default <-> Horizontal never involved a right-to-left mode, so upstream
  // restyled the live view without rebuilding it and broke its pagination.
  test.each([
    ['auto', 'horizontal-tb', 'ltr'],
    ['horizontal-tb', 'auto', 'auto'],
    ['vertical-rl', 'auto', 'auto'],
    ['auto', 'vertical-rl', 'rtl'],
  ] as const)('rebuilds the viewer from %s to %s', async (from, to, dir) => {
    viewSettings.writingMode = from;
    await applyWritingMode({} as never, 'book-1', to);
    expect(mockSaveViewSettings).toHaveBeenCalledWith({}, 'book-1', 'writingMode', to, true, false);
    expect(viewSettings.vertical).toBe(to.includes('vertical'));
    expect(view.book.dir).toBe(dir);
    expect(mockRecreateViewer).toHaveBeenCalledWith({}, 'book-1');
    // The live view is not restyled into a layout it cannot page.
    expect(view.renderer.setStyles).not.toHaveBeenCalled();
  });

  test('does nothing when the mode is unchanged', async () => {
    await applyWritingMode({} as never, 'book-1', 'auto');
    expect(mockSaveViewSettings).not.toHaveBeenCalled();
    expect(mockRecreateViewer).not.toHaveBeenCalled();
  });
});
