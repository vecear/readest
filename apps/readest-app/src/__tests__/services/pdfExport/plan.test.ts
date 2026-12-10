// @vitest-environment node
import { describe, it, expect } from 'vitest';

import { pageGeometry } from '@/services/pdfExport/geometry';
import {
  exportableStrokes,
  exportableTextboxes,
  MARKER_OPACITY,
  planInk,
  planTextbox,
  textboxRequest,
} from '@/services/pdfExport/plan';
import { TEXTBOX_BG_OPACITY } from '@/services/textbox/background';
import type { TextboxNote } from '@/services/textbox/notes';
import { ink, stroke, textbox } from './fixtures';

const a4 = pageGeometry([0, 0, 595, 842], undefined, 0);

describe('what gets exported', () => {
  it('leaves out soft-deleted, blank and foreign notes', () => {
    const notes = [
      textbox('live'),
      textbox('gone', { deletedAt: 1 }),
      textbox('blank', { note: '   ' }),
      textbox('broken', { box: undefined }),
      ink('ink-live', [stroke()]),
      ink('ink-gone', [stroke()], { deletedAt: 1 }),
      ink('ink-reflow', [stroke({ page: undefined, anchor: 'epubcfi(/6/4!/2)' })]),
    ];
    expect(exportableTextboxes(notes).map((n) => n.id)).toEqual(['live']);
    expect(exportableStrokes(notes).map(({ note }) => note.id)).toEqual(['ink-live']);
  });
});

describe('planTextbox', () => {
  it('sizes the box in points from page-width fractions', () => {
    const note = textbox('t') as TextboxNote;
    const request = textboxRequest(note, a4);
    expect(request.fontSize).toBeCloseTo(0.02 * 595);
    expect(request.width).toBeCloseTo(0.3 * 595);
    expect(request.text).toBe('抗生素：Ceftriaxone 2g QD');
  });

  it('places the FreeText rect from the top-left corner down', () => {
    const note = textbox('t') as TextboxNote;
    const annot = planTextbox(textboxRequest(note, a4), a4, 40);
    expect(annot.nm).toBe('readest-t');
    expect(annot.rect[0]).toBeCloseTo(59.5);
    expect(annot.rect[2]).toBeCloseTo(59.5 + 178.5);
    expect(annot.rect[3]).toBeCloseTo(842 - 0.2 * 842);
    expect(annot.rect[1]).toBeCloseTo(842 - 0.2 * 842 - 40);
    expect(annot.color[0]).toBeCloseTo(0xe1 / 255, 2);
    expect(annot.contents).toBe(note.note);
  });

  it('keeps the box as tall as its set height, the text from the top', () => {
    const base = textbox('t') as TextboxNote;
    const note = { ...base, box: { ...base.box, h: 0.1 } };
    const annot = planTextbox(textboxRequest(note, a4), a4, 40);
    expect(annot.height).toBeCloseTo(84.2);
    expect(annot.textHeight).toBe(40);
    expect(annot.rect[3]).toBeCloseTo(842 - 0.2 * 842);
    expect(annot.rect[1]).toBeCloseTo(842 - 0.2 * 842 - 84.2);
  });

  it('lets the text run past a set height shorter than it', () => {
    const base = textbox('t') as TextboxNote;
    const note = { ...base, box: { ...base.box, h: 0.01 } };
    const annot = planTextbox(textboxRequest(note, a4), a4, 40);
    expect(annot.height).toBe(40);
    expect(annot.rect[1]).toBeCloseTo(842 - 0.2 * 842 - 40);
  });

  it('sizes a box with no set height to its text', () => {
    const annot = planTextbox(textboxRequest(textbox('t') as TextboxNote, a4), a4, 40);
    expect(annot.height).toBe(40);
    expect(annot.textHeight).toBe(40);
  });

  it('gives a box with bg a white, slightly see-through backing', () => {
    const base = textbox('t') as TextboxNote;
    const note = { ...base, box: { ...base.box, bg: true as const } };
    const annot = planTextbox(textboxRequest(note, a4), a4, 40);
    expect(annot.background).toEqual({ color: [1, 1, 1], opacity: TEXTBOX_BG_OPACITY });
  });

  it('fills a box with bg in its own color and opacity', () => {
    const base = textbox('t') as TextboxNote;
    const note = {
      ...base,
      box: { ...base.box, bg: true as const, bgColor: '#fef9c3', bgOpacity: 0.5 },
    };
    const annot = planTextbox(textboxRequest(note, a4), a4, 40);
    expect(annot.background!.opacity).toBe(0.5);
    const [r, g, b] = annot.background!.color;
    expect(r).toBeCloseTo(254 / 255);
    expect(g).toBeCloseTo(249 / 255);
    expect(b).toBeCloseTo(195 / 255);
  });

  it('keeps white for a box with only an opacity, and ignores a malformed color', () => {
    const base = textbox('t') as TextboxNote;
    const note = {
      ...base,
      box: { ...base.box, bg: true as const, bgColor: 'nope', bgOpacity: 0.25 },
    };
    const annot = planTextbox(textboxRequest(note, a4), a4, 40);
    expect(annot.background).toEqual({ color: [1, 1, 1], opacity: 0.25 });
  });

  it('gives no backing to a box with a color but bg off', () => {
    const base = textbox('t') as TextboxNote;
    const note = { ...base, box: { ...base.box, bgColor: '#fef9c3', bgOpacity: 0.5 } };
    expect(planTextbox(textboxRequest(note, a4), a4, 40)).not.toHaveProperty('background');
  });

  it('plans a box without bg exactly as before, with no background key', () => {
    const annot = planTextbox(textboxRequest(textbox('t') as TextboxNote, a4), a4, 40);
    expect(annot).not.toHaveProperty('background');
  });
});

