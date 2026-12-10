import type { InkTool } from '@/services/handwriting/model';

/**
 * The annotation tools a reader can have on, at most one at a time:
 * - `ink`: the drawing tools (pen, marker, line or eraser in the dock),
 * - `text`: the text box tool (the dock's Text, the header's T),
 * - `quick`: the reader's instant quick action on selection (Instant Highlight…).
 * With none on the book is in plain reading: a selection opens the annotation
 * popup, and on desktop boxes and strokes can still be picked.
 */
export type ToolId = 'ink' | 'text' | 'quick';

/** A tool in the drawing dock, or its key. */
export type InkPick = InkTool | 'eraser';

export interface ToolState {
  /** The drawing dock is up. */
  drawing: boolean;
  /** Text mode, counted only while drawing. */
  textMode: boolean;
  /** An instant quick action is set (and quick actions are enabled). */
  quickAction: boolean;
  /** The dock's ink tool in use. */
  ink: InkPick;
}

export const activeTool = (state: ToolState): ToolId | null => {
  if (state.drawing) return state.textMode ? 'text' : 'ink';
  return state.quickAction ? 'quick' : null;
};

export interface ToolActions {
  /** Brings up the drawing dock, starting on the eraser when asked. */
  openDrawing: (erase: boolean) => void;
  /** Saves the drawing, then takes the dock down. */
  closeDrawing: () => void;
  setTextMode: (on: boolean) => void;
  /** Picks a pen, marker or line (which also turns the eraser off). */
  selectInkTool: (tool: InkTool) => void;
  setErasing: (on: boolean) => void;
  /** Turns the instant quick action off. */
  clearQuickAction: () => void;
}

export interface ToolSwitch {
  /** Leaves whatever tool is on; false when none was. */
  close: () => boolean;
  /** Turns a tool on, closing any other first. */
  open: (tool: 'ink' | 'text', pick?: InkPick) => void;
  /**
   * A tool's own button or key (header T, Instant Draw, X, Shift+D): the tool
   * in use closes, any other is switched to. True when it ended up on.
   */
  toggle: (tool: 'ink' | 'text') => boolean;
  /**
   * A dock tool or its key (P, G, I, R, the dock's Text): the one in use again
   * closes the tools, another is switched to. True when it ended up on.
   */
  pick: (pick: InkPick | 'text') => boolean;
}

/** One place that switches tools, so every entry keeps the one-tool rule. */
export const createToolSwitch = (read: () => ToolState, act: ToolActions): ToolSwitch => {
  const close = () => {
    const state = read();
    if (state.drawing) {
      act.closeDrawing();
      return true;
    }
    if (state.quickAction) {
      act.clearQuickAction();
      return true;
    }
    return false;
  };

  const open = (tool: 'ink' | 'text', pick?: InkPick) => {
    const state = read();
    if (state.quickAction) act.clearQuickAction();
    act.setTextMode(tool === 'text');
    const erase = tool === 'ink' && pick === 'eraser';
    if (pick && pick !== 'eraser') act.selectInkTool(pick);
    if (state.drawing) act.setErasing(erase);
    else act.openDrawing(erase);
  };

  const toggle = (tool: 'ink' | 'text') => {
    if (activeTool(read()) === tool) {
      close();
      return false;
    }
    open(tool);
    return true;
  };

  const pick = (choice: InkPick | 'text') => {
    if (choice === 'text') return toggle('text');
    const state = read();
    if (activeTool(state) === 'ink' && state.ink === choice) {
      close();
      return false;
    }
    open('ink', choice);
    return true;
  };

  return { close, open, toggle, pick };
};

/**
 * Keeps the quick action and the drawing dock from being on together when
 * either is turned on from elsewhere (the reader's settings, a tap on ink):
 * the one turned on last stays.
 */
export const exclusionStep = (
  prev: { drawing: boolean; quickAction: boolean } | null,
  next: { drawing: boolean; quickAction: boolean },
): 'closeDrawing' | 'clearQuickAction' | null => {
  if (!next.drawing || !next.quickAction) return null;
  if (prev && !prev.quickAction) return 'closeDrawing';
  return 'clearQuickAction';
};

/**
 * Whether a dialog, menu or popup is up: Escape is theirs then. The reader
 * keeps one annotation popup mounted off screen and hidden, which doesn't count.
 */
export const isOverlayOpen = (doc: Document = document): boolean => {
  if (
    doc.querySelector('dialog[open], [role="dialog"], [role="alertdialog"], details.dropdown[open]')
  )
    return true;
  return Array.from(doc.querySelectorAll<HTMLElement>('.popup-container')).some((el) => {
    const view = doc.defaultView;
    if (view && view.getComputedStyle(el).visibility === 'hidden') return false;
    const rect = el.getBoundingClientRect();
    return rect.bottom > 0 && rect.right > 0;
  });
};

/**
 * Closes the drawing dock's Style panel (colors, sizes) when it is open, by
 * its own toggle so the dock's state stays in step. False when none was open.
 */
export const closeToolOptions = (doc: Document = document): boolean => {
  const panel = doc.querySelector('[data-testid="handwriting-options"]');
  const toggle = panel?.parentElement?.querySelector<HTMLElement>('button[aria-expanded="true"]');
  if (!toggle) return false;
  toggle.click();
  return true;
};
