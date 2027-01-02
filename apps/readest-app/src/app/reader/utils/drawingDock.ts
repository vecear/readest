import type { Insets } from '@/types/misc';

// The drawing dock (h-13); see HandwritingBars.
const DOCK_HEIGHT = 52;
const GAP = 8;

/**
 * Band of book text (px from the cell's bottom) kept clear for the drawing
 * dock while drawing mode is on, so no line sits under it. FoliateViewer
 * consumes it via applyMarginAndGap, like the TTS mini player.
 */
export const getDrawingDockClearance = (gridInsets: Insets) => ({
  bottom: gridInsets.bottom + DOCK_HEIGHT + GAP,
});

/**
 * The height-to-width ratio above which a fixed-layout view set to automatic
 * spreads shows one page instead of two. Copied from `#isPortrait` in
 * packages/foliate-js/fixed-layout.js, which does not export it: if upstream
 * changes the threshold there, change it here too.
 */
export const PORTRAIT_SPREAD_RATIO = 1.2;

const isPortrait = (width: number, height: number) => height > width * PORTRAIT_SPREAD_RATIO;

/** Whether a box shows as many pages with `clearance` px taken off its height. */
export const clearanceKeepsSpread = (box: { width: number; height: number }, clearance: number) =>
  isPortrait(box.width, box.height) === isPortrait(box.width, box.height - clearance);

/**
 * Bottom padding (px) of the reader container that keeps a paginated
 * fixed-layout page clear of the drawing dock. `box` is the container's border
 * box, which its own padding does not change, so measuring again with the
 * padding applied gives the same answer. `autoSpread` says whether the renderer
 * picks one or two pages by the container's ratio; 0 when it does and the
 * padding would switch between them.
 */
export const getPaginatedDockClearance = ({
  isFixedLayout,
  autoSpread,
  dockBottom,
  box,
}: {
  isFixedLayout: boolean;
  autoSpread: boolean;
  dockBottom: number | null;
  box: { width: number; height: number } | null;
}) => {
  if (!isFixedLayout || dockBottom === null) return 0;
  if (!box || box.width <= 0 || box.height <= 0) return 0;
  return !autoSpread || clearanceKeepsSpread(box, dockBottom) ? dockBottom : 0;
};
