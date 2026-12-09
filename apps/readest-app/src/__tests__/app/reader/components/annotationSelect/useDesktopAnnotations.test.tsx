// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useDesktopAnnotations } from '@/app/reader/components/annotationSelect/useDesktopAnnotations';
import { useSidebarStore } from '@/store/sidebarStore';

const env = vi.hoisted(() => ({ isMobile: false }));
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ appService: { isDesktopApp: !env.isMobile, isMobile: env.isMobile } }),
}));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/store/bookDataStore', () => ({
  useBookDataStore: (selector: (s: unknown) => unknown) =>
    selector({ getBookData: () => null, getConfig: () => null }),
}));

const hw = () => ({
  visible: true,
  enabled: false,
  setEnabled: vi.fn(),
  erasing: false,
  setErasing: vi.fn(),
  selectTool: vi.fn(),
  undo: vi.fn(),
  redo: vi.fn(),
  strokeSelectable: true,
  strokeMovable: true,
  strokeAt: vi.fn(() => null),
  strokeBounds: vi.fn(() => null),
  removeStroke: vi.fn(() => false),
  moveStroke: vi.fn(() => false),
});

let ink = hw();
const setup = () =>
  renderHook(() =>
    useDesktopAnnotations({
      bookKey: 'book-1',
      hw: ink,
      textboxRef: { current: null },
      textAvailable: true,
      textActive: false,
      setTextMode: vi.fn(),
      textSelected: false,
      saveDrawing: () => true,
    }),
  );

const keydown = (key: string, init: KeyboardEventInit = {}) =>
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));
  });

beforeEach(() => {
  ink = hw();
  env.isMobile = false;
  localStorage.clear();
  useSidebarStore.setState({ sideBarBookKey: 'book-1' });
});
afterEach(cleanup);

describe('useDesktopAnnotations', () => {
  it('is on for desktop only', () => {
    expect(setup().result.current.desktop).toBe(true);
    cleanup();
    env.isMobile = true;
    expect(setup().result.current.desktop).toBe(false);
  });

  it('opens the tools on the eraser key with the eraser kept on', () => {
    const { result } = setup();
    keydown('r');
    expect(ink.setEnabled).toHaveBeenCalledWith(true);
    expect(result.current.takePendingErase()).toBe(true);
    expect(result.current.takePendingErase()).toBe(false);
  });

  it('opens the tools with the pen on P', () => {
    setup();
    keydown('p');
    expect(ink.selectTool).toHaveBeenCalledWith('pen');
    expect(ink.setEnabled).toHaveBeenCalledWith(true);
  });

  it('leaves keys alone on phones and for books the keyboard is not on', () => {
    env.isMobile = true;
    setup();
    keydown('p');
    expect(ink.selectTool).not.toHaveBeenCalled();
    cleanup();
    env.isMobile = false;
    useSidebarStore.setState({ sideBarBookKey: 'book-2' });
    setup();
    keydown('p');
    expect(ink.selectTool).not.toHaveBeenCalled();
  });
});
