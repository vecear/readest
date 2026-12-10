// @vitest-environment happy-dom
import { beforeEach, describe, expect, test, vi } from 'vitest';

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

const appService = {
  exists: vi.fn(async () => false),
  readFile: vi.fn(),
  writeFile: vi.fn(async () => {}),
};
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

beforeEach(() => {
  setLocal([]);
});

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