describe('planInk', () => {
  it('writes pen strokes as an InkList in user space', () => {
    const [annot] = planInk(exportableStrokes([ink('i', [stroke()])]), () => a4);
    expect(annot!.subtype).toBe('Ink');
    expect(annot!.opacity).toBe(1);
    expect(annot!.width).toBeCloseTo(0.006 * 595);
    expect(annot!.inkList[0]![0]![0]).toBeCloseTo(59.5);
    expect(annot!.inkList[0]![0]![1]).toBeCloseTo(842 * 0.5);
    const [llx, lly, urx, ury] = annot!.rect;
    expect(llx).toBeLessThan(59.5);
    expect(urx).toBeGreaterThan(0.3 * 595);
    expect(lly).toBeLessThan(842 * 0.45);
    expect(ury).toBeGreaterThan(842 * 0.5);
  });

  it('makes marker ink translucent', () => {
    const [annot] = planInk(
      exportableStrokes([ink('m', [stroke({ tool: 'marker', color: '#facc15', width: 0.03 })])]),
      () => a4,
    );
    expect(annot!.marker).toBe(true);
    expect(annot!.opacity).toBe(MARKER_OPACITY);
    expect(annot!.opacity).toBeLessThan(1);
  });

  it('keeps a two-point line as a two-point ink stroke', () => {
    const line = stroke({
      points: [
        [0.1, 0.1],
        [0.9, 0.1],
      ],
    });
    const [annot] = planInk(exportableStrokes([ink('l', [line])]), () => a4);
    expect(annot!.inkList).toHaveLength(1);
    expect(annot!.inkList[0]).toHaveLength(2);
  });

  it('groups a note’s strokes by page, color, width and tool', () => {
    const annots = planInk(
      exportableStrokes([
        ink('g', [
          stroke({ id: 'a' }),
          stroke({ id: 'b' }),
          stroke({ id: 'c', color: '#c2410c' }),
          stroke({ id: 'd', page: 1 }),
        ]),
      ]),
      () => a4,
    );
    expect(annots.map((a) => [a.nm, a.page, a.inkList.length])).toEqual([
      ['readest-g', 0, 2],
      ['readest-g-1', 0, 1],
      ['readest-g-2', 1, 1],
    ]);
  });

  it('scales pen width by the mean pressure', () => {
    const pressed = stroke({
      points: [
        [0.1, 0.1, 1],
        [0.2, 0.2, 1],
      ],
    });
    const [annot] = planInk(exportableStrokes([ink('p', [pressed])]), () => a4);
    expect(annot!.width).toBeCloseTo(0.006 * 595 * 1.5);
  });

  it('drops strokes on pages the PDF lacks', () => {
    const annots = planInk(exportableStrokes([ink('x', [stroke({ page: 7 })])]), (page) =>
      page === 0 ? a4 : null,
    );
    expect(annots).toEqual([]);
  });
});
