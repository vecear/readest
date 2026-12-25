import type { EnvConfigType } from '@/services/environment';
import type { AppService } from '@/types/system';
import type { VocabularyEntry } from '@/services/vocabulary/types';
import { mergeEntries } from '@/services/vocabulary/entry';
import {
  parseVocabularyFile,
  readVocabularyFile,
  serializeVocabulary,
} from '@/services/vocabulary/persistence';
import { useVocabularyStore } from '@/store/vocabularyStore';
import type { FileSyncProvider } from './provider';
import type { SyncStrategy } from './engine';
import { ancestorsOf, buildVocabularyPath } from './layout';
import { canonicalJson } from './canonicalJson';

/**
 * Vocabulary words over file sync (`Readest/vocabulary.json`), for this fork,
 * where the Readest account (and with it the vocabulary sync) is turned off.
 *
 * The file holds every word, tombstones included, in the vocabulary data
 * file's own format. Each pass merges it with this device's words entry by
 * entry with the same `mergeEntries` the server sync and the backup restore
 * use (the newer edit wins, sentences are unioned), applies the result here,
 * and writes the file back when the merge changed it.
 */

const withoutDirty = ({ dirty: _dirty, ...entry }: VocabularyEntry): VocabularyEntry => entry;

/** The words in a stable order with the local-only flag dropped, for comparison. */
const canonicalWords = (entries: VocabularyEntry[]): string =>
  canonicalJson(entries.map(withoutDirty).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));

const isUsable = (e: VocabularyEntry): boolean =>
  typeof e?.id === 'string' && Array.isArray(e.occurrences);

/** The remote words; null when the file has content that can't be parsed. */
const parseRemote = (raw: string | null, path: string): VocabularyEntry[] | null => {
  if (!raw) return [];
  try {
    return parseVocabularyFile(raw).filter(isUsable);
  } catch (e) {
    console.warn(`[fileSync] unreadable vocabulary file: ${path}`, e);
    return null;
  }
};

/**
 * Copy an unreadable remote file beside itself, so it can be replaced without
 * losing what it held. Resolves to whether the copy was written.
 */
const keepUnreadableCopy = async (
  provider: FileSyncProvider,
  path: string,
  raw: string,
): Promise<boolean> => {
  const copyPath = path.replace(/\.json$/, `.unreadable-${Date.now()}.json`);
  try {
    await provider.ensureDir(ancestorsOf(copyPath));
    await provider.writeText(copyPath, raw, 'application/json');
    return true;
  } catch (e) {
    console.warn(`[fileSync] could not copy the unreadable file, leaving it alone: ${path}`, e);
    return false;
  }
};

/**
 * Take in words another window saved to this device's data file. Every window
 * has its own store and loads the file once, so this one's next save would
 * otherwise drop them. Merges like the store's own load (a pending-push flag on
 * either side stays), which `applyRemote` does not do for the incoming side.
 */
const mergeDataFile = async (appService: AppService): Promise<void> => {
  try {
    const saved = (await readVocabularyFile(appService)).filter(isUsable);
    const { entries } = useVocabularyStore.getState();
    const changed: Record<string, VocabularyEntry> = {};
    for (const e of saved) {
      const cur = entries[e.id];
      if (!cur) {
        changed[e.id] = e;
        continue;
      }
      if (canonicalWords([cur]) === canonicalWords([e])) continue;
      const merged = mergeEntries(cur, e);
      if (canonicalWords([merged]) === canonicalWords([cur])) continue;
      changed[e.id] = cur.dirty || e.dirty ? { ...merged, dirty: true } : merged;
    }
    if (Object.keys(changed).length === 0) return;
    useVocabularyStore.setState((s) => ({
      entries: { ...s.entries, ...changed },
      version: s.version + 1,
    }));
    await useVocabularyStore.getState().flush();
  } catch (e) {
    console.warn('[fileSync] could not merge the vocabulary data file', e);
  }
};

export type VocabularySyncOutcome = 'pushed' | 'pulled' | 'both' | 'unchanged';

/**
 * One backend's vocabulary pass. `send` never applies the remote words here and
 * `receive` never writes the file; either way the file only ever gains the
 * merge of both sides, so no device's words are dropped. A file that can't be
 * parsed is copied aside and rebuilt from this device's words; until a copy is
 * made it stays as it is.
 */
export const syncVocabularyFile = async (
  envConfig: EnvConfigType,
  provider: FileSyncProvider,
  strategy: SyncStrategy,
): Promise<VocabularySyncOutcome> => {
  const appService = await envConfig.getAppService();
  const store = useVocabularyStore.getState();
  await store.load(appService);
  if (!useVocabularyStore.getState().loaded) return 'unchanged';

  const path = buildVocabularyPath(provider.rootPath);
  const raw = await provider.readText(path);
  // After the download, so words looked up while it ran are seen too.
  await mergeDataFile(appService);
  const parsed = parseRemote(raw, path);
  if (!parsed && (strategy === 'receive' || !(await keepUnreadableCopy(provider, path, raw!)))) {
    return 'unchanged';
  }
  const remote = parsed ?? [];
  const local = Object.values(useVocabularyStore.getState().entries);

  const merged = new Map(local.map((e) => [e.id, withoutDirty(e)]));
  for (const r of remote) {
    const l = merged.get(r.id);
    merged.set(r.id, l ? mergeEntries(l, r) : withoutDirty(r));
  }
  const mergedList = [...merged.values()];
  const mergedCanonical = canonicalWords(mergedList);

  let pulled = false;
  if (strategy !== 'send' && remote.length > 0 && mergedCanonical !== canonicalWords(local)) {
    // Keeps each word's pending-push flag; the store saves the result.
    useVocabularyStore.getState().applyRemote(remote);
    pulled = true;
  }

  let pushed = false;
  // An unreadable file is replaced even by an empty list, or every pass would
  // copy it again.
  const stale = !parsed || raw === null || mergedCanonical !== canonicalWords(remote);
  if (strategy !== 'receive' && stale) {
    if (mergedList.length > 0 || raw !== null) {
      await provider.ensureDir(ancestorsOf(path));
      await provider.writeText(path, serializeVocabulary(mergedList), 'application/json');
      pushed = true;
    }
  }
  return pulled && pushed ? 'both' : pulled ? 'pulled' : pushed ? 'pushed' : 'unchanged';
};
