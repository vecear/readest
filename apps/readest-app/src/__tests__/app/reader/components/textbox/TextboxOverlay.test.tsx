// @vitest-environment happy-dom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import TextboxOverlay from '@/app/reader/components/textbox/TextboxOverlay';
import { createTextboxNote } from '@/services/textbox/notes';

const m = vi.hoisted(() => ({
  frames: [] as {
    index: number;
    rect: { left: number; top: number; width: number; height: number };
    widthPt?: number;
  }[],
  selectedId: null as string | null,
  editingId: null as string | null,
  restyle: vi.fn(),
  selectedStyle: null as { color: string; pt: number; bg?: boolean } | null,
  layer: null as Record<string, unknown> | null,
  paperFor: null as { bookKey: string; isPDF: boolean } | null,
  boxes: [] as unknown[],
  deselect: vi.fn(),
  format: 'PDF',
  withPoints: undefined as boolean | undefined,
  pageWidthPt: null as ((page: number) => number) | null,
}));

vi.mock('@/app/reader/components/textbox/usePageFrames', () => ({
  usePageFrames: (_key: string, _el: unknown, withPoints?: boolean) => {
    m.withPoints = withPoints;
    return { origin: { left: 0, top: 0 }, frames: m.frames };
  },
}));
vi.mock('@/store/bookDataStore', () => ({
  useBookData: () => ({ isFixedLayout: true, book: { format: m.format } }),
}));
vi.mock('@/app/reader/components/textbox/useTextboxes', () => ({
  useTextboxes: (_key: string, _style: unknown, pageWidthPt: (page: number) => number) => {
    m.pageWidthPt = pageWidthPt;
    return {
      boxes: m.boxes,
      selectedId: m.selectedId,
      selectedStyle: m.selectedStyle,
      editingId: m.editingId,
      editText: '',
      deselect: m.deselect,
      commit: vi.fn(),
      undo: vi.fn(),
      redo: vi.fn(),
      restyle: m.restyle,
    };
  },
}));
vi.mock('@/app/reader/components/textbox/TextboxLayer', () => ({
  default: (props: Record<string, unknown>) => {
    m.layer = props;
    return null;
  },
}));
vi.mock('@/app/reader/components/textbox/useTextboxPaper', () => ({
  useTextboxPaper: (bookKey: string, isPDF: boolean) => {
    m.paperFor = { bookKey, isPDF };
    return { color: '#1e1e1e', opacity: 0.9 };
  },
}));
vi.mock('@/store/readerStore', () => ({ useReaderStore: () => ({ getView: () => null }) }));
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string, params?: Record<string, string>) =>
    key.replace(/\{\{(\w+)\}\}/g, (_m, name: string) => params?.[name] ?? ''),
}));
vi.mock('@/hooks/useResponsiveSize', () => ({ useResponsiveSize: (n: number) => n }));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({ settings: { globalViewSettings: { isEink: false } } }),
}));

const rect = { left: 0, top: 0, width: 600, height: 800 };
const box = (id: string, page: number) =>
  createTextboxNote({
    id,
    page,
    x: 0.1,
    y: 0.1,
    fontSize: 0.02,
    color: '#1a1a1a',
    text: '字',
    cfi: 'epubcfi(/6/2!)',
    now: 1,
  });

const onSelectedStyle = vi.fn();
const renderOverlay = () =>
  render(
    <TextboxOverlay
      bookKey='book-1'
      active
      style={{ color: '#1a1a1a', pt: 10 }}
      onSelectedStyleChange={onSelectedStyle}
    />,
  );

beforeEach(() => {
  m.boxes = [box('a', 0), box('b', 1)];
  m.deselect.mockClear();
  onSelectedStyle.mockClear();
  m.format = 'PDF';
  m.selectedStyle = null;
  m.editingId = null;
  m.restyle.mockClear();
});
afterEach(cleanup);

