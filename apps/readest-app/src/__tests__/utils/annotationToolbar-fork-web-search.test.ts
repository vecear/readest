// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import type { AnnotationToolbarItem } from '@/types/annotator';

// Personal fork switch. The tool lists read it once at load, so each case
// re-imports them; `undefined` leaves the value the fork ships with.
const fork = vi.hoisted(() => ({ webSearch: undefined as boolean | undefined }));
vi.mock('@/utils/fork', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/fork')>();
  return {
    ...actual,
    get FORK_WEB_SEARCH_TOOL() {
      return fork.webSearch ?? actual.FORK_WEB_SEARCH_TOOL;
    },
  };
});

const load = async (webSearch?: boolean) => {
  fork.webSearch = webSearch;
  vi.resetModules();
  const toolbar = await import('@/utils/annotationToolbar');
  const tools = await import('@/app/reader/components/annotator/AnnotationTools');
  return { ...toolbar, ...tools };
};

const SAVED: AnnotationToolbarItem[] = ['copy', 'websearch', 'separator', 'search'];

describe('web search tool (switch on)', () => {
  it('follows Search in both tool lists', async () => {
    const { ALL_ANNOTATION_TOOL_TYPES, DEFAULT_ANNOTATION_TOOLBAR_ITEMS } = await load(true);
    for (const types of [ALL_ANNOTATION_TOOL_TYPES, DEFAULT_ANNOTATION_TOOLBAR_ITEMS]) {
      expect(types.filter((type) => type === 'websearch')).toHaveLength(1);
      expect(types[types.indexOf('search') + 1]).toBe('websearch');
    }
  });

  it('has a button, in the canonical order, that is not a quick action', async () => {
    const { ALL_ANNOTATION_TOOL_TYPES, annotationToolButtons, annotationToolQuickActions } =
      await load(true);
    expect(annotationToolButtons.map((b) => b.type)).toEqual(ALL_ANNOTATION_TOOL_TYPES);
    expect(annotationToolQuickActions.map((b) => b.type)).not.toContain('websearch');
  });

  it('is kept in a saved toolbar', async () => {
    const { getToolbarToolTypes } = await load(true);
    expect(getToolbarToolTypes(SAVED, true)).toEqual(['copy', 'websearch', 'search']);
  });
});

describe('web search tool (switch off, upstream)', () => {
  it('is in neither tool list, nor among the buttons', async () => {
    const { ALL_ANNOTATION_TOOL_TYPES, DEFAULT_ANNOTATION_TOOLBAR_ITEMS, annotationToolButtons } =
      await load(false);
    expect(ALL_ANNOTATION_TOOL_TYPES).not.toContain('websearch');
    expect(annotationToolButtons.map((b) => b.type)).toEqual(ALL_ANNOTATION_TOOL_TYPES);
    expect(DEFAULT_ANNOTATION_TOOLBAR_ITEMS).toEqual([
      'copy',
      'highlight',
      'annotate',
      'search',
      'dictionary',
      'translate',
      'tts',
      'proofread',
    ]);
  });

  it('is dropped from a saved toolbar and not offered in the tray', async () => {
    const { getToolbarToolTypes, getAvailableToolTypes } = await load(false);
    expect(getToolbarToolTypes(SAVED, true)).toEqual(['copy', 'search']);
    expect(getAvailableToolTypes(['copy'], true, true)).not.toContain('websearch');
  });
});

it('ships switched on: the default toolbar has Web Search', async () => {
  const { DEFAULT_ANNOTATION_TOOLBAR_ITEMS } = await load();
  expect(DEFAULT_ANNOTATION_TOOLBAR_ITEMS).toContain('websearch');
});
