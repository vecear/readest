// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

/**
 * Vocabulary words over file sync (`Readest/vocabulary.json`), the fork's
 * stand-in for the vocabulary sync while the Readest account is off. Both
 * sides merge entry by entry (newer edit wins, sentences unioned), so no
 * device's words are lost.
 */

import type { EnvConfigType } from '@/services/environment';
import type { FileSyncProvider } from '@/services/sync/file/provider';
import type { VocabularyEntry } from '@/services/vocabulary/types';
import { syncVocabularyFile } from '@/services/sync/file/vocabulary';
import { useVocabularyStore } from '@/store/vocabularyStore';

const PATH = '/Readest/vocabulary.json';

const memoryProvider = () => {
  const files = new Map<string, string>();
  const writes: string[] = [];
  const provider = {
    rootPath: '/',
    readText: async (p: string) => files.get(p) ?? null,
    writeText: async (p: string, body: string) => {
      writes.push(p);
      files.set(p, body);
    },
    ensureDir: async () => {},
  } as unknown as FileSyncProvider;
  const remote = () =>
    (JSON.parse(files.get(PATH)!) as { entries: VocabularyEntry[] }).entries.sort((a, b) =>
      a.id.localeCompare(b.id),
    );
  const setRemote = (entries: VocabularyEntry[]) =>
    files.set(PATH, JSON.stringify({ version: 1, entries }));
  return { provider, files, writes, remote, setRemote };
};

// This device's own data file, shared by every window of the app.
let disk: string | null = null;
const appService = {
  exists: vi.fn(async () => disk !== null),
  readFile: vi.fn(async () => disk),
  writeFile: vi.fn(async (_path: string, _base: string, body: string) => {
    disk = body;
  }),
};
const setDisk = (entries: VocabularyEntry[]) => {
  disk = JSON.stringify({ version: 1, entries });
};
const diskIds = () =>
  (JSON.parse(disk!) as { entries: VocabularyEntry[] }).entries.map((e) => e.id).sort();
const envConfig = { getAppService: async () => appService } as unknown as EnvConfigType;

const word = (key: string, over: Partial<VocabularyEntry> = {}): VocabularyEntry => ({
  id: `en:${key}`,
  lang: 'en',
  key,
  word: key,
  state: 'learning',
  occurrences: [{ sentence: `A ${key} here.`, at: 100 } as VocabularyEntry['occurrences'][0]],
  createdAt: 100,
  modifiedAt: 100,
  deletedAt: null,
  ...over,
});

const setLocal = (entries: VocabularyEntry[]) =>
  useVocabularyStore.setState({
    entries: Object.fromEntries(entries.map((e) => [e.id, e])),
    loaded: true,
  });
const local = () => useVocabularyStore.getState().entries;

beforeEach(async () => {
  // Drops a save the previous test left waiting.
  await useVocabularyStore.getState().flush();
  setLocal([]);
  disk = null;
  vi.clearAllMocks();
});

afterEach(() => vi.restoreAllMocks());

describe('syncVocabularyFile', () => {
  test('writes this device words, without the local-only push flag', async () => {
    setLocal([word('apple', { dirty: true })]);
    const { provider, remote } = memoryProvider();

    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('pushed');
    expect(remote()).toEqual([word('apple')]);
    expect(remote()[0]).not.toHaveProperty('dirty');
  });

  test('takes words from other devices and writes back the union', async () => {
    setLocal([word('apple')]);
    const { provider, setRemote, remote } = memoryProvider();
    setRemote([word('banana')]);

    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('both');
    expect(Object.keys(local()).sort()).toEqual(['en:apple', 'en:banana']);
    expect(remote().map((e) => e.id)).toEqual(['en:apple', 'en:banana']);
  });

  test('a newer edit wins, and a newer delete reaches this device', async () => {
    setLocal([word('apple'), word('cherry')]);
    const { provider, setRemote } = memoryProvider();
    setRemote([
      word('apple', { state: 'mastered', modifiedAt: 500 }),
      word('cherry', { modifiedAt: 500, deletedAt: 500 }),
    ]);

    // The merge also tidies the file (a tombstone keeps no sentences).
    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('both');
    expect(local()['en:apple']!.state).toBe('mastered');
    expect(local()['en:cherry']!.deletedAt).toBe(500);
    // Converged: the next pass has nothing to do.
    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('unchanged');
  });

  test('leaves the file alone when both sides hold the same words', async () => {
    setLocal([word('apple', { dirty: true })]);
    const { provider, setRemote, writes } = memoryProvider();
    setRemote([word('apple')]);

    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('unchanged');
    expect(writes).toEqual([]);
  });

  test('writes nothing while neither side has a word', async () => {
    const { provider, writes } = memoryProvider();
    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('unchanged');
    expect(writes).toEqual([]);
  });

  test('send keeps remote words out of this device, but never drops them from the file', async () => {
    setLocal([word('apple')]);
    const { provider, setRemote, remote } = memoryProvider();
    setRemote([word('banana')]);

    expect(await syncVocabularyFile(envConfig, provider, 'send')).toBe('pushed');
    expect(Object.keys(local())).toEqual(['en:apple']);
    expect(remote().map((e) => e.id)).toEqual(['en:apple', 'en:banana']);
  });

  test('receive never writes the file', async () => {
    setLocal([word('apple')]);
    const { provider, setRemote, writes } = memoryProvider();
    setRemote([word('banana')]);

    expect(await syncVocabularyFile(envConfig, provider, 'receive')).toBe('pulled');
    expect(Object.keys(local()).sort()).toEqual(['en:apple', 'en:banana']);
    expect(writes).toEqual([]);
  });
});

