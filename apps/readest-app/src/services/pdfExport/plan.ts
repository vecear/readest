/**
 * What gets written: Readest booknotes turned into plain annotation
 * descriptions in PDF user space. No PDF library and no DOM here, so this is
 * the part the unit tests pin down; writer.ts serializes the result.
 */

import type { BookNote } from '@/types/book';
import type { InkPoint, InkStroke } from '@/services/handwriting/model';
import {
  normalizeBgColor,
  TEXTBOX_BG_OPACITY,
  validBgOpacity,
} from '@/services/textbox/background';
import { isTextboxNote, type TextboxNote } from '@/services/textbox/notes';
import { parseColor, type Rgb } from './color';
import { displaySize, toPdfPoint, toPdfRect, type PageGeometry, type PdfRect } from './geometry';

/** Prefix of the /NM of every annotation this exporter writes. */
export const NM_PREFIX = 'readest-';

/** Line height of a text box, as the reader shows it (TextboxLayer). */
export const TEXTBOX_LINE_HEIGHT = 1.3;

/** Opacity of marker ink, as the reader draws it (handwriting renderer). */
export const MARKER_OPACITY = 0.45;

/** Same rule as the reader: pressure 0.5 draws the pen width. */
const pressureScale = (p: number | undefined) => 0.5 + (p ?? 0.5);

/** A text box laid out on its page, in points. */
export interface TextboxRequest {
  note: TextboxNote;
  page: number;
  text: string;
  color: string;
  /** Font size in points. */
  fontSize: number;
  /** Box width in points, as the page is shown. */
  width: number;
  lineHeight: number;
}

export interface FreeTextAnnot {
  subtype: 'FreeText';
  nm: string;
  page: number;
  rect: PdfRect;
  contents: string;
  color: Rgb;
  fontSize: number;
  /** Size of the upright appearance (as the page is shown), in points. */
  width: number;
  height: number;
  /** Height of the text image, which goes at the top of the appearance, in points. */
  textHeight: number;
  rotate: PageGeometry['rotate'];
  modified: number;
  /**
   * A box with `bg`: filled under its text, in its own color or white (a
   * printed page is white, so the page's color is taken as white).
   */
  background?: { color: Rgb; opacity: number };
}

export interface InkAnnot {
  subtype: 'Ink';
  nm: string;
  page: number;
  rect: PdfRect;
  /** One list of user-space points per stroke. */
  inkList: [number, number][][];
  color: Rgb;
  /** Stroke width in points. */
  width: number;
  /** 1 for pen ink; below 1 for a marker. */
  opacity: number;
  marker: boolean;
  modified: number;
}

export type PlannedAnnot = FreeTextAnnot | InkAnnot;

const live = (note: BookNote) => !note.deletedAt;

/** Text boxes worth exporting: live, placeable and not blank. */
export const exportableTextboxes = (notes: BookNote[]): TextboxNote[] =>
  notes.filter(
    (note): note is TextboxNote => isTextboxNote(note) && live(note) && !!note.note.trim(),
  );

/** Fixed-layout strokes worth exporting, with the note they belong to. */
export const exportableStrokes = (notes: BookNote[]): { note: BookNote; stroke: InkStroke }[] =>
  notes
    .filter((note) => note.type === 'ink' && live(note) && Array.isArray(note.ink))
    .flatMap((note) =>
      (note.ink ?? [])
        .filter(
          (stroke) =>
            Number.isInteger(stroke.page) &&
            stroke.page! >= 0 &&
            !stroke.anchor &&
            stroke.points.length > 0 &&
            stroke.points.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])),
        )
        .map((stroke) => ({ note, stroke })),
    );

/** A text box in points on a page shown `geom`-wise. */
export const textboxRequest = (note: TextboxNote, geom: PageGeometry): TextboxRequest => {
  const { width: pageWidth } = displaySize(geom);
  return {
    note,
    page: note.box.page,
    text: note.note.replace(/\s+$/u, ''),
    color: note.color || '#000000',
    fontSize: note.box.fontSize * pageWidth,
    width: note.box.w * pageWidth,
    lineHeight: TEXTBOX_LINE_HEIGHT,
  };
};

