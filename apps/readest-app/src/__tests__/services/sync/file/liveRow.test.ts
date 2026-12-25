import { describe, expect, test } from 'vitest';

import type { Book } from '@/types/book';
import { rebaseOnLiveRow } from '@/services/sync/file/liveRow';
import { mergeBookMetadata } from '@/services/sync/file/merge';

/**
 * The engine derives the row it hands to `updateBookMetadata` from a snapshot
 * taken when the run started. Each block below builds that row the way one of
 * the engine's three callers does.
 */

const makeBook = (overrides: Partial<Book> = {}): Book => ({
  hash: 'h1',
  format: 'EPUB',
  title: 'Old title',
  sourceTitle: 'Old title',
  author: 'A',
  createdAt: 1,
  updatedAt: 10,
  progress: [1, 100],
  ...overrides,
});

const snapshot = makeBook({ filePath: '/local/book.epub', downloadedAt: 5 });
const read = { progress: [42, 100] as [number, number], updatedAt: 90 };

describe('metadata reconciliation row', () => {
  const peer = makeBook({
    title: 'New title',
    tags: ['x'],
    progress: [7, 100],
    updatedAt: 50,
    readingStatus: 'reading',
    readingStatusUpdatedAt: 50,
    groupId: 'g',
    groupName: 'Group',
    groupUpdatedAt: 50,
  });
  const incoming = mergeBookMetadata(snapshot, peer);

  test('applies the peer edits to a row nobody touched', () => {
    expect(rebaseOnLiveRow(snapshot, incoming)).toEqual(incoming);
    expect(incoming).toMatchObject({
      title: 'New title',
      tags: ['x'],
      progress: [7, 100],
      readingStatus: 'reading',
      groupName: 'Group',
      updatedAt: 50,
    });
  });

  test('gives an untouched row exactly the engine result, whichever clocks won', () => {
    const clocks = [undefined, 5, 20];
    let checked = 0;
    for (const updatedAt of [5, 10, 20]) {
      for (const localClock of clocks) {
        for (const peerClock of clocks) {
          for (const localGroup of [undefined, 'mine']) {
            for (const peerGroup of [undefined, 'theirs']) {
              const local = makeBook({
                groupId: localGroup,
                groupName: localGroup,
                groupUpdatedAt: localClock,
                metadataUpdatedAt: localClock,
                readingStatusUpdatedAt: localClock,
                readingStatus: 'finished',
                tags: ['mine'],
              });
              const remote = makeBook({
                title: 'Peer title',
                updatedAt,
                groupId: peerGroup,
                groupName: peerGroup,
                groupUpdatedAt: peerClock,
                metadataUpdatedAt: peerClock,
                readingStatusUpdatedAt: peerClock,
                readingStatus: 'reading',
                metadata: { title: 'Peer title' } as Book['metadata'],
              });
              const merged = mergeBookMetadata(local, remote);
              expect(rebaseOnLiveRow(local, merged)).toEqual(merged);
              checked += 1;
            }
          }
        }
      }
    }
    expect(checked).toBe(108);
  });

  test('repairs a missing group and description when no clock is newer', () => {
    const indexed = makeBook({
      groupId: 'g',
      groupName: 'Group',
      metadata: { title: 'Described' } as Book['metadata'],
    });

    const row = rebaseOnLiveRow(snapshot, mergeBookMetadata(snapshot, indexed));

    expect(row).toMatchObject({ groupName: 'Group', metadata: { title: 'Described' } });
  });

  test('keeps the position read during the sync', () => {
    expect(rebaseOnLiveRow({ ...snapshot, ...read }, incoming)).toMatchObject(read);
  });

  test('keeps a rename made during the sync', () => {
    const live = { ...snapshot, title: 'Renamed here', metadataUpdatedAt: 90 };

    expect(rebaseOnLiveRow(live, incoming)).toMatchObject({
      title: 'Renamed here',
      metadataUpdatedAt: 90,
    });
  });

  test('does not bring back a book deleted during the sync', () => {
    const live = { ...snapshot, deletedAt: 90, updatedAt: 90, downloadedAt: null };

    expect(rebaseOnLiveRow(live, incoming)).toMatchObject({
      deletedAt: 90,
      updatedAt: 90,
      downloadedAt: null,
    });
  });
});

describe('cover repair row', () => {
  const incoming = { ...snapshot, coverDownloadedAt: 80 };

  test('stamps the repaired cover on a row nobody touched', () => {
    expect(rebaseOnLiveRow(snapshot, incoming)).toEqual(incoming);
  });

  test('stamps the repaired cover and keeps the position read during the sync', () => {
    expect(rebaseOnLiveRow({ ...snapshot, ...read }, incoming)).toMatchObject({
      ...read,
      coverDownloadedAt: 80,
    });
  });
});

describe('revival stamp row', () => {
  const incoming = { ...snapshot, updatedAt: 61 };

  test('stamps a row nobody touched', () => {
    expect(rebaseOnLiveRow(snapshot, incoming)).toEqual(incoming);
  });

  test('keeps a live row that already outranks the tombstone', () => {
    expect(rebaseOnLiveRow({ ...snapshot, ...read }, incoming)).toMatchObject(read);
  });
});

describe('fields the metadata merge does not carry', () => {
  test.each([
    ['incoming newer', 5, 80, 80],
    ['live newer', 80, 5, 80],
    ['live missing', null, 5, 5],
    ['incoming missing', 5, undefined, 5],
  ])('coverDownloadedAt: %s', (_name, live, incoming, expected) => {
    const row = rebaseOnLiveRow(
      makeBook({ coverDownloadedAt: live }),
      makeBook({ coverDownloadedAt: incoming }),
    );
    expect(row.coverDownloadedAt).toBe(expected);
  });

  test.each([
    ['the regenerated one', 'blob:new', 'blob:new'],
    ['the live one when none was generated', null, 'blob:live'],
  ])('coverImageUrl: %s', (_name, incoming, expected) => {
    const row = rebaseOnLiveRow(
      makeBook({ coverImageUrl: 'blob:live' }),
      makeBook({ coverImageUrl: incoming }),
    );
    expect(row.coverImageUrl).toBe(expected);
  });

  test('syncedAt comes from the incoming row', () => {
    expect(rebaseOnLiveRow(makeBook({ syncedAt: 1 }), makeBook({ syncedAt: 2 })).syncedAt).toBe(2);
  });
});

test('changes neither input', () => {
  const live = Object.freeze({ ...snapshot, ...read });
  const incoming = Object.freeze({ ...snapshot, updatedAt: 200, coverDownloadedAt: 80 });

  const row = rebaseOnLiveRow(live, incoming);

  expect(row).not.toBe(live);
  expect(row).not.toBe(incoming);
});
