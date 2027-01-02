// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnnotationToolbarItem } from '@/types/annotator';
import {
  DEFAULT_ANNOTATION_TOOLBAR_ITEMS,
  getAvailableToolbarItems,
  getToolbarGroupStarts,
  getToolbarToolTypes,
} from '@/utils/annotationToolbar';

const h = vi.hoisted(() => ({ flag: true }));
vi.mock('@/utils/fork', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/fork')>()),
  get FORK_HIDE_UNAVAILABLE_PROOFREAD() {
    return h.flag;
  },
}));

beforeEach(() => {
  h.flag = true;
});

describe('getAvailableToolbarItems', () => {
  it('drops Proofread from the default toolbar of a fixed-layout book', () => {
    const items = getAvailableToolbarItems(undefined, 'PDF')!;
    expect(items).not.toContain('proofread');
    expect(items).toHaveLength(DEFAULT_ANNOTATION_TOOLBAR_ITEMS.length - 1);
    expect(getToolbarToolTypes(getAvailableToolbarItems(undefined, 'CBZ'), false)).not.toContain(
      'proofread',
    );
  });

  it('returns the very same list for a reflowable book, unset included', () => {
    const items: AnnotationToolbarItem[] = ['copy', 'proofread'];
    expect(getAvailableToolbarItems(items, 'EPUB')).toBe(items);
    expect(getAvailableToolbarItems(undefined, 'EPUB')).toBeUndefined();
  });

  it('keeps separators, so the group after the dropped tool still starts', () => {
    const items = getAvailableToolbarItems(['copy', 'separator', 'proofread', 'tts'], 'PDF')!;
    expect(items).toEqual(['copy', 'separator', 'tts']);
    expect([...getToolbarGroupStarts(items, false)]).toEqual(['tts']);
  });

  it('leaves the list alone with the flag off', () => {
    h.flag = false;
    const items: AnnotationToolbarItem[] = ['copy', 'proofread'];
    expect(getAvailableToolbarItems(items, 'PDF')).toBe(items);
  });
});
