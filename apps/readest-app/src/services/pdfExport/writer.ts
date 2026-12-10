/**
 * Writes Readest's text boxes and fixed-layout ink into a copy of a PDF as
 * standard annotations (FreeText and Ink), so other PDF readers show them
 * and can edit them. The original bytes are never changed: the result is a
 * new file.
 */

import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  type PDFPage,
  type PDFRef,
  PDFString,
} from 'pdf-lib';
import type { BookNote } from '@/types/book';
import { toHex } from './color';
import { pageGeometry, uprightMatrix, type PageGeometry } from './geometry';
import {
  exportableStrokes,
  exportableTextboxes,
  NM_PREFIX,
  planInk,
  planTextbox,
  textboxRequest,
  type FreeTextAnnot,
  type InkAnnot,
  type TextboxRequest,
} from './plan';

/** A text box drawn as an image: PNG bytes and its size in points. */
export interface TextImage {
  png: Uint8Array;
  /** Height the text takes, in points; the width is the request's. */
  height: number;
}

/** Draws a text box's text; the browser one lives in rasterize.ts. */
export type RasterizeText = (request: TextboxRequest) => Promise<TextImage>;

export interface ExportOptions {
  rasterize: RasterizeText;
  /** Written as /T. */
  author?: string;
}

export interface ExportResult {
  bytes: Uint8Array;
  textboxes: number;
  inks: number;
  /** Notes on pages the PDF does not have. */
  skipped: number;
}

export class EncryptedPdfError extends Error {
  constructor() {
    super('The PDF is encrypted');
    this.name = 'EncryptedPdfError';
  }
}

