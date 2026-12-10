// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  decodePDFRawStream,
  degrees,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFStream,
  PDFString,
} from 'pdf-lib';

import { EncryptedPdfError, writeAnnotatedPdf } from '@/services/pdfExport/writer';
import { fakeRasterize, ink, stroke, textbox } from './fixtures';

/** Three A4 pages; page 2 turned 90 and cropped; page 1 has a note of its own. */
const samplePdf = async () => {
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]);
  const turned = doc.addPage([595, 842]);
  turned.setRotation(degrees(90));
  turned.setCropBox(20, 30, 500, 700);
  doc.addPage([595, 842]);
  const existing = doc.context.register(
    doc.context.obj({
      Type: 'Annot',
      Subtype: 'Text',
      Rect: [10, 10, 30, 30],
      Contents: PDFString.of('original'),
      NM: PDFString.of('theirs-1'),
    }),
  );
  doc.getPage(0).node.addAnnot(existing);
  return doc.save();
};

const text = (value: unknown) =>
  value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : undefined;

const annotsOf = async (bytes: Uint8Array) => {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((page) => {
    const annots = page.node.Annots();
    const list: PDFDict[] = [];
    for (let i = 0; i < (annots?.size() ?? 0); i++) list.push(annots!.lookup(i, PDFDict));
    return list.map((dict) => ({
      dict,
      subtype: dict.lookup(PDFName.of('Subtype'), PDFName).decodeText(),
      nm: text(dict.lookup(PDFName.of('NM'))),
      contents: text(dict.lookup(PDFName.of('Contents'))),
      rect: dict
        .lookup(PDFName.of('Rect'), PDFArray)
        .asArray()
        .map((n) => (n as PDFNumber).asNumber()),
      num: (key: string) => (dict.lookup(PDFName.of(key)) as PDFNumber | undefined)?.asNumber(),
    }));
  });
};

const notes = [
  textbox('tb1', { note: '肺炎：注意 CRP 追蹤' }),
  textbox('tb2', {
    note: '旋轉頁的註解',
    box: { page: 1, x: 0.5, y: 0.5, w: 0.2, fontSize: 0.02 },
  }),
  textbox('tb-deleted', { deletedAt: 5 }),
  ink('pen', [stroke()]),
  ink('marker', [stroke({ tool: 'marker', color: '#facc15', width: 0.03, page: 2 })]),
  ink('gone', [stroke({ page: 2 })], { deletedAt: 9 }),
];

