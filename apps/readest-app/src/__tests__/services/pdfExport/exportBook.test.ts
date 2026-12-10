// @vitest-environment node
import { afterEach, describe, it, expect, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';

import {
  annotatedPdfFilename,
  exportAnnotatedPdf,
  hasPdfAnnotations,
} from '@/services/pdfExport/exportBook';
import { eventDispatcher } from '@/utils/event';
import type { AppService } from '@/types/system';
import type { Book } from '@/types/book';
import { fakeRasterize, textbox } from './fixtures';

const book = { hash: 'h', title: '內科學: 感染', format: 'PDF' } as Book;
const _ = (key: string, params?: Record<string, string | number>) =>
  key.replace(/\{\{(\w+)\}\}/g, (m: string, name: string) =>
    params?.[name] !== undefined ? String(params[name]) : m,
  );

const pdfFile = async () => {
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]);
  const bytes = await doc.save();
  return new File([bytes as BlobPart], 'book.pdf', { type: 'application/pdf' });
};

afterEach(() => vi.restoreAllMocks());

describe('exportAnnotatedPdf', () => {
  it('names the copy after the book', () => {
    expect(annotatedPdfFilename(book)).toBe('內科學_ 感染 (annotated).pdf');
  });

  it('knows when there is nothing to export', () => {
    expect(hasPdfAnnotations([textbox('a', { deletedAt: 1 })])).toBe(false);
    expect(hasPdfAnnotations([textbox('a')])).toBe(true);
  });

  it('saves an annotated copy and reports success', async () => {
    const toasts = vi.spyOn(eventDispatcher, 'dispatch').mockResolvedValue(undefined);
    const saveFile = vi.fn().mockResolvedValue(true);
    const appService = { saveFile, loadBookContent: vi.fn() } as unknown as AppService;
    const ok = await exportAnnotatedPdf({
      appService,
      book,
      file: await pdfFile(),
      booknotes: [textbox('a')],
      _,
      rasterize: fakeRasterize,
    });
    expect(ok).toBe(true);
    const [filename, data, options] = saveFile.mock.calls[0]!;
    expect(filename).toBe('內科學_ 感染 (annotated).pdf');
    expect(options).toEqual({ mimeType: 'application/pdf' });
    const saved = await PDFDocument.load(data as ArrayBuffer);
    expect(saved.getPage(0).node.Annots()?.size()).toBe(1);
    // The success toast names the file, so the reader knows what to look for.
    expect(toasts.mock.calls.at(-1)![1]).toMatchObject({
      message: 'Exported: 內科學_ 感染 (annotated).pdf',
    });
  });

  it('reports a failure instead of throwing', async () => {
    const toasts = vi.spyOn(eventDispatcher, 'dispatch').mockResolvedValue(undefined);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const appService = {
      saveFile: vi.fn(),
      loadBookContent: vi.fn().mockResolvedValue({ file: new File(['not a pdf'], 'x.pdf') }),
    } as unknown as AppService;
    const ok = await exportAnnotatedPdf({
      appService,
      book,
      file: null,
      booknotes: [textbox('a')],
      _,
      rasterize: fakeRasterize,
    });
    expect(ok).toBe(false);
    expect(toasts.mock.calls.at(-1)![1]).toMatchObject({
      type: 'error',
      message: 'Failed to export annotated PDF.',
    });
  });
});
