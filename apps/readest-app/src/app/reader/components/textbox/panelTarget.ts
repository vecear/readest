/** Marks the floating style panel of a selected text box (TextboxStylePanel). */
export const TEXTBOX_PANEL_ATTR = 'data-textbox-panel';

/** Whether a node is in the floating style panel: a press or focus there keeps the box. */
export const inTextboxPanel = (node: EventTarget | null | undefined): boolean =>
  !!(node as Element | null)?.closest?.(`[${TEXTBOX_PANEL_ATTR}]`);
