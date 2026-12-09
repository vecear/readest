import type { BookNote } from '@/types/book';

/**
 * Whether a note travels through Readest's own cloud (`useNotesSync`).
 *
 * That cloud stores only the columns it knows, so a textbox loses its `box`
 * there. A box-less copy pulled back is stamped like a real edit, so it could
 * outrank, at the same stamp, the copy file sync brings with the moved box, or
 * reach a device as a box that can never be placed. Textboxes therefore travel
 * by file sync only: never pushed to the cloud, and a copy pulled from it is
 * ignored, deletions included.
 */
export const syncsWithReadestCloud = (note: BookNote): boolean => note.type !== 'textbox';
