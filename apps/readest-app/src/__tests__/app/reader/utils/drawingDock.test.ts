// @vitest-environment node
import { describe, it, expect } from 'vitest';

import {
  clearanceKeepsSpread,
  getDrawingDockClearance,
  getPaginatedDockClearance,
} from '@/app/reader/utils/drawingDock';

describe('getDrawingDockClearance', () => {
  it('keeps the text clear of the drawing dock, inside the safe area', () => {
    const insets = { top: 24, right: 0, bottom: 16, left: 0 };
    // The h-13 dock with an 8px gap to the text; nothing covers the top.
    expect(getDrawingDockClearance(insets)).toEqual({ bottom: 16 + 52 + 8 });
  });
});

describe('getPaginatedDockClearance', () => {
  it('keeps the spread when the shorter box stays on the same side of 1.2', () => {
    expect(clearanceKeepsSpread({ width: 704, height: 933 }, 60)).toBe(true); // 873 > 844.8
    expect(clearanceKeepsSpread({ width: 933, height: 704 }, 60)).toBe(true); // landscape both ways
    expect(clearanceKeepsSpread({ width: 800, height: 1000 }, 60)).toBe(false); // 1000 > 960, 940 is not
    expect(clearanceKeepsSpread({ width: 1000, height: 1200 }, 60)).toBe(true); // exactly 1.2 is not portrait
    expect(clearanceKeepsSpread({ width: 1000, height: 1201 }, 60)).toBe(false);
  });

  it('clears the dock only for a fixed-layout page whose spread it will not flip', () => {
    const box = { width: 1024, height: 768 }; // the reader container, not the 593-wide page inside it
    const args = { isFixedLayout: true, autoSpread: true, dockBottom: 60, box };
    expect(getPaginatedDockClearance(args)).toBe(60);
    expect(getPaginatedDockClearance({ ...args, isFixedLayout: false })).toBe(0);
    expect(getPaginatedDockClearance({ ...args, dockBottom: null })).toBe(0);
    expect(getPaginatedDockClearance({ ...args, box: null })).toBe(0);
    expect(getPaginatedDockClearance({ ...args, box: { width: 0, height: 0 } })).toBe(0);
    expect(getPaginatedDockClearance({ ...args, box: { width: 800, height: 1000 } })).toBe(0);
  });

  it('always clears the dock when the ratio does not decide the spread', () => {
    const box = { width: 800, height: 1000 }; // would cross 1.2
    const args = { isFixedLayout: true, autoSpread: false, dockBottom: 60, box };
    expect(getPaginatedDockClearance(args)).toBe(60);
    expect(getPaginatedDockClearance({ ...args, isFixedLayout: false })).toBe(0);
    expect(getPaginatedDockClearance({ ...args, dockBottom: null })).toBe(0);
    expect(getPaginatedDockClearance({ ...args, box: null })).toBe(0);
    expect(getPaginatedDockClearance({ ...args, box: { width: 0, height: 0 } })).toBe(0);
  });
});