describe('TextboxOverlay', () => {
  it('drops the selection once its box is turned off screen', () => {
    // Otherwise a color picked on the next page restyles a box on this one.
    m.selectedId = 'a';
    m.frames = [{ index: 1, rect }];
    renderOverlay();
    expect(m.deselect).toHaveBeenCalled();
  });

  it('keeps the selection while its box is on screen', () => {
    m.selectedId = 'a';
    m.frames = [{ index: 0, rect }];
    renderOverlay();
    expect(m.deselect).not.toHaveBeenCalled();
  });

  it('keeps the selection while no page has been measured yet', () => {
    m.selectedId = 'a';
    m.frames = [];
    renderOverlay();
    expect(m.deselect).not.toHaveBeenCalled();
  });

  it('converts points with the PDF page’s own width', () => {
    m.selectedId = null;
    m.frames = [
      { index: 0, rect, widthPt: 612 },
      { index: 1, rect, widthPt: 842 },
    ];
    renderOverlay();
    expect(m.withPoints).toBe(true);
    expect(m.pageWidthPt!(1)).toBe(842);
    expect(m.pageWidthPt!(0)).toBe(612);
  });

  it('uses the A4 width for books that are not PDFs', () => {
    m.format = 'CBZ';
    m.selectedId = null;
    m.frames = [{ index: 0, rect }];
    renderOverlay();
    expect(m.withPoints).toBe(false);
    expect(m.pageWidthPt!(0)).toBe(595);
  });

  it('reports the selected box style for the toolbar', () => {
    m.selectedId = 'a';
    m.frames = [{ index: 0, rect, widthPt: 612 }];
    m.selectedStyle = { color: '#2563eb', pt: 14 };
    renderOverlay();
    expect(onSelectedStyle).toHaveBeenLastCalledWith({ color: '#2563eb', pt: 14 });
    cleanup();
    m.selectedStyle = null;
    renderOverlay();
    expect(onSelectedStyle).toHaveBeenLastCalledWith(null);
  });

  it('reports the selected box backing too', () => {
    m.selectedId = 'a';
    m.frames = [{ index: 0, rect, widthPt: 612 }];
    m.selectedStyle = { color: '#2563eb', pt: 14, bg: true };
    renderOverlay();
    expect(onSelectedStyle).toHaveBeenLastCalledWith({ color: '#2563eb', pt: 14, bg: true });
  });

  it('hands the layer the backing color of the page as shown', () => {
    renderOverlay();
    expect(m.paperFor).toEqual({ bookKey: 'book-1', isPDF: true });
    expect(m.layer!['paper']).toEqual({ color: '#1e1e1e', opacity: 0.9 });
  });

  describe('floating style panel (desktop, no text tool)', () => {
    const panel = () => document.querySelector('[data-textbox-panel]');
    const renderDesk = (props: { active?: boolean; stylePanel?: boolean } = {}) => {
      const onStylePicked = vi.fn();
      render(
        <TextboxOverlay
          bookKey='book-1'
          active={props.active ?? false}
          selectable
          stylePanel={props.stylePanel ?? true}
          style={{ color: '#1a1a1a', pt: 10 }}
          onStylePicked={onStylePicked}
        />,
      );
      return onStylePicked;
    };

    beforeEach(() => {
      m.frames = [{ index: 0, rect, widthPt: 612 }];
      m.selectedId = 'a';
      m.selectedStyle = { color: '#2563eb', pt: 14 };
    });

    it('shows for a selected box', () => {
      renderDesk();
      expect(panel()).toBeTruthy();
    });

    it('shows for a box being edited', () => {
      m.editingId = 'a';
      renderDesk();
      expect(panel()).toBeTruthy();
    });

    it('is absent with nothing selected', () => {
      m.selectedId = null;
      m.selectedStyle = null;
      renderDesk();
      expect(panel()).toBeNull();
    });

    it('is absent while the text tool is on: the dock has the options then', () => {
      renderDesk({ active: true });
      expect(panel()).toBeNull();
    });

    it('is absent where it is not offered (touch screens)', () => {
      renderDesk({ stylePanel: false });
      expect(panel()).toBeNull();
    });

    it('is absent for a selection on a page turned away', () => {
      m.frames = [{ index: 1, rect }];
      renderDesk();
      expect(panel()).toBeNull();
    });

    it('restyles the box and passes the pick on to be remembered', () => {
      const onStylePicked = renderDesk();
      // No box is drawn here (the layer is mocked), so the panel has
      // nothing to be placed by and stays unseen.
      fireEvent.click(panel()!.querySelector('[aria-label="Text Color: Red"]')!);
      expect(m.restyle).toHaveBeenCalledWith({ color: '#e11d48' });
      expect(onStylePicked).toHaveBeenCalledWith({ color: '#e11d48' });
    });
  });
});
