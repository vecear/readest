/**
 * "Export Annotated PDF": reads the book's PDF, writes its text boxes and ink
 * into a copy and hands the copy to the platform's save path. The book file
 * in the library is never touched (Readest identifies books by their hash).
 */

import type { AppService } from '@/types/system';
import type { Book, BookNote } from '@/types/book';
import { makeSafeFilename } from '@/utils/misc';
import { eventDispatcher } from '@/utils/event';
import { exportableStrokes, exportableTextboxes } from './plan';
// pdf-lib is loaded only when an export runs.
import type { RasterizeText } from './writer';

type Translate = (key: string, options?: Record<string, string | number>) => string;

export const annotatedPdfFilename = (book: Pick<Book, 'title'>) =>
  `${makeSafeFilename(book.title || 'book')} (annotated).pdf`;

/** Whether the notes hold anything this export writes. */
export const hasPdfAnnotations = (booknotes: BookNote[]) =>
  exportableTextboxes(booknotes).length > 0 || exportableStrokes(booknotes).length > 0;

const toast = (type: 'info' | 'warning' | 'error', message: string, timeout = 2500) =>
  eventDispatcher.dispatch('toast', { type, message, timeout });

export interface ExportAnnotatedPdfParams {
  appService: AppService;
  book: Book;
  /** The open book's file, when the reader has it. */
  file: File | null;
  booknotes: BookNote[];
  _: Translate;
  /** Injected for tests; the canvas one by default. */
  rasterize?: RasterizeText;
}

const toastExporting = (_: Translate) => toast('info', _('Exporting annotated PDF…'), 60000);

/** `onWritten` is called once the copy is made, before the platform saves it. */
const runExport = async (
  { appService, book, file, booknotes, _, rasterize }: ExportAnnotatedPdfParams,
  onWritten: () => void,
): Promise<boolean> => {
  if (!hasPdfAnnotations(booknotes)) {
    toast('info', _('No annotations to export'), 2000);
    return false;
  }
  toastExporting(_);
  try {
    const source = file ?? (await appService.loadBookContent(book)).file;
    const pdf = new Uint8Array(await source.arrayBuffer());
    const { writeAnnotatedPdf } = await import('./writer');
    const draw = rasterize ?? (await import('./rasterize')).createCanvasRasterizer();
    const { bytes } = await writeAnnotatedPdf(pdf, booknotes, { rasterize: draw });
    // The whole buffer goes over as it is: a copy would double a large book.
    const whole = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength;
    const buffer = (
      whole
        ? bytes.buffer
        : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    ) as ArrayBuffer;
    const filename = annotatedPdfFilename(book);
    onWritten();
    const saved = await appService.saveFile(filename, buffer, {
      mimeType: 'application/pdf',
    });
    if (saved) toast('info', _('Exported: {{name}}', { name: filename }));
    else toast('warning', _('The annotated PDF was not saved.'));
    return saved;
  } catch (error) {
    console.error('Annotated PDF export failed', error);
    toast(
      'error',
      error instanceof Error && error.name === 'EncryptedPdfError'
        ? _('This PDF is encrypted; an annotated copy cannot be made.')
        : _('Failed to export annotated PDF.'),
      4000,
    );
    return false;
  }
};

/** The export now making its copy, if any. */
let current: symbol | null = null;

/**
 * Runs the export with progress and result toasts; resolves to whether it saved.
 * One copy is made at a time, since that holds the whole PDF in memory: a call
 * made meanwhile shows the progress toast again and resolves to false. Saving is
 * not covered, so a save dialog that never settles can't block later exports.
 */
export const exportAnnotatedPdf = async (params: ExportAnnotatedPdfParams): Promise<boolean> => {
  if (current) {
    toastExporting(params._);
    return false;
  }
  const own = Symbol('export');
  current = own;
  // Only its own hold: by the time this one is saved, a newer one may run.
  const release = () => {
    if (current === own) current = null;
  };
  try {
    return await runExport(params, release);
  } finally {
    release();
  }
};
