import type { BookNote } from '@/types/book';
import { nextBooknoteStamp } from '@/utils/booknoteStamp';
import { normalizeBgColor, validBgOpacity } from './background';
import { DEFAULT_TEXTBOX_WIDTH, type TextboxBox } from './model';
import { fitTextboxSpan } from './width';

export type TextboxNote = BookNote & { type: 'textbox'; box: TextboxBox };

const round = (value: number) => Math.round(value * 10000) / 10000;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

// The least height kept: a hair, so rounding never makes it zero.
const MIN_HEIGHT = 0.0001;

/** The backing color and opacity a box keeps: well-formed ones only. */
const backingOf = (box: TextboxBox): Pick<TextboxBox, 'bgColor' | 'bgOpacity'> => {
  const bgColor = normalizeBgColor(box.bgColor);
  const bgOpacity = validBgOpacity(box.bgOpacity);
  return {
    ...(bgColor && { bgColor }),
    ...(bgOpacity !== null && { bgOpacity: round(bgOpacity) }),
  };
};

/**
 * The box kept on its page: the corner inside the page, at least a few
 * characters wide, and a box near the right edge moved left to fit rather
 * than narrowed (see fitTextboxSpan). A set height is kept (rounded, at most
 * the page); a box without one gets none.
 */
const fitBox = (box: TextboxBox): TextboxBox => {
  const fontSize = round(clamp01(box.fontSize));
  const { x, w } = fitTextboxSpan(box.x, box.w, fontSize);
  // Rounded, the left edge could push the box past the page by a hair.
  const left = round(x);
  return {
    page: box.page,
    x: left,
    y: round(clamp01(box.y)),
    w: Math.min(round(w), round(1 - left)),
    ...(finite(box.h) && box.h > 0 && { h: Math.max(round(Math.min(box.h, 1)), MIN_HEIGHT) }),
    fontSize,
    ...(box.bg === true && { bg: true as const }),
    ...backingOf(box),
  };
};

/** A textbox with geometry this app can place; foreign or broken data is skipped. */
export const isTextboxNote = (note: BookNote): note is TextboxNote => {
  if (note.type !== 'textbox') return false;
  const box = note.box;
  return (
    !!box &&
    Number.isInteger(box.page) &&
    box.page >= 0 &&
    finite(box.x) &&
    finite(box.y) &&
    finite(box.w) &&
    finite(box.fontSize) &&
    (box.h === undefined || (finite(box.h) && box.h > 0)) &&
    (box.bg === undefined || typeof box.bg === 'boolean')
  );
};

export interface NewTextbox {
  id: string;
  /** Section index (0-based) of the page. */
  page: number;
  x: number;
  y: number;
  w?: number;
  fontSize: number;
  color: string;
  text: string;
  /** Draws the box on a backing in the page's color (see TextboxBox.bg). */
  bg?: boolean;
  /** The backing's color and opacity (see TextboxBox); malformed ones are dropped. */
  bgColor?: string;
  bgOpacity?: number;
  /** CFI of the page's section, so the sidebar can go to it. */
  cfi: string;
  now?: number;
}

export const createTextboxNote = ({
  id,
  page,
  x,
  y,
  w = DEFAULT_TEXTBOX_WIDTH,
  fontSize,
  color,
  text,
  bg,
  bgColor,
  bgOpacity,
  cfi,
  now = Date.now(),
}: NewTextbox): TextboxNote => ({
  id,
  type: 'textbox',
  cfi,
  page: page + 1,
  color,
  note: text,
  box: fitBox({
    page,
    x,
    y,
    w,
    fontSize,
    ...(bg && { bg: true }),
    ...(bgColor !== undefined && { bgColor }),
    ...(bgOpacity !== undefined && { bgOpacity }),
  }),
  createdAt: now,
  updatedAt: now,
});

export interface TextboxPatch {
  text?: string;
  /** Another page (section index) for the box, with `cfi` of that page. */
  page?: number;
  cfi?: string;
  x?: number;
  y?: number;
  w?: number;
  /** The least height, a fraction of the page height (see TextboxBox). */
  h?: number;
  fontSize?: number;
  color?: string;
  /** Turns the box's backing on or off (see TextboxBox.bg). */
  bg?: boolean;
  /** The backing's color; empty goes back to the page's color. A malformed one is ignored. */
  bgColor?: string;
  /** The backing's opacity, 0..1. A malformed one is ignored. */
  bgOpacity?: number;
}

export const updateTextboxNote = (
  note: TextboxNote,
  { text, color, cfi, bg, bgColor, bgOpacity, ...geometry }: TextboxPatch,
  now = Date.now(),
): TextboxNote => ({
  ...note,
  ...(geometry.page !== undefined && { page: geometry.page + 1 }),
  cfi: cfi ?? note.cfi,
  note: text ?? note.note,
  color: color ?? note.color,
  box: fitBox({
    ...note.box,
    ...geometry,
    page: geometry.page ?? note.box.page,
    ...(bg !== undefined && { bg: bg ? true : undefined }),
    ...(bgColor === '' && { bgColor: undefined }),
    ...(bgColor && normalizeBgColor(bgColor) && { bgColor }),
    ...(validBgOpacity(bgOpacity) !== null && { bgOpacity }),
  }),
  updatedAt: nextBooknoteStamp(note, now),
});

/** Soft delete: the tombstone syncs, so the box goes on every device. */
export const deleteTextboxNote = <T extends BookNote>(note: T, now = Date.now()): T => ({
  ...note,
  deletedAt: nextBooknoteStamp(note, now),
});

/** Live, non-blank textboxes on one page (section index). */
export const textboxesOnPage = (notes: BookNote[], page: number): TextboxNote[] =>
  notes.filter(
    (note): note is TextboxNote =>
      isTextboxNote(note) && !note.deletedAt && note.box.page === page && !!note.note.trim(),
  );

/** The notes with `note` in place of the one with its id, or added at the end. */
export const upsertBooknote = (notes: BookNote[], note: BookNote): BookNote[] => {
  const index = notes.findIndex((n) => n.id === note.id);
  if (index === -1) return [...notes, note];
  return notes.map((n, i) => (i === index ? note : n));
};
