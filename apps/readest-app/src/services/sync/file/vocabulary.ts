import type { EnvConfigType } from '@/services/environment';
import type { VocabularyEntry } from '@/services/vocabulary/types';
import { mergeEntries } from '@/services/vocabulary/entry';
import { parseVocabularyFile, serializeVocabulary } from '@/services/vocabulary/persistence';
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

const parseRemote = (raw: string | null): VocabularyEntry[] => {
  if (!raw) return [];
  try {
    return parseVocabularyFile(raw).filter(
      (e) => typeof e?.id === 'string' && Array.isArray(e.occurrences),
    );
  } catch {
    return [];
  }
};

export type VocabularySyncOutcome = 'pushed' | 'pulled' | 'both' | 'unchanged';

/**
 * One backend's vocabulary pass. `send` never applies the remote words here and
 * `receive` never writes the file; either way the file only ever gains the
 * merge of both sides, so no device's words are dropped.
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
  const remote = parseRemote(raw);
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
  if (strategy !== 'receive' && (raw === null || mergedCanonical !== canonicalWords(remote))) {
    if (mergedList.length > 0 || raw !== null) {
      await provider.ensureDir(ancestorsOf(path));
      await provider.writeText(path, serializeVocabulary(mergedList), 'application/json');
      pushed = true;
    }
  }
  return pulled && pushed ? 'both' : pulled ? 'pulled' : pushed ? 'pushed' : 'unchanged';
};
