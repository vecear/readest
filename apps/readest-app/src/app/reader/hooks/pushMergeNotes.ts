import type { Book, BookConfig, BookNote } from '@/types/book';
import type { FoliateView } from '@/types/view';
import type { FileSyncEngine } from '@/services/sync/file/engine';
import { withTimeout } from '@/services/ai/utils/retry';
import { configChanged, mergeNotes } from '@/services/sync/file/merge';
import { useReaderStore } from '@/store/readerStore';
import { removeBookNoteOverlays } from '../utils/annotatorUtil';

export interface PushMergeSource {
  kind: string;
  engine: Pick<FileSyncEngine, 'readBookConfig'>;
}

export interface PushMergeDeps {
  book: Book;
  bookKey: string;
  getConfig: (bookKey: string) => BookConfig | null;
  setConfig: (bookKey: string, partial: Partial<BookConfig>) => void;
  /**
   * Write the config file as is. Not the store's `saveConfig`, which stamps
   * `updatedAt`: adopting a peer's note is not reading, and a fresh stamp on
   * this device's old position would beat a newer position from the peer.
   */
  persistConfig: (config: BookConfig) => Promise<unknown>;
  getView: (bookKey: string) => FoliateView | null;
  getViewsById: (id: string) => FoliateView[];
  /** Told of each backend whose read failed or timed out. */
  onReadError?: (kind: string, error: unknown) => void;
}

/** How long a push waits for one backend's config before giving up on it. */
export const PUSH_MERGE_READ_TIMEOUT_MS = 15_000;

/**
 * Whether the reader still shows this book. Its config being in memory does not
 * say so: closing drops the view state but keeps the book's data for an instant
 * reopen, and opening another book in its place only replaces the book keys.
 */
const isBookOpen = (bookKey: string) => {
  const { bookKeys, getViewState } = useReaderStore.getState();
  return !!getViewState(bookKey) && bookKeys.includes(bookKey);
};

/** Redraw the highlights a merge added, edited or deleted, as a pull does. */
const redrawChangedNotes = (
  before: BookNote[],
  after: BookNote[],
  { bookKey, getView, getViewsById }: PushMergeDeps,
) => {
  const previousById = new Map(before.map((note) => [note.id, note]));
  for (const note of after) {
    if (note.type !== 'annotation') continue;
    const previous = previousById.get(note.id);
    if (note.deletedAt) {
      if (!previous || previous.deletedAt) continue;
      getViewsById(bookKey.split('-')[0]!).forEach((view) => removeBookNoteOverlays(view, note));
    } else if (note.updatedAt !== previous?.updatedAt || previous.deletedAt) {
      try {
        getView(bookKey)?.addAnnotation(note);
      } catch {
        // The annotation may not belong to the current spine index.
      }
    }
  }
};

/**
 * Fold the notes other devices wrote into the config about to be pushed. A push
 * replaces the whole remote file, so whatever it lacks is lost there.
 *
 * Notes only: the user is reading on this device, so the position and every
 * other scalar stay local (`mergeBookConfig` could hand them to the peer). The
 * open book and the config file take the merged notes too.
 *
 * Returns the config to push and the backends that could not be read. Those must
 * not be pushed to now: the write may well succeed where the read did not, and
 * would drop the notes nobody got to see. No config on the remote is no failure.
 */
export const mergeRemoteNotesBeforePush = async (
  config: BookConfig,
  sources: PushMergeSource[],
  deps: PushMergeDeps,
): Promise<{ config: BookConfig; unread: string[] }> => {
  const unread: string[] = [];
  const { book, bookKey, getConfig, setConfig, persistConfig, onReadError } = deps;
  const remoteNotes: BookNote[][] = [];
  for (const { kind, engine } of sources) {
    try {
      const remote = await withTimeout(engine.readBookConfig(book), PUSH_MERGE_READ_TIMEOUT_MS);
      // The store drops notes without an anchor; taking one in here would make
      // every push look like a change.
      remoteNotes.push((remote?.booknotes ?? []).filter((note) => note.cfi));
    } catch (e) {
      unread.push(kind);
      onReadError?.(kind, e);
    }
  }

  // No await between this read and the setConfig below: the user may have added
  // or edited a note while the requests were in flight.
  const current = getConfig(bookKey) ?? config;
  const before = current.booknotes ?? [];
  const booknotes = remoteNotes.reduce(mergeNotes, before);
  const merged = { ...current, booknotes };
  if (!configChanged(current, merged)) return { config: current, unread };
  // The book is closed: push the notes, but leave the local side to the pull on
  // the next open. A library sync may have saved a newer config to disk since,
  // which writing this session's copy back would undo.
  if (!isBookOpen(bookKey)) return { config: merged, unread };

  setConfig(bookKey, { booknotes });
  redrawChangedNotes(before, booknotes, deps);
  try {
    await persistConfig(getConfig(bookKey) ?? merged);
  } catch (e) {
    console.warn('file sync pre-push save failed', e);
  }
  return { config: getConfig(bookKey) ?? merged, unread };
};