describe('writeAnnotatedPdf', () => {
  it('adds FreeText and Ink annotations and keeps the PDF’s own', async () => {
    const result = await writeAnnotatedPdf(await samplePdf(), notes, {
      rasterize: fakeRasterize,
    });
    expect(result).toMatchObject({ textboxes: 2, inks: 2, skipped: 0 });
    const pages = await annotsOf(result.bytes);
    expect(pages).toHaveLength(3);
    expect(pages[0]!.map((a) => a.subtype)).toEqual(['Text', 'Ink', 'FreeText']);
    expect(pages[0]![0]!.contents).toBe('original');
    expect(pages[1]!.map((a) => a.subtype)).toEqual(['FreeText']);
    expect(pages[2]!.map((a) => a.nm)).toEqual(['readest-marker']);
  });

  it('writes the text as Unicode, print flag, author and an appearance', async () => {
    const { bytes } = await writeAnnotatedPdf(await samplePdf(), notes, {
      rasterize: fakeRasterize,
    });
    const free = (await annotsOf(bytes))[0]!.find((a) => a.subtype === 'FreeText')!;
    expect(free.contents).toBe('肺炎：注意 CRP 追蹤');
    expect(free.nm).toBe('readest-tb1');
    expect(free.num('F')).toBe(4);
    expect(text(free.dict.lookup(PDFName.of('T')))).toBe('Readest');
    expect(text(free.dict.lookup(PDFName.of('M')))).toMatch(/^D:\d{14}Z$/);
    expect(text(free.dict.lookup(PDFName.of('DA')))).toMatch(/Tf .* rg$/);
    const ap = free.dict.lookup(PDFName.of('AP'), PDFDict);
    const form = ap.lookup(PDFName.of('N'), PDFStream);
    expect(form.dict.lookup(PDFName.of('Subtype'), PDFName).decodeText()).toBe('Form');
    // Box at (0.1, 0.2), 0.3 wide on A4; fake raster is two lines tall.
    const height = 2 * 0.02 * 595 * 1.3;
    expect(free.rect[0]).toBeCloseTo(59.5, 2);
    expect(free.rect[2]).toBeCloseTo(59.5 + 178.5, 2);
    expect(free.rect[3]).toBeCloseTo(842 * 0.8, 2);
    expect(free.rect[1]).toBeCloseTo(842 * 0.8 - height, 2);
  });

  it('draws the text at the top of a box taller than it', async () => {
    const tall = textbox('tall', {
      box: { page: 0, x: 0.1, y: 0.2, w: 0.3, fontSize: 0.02, h: 0.2 },
    });
    const { bytes } = await writeAnnotatedPdf(await samplePdf(), [tall], {
      rasterize: fakeRasterize,
    });
    const free = (await annotsOf(bytes))[0]!.find((a) => a.subtype === 'FreeText')!;
    const textHeight = 2 * 0.02 * 595 * 1.3;
    expect(free.rect[3]! - free.rect[1]!).toBeCloseTo(0.2 * 842, 2);
    const form = free.dict.lookup(PDFName.of('AP'), PDFDict).lookup(PDFName.of('N'), PDFStream);
    const bbox = form.dict
      .lookup(PDFName.of('BBox'), PDFArray)
      .asArray()
      .map((n) => (n as PDFNumber).asNumber());
    expect(bbox[3]).toBeCloseTo(0.2 * 842, 2);
    const content = new TextDecoder().decode(decodePDFRawStream(form as PDFRawStream).decode());
    const r = (n: number) => String(Math.round(n * 1000) / 1000);
    expect(content).toBe(
      `q ${r(0.3 * 595)} 0 0 ${r(textHeight)} 0 ${r(0.2 * 842 - textHeight)} cm /Im0 Do Q`,
    );
  });

  it('fills a box with bg white under its text, with /C as its background color', async () => {
    const backed = textbox('backed', {
      box: { page: 0, x: 0.1, y: 0.2, w: 0.3, fontSize: 0.02, h: 0.2, bg: true },
    });
    const { bytes } = await writeAnnotatedPdf(await samplePdf(), [backed], {
      rasterize: fakeRasterize,
    });
    const free = (await annotsOf(bytes))[0]!.find((a) => a.subtype === 'FreeText')!;
    const c = free.dict
      .lookup(PDFName.of('C'), PDFArray)
      .asArray()
      .map((n) => (n as PDFNumber).asNumber());
    expect(c).toEqual([1, 1, 1]);
    const form = free.dict.lookup(PDFName.of('AP'), PDFDict).lookup(PDFName.of('N'), PDFStream);
    const content = new TextDecoder().decode(decodePDFRawStream(form as PDFRawStream).decode());
    const r = (n: number) => String(Math.round(n * 1000) / 1000);
    const textHeight = 2 * 0.02 * 595 * 1.3;
    expect(content).toBe(
      `q /GS0 gs 1 1 1 rg 0 0 ${r(0.3 * 595)} ${r(0.2 * 842)} re f Q\n` +
        `q ${r(0.3 * 595)} 0 0 ${r(textHeight)} 0 ${r(0.2 * 842 - textHeight)} cm /Im0 Do Q`,
    );
    const gs = form.dict
      .lookup(PDFName.of('Resources'), PDFDict)
      .lookup(PDFName.of('ExtGState'), PDFDict)
      .lookup(PDFName.of('GS0'), PDFDict);
    expect((gs.lookup(PDFName.of('ca')) as PDFNumber).asNumber()).toBe(0.9);
  });

  it('fills a box with its own backing color and opacity, /C in the same color', async () => {
    const backed = textbox('tinted', {
      box: {
        page: 0,
        x: 0.1,
        y: 0.2,
        w: 0.3,
        fontSize: 0.02,
        h: 0.2,
        bg: true,
        bgColor: '#fef9c3',
        bgOpacity: 0.5,
      },
    });
    const { bytes } = await writeAnnotatedPdf(await samplePdf(), [backed], {
      rasterize: fakeRasterize,
    });
    const free = (await annotsOf(bytes))[0]!.find((a) => a.subtype === 'FreeText')!;
    const c = free.dict
      .lookup(PDFName.of('C'), PDFArray)
      .asArray()
      .map((n) => (n as PDFNumber).asNumber());
    expect(c[0]).toBeCloseTo(254 / 255);
    expect(c[1]).toBeCloseTo(249 / 255);
    expect(c[2]).toBeCloseTo(195 / 255);
    const form = free.dict.lookup(PDFName.of('AP'), PDFDict).lookup(PDFName.of('N'), PDFStream);
    const content = new TextDecoder().decode(decodePDFRawStream(form as PDFRawStream).decode());
    const r = (n: number) => String(Math.round(n * 1000) / 1000);
    expect(content.startsWith(`q /GS0 gs 0.996 0.976 0.765 rg 0 0 ${r(0.3 * 595)} `)).toBe(true);
    const gs = form.dict
      .lookup(PDFName.of('Resources'), PDFDict)
      .lookup(PDFName.of('ExtGState'), PDFDict)
      .lookup(PDFName.of('GS0'), PDFDict);
    expect((gs.lookup(PDFName.of('ca')) as PDFNumber).asNumber()).toBe(0.5);
  });

  it('writes a box without bg with no /C and no fill', async () => {
    const { bytes } = await writeAnnotatedPdf(await samplePdf(), notes, {
      rasterize: fakeRasterize,
    });
    const free = (await annotsOf(bytes))[0]!.find((a) => a.subtype === 'FreeText')!;
    expect(free.dict.lookup(PDFName.of('C'))).toBeUndefined();
    const form = free.dict.lookup(PDFName.of('AP'), PDFDict).lookup(PDFName.of('N'), PDFStream);
    const resources = form.dict.lookup(PDFName.of('Resources'), PDFDict);
    expect(resources.lookup(PDFName.of('ExtGState'))).toBeUndefined();
  });

  it('turns the text box on a rotated, cropped page', async () => {
    const { bytes } = await writeAnnotatedPdf(await samplePdf(), notes, {
      rasterize: fakeRasterize,
    });
    const free = (await annotsOf(bytes))[1]![0]!;
    expect(free.num('Rotate')).toBe(90);
    const form = free.dict.lookup(PDFName.of('AP'), PDFDict).lookup(PDFName.of('N'), PDFStream);
    const matrix = form.dict
      .lookup(PDFName.of('Matrix'), PDFArray)
      .asArray()
      .map((n) => (n as PDFNumber).asNumber());
    expect(matrix).toEqual([0, 1, -1, 0, 0, 0]);
    // Crop box (20, 30) 500 x 700 shown 700 wide, 500 tall.
    const fontPt = 0.02 * 700;
    const height = 2 * fontPt * 1.3;
    const [llx, lly, urx, ury] = free.rect;
    expect(llx).toBeCloseTo(20 + 0.5 * 500, 2);
    expect(urx).toBeCloseTo(20 + 0.5 * 500 + height, 2);
    expect(lly).toBeCloseTo(30 + 0.5 * 700, 2);
    expect(ury).toBeCloseTo(30 + 0.7 * 700, 2);
  });

  it('writes ink with its InkList, width and marker opacity', async () => {
    const { bytes } = await writeAnnotatedPdf(await samplePdf(), notes, {
      rasterize: fakeRasterize,
    });
    const pages = await annotsOf(bytes);
    const pen = pages[0]!.find((a) => a.subtype === 'Ink')!;
    const list = pen.dict.lookup(PDFName.of('InkList'), PDFArray).lookup(0, PDFArray);
    expect(list.size()).toBe(6);
    expect((list.lookup(0) as PDFNumber).asNumber()).toBeCloseTo(59.5, 2);
    expect(pen.num('CA')).toBeUndefined();
    const bs = pen.dict.lookup(PDFName.of('BS'), PDFDict);
    expect((bs.lookup(PDFName.of('W')) as PDFNumber).asNumber()).toBeCloseTo(3.57, 2);
    const marker = pages[2]![0]!;
    expect(marker.num('CA')).toBe(0.45);
  });

  it('replaces its own annotations on a second export instead of doubling them', async () => {
    const first = await writeAnnotatedPdf(await samplePdf(), notes, { rasterize: fakeRasterize });
    const edited = notes.map((n) => (n.id === 'tb1' ? { ...n, note: '改過的' } : n));
    const second = await writeAnnotatedPdf(first.bytes, edited, { rasterize: fakeRasterize });
    const pages = await annotsOf(second.bytes);
    expect(pages.map((p) => p.length)).toEqual([3, 1, 1]);
    expect(pages[0]!.find((a) => a.subtype === 'FreeText')!.contents).toBe('改過的');
    expect(pages[0]![0]!.contents).toBe('original');
  });

  it('refuses an encrypted PDF with its own error', async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const plain = new TextDecoder('latin1').decode(await doc.save({ useObjectStreams: false }));
    const encrypted = Uint8Array.from(
      plain.replace('trailer\n<<', 'trailer\n<<\n/Encrypt 1 0 R'),
      (c) => c.charCodeAt(0),
    );
    await expect(
      writeAnnotatedPdf(encrypted, [textbox('a')], { rasterize: fakeRasterize }),
    ).rejects.toThrow(EncryptedPdfError);
  });

  it('skips notes on pages the PDF does not have', async () => {
    const result = await writeAnnotatedPdf(
      await samplePdf(),
      [textbox('far', { box: { page: 9, x: 0, y: 0, w: 0.2, fontSize: 0.02 } })],
      { rasterize: fakeRasterize },
    );
    expect(result).toMatchObject({ textboxes: 0, skipped: 1 });
  });
});
