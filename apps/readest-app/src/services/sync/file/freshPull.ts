import type { Book, BookConfig } from '@/types/book';
import type { FileSyncEngine, PullResult } from './engine';
import type { LocalStore } from './localStore';
import { configChanged, mergeBookConfig } from './merge';

/**
 * `FileSyncEngine.pullBookConfig`, but with the local config loaded after the
 * remote read. The caller writes the whole merged config back, so anything the
 * reader saves while the request is in flight has to be part of what is merged.
 *
 * `localConfig` is what the caller loaded before the request, used only when
 * the store has no config by the time the remote one has arrived.
 */
export const pullFreshBookConfig = async (
  engine: Pick<FileSyncEngine, 'readBookConfig'>,
  store: Pick<LocalStore, 'loadConfig'>,
  book: Book,
  localConfig: BookConfig,
): Promise<PullResult> => {
  const remote = await engine.readBookConfig(book);
  if (!remote) return { applied: false };
  const current = (await store.loadConfig(book)) ?? localConfig;
  const { config, notes } = mergeBookConfig(current, remote);
  return {
    applied: true,
    changed: configChanged(current, config),
    mergedConfig: config,
    mergedNotes: notes,
    remoteDeviceId: remote.writerDeviceId,
  };
};
