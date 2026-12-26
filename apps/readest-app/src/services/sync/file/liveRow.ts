import type { Book } from '@/types/book';
import { mergeBookMetadata } from './merge';

/**
 * Apply a row the engine derived from its start-of-run snapshot to the row the
 * library holds now. A sync can take minutes, and writing the snapshot back
 * whole would undo a page turn, rename or delete made in the meantime.
 *
 * Three fields `mergeBookMetadata` leaves on the live row need the incoming
 * value: `coverDownloadedAt` (the engine's cover repair stamps it), the freshly
 * generated `coverImageUrl`, and `syncedAt`. The caller stamps `syncedAt` as it
 * does without this rebase; only the Readest Cloud library sync reads it, and
 * that sync is off in this fork.
 */
export const rebaseOnLiveRow = (live: Book, incoming: Book): Book => ({
  ...mergeBookMetadata(live, incoming),
  coverDownloadedAt:
    (incoming.coverDownloadedAt ?? 0) > (live.coverDownloadedAt ?? 0)
      ? incoming.coverDownloadedAt
      : live.coverDownloadedAt,
  coverImageUrl: incoming.coverImageUrl || live.coverImageUrl,
  syncedAt: incoming.syncedAt,
});
