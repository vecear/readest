// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  activeTool,
  closeToolOptions,
  createToolSwitch,
  exclusionStep,
  isOverlayOpen,
  type ToolState,
} from '@/app/reader/components/tools/activeTool';
import { isQuickActionOffClick } from '@/app/reader/components/tools/quickActionToggle';

const idle: ToolState = { drawing: false, textMode: false, quickAction: false, ink: 'pen' };

/** A switch over a live state the fake actions change, as the real ones do. */
const rig = (initial: Partial<ToolState> = {}) => {
  const state: ToolState = { ...idle, ...initial };
  const act = {
    openDrawing: vi.fn((erase: boolean) => {
      state.drawing = true;
      if (erase) state.ink = 'eraser';
    }),
    closeDrawing: vi.fn(() => {
      state.drawing = false;
      state.textMode = false;
    }),
    setTextMode: vi.fn((on: boolean) => {
      state.textMode = on;
    }),
    selectInkTool: vi.fn((tool: ToolState['ink']) => {
      state.ink = tool;
    }),
    setErasing: vi.fn((on: boolean) => {
      if (on) state.ink = 'eraser';
      else if (state.ink === 'eraser') state.ink = 'pen';
    }),
    clearQuickAction: vi.fn(() => {
      state.quickAction = false;
    }),
  };
  const tools = createToolSwitch(() => ({ ...state }), act);
  return { state, act, tools, active: () => activeTool(state) };
};

describe('activeTool', () => {
  it('is one of drawing, text, quick action or none', () => {
    expect(activeTool(idle)).toBeNull();
    expect(activeTool({ ...idle, drawing: true })).toBe('ink');
    expect(activeTool({ ...idle, drawing: true, textMode: true })).toBe('text');
    expect(activeTool({ ...idle, quickAction: true })).toBe('quick');
    // Text mode alone, with the dock down, is not on.
    expect(activeTool({ ...idle, textMode: true })).toBeNull();
  });
});

describe('tool switch', () => {
  it('opens a tool from reading and closes it on the same button again', () => {
    const r = rig();
    expect(r.tools.toggle('text')).toBe(true);
    expect(r.active()).toBe('text');
    expect(r.tools.toggle('text')).toBe(false);
    expect(r.act.closeDrawing).toHaveBeenCalledTimes(1);
    expect(r.active()).toBeNull();

    expect(r.tools.toggle('ink')).toBe(true);
    expect(r.active()).toBe('ink');
    r.tools.toggle('ink');
    expect(r.active()).toBeNull();
    expect(r.act.closeDrawing).toHaveBeenCalledTimes(2);
  });

  it('switches between text and drawing without closing the dock', () => {
    const r = rig({ drawing: true, textMode: true });
    expect(r.tools.toggle('ink')).toBe(true);
    expect(r.active()).toBe('ink');
    expect(r.act.closeDrawing).not.toHaveBeenCalled();
    expect(r.act.openDrawing).not.toHaveBeenCalled();
    r.tools.toggle('text');
    expect(r.active()).toBe('text');
    expect(r.act.closeDrawing).not.toHaveBeenCalled();
  });

  it('turns the quick action off before opening a tool', () => {
    const r = rig({ quickAction: true });
    r.tools.toggle('text');
    expect(r.act.clearQuickAction).toHaveBeenCalled();
    expect(r.state.quickAction).toBe(false);
    expect(r.active()).toBe('text');

    const s = rig({ quickAction: true });
    s.tools.pick('marker');
    expect(s.state.quickAction).toBe(false);
    expect(s.active()).toBe('ink');
    expect(s.state.ink).toBe('marker');
  });

  it('closes the tools when the dock tool in use is picked again, saving first', () => {
    const r = rig({ drawing: true, ink: 'pen' });
    expect(r.tools.pick('pen')).toBe(false);
    expect(r.act.closeDrawing).toHaveBeenCalledTimes(1);
    expect(r.active()).toBeNull();
  });

  it('switches to another dock tool and keeps the dock', () => {
    const r = rig({ drawing: true, ink: 'pen' });
    expect(r.tools.pick('marker')).toBe(true);
    expect(r.state.ink).toBe('marker');
    expect(r.act.closeDrawing).not.toHaveBeenCalled();
    r.tools.pick('eraser');
    expect(r.state.ink).toBe('eraser');
    r.tools.pick('pen');
    expect(r.state.ink).toBe('pen');
    expect(r.active()).toBe('ink');
  });

  it('goes Pen, Text, Pen in the dock, then closes on Pen again', () => {
    const r = rig({ drawing: true, ink: 'pen' });
    r.tools.pick('text');
    expect(r.active()).toBe('text');
    r.tools.pick('pen');
    expect(r.active()).toBe('ink');
    expect(r.act.closeDrawing).not.toHaveBeenCalled();
    r.tools.pick('pen');
    expect(r.active()).toBeNull();
  });

  it('closes the eraser on its own key, and opens the dock on it from reading', () => {
    const r = rig();
    r.tools.pick('eraser');
    expect(r.act.openDrawing).toHaveBeenCalledWith(true);
    expect(r.state.ink).toBe('eraser');
    r.tools.pick('eraser');
    expect(r.active()).toBeNull();
  });

  it('closes whatever is on, quick action included', () => {
    const r = rig({ drawing: true });
    expect(r.tools.close()).toBe(true);
    expect(r.act.closeDrawing).toHaveBeenCalled();

    const q = rig({ quickAction: true });
    expect(q.tools.close()).toBe(true);
    expect(q.act.clearQuickAction).toHaveBeenCalled();

    expect(rig().tools.close()).toBe(false);
  });
});

