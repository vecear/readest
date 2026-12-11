/** A finger's target (CSS px): a selected box's grip and delete button on a touch screen. */
export const TOUCH_TARGET = 40;
const HALF = TOUCH_TARGET / 2;

/** A corner of a selected box: where a finger's grips sit. */
export type TouchCorner = 'nw' | 'ne' | 'sw' | 'se';

/** A box on the layer, CSS px from the layer's top-left. */
export interface PlacedBox {
  left: number;
  top: number;
  width: number;
}

export interface LayerSize {
  width: number;
  height: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), Math.max(min, max));

/** A corner grip's center on the layer, across: just outside the box, kept a half target inside the layer. */
const gripX = (box: PlacedBox, pad: number, layer: LayerSize | null, corner: TouchCorner) => {
  const x = corner.endsWith('w') ? box.left - pad : box.left + box.width + pad;
  return layer ? clamp(x, HALF, layer.width - HALF) : x;
};

/** The top grips' center on the layer, down: just above the box, kept a half target inside the layer. */
const gripTop = (box: PlacedBox, pad: number, layer: LayerSize | null) => {
  const y = box.top - pad;
  return layer ? clamp(y, HALF, layer.height - HALF) : y;
};

/**
 * Where the delete button of a selected box sits on a touch screen, as its
 * center's offsets from the box's top and right edges (CSS px). Its target
 * never covers a corner grip's: a full target above the top right grip; with
 * no room above, level with the top grips, a full target right of the top
 * right one, else left of the top left one, else between them. Kept a half
 * target inside the layer, which clips, so a box at the edge of the screen
 * can still be deleted.
 */
export const touchDeleteSpot = (
  box: PlacedBox,
  pad: number,
  layer: LayerSize | null,
): { top: number; right: number } => {
  const west = gripX(box, pad, layer, 'nw');
  const east = gripX(box, pad, layer, 'ne');
  const top = gripTop(box, pad, layer);
  let cx = east;
  let cy = top - TOUCH_TARGET;
  if (layer && cy < HALF) {
    cy = top;
    if (east + TOUCH_TARGET <= layer.width - HALF) cx = east + TOUCH_TARGET;
    else if (west - TOUCH_TARGET >= HALF) cx = west - TOUCH_TARGET;
    else cx = (west + east) / 2;
  }
  return { top: cy - box.top, right: box.left + box.width - cx };
};

/**
 * A corner grip's center on a touch screen, as CSS `left` and `top` in the
 * box: just outside the corner, or a half target inside the layer's edges
 * when that is nearer them. The box's height follows its text, so a bottom
 * corner's is left to CSS (`100%`), held off the layer's bottom with `min()`.
 */
export const touchGripSpot = (
  box: PlacedBox,
  pad: number,
  layer: LayerSize | null,
  corner: TouchCorner,
): { left: string; top: string } => {
  const left = `${gripX(box, pad, layer, corner) - box.left}px`;
  if (corner.startsWith('n')) return { left, top: `${gripTop(box, pad, layer) - box.top}px` };
  const below = `calc(100% + ${pad}px)`;
  return { left, top: layer ? `min(${below}, ${layer.height - HALF - box.top}px)` : below };
};