// A reader window has its own store, so the words it saves reach the data file
// without the library window's store seeing them.
describe('words another window saved to the data file', () => {
  const ALL = ['en:apple', 'en:banana', 'en:cherry'];

  test('survive a pass, here and in the synced file', async () => {
    setLocal([word('apple')]);
    setDisk([word('apple'), word('banana', { dirty: true })]);
    const { provider, setRemote, remote } = memoryProvider();
    setRemote([word('apple'), word('cherry')]);

    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('both');
    await useVocabularyStore.getState().flush();

    expect(Object.keys(local()).sort()).toEqual(ALL);
    expect(remote().map((e) => e.id)).toEqual(ALL);
    expect(diskIds()).toEqual(ALL);
    // Its pending-push flag stays with it.
    expect(local()['en:banana']!.dirty).toBe(true);
  });

  test('keep an edit and a delete made there', async () => {
    setLocal([word('apple'), word('banana')]);
    setDisk([
      word('apple', { state: 'mastered', modifiedAt: 500, dirty: true }),
      word('banana', { state: 'none', modifiedAt: 500, deletedAt: 500, occurrences: [] }),
    ]);
    const { provider, setRemote, remote } = memoryProvider();
    setRemote([word('apple'), word('banana')]);

    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('pushed');
    expect(local()['en:apple']).toMatchObject({ state: 'mastered', dirty: true });
    expect(local()['en:banana']!.deletedAt).toBe(500);
    expect(remote()[0]!.state).toBe('mastered');
    expect(remote()[1]!.deletedAt).toBe(500);
  });

  test('do not undo a newer delete in this window', async () => {
    const deleted = word('apple', {
      state: 'none',
      modifiedAt: 500,
      deletedAt: 500,
      occurrences: [],
    });
    setLocal([deleted]);
    setDisk([word('apple')]);
    const { provider, remote } = memoryProvider();

    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('pushed');
    expect(local()['en:apple']).toEqual(deleted);
    expect(remote()).toEqual([deleted]);
  });

  test('the data file is not rewritten when it holds the same words', async () => {
    vi.useFakeTimers();
    try {
      setLocal([word('apple', { dirty: true })]);
      setDisk([word('apple', { dirty: true })]);
      const { provider, setRemote } = memoryProvider();
      setRemote([word('apple')]);

      expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('unchanged');
      await vi.advanceTimersByTimeAsync(2_000);
      expect(appService.writeFile).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  test('an unreadable data file does not stop the pass', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    setLocal([word('apple')]);
    disk = '{"broken';
    const { provider, remote } = memoryProvider();

    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('pushed');
    expect(remote().map((e) => e.id)).toEqual(['en:apple']);
    expect(warn).toHaveBeenCalled();
  });
});

describe('a synced file it cannot read', () => {
  const BROKEN = '{"broken';
  const COPY = /^\/Readest\/vocabulary\.unreadable-\d+\.json$/;
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  test('is kept as a copy, then replaced with this device words', async () => {
    setLocal([word('apple')]);
    const { provider, files, writes, remote } = memoryProvider();
    files.set(PATH, BROKEN);

    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('pushed');
    expect(writes).toEqual([expect.stringMatching(COPY), PATH]);
    expect(files.get(writes[0]!)).toBe(BROKEN);
    expect(remote()).toEqual([word('apple')]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(PATH), expect.anything());
    // Healed: nothing more to do or to copy.
    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('unchanged');
    expect(writes).toHaveLength(2);
  });

  test('is replaced even while this device has no words, so copies do not pile up', async () => {
    const { provider, files, writes, remote } = memoryProvider();
    files.set(PATH, BROKEN);

    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('pushed');
    expect(remote()).toEqual([]);
    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('unchanged');
    expect(writes).toHaveLength(2);
  });

  test('is left as it is, with a warning, when the copy cannot be made', async () => {
    setLocal([word('apple')]);
    const { provider, files } = memoryProvider();
    files.set(PATH, BROKEN);
    const writeText = vi.spyOn(provider, 'writeText').mockRejectedValue(new Error('offline'));

    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('unchanged');
    expect(writeText.mock.calls.map(([p]) => p)).toEqual([expect.stringMatching(COPY)]);
    expect(files.get(PATH)).toBe(BROKEN);
    expect(Object.keys(local())).toEqual(['en:apple']);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(PATH), expect.anything());
  });

  test('receive writes neither a copy nor the file', async () => {
    setLocal([word('apple')]);
    const { provider, files, writes } = memoryProvider();
    files.set(PATH, BROKEN);

    expect(await syncVocabularyFile(envConfig, provider, 'receive')).toBe('unchanged');
    expect(writes).toEqual([]);
    expect(files.get(PATH)).toBe(BROKEN);
  });

  test('does not keep words another window saved out of this one', async () => {
    setLocal([word('apple')]);
    setDisk([word('apple'), word('banana')]);
    const { provider, files } = memoryProvider();
    files.set(PATH, BROKEN);
    vi.spyOn(provider, 'writeText').mockRejectedValue(new Error('offline'));

    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('unchanged');
    expect(Object.keys(local()).sort()).toEqual(['en:apple', 'en:banana']);
  });

  test('an empty one is still filled', async () => {
    setLocal([word('apple')]);
    const { provider, files, remote } = memoryProvider();
    files.set(PATH, '');

    expect(await syncVocabularyFile(envConfig, provider, 'silent')).toBe('pushed');
    expect(remote().map((e) => e.id)).toEqual(['en:apple']);
  });
});
