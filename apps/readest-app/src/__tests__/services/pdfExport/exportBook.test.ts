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
import { writeAnnotatedPdf } from '@/services/pdfExport/writer';
import { fakeRasterize, textbox } from './fixtures';

// The real writer, unless a test stands in for one call.
vi.mock('@/services/pdfExport/writer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/pdfExport/writer')>();
  return { ...actual, writeAnnotatedPdf: vi.fn(actual.writeAnnotatedPdf) };
});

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

describe('exportAnnotatedPdf with a stubbed writer', () => {
  const written = (bytes: Uint8Array) => ({ bytes, textboxes: 1, inks: 0, skipped: 0 });
  const setup = () => {
    const toasts = vi.spyOn(eventDispatcher, 'dispatch').mockResolvedValue(undefined);
    const writer = vi.mocked(writeAnnotatedPdf);
    writer.mockClear();
    const saveFile = vi.fn().mockResolvedValue(true);
    const run = () =>
      exportAnnotatedPdf({
        appService: { saveFile, loadBookContent: vi.fn() } as unknown as AppService,
        book,
        file: new File(['pdf'], 'book.pdf'),
        booknotes: [textbox('a')],
        _,
        rasterize: fakeRasterize,
      });
    return { toasts, writer, saveFile, run };
  };

  it('ignores a second call while one runs, and exports again afterwards', async () => {
    const { toasts, writer, saveFile, run } = setup();
    let finish!: () => void;
    writer.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(written(new Uint8Array([1])));
        }),
    );
    writer.mockResolvedValue(written(new Uint8Array([2])));

    const first = run();
    await vi.waitFor(() => expect(writer).toHaveBeenCalledTimes(1));
    toasts.mockClear();
    expect(await run()).toBe(false);
    expect(writer).toHaveBeenCalledTimes(1);
    // The progress message comes back, so the key press is not met with silence.
    expect(toasts.mock.calls).toEqual([
      ['toast', { type: 'info', message: 'Exporting annotated PDF…', timeout: 60000 }],
    ]);

    finish();
    expect(await first).toBe(true);
    expect(await run()).toBe(true);
    expect(writer).toHaveBeenCalledTimes(2);
    expect(saveFile).toHaveBeenCalledTimes(2);
  });

  it('can export again while the save dialog of the last one is still open', async () => {
    const { writer, saveFile, run } = setup();
    writer.mockResolvedValueOnce(written(new Uint8Array([1])));
    writer.mockResolvedValueOnce(written(new Uint8Array([2])));
    saveFile.mockReturnValueOnce(new Promise(() => {}));

    void run();
    await vi.waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
    expect(await run()).toBe(true);
    expect(writer).toHaveBeenCalledTimes(2);
  });

  it('keeps guarding a newer export when an older one finishes saving', async () => {
    const { writer, saveFile, run } = setup();
    let closeDialog!: (saved: boolean) => void;
    let finish!: () => void;
    writer.mockResolvedValueOnce(written(new Uint8Array([1])));
    writer.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(written(new Uint8Array([2])));
        }),
    );
    saveFile.mockReturnValueOnce(
      new Promise((resolve) => {
        closeDialog = resolve;
      }),
    );

    const older = run();
    await vi.waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
    const newer = run();
    await vi.waitFor(() => expect(writer).toHaveBeenCalledTimes(2));
    closeDialog(true);
    expect(await older).toBe(true);
    expect(await run()).toBe(false);
    expect(writer).toHaveBeenCalledTimes(2);

    finish();
    expect(await newer).toBe(true);
  });

  it('can export again after a failure', async () => {
    const { writer, run } = setup();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    writer.mockRejectedValueOnce(new Error('boom'));
    writer.mockResolvedValueOnce(written(new Uint8Array([1])));

    expect(await run()).toBe(false);
    expect(await run()).toBe(true);
  });

  it('hands over the written buffer without copying it', async () => {
    const { writer, saveFile, run } = setup();
    const bytes = new Uint8Array([1, 2, 3, 4]);
    writer.mockResolvedValueOnce(written(bytes));

    expect(await run()).toBe(true);
    expect(saveFile.mock.calls[0]![1]).toBe(bytes.buffer);
  });

  it('copies only the written part of a larger buffer', async () => {
    const { writer, saveFile, run } = setup();
    writer.mockResolvedValueOnce(written(new Uint8Array([0, 1, 2, 3, 0]).subarray(1, 4)));

    expect(await run()).toBe(true);
    const data = saveFile.mock.calls[0]![1] as ArrayBuffer;
    expect([...new Uint8Array(data)]).toEqual([1, 2, 3]);
  });
});