/**
 * The FreeText annotation for a text box whose text is `textHeight` pt tall.
 * A box with a set height is at least that tall, its text at the top.
 */
export const planTextbox = (
  request: TextboxRequest,
  geom: PageGeometry,
  textHeight: number,
): FreeTextAnnot => {
  const { note } = request;
  const size = displaySize(geom);
  const height =
    note.box.h === undefined ? textHeight : Math.max(textHeight, note.box.h * size.height);
  return {
    subtype: 'FreeText',
    nm: NM_PREFIX + note.id,
    page: request.page,
    rect: toPdfRect(geom, note.box.x, note.box.y, note.box.w, height / size.height),
    contents: request.text,
    color: parseColor(request.color),
    fontSize: request.fontSize,
    width: request.width,
    height,
    textHeight,
    rotate: geom.rotate,
    modified: note.updatedAt || note.createdAt || Date.now(),
    ...(note.box.bg && {
      background: {
        color: parseColor(normalizeBgColor(note.box.bgColor) ?? '#ffffff'),
        opacity: validBgOpacity(note.box.bgOpacity) ?? TEXTBOX_BG_OPACITY,
      },
    }),
  };
};

const strokeWidth = (stroke: InkStroke, pageWidth: number) => {
  const base = stroke.width * pageWidth;
  if (stroke.tool === 'marker') return base;
  const pressures = stroke.points.map((p) => p[2]).filter((p): p is number => p !== undefined);
  if (pressures.length === 0) return base;
  const mean = pressures.reduce((sum, p) => sum + pressureScale(p), 0) / pressures.length;
  return base * mean;
};

/**
 * Ink annotations for a page's strokes. Strokes of one note that share page,
 * color, width and tool go into one annotation, so a drawing stays one object
 * in other readers; each differing kind gets its own (an Ink annotation has
 * one color and width).
 */
export const planInk = (
  strokes: { note: BookNote; stroke: InkStroke }[],
  geoms: (page: number) => PageGeometry | null,
): InkAnnot[] => {
  const groups = new Map<string, { note: BookNote; strokes: InkStroke[]; index: number }>();
  const counters = new Map<string, number>();
  for (const { note, stroke } of strokes) {
    const key = [note.id, stroke.page, stroke.color, stroke.width, stroke.tool ?? 'pen'].join('|');
    let group = groups.get(key);
    if (!group) {
      const index = counters.get(note.id) ?? 0;
      counters.set(note.id, index + 1);
      group = { note, strokes: [], index };
      groups.set(key, group);
    }
    group.strokes.push(stroke);
  }

  const annots: InkAnnot[] = [];
  for (const { note, strokes: group, index } of groups.values()) {
    const first = group[0]!;
    const geom = geoms(first.page!);
    if (!geom) continue;
    const pageWidth = displaySize(geom).width;
    const marker = first.tool === 'marker';
    const width = Math.max(
      0.1,
      group.reduce((max, s) => Math.max(max, strokeWidth(s, pageWidth)), 0),
    );
    const inkList = group.map((s) => s.points.map((p: InkPoint) => toPdfPoint(geom, p[0], p[1])));
    const xs = inkList.flat().map((p) => p[0]);
    const ys = inkList.flat().map((p) => p[1]);
    const pad = width / 2 + 1;
    annots.push({
      subtype: 'Ink',
      nm: `${NM_PREFIX}${note.id}${index ? `-${index}` : ''}`,
      page: first.page!,
      rect: [
        Math.min(...xs) - pad,
        Math.min(...ys) - pad,
        Math.max(...xs) + pad,
        Math.max(...ys) + pad,
      ],
      inkList,
      color: parseColor(first.color),
      width,
      opacity: marker ? MARKER_OPACITY : 1,
      marker,
      modified: note.updatedAt || note.createdAt || Date.now(),
    });
  }
  return annots;
};
