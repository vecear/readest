/** A finger's target (CSS px): a selected box's grip and delete button on a touch screen. */
export const TOUCH_TARGET = 40;
const HALF = TOUCH_TARGET / 2;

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

/**
 * Where the delete button of a selected box sits on a touch screen, as its
 * center's offsets from the box's top and right edges (CSS px): above the
 * top right corner, clear of the frame; to the left of the top left corner
 * when there is no room above. Kept a half target inside the layer, which
 * clips, so a box at the edge of the screen can still be deleted.
 */
export const touchDeleteSpot = (
  box: PlacedBox,
  pad: number,
  layer: LayerSize | null,
): { top: number; right: number } => {
  const above = box.top - pad - HALF;
  const roomAbove = !layer || above >= HALF;
  let cx = roomAbove ? box.left + box.width + pad : box.left - pad - HALF;
  let cy = roomAbove ? above : box.top + HALF;
  if (layer) {
    cx = clamp(cx, HALF, layer.width - HALF);
    cy = clamp(cy, HALF, layer.height - HALF);
  }
  return { top: cy - box.top, right: box.left + box.width - cx };
};

/**
 * A right side grip's center on a touch screen, as CSS `left` and `top` in
 * the box: just outside the bottom right corner (or the middle of the right
 * side, `side`), or a half target inside the layer's right and bottom edges
 * when that is nearer them. The box's height follows its text, so the bottom
 * is left to CSS (`100%`).
 */
export const touchGripSpot = (
  box: PlacedBox,
  pad: number,
  layer: LayerSize | null,
  side = false,
): { left: string; top: string } => {
  const outside = `calc(100% + ${pad}px)`;
  const top = side ? '50%' : outside;
  if (!layer) return { left: outside, top };
  const maxLeft = layer.width - HALF - box.left;
  const maxTop = layer.height - HALF - box.top;
  return { left: `min(${outside}, ${maxLeft}px)`, top: `min(${top}, ${maxTop}px)` };
};
