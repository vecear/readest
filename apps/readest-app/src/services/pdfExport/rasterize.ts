/**
 * Draws a text box's text in the browser, the way the reader shows it, as a
 * transparent PNG for the FreeText appearance. Drawing it as an image needs no
 * embedded CJK font and looks the same as on screen in any PDF reader; the
 * real text still goes in /Contents.
 */

import type { TextboxRequest } from './plan';
import type { RasterizeText, TextImage } from './writer';
import { wrapText } from './wrap';

/** Pixels per point: 4 is 288 dpi, sharp in print and when zoomed in. */
const SCALE = 4;
/** Longest canvas side; past this a browser may refuse to draw. */
const MAX_SIDE = 8000;

export const DEFAULT_TEXT_FONT =
  'system-ui, -apple-system, "Segoe UI", "PingFang TC", "Microsoft JhengHei", "Noto Sans CJK TC", "Noto Sans TC", sans-serif';

const fontFamilyOf = (): string => {
  if (typeof document === 'undefined') return DEFAULT_TEXT_FONT;
  const family = getComputedStyle(document.body).fontFamily;
  return family ? `${family}, ${DEFAULT_TEXT_FONT}` : DEFAULT_TEXT_FONT;
};

const makeCanvas = (width: number, height: number) => {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

const toPng = async (canvas: OffscreenCanvas | HTMLCanvasElement): Promise<Uint8Array> => {
  const blob =
    'convertToBlob' in canvas
      ? await canvas.convertToBlob({ type: 'image/png' })
      : await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Canvas toBlob failed'))),
            'image/png',
          ),
        );
  return new Uint8Array(await blob.arrayBuffer());
};

/** A rasterizer for text boxes; `fontFamily` defaults to the app's own font. */
export const createCanvasRasterizer =
  (fontFamily = fontFamilyOf()): RasterizeText =>
  async ({ text, color, fontSize, width, lineHeight }: TextboxRequest): Promise<TextImage> => {
    const font = `${fontSize}px ${fontFamily}`;
    const probe = makeCanvas(1, 1).getContext('2d') as
      | OffscreenCanvasRenderingContext2D
      | CanvasRenderingContext2D
      | null;
    if (!probe) throw new Error('Canvas 2D is not available');
    probe.font = font;
    // Measured in points (1 canvas px = 1 pt at this font size).
    const lines = wrapText(text, width, (s) => probe.measureText(s).width);
    const lineBox = fontSize * lineHeight;
    const height = Math.max(lineBox, lines.length * lineBox);

    const scale = Math.min(SCALE, MAX_SIDE / width, MAX_SIDE / height);
    const canvas = makeCanvas(Math.ceil(width * scale), Math.ceil(height * scale));
    const ctx = canvas.getContext('2d') as
      | OffscreenCanvasRenderingContext2D
      | CanvasRenderingContext2D
      | null;
    if (!ctx) throw new Error('Canvas 2D is not available');
    ctx.scale(scale, scale);
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    lines.forEach((line, i) => ctx.fillText(line, 0, (i + 0.5) * lineBox));
    return { png: await toPng(canvas), height };
  };
