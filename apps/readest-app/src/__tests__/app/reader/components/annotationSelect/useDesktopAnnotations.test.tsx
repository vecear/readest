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

const switchFake = () => ({
  close: vi.fn(() => true),
  open: vi.fn(),
  toggle: vi.fn(() => true),
  pick: vi.fn(() => true),
});

let ink = hw();
let tools = switchFake();
const setup = () =>
  renderHook(() =>
    useDesktopAnnotations({
      bookKey: 'book-1',
      hw: ink,
      textboxRef: { current: null },
      textAvailable: true,
      textActive: false,
      tools,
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
  tools = switchFake();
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

  it('sends the tool keys through the tool switch', () => {
    setup();
    keydown('r');
    expect(tools.pick).toHaveBeenLastCalledWith('eraser');
    keydown('p');
    expect(tools.pick).toHaveBeenLastCalledWith('pen');
    keydown('g');
    expect(tools.pick).toHaveBeenLastCalledWith('marker');
    keydown('i');
    expect(tools.pick).toHaveBeenLastCalledWith('line');
    keydown('D', { shiftKey: true });
    expect(tools.toggle).toHaveBeenLastCalledWith('ink');
  });

  it('closes the tool in use on Escape', () => {
    setup();
    keydown('Escape');
    expect(tools.close).toHaveBeenCalled();
  });

  it('leaves Escape to an open dialog', () => {
    document.body.innerHTML = '<dialog open></dialog>';
    setup();
    keydown('Escape');
    expect(tools.close).not.toHaveBeenCalled();
    document.body.innerHTML = '';
  });

  it('leaves keys alone on phones and for books the keyboard is not on', () => {
    env.isMobile = true;
    setup();
    keydown('p');
    expect(tools.pick).not.toHaveBeenCalled();
    cleanup();
    env.isMobile = false;
    useSidebarStore.setState({ sideBarBookKey: 'book-2' });
    setup();
    keydown('p');
    expect(tools.pick).not.toHaveBeenCalled();
  });
});
