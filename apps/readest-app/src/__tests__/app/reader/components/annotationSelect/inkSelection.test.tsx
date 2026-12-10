// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useInkSelection } from '@/app/reader/components/annotationSelect/useInkSelection';
import InkSelectionOutline from '@/app/reader/components/annotationSelect/InkSelectionOutline';
import { eventDispatcher } from '@/utils/event';

vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));

const bounds = { left: 120, top: 80, width: 60, height: 10 };

const fakeInk = () => ({
  strokeAt: vi.fn((x: number) => (x < 200 ? 's1' : null)),
  strokeBounds: vi.fn((id: string) => (id === 's1' ? bounds : null)),
  removeStroke: vi.fn(() => true),
  moveStroke: vi.fn(() => true),
});

const tap = (windowX: number, windowY = 85, bookKey = 'book-1') =>
  eventDispatcher.dispatchSync('iframe-single-click', { bookKey, windowX, windowY });

let ink = fakeInk();
const setup = (active = true, movable = true) =>
  renderHook(() => useInkSelection({ bookKey: 'book-1', active, movable, ink }));

beforeEach(() => {
  ink = fakeInk();
});
afterEach(cleanup);

describe('useInkSelection', () => {
  it('selects the stroke clicked on, taking the click from the page', () => {
    const onSelect = vi.fn();
    const { result } = renderHook(() =>
      useInkSelection({ bookKey: 'book-1', active: true, movable: true, ink, onSelect }),
    );
    let consumed = false;
    act(() => {
      consumed = tap(150);
    });
    expect(consumed).toBe(true);
    expect(result.current.selectedId).toBe('s1');
    expect(result.current.bounds).toEqual(bounds);
    expect(onSelect).toHaveBeenCalled();
  });

  it('lets a click on bare page through, dropping the selection', () => {
    const { result } = setup();
    act(() => {
      tap(150);
    });
    let consumed = true;
    act(() => {
      consumed = tap(400);
    });
    expect(consumed).toBe(false);
    expect(result.current.selectedId).toBeNull();
  });

  it('ignores clicks while off and on other books', () => {
    const off = setup(false);
    act(() => {
      expect(tap(150)).toBe(false);
    });
    expect(off.result.current.selectedId).toBeNull();
    off.unmount();
    const other = setup();
    act(() => {
      expect(tap(150, 85, 'book-2')).toBe(false);
    });
    expect(other.result.current.selectedId).toBeNull();
  });

  it('deletes and nudges the selected stroke', () => {
    const { result } = setup();
    act(() => {
      tap(150);
    });
    act(() => {
      expect(result.current.nudge(1, 0)).toBe(true);
    });
    expect(ink.moveStroke).toHaveBeenCalledWith('s1', 1, 0);
    act(() => {
      expect(result.current.deleteSelected()).toBe(true);
    });
    expect(ink.removeStroke).toHaveBeenCalledWith('s1');
    expect(result.current.selectedId).toBeNull();
    expect(result.current.deleteSelected()).toBe(false);
  });

  it('does not move ink that cannot move', () => {
    const { result } = setup(true, false);
    act(() => {
      tap(150);
    });
    expect(result.current.nudge(1, 0)).toBe(false);
    expect(ink.moveStroke).not.toHaveBeenCalled();
  });

  it('drops a selection whose stroke is no longer on screen', () => {
    const { result, rerender } = setup();
    act(() => {
      tap(150);
    });
    ink.strokeBounds.mockReturnValue(null);
    rerender();
    expect(result.current.selectedId).toBeNull();
  });

  it('drops the selection on a press elsewhere in the window', () => {
    const { result } = setup();
    act(() => {
      tap(150);
    });
    act(() => {
      window.dispatchEvent(new Event('pointerdown'));
    });
    expect(result.current.selectedId).toBeNull();
  });
});

describe('InkSelectionOutline', () => {
  it('outlines the stroke relative to the ink layer and drags it', () => {
    const onMove = vi.fn();
    render(
      <InkSelectionOutline
        bounds={bounds}
        origin={{ left: 100, top: 50 }}
        movable
        onMove={onMove}
      />,
    );
    const el = screen.getByTestId('ink-selection');
    expect(el.style.left).toBe('16px');
    expect(el.style.top).toBe('26px');
    fireEvent.pointerDown(el, { clientX: 130, clientY: 85 });
    fireEvent.pointerMove(window, { clientX: 150, clientY: 95 });
    fireEvent.pointerUp(window, { clientX: 150, clientY: 95 });
    expect(onMove).toHaveBeenCalledWith(20, 10);
  });

  it('holds the pointer for the drag, so a move over the page still reaches it', () => {
    render(<InkSelectionOutline bounds={bounds} origin={{ left: 0, top: 0 }} movable />);
    const el = screen.getByTestId('ink-selection');
    const capture = vi.fn();
    el.setPointerCapture = capture;
    fireEvent.pointerDown(el, { clientX: 130, clientY: 85, pointerId: 5 });
    expect(capture).toHaveBeenCalledWith(5);
  });

  it('offers a delete button on its top right corner, sized like a text box one', () => {
    const onDelete = vi.fn();
    const onMove = vi.fn();
    render(
      <InkSelectionOutline
        bounds={bounds}
        origin={{ left: 0, top: 0 }}
        movable
        onMove={onMove}
        onDelete={onDelete}
      />,
    );
    const el = screen.getByTestId('ink-selection');
    const del = screen.getByRole('button', { name: 'Delete' });
    expect(el.contains(del)).toBe(true);
    expect(del.className).toMatch(/\bh-6 w-6\b/);
    expect(del.className).toContain('pointer-coarse:h-10');
    expect(del.style.top).toBe('0px');
    expect(del.style.right).toBe('0px');
    // A press on it is not the start of a drag.
    fireEvent.pointerDown(del, { clientX: 190, clientY: 76 });
    fireEvent.pointerUp(window, { clientX: 220, clientY: 96 });
    expect(onMove).not.toHaveBeenCalled();
    fireEvent.click(del);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('shows no delete button where it cannot delete', () => {
    render(<InkSelectionOutline bounds={bounds} origin={{ left: 0, top: 0 }} />);
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('does not drag ink that cannot move', () => {
    const onMove = vi.fn();
    render(<InkSelectionOutline bounds={bounds} origin={{ left: 0, top: 0 }} onMove={onMove} />);
    const el = screen.getByTestId('ink-selection');
    fireEvent.pointerDown(el, { clientX: 130, clientY: 85 });
    fireEvent.pointerUp(window, { clientX: 150, clientY: 95 });
    expect(onMove).not.toHaveBeenCalled();
  });
});