describe('exclusionStep', () => {
  it('lets the one turned on last stay', () => {
    const both = { drawing: true, quickAction: true };
    expect(exclusionStep({ drawing: true, quickAction: false }, both)).toBe('closeDrawing');
    expect(exclusionStep({ drawing: false, quickAction: true }, both)).toBe('clearQuickAction');
    expect(exclusionStep(null, both)).toBe('clearQuickAction');
    expect(exclusionStep(null, { drawing: true, quickAction: false })).toBeNull();
    expect(exclusionStep(null, { drawing: false, quickAction: true })).toBeNull();
  });
});

describe('isOverlayOpen', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('ignores the hidden annotation popup the reader keeps mounted', () => {
    document.body.innerHTML = '<div class="popup-container" style="visibility:hidden"></div>';
    expect(isOverlayOpen()).toBe(false);
  });

  it('sees dialogs and open menus', () => {
    document.body.innerHTML = '<dialog open></dialog>';
    expect(isOverlayOpen()).toBe(true);
    document.body.innerHTML = '<details class="dropdown" open></details>';
    expect(isOverlayOpen()).toBe(true);
    document.body.innerHTML = '<details class="dropdown"></details>';
    expect(isOverlayOpen()).toBe(false);
  });
});

describe('closeToolOptions', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it("closes the dock's open Style panel through its own button", () => {
    document.body.innerHTML = `
      <div class="bar">
        <div data-testid="handwriting-options"></div>
        <button aria-expanded="false" id="other"></button>
        <button aria-expanded="true" id="style"></button>
      </div>`;
    const clicked: string[] = [];
    document.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => {
        clicked.push(b.id);
        if (b.id === 'style')
          document.querySelector('[data-testid="handwriting-options"]')!.remove();
      }),
    );
    expect(closeToolOptions()).toBe(true);
    expect(clicked).toEqual(['style']);
    expect(closeToolOptions()).toBe(false);
  });

  it('does nothing with the panel closed', () => {
    document.body.innerHTML = '<div><button aria-expanded="false"></button></div>';
    expect(closeToolOptions()).toBe(false);
  });
});

describe('quick action button pressed again', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('turns the quick action off from its own button only, and only while on', () => {
    document.body.innerHTML = `
      <div class="header-tools-start"><button class="dropdown-toggle"><svg><path/></svg></button></div>
      <div class="header-tools-end"><button class="dropdown-toggle" id="view"></button></div>`;
    const icon = document.querySelector('.header-tools-start path');
    expect(isQuickActionOffClick(true, icon)).toBe(true);
    expect(isQuickActionOffClick(false, icon)).toBe(false);
    expect(isQuickActionOffClick(true, document.getElementById('view'))).toBe(false);
  });
});
