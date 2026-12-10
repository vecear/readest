import type { KeyActionHandlers } from '@/hooks/useShortcuts';
import type { ShortcutEventLike } from '@/utils/shortcutKeys';
import type { InkTool } from '@/services/handwriting/model';
import type { TextboxKeyActions } from '../textbox/useTextboxKeys';

/** Screen pixels an arrow key moves a selection; ten times that with Shift. */
const NUDGE_PX = 1;
const NUDGE_BIG_PX = 10;

export type AnnotationDomain = 'text' | 'ink';

export interface InkKeyActions {
  deleteSelected: () => boolean;
  nudge: (dxPx: number, dyPx: number) => boolean;
  clearSelection: () => boolean;
  undo: () => void;
  redo: () => void;
}

/** What the annotation shortcuts read and drive in one book. */
export interface AnnotationKeyContext {
  /** Desktop, and this book is the one the keyboard drives. */
  enabled: () => boolean;
  textAvailable: () => boolean;
  /** The drawing tools (dock) are on. */
  drawing: () => boolean;
  /** Text mode is on (counts only while drawing). */
  textMode: () => boolean;
  /** What was last edited by selection or tool, for undo with no tool on. */
  lastDomain: () => AnnotationDomain | null;
  text: () => (TextboxKeyActions & { undo: () => void; redo: () => void }) | null;
  ink: InkKeyActions;
  toggleTextMode: () => void;
  enterTextMode: () => void;
  toggleDrawing: () => void;
  selectTool: (tool: InkTool) => void;
  toggleEraser: () => void;
  saveDrawing: () => boolean;
  /** Turns off whatever tool is on, quick action included; false when none was. */
  closeTools: () => boolean;
  /** A dialog, menu or popup is up, which Escape belongs to. */
  overlayOpen: () => boolean;
  /** Closes the dock's Style panel if it is open; false when it wasn't. */
  closeToolOptions: () => boolean;
  exportPdf: () => boolean;
}

type ShortcutEvent = KeyboardEvent | MessageEvent;

const keyOf = (event?: ShortcutEvent): { key: string; shift: boolean } => {
  if (event instanceof KeyboardEvent) return { key: event.key, shift: event.shiftKey };
  return { key: String(event?.data?.key ?? ''), shift: !!event?.data?.shiftKey };
};

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * The annotation shortcut handlers. Each returns true only when it acted, so
 * a key it shares with the reader (arrows, Enter, Delete, Ctrl+]) keeps its
 * reader meaning otherwise. A key taken in the window stops there, so the
 * reader's own listener doesn't act on it as well.
 */
export const createAnnotationKeyHandlers = (ctx: AnnotationKeyContext): KeyActionHandlers => {
  const handle =
    (action: (event?: ShortcutEvent) => boolean) =>
    (event?: ShortcutEvent): boolean => {
      if (!ctx.enabled()) return false;
      if (event instanceof KeyboardEvent && event.isComposing) return false;
      const done = action(event);
      if (done && event instanceof KeyboardEvent) event.stopImmediatePropagation();
      return done;
    };

  const domain = (): AnnotationDomain | null => {
    if (ctx.drawing()) return ctx.textMode() ? 'text' : 'ink';
    return ctx.lastDomain();
  };

  const history = (step: 'undo' | 'redo') => () => {
    const target = domain();
    if (target === 'text') {
      const text = ctx.text();
      if (!text) return false;
      text[step]();
      return true;
    }
    if (target === 'ink') {
      ctx.ink[step]();
      return true;
    }
    return false;
  };

  const tool = (value: InkTool) => () => {
    ctx.selectTool(value);
    return true;
  };

  return {
    onToggleTextMode: handle(() => {
      if (!ctx.textAvailable()) return false;
      ctx.toggleTextMode();
      return true;
    }),
    onAddTextBox: handle(() => {
      if (!ctx.textAvailable()) return false;
      if (!(ctx.drawing() && ctx.textMode())) ctx.enterTextMode();
      return ctx.text()?.createAtCenter() ?? false;
    }),
    onToggleDrawingTools: handle(() => {
      ctx.toggleDrawing();
      return true;
    }),
    onSelectPen: handle(tool('pen')),
    onSelectMarker: handle(tool('marker')),
    onSelectLine: handle(tool('line')),
    onToggleEraser: handle(() => {
      ctx.toggleEraser();
      return true;
    }),
    onUndoAnnotation: handle(history('undo')),
    onRedoAnnotation: handle(history('redo')),
    onDeleteAnnotation: handle(
      () => (ctx.text()?.deleteSelected() ?? false) || ctx.ink.deleteSelected(),
    ),
    onNudgeAnnotation: handle((event) => {
      const { key, shift } = keyOf(event);
      const direction = ARROWS[key];
      if (!direction) return false;
      const step = shift ? NUDGE_BIG_PX : NUDGE_PX;
      const [dx, dy] = [direction[0] * step, direction[1] * step];
      return (ctx.text()?.nudge(dx, dy) ?? false) || ctx.ink.nudge(dx, dy);
    }),
    onIncreaseTextSize: handle(() => ctx.text()?.stepSize(1) ?? false),
    onDecreaseTextSize: handle(() => ctx.text()?.stepSize(-1) ?? false),
    onEditTextBox: handle(() => ctx.text()?.editSelected() ?? false),
    onSaveDrawing: handle(() => (ctx.drawing() ? ctx.saveDrawing() : false)),
    onExportAnnotatedPdf: handle(() => ctx.exportPdf()),
    // Escape ends in plain reading: it drops a selection and closes the tool
    // in one press (an open text box is ended by its own field first).
    // An open Style panel closes first, the tool on the next press.
    onEscape: handle(() => {
      if (ctx.overlayOpen()) return false;
      if (ctx.closeToolOptions()) return true;
      const textCleared = ctx.text()?.clearSelection() ?? false;
      const inkCleared = ctx.ink.clearSelection();
      const closed = ctx.closeTools();
      return textCleared || inkCleared || closed;
    }),
  };
};

/**
 * With the text tool on, a letter typed where no box is open would reach the
 * reader's single-letter shortcuts (T starts reading aloud, H/L/J/K turn the
 * page). This claims those keys, Shift held or not; arrows, paging, Escape,
 * Space and keys with Ctrl, Alt or Cmd keep their reader meaning.
 */
export const createTextModeKeyGuard =
  (ctx: AnnotationKeyContext) =>
  (key: ShortcutEventLike, event?: ShortcutEvent): boolean => {
    if (!ctx.enabled() || !(ctx.drawing() && ctx.textMode())) return false;
    if (key.ctrlKey || key.altKey || key.metaKey) return false;
    if (!/^\p{L}$/u.test(key.key)) return false;
    if (event instanceof KeyboardEvent && event.isComposing) return false;
    if (ctx.overlayOpen()) return false;
    if (event instanceof KeyboardEvent) event.stopImmediatePropagation();
    return true;
  };
