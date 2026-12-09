import type { InkPoint } from './model';

/** A line within this many degrees of horizontal or vertical is snapped to it. */
export const LINE_SNAP_DEGREES = 5;

/** A drag shorter than this (CSS px) is a stray tap, not a line. */
export const LINE_MIN_LENGTH_PX = 8;

/**
 * The straight line from the first sample to the last, in page-normalized
 * points. Angles and length are measured in pixels of `size`, since x and y
 * are normalized to different page dimensions. Pressure is dropped so the
 * line draws at an even width.
 *
 * Returns the start alone while the drag is still too short to be a line,
 * and nothing for no samples. `snapAll` (Shift held) snaps to whichever of
 * horizontal or vertical is nearer, at any angle.
 */
export const straightLine = (
  points: InkPoint[],
  size: { width: number; height: number },
  snapAll: boolean,
): InkPoint[] => {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return [];
  const start: InkPoint = [first[0], first[1]];
  const dx = (last[0] - start[0]) * size.width;
  const dy = (last[1] - start[1]) * size.height;
  if (Math.hypot(dx, dy) < LINE_MIN_LENGTH_PX) return [start];
  // 0 is horizontal, 90 vertical.
  const angle = (Math.atan2(Math.abs(dy), Math.abs(dx)) * 180) / Math.PI;
  if (snapAll ? angle < 45 : angle <= LINE_SNAP_DEGREES) return [start, [last[0], start[1]]];
  if (snapAll || angle >= 90 - LINE_SNAP_DEGREES) return [start, [start[0], last[1]]];
  return [start, [last[0], last[1]]];
};