const fmt = (n: number) => {
  const r = Math.round(n * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
};

const pdfDate = (ms: number) => {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return (
    `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}` +
    `${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`
  );
};

const numbers = (array: PDFArray | undefined): number[] | undefined => {
  if (!array) return undefined;
  const out: number[] = [];
  for (let i = 0; i < array.size(); i++) {
    const n = array.lookup(i);
    if (!(n instanceof PDFNumber)) return undefined;
    out.push(n.asNumber());
  }
  return out;
};

/** The page's visible box and rotation, read the way pdf.js reads them. */
export const geometryOf = (page: PDFPage): PageGeometry =>
  pageGeometry(
    numbers(page.node.MediaBox()) ?? [0, 0, 612, 792],
    numbers(page.node.CropBox()),
    page.node.Rotate()?.asNumber() ?? 0,
  );

const textOf = (value: unknown): string | undefined =>
  value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : undefined;

/**
 * Drops annotations an earlier export wrote (their /NM carries our prefix),
 * so exporting an already exported copy replaces them instead of doubling up.
 * Everything else on the page stays as it was.
 */
const removeOwnAnnots = (doc: PDFDocument, page: PDFPage) => {
  const annots = page.node.Annots();
  if (!annots) return;
  const keep: PDFArray = doc.context.obj([]);
  for (let i = 0; i < annots.size(); i++) {
    const entry = annots.get(i);
    const dict = annots.lookup(i);
    const nm = dict instanceof PDFDict ? textOf(dict.lookup(PDFName.of('NM'))) : undefined;
    if (nm?.startsWith(NM_PREFIX)) continue;
    keep.push(entry);
  }
  if (keep.size() !== annots.size()) page.node.set(PDFName.of('Annots'), keep);
};

const commonEntries = (
  annot: FreeTextAnnot | InkAnnot,
  page: PDFPage,
  author: string,
): Record<string, unknown> => ({
  Type: 'Annot',
  Subtype: annot.subtype,
  Rect: annot.rect.map((n) => Math.round(n * 1000) / 1000),
  P: page.ref,
  NM: PDFHexString.fromText(annot.nm),
  T: PDFHexString.fromText(author),
  M: PDFString.of(pdfDate(annot.modified)),
  CreationDate: PDFString.of(pdfDate(annot.modified)),
  F: 4,
});

const addFreeText = async (
  doc: PDFDocument,
  page: PDFPage,
  annot: FreeTextAnnot,
  image: TextImage,
  author: string,
): Promise<PDFRef> => {
  const ctx = doc.context;
  const png = await doc.embedPng(image.png);
  const [r, g, b] = annot.color;
  // The text sits at the top of a box taller than it (y runs up in the form).
  const textTop = `${fmt(annot.textHeight)} 0 ${fmt(annot.height - annot.textHeight)}`;
  const text = `q ${fmt(annot.width)} 0 0 ${textTop} cm /Im0 Do Q`;
  // A box with a backing: the whole box filled first, the text drawn over it.
  const bg = annot.background;
  const fill = bg
    ? `q /GS0 gs ${bg.color.map(fmt).join(' ')} rg 0 0 ${fmt(annot.width)} ${fmt(annot.height)} re f Q\n`
    : '';
  const form = ctx.flateStream(fill + text, {
    Type: 'XObject',
    Subtype: 'Form',
    BBox: [0, 0, annot.width, annot.height].map((n) => Math.round(n * 1000) / 1000),
    Matrix: uprightMatrix(annot.rotate),
    Resources: {
      XObject: { Im0: png.ref },
      ...(bg && { ExtGState: { GS0: { Type: 'ExtGState', ca: bg.opacity } } }),
    },
  });
  const size = fmt(annot.fontSize);
  const dict = ctx.obj({
    ...commonEntries(annot, page, author),
    Contents: PDFHexString.fromText(annot.contents),
    DA: PDFString.of(`/Helv ${size} Tf ${fmt(r)} ${fmt(g)} ${fmt(b)} rg`),
    DS: PDFString.of(`font: ${size}pt sans-serif; color: ${toHex(annot.color)}`),
    Q: 0,
    BS: { W: 0 },
    // For FreeText, /C is the background: readers that redraw the box keep it.
    ...(bg && { C: bg.color }),
    AP: { N: ctx.register(form) },
    ...(annot.rotate ? { Rotate: annot.rotate } : {}),
  });
  return ctx.register(dict);
};

/**
 * The stroke as the reader draws it: a smooth curve through the samples,
 * bending at each sample between the midpoints around it (quadratic pieces,
 * written as cubics).
 */
const strokePath = (points: [number, number][]): string => {
  const [first, ...rest] = points;
  if (!first) return '';
  if (rest.length === 0)
    return `${fmt(first[0])} ${fmt(first[1])} m ${fmt(first[0])} ${fmt(first[1])} l`;
  const ops = [`${fmt(first[0])} ${fmt(first[1])} m`];
  let from = first;
  for (let i = 1; i < points.length - 1; i++) {
    const via = points[i]!;
    const next = points[i + 1]!;
    const to: [number, number] = [(via[0] + next[0]) / 2, (via[1] + next[1]) / 2];
    const c1 = [from[0] + (2 / 3) * (via[0] - from[0]), from[1] + (2 / 3) * (via[1] - from[1])];
    const c2 = [to[0] + (2 / 3) * (via[0] - to[0]), to[1] + (2 / 3) * (via[1] - to[1])];
    ops.push(
      `${fmt(c1[0]!)} ${fmt(c1[1]!)} ${fmt(c2[0]!)} ${fmt(c2[1]!)} ${fmt(to[0])} ${fmt(to[1])} c`,
    );
    from = to;
  }
  const last = points[points.length - 1]!;
  ops.push(`${fmt(last[0])} ${fmt(last[1])} l`);
  return ops.join('\n');
};

const addInk = (doc: PDFDocument, page: PDFPage, annot: InkAnnot, author: string): PDFRef => {
  const ctx = doc.context;
  const [r, g, b] = annot.color;
  // A marker has flat ends, like the reader's; a dot of marker ink keeps round ends.
  const cap = annot.marker && annot.inkList.every((s) => s.length > 1) ? 0 : 1;
  const content = [
    'q',
    annot.opacity < 1 ? '/GS0 gs' : '',
    `${fmt(r)} ${fmt(g)} ${fmt(b)} RG`,
    `${fmt(annot.width)} w ${cap} J 1 j`,
    ...annot.inkList.map((s) => `${strokePath(s)}\nS`),
    'Q',
  ]
    .filter(Boolean)
    .join('\n');
  const form = ctx.flateStream(content, {
    Type: 'XObject',
    Subtype: 'Form',
    BBox: annot.rect.map((n) => Math.round(n * 1000) / 1000),
    Resources:
      annot.opacity < 1
        ? { ExtGState: { GS0: { Type: 'ExtGState', CA: annot.opacity, ca: annot.opacity } } }
        : {},
  });
  const dict = ctx.obj({
    ...commonEntries(annot, page, author),
    InkList: annot.inkList.map((s) => s.flat().map((n) => Math.round(n * 1000) / 1000)),
    C: annot.color,
    BS: { W: Math.round(annot.width * 1000) / 1000, S: 'S' },
    ...(annot.opacity < 1 ? { CA: annot.opacity } : {}),
    ...(annot.marker ? { IT: 'InkHighlight' } : {}),
    AP: { N: ctx.register(form) },
  });
  return ctx.register(dict);
};

/**
 * A copy of `pdf` with the text boxes and fixed-layout ink of `booknotes`
 * added as annotations. Soft-deleted notes are left out, the PDF's own
 * annotations are kept, and annotations from an earlier export are replaced.
 */
export const writeAnnotatedPdf = async (
  pdf: Uint8Array | ArrayBuffer,
  booknotes: BookNote[],
  { rasterize, author = 'Readest' }: ExportOptions,
): Promise<ExportResult> => {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(pdf, { updateMetadata: false });
  } catch (error) {
    // pdf-lib's EncryptedPDFError is compiled to ES5 and fails instanceof,
    // so it is told apart by its message.
    if (error instanceof Error && /is encrypted/.test(error.message)) {
      throw new EncryptedPdfError();
    }
    throw error;
  }
  const pages = doc.getPages();
  const geoms = new Map<number, PageGeometry>();
  const geomOf = (index: number) => {
    const page = pages[index];
    if (!page) return null;
    if (!geoms.has(index)) geoms.set(index, geometryOf(page));
    return geoms.get(index)!;
  };

  const textboxes = exportableTextboxes(booknotes);
  const strokes = exportableStrokes(booknotes);
  let skipped = 0;
  const added: { page: number; ref: PDFRef }[] = [];

  const inks = planInk(strokes, geomOf);
  skipped += strokes.filter(({ stroke }) => !geomOf(stroke.page!)).length;

  for (const page of new Set([...textboxes.map((t) => t.box.page), ...inks.map((i) => i.page)])) {
    if (pages[page]) removeOwnAnnots(doc, pages[page]);
  }

  for (const ink of inks) {
    added.push({ page: ink.page, ref: addInk(doc, pages[ink.page]!, ink, author) });
  }

  let textboxCount = 0;
  for (const note of textboxes) {
    const geom = geomOf(note.box.page);
    if (!geom) {
      skipped++;
      continue;
    }
    const request = textboxRequest(note, geom);
    const image = await rasterize(request);
    const annot = planTextbox(request, geom, image.height);
    const page = pages[note.box.page]!;
    added.push({ page: note.box.page, ref: await addFreeText(doc, page, annot, image, author) });
    textboxCount++;
  }

  for (const { page, ref } of added) pages[page]!.node.addAnnot(ref);

  const bytes = await doc.save();
  return { bytes, textboxes: textboxCount, inks: inks.length, skipped };
};
