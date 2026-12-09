import type { BookNote } from '@/types/book';
import type { InkStroke } from '@/services/handwriting/model';
import type { RasterizeText } from '@/services/pdfExport/writer';

/** A valid 1x1 transparent PNG. */
export const TINY_PNG = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  ),
  (c) => c.charCodeAt(0),
);

/** Stands in for the canvas: every box is two lines tall. */
export const fakeRasterize: RasterizeText = async ({ fontSize, lineHeight }) => ({
  png: TINY_PNG,
  height: 2 * fontSize * lineHeight,
});

export const textbox = (id: string, overrides: Partial<BookNote> = {}): BookNote => ({
  id,
  type: 'textbox',
  cfi: 'epubcfi(/6/2)',
  page: 1,
  color: '#e11d48',
  note: '抗生素：Ceftriaxone 2g QD',
  box: { page: 0, x: 0.1, y: 0.2, w: 0.3, fontSize: 0.02 },
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
  ...overrides,
});

export const stroke = (overrides: Partial<InkStroke> = {}): InkStroke => ({
  id: 's',
  color: '#1f6feb',
  width: 0.006,
  page: 0,
  points: [
    [0.1, 0.5],
    [0.2, 0.55],
    [0.3, 0.5],
  ],
  ...overrides,
});

export const ink = (id: string, strokes: InkStroke[], overrides: Partial<BookNote> = {}) =>
  ({
    id,
    type: 'ink',
    cfi: 'epubcfi(/6/2)',
    note: '',
    ink: strokes,
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    ...overrides,
  }) as BookNote;
