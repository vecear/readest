/**
 * Page geometry for writing annotations into a PDF. Readest stores positions
 * as fractions (0..1, origin top-left) of the page as it is shown, which is
 * how pdf.js draws it: the CropBox (clipped to the MediaBox) turned by the
 * page's /Rotate. A PDF annotation lives in the page's unrotated user space:
 * points, origin bottom-left. Everything here converts between the two.
 */

export type Rotation = 0 | 90 | 180 | 270;

/** The visible box of a page in user space, and how it is turned on screen. */
export interface PageGeometry {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Clockwise, as /Rotate turns the page for display. */
  rotate: Rotation;
}

/** [llx, lly, urx, ury] in user space. */
export type PdfRect = [number, number, number, number];

/** Any /Rotate value as one of the four turns; /Rotate is a multiple of 90. */
export const normalizeRotation = (degrees: number): Rotation => {
  const quarter = Math.round((Number.isFinite(degrees) ? degrees : 0) / 90);
  return ((((quarter % 4) + 4) % 4) * 90) as Rotation;
};

const normalizeBox = (box: number[]): [number, number, number, number] => {
  const [a = 0, b = 0, c = 0, d = 0] = box;
  return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)];
};

/**
 * The page's visible geometry from its raw MediaBox, CropBox and /Rotate. The
 * CropBox is clipped to the MediaBox, as pdf.js does; a CropBox that misses
 * the MediaBox altogether falls back to the MediaBox.
 */
export const pageGeometry = (
  mediaBox: number[],
  cropBox: number[] | undefined,
  rotate: number,
): PageGeometry => {
  const media = normalizeBox(mediaBox);
  let box = media;
  if (cropBox && cropBox.length === 4) {
    const crop = normalizeBox(cropBox);
    const clipped: [number, number, number, number] = [
      Math.max(crop[0], media[0]),
      Math.max(crop[1], media[1]),
      Math.min(crop[2], media[2]),
      Math.min(crop[3], media[3]),
    ];
    if (clipped[2] > clipped[0] && clipped[3] > clipped[1]) box = clipped;
  }
  return { x0: box[0], y0: box[1], x1: box[2], y1: box[3], rotate: normalizeRotation(rotate) };
};

/** Width and height of the page as shown, in points. */
export const displaySize = (geom: PageGeometry): { width: number; height: number } => {
  const w = geom.x1 - geom.x0;
  const h = geom.y1 - geom.y0;
  return geom.rotate === 90 || geom.rotate === 270
    ? { width: h, height: w }
    : { width: w, height: h };
};

/** A point given as fractions of the shown page, in user space. */
export const toPdfPoint = (geom: PageGeometry, u: number, v: number): [number, number] => {
  const { x0, y0, x1, y1 } = geom;
  const w = x1 - x0;
  const h = y1 - y0;
  switch (geom.rotate) {
    case 90:
      return [x0 + v * w, y0 + u * h];
    case 180:
      return [x1 - u * w, y0 + v * h];
    case 270:
      return [x1 - v * w, y1 - u * h];
    default:
      return [x0 + u * w, y1 - v * h];
  }
};

/** The user-space rect covering a rect given in fractions of the shown page. */
export const toPdfRect = (
  geom: PageGeometry,
  u: number,
  v: number,
  du: number,
  dv: number,
): PdfRect => {
  const [ax, ay] = toPdfPoint(geom, u, v);
  const [bx, by] = toPdfPoint(geom, u + du, v + dv);
  return [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)];
};

/**
 * Form matrix that turns an appearance drawn upright (as the page is shown)
 * against the page's /Rotate, so it reads upright on screen: the viewer turns
 * the page, and the annotation with it, clockwise by `rotate`.
 */
export const uprightMatrix = (rotate: Rotation): [number, number, number, number, 0, 0] => {
  switch (rotate) {
    case 90:
      return [0, 1, -1, 0, 0, 0];
    case 180:
      return [-1, 0, 0, -1, 0, 0];
    case 270:
      return [0, -1, 1, 0, 0, 0];
    default:
      return [1, 0, 0, 1, 0, 0];
  }
};
