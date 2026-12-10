import { describe, expect, it } from 'vitest';

import { getDefaultShortcuts, getShortcutsForDisplay } from '@/helpers/shortcuts';
import { normalizeShortcut } from '@/utils/shortcutKeys';

const ANNOTATION_KEYS: Record<string, string[]> = {
  onToggleTextMode: ['x'],
  onAddTextBox: ['ctrl+shift+x', 'cmd+shift+x', 'Insert'],
  onToggleDrawingTools: ['shift+d'],
  onSelectPen: ['p'],
  onSelectMarker: ['g'],
  onSelectLine: ['i'],
  onToggleEraser: ['r'],
  onUndoAnnotation: ['ctrl+z', 'cmd+z'],
  onRedoAnnotation: ['ctrl+y', 'cmd+y', 'ctrl+shift+z', 'cmd+shift+z'],
  onExportAnnotatedPdf: ['ctrl+shift+e', 'cmd+shift+e'],
  onSaveDrawing: ['ctrl+s', 'cmd+s'],
};

// Keys an annotation action takes only while something is selected; the
// reader keeps their usual meaning otherwise.
const CONTEXTUAL = new Set([
  'onDeleteAnnotation',
  'onNudgeAnnotation',
  'onIncreaseTextSize',
  'onDecreaseTextSize',
  'onEditTextBox',
]);

describe('annotation shortcuts', () => {
  it('are registered with their default keys in the Annotations section', () => {
    const shortcuts = getDefaultShortcuts() as unknown as Record<
      string,
      { keys: string[]; section: string }
    >;
    for (const [action, keys] of Object.entries(ANNOTATION_KEYS)) {
      expect(shortcuts[action]?.keys, action).toEqual(keys);
      expect(shortcuts[action]?.section, action).toBe('Annotations');
    }
    for (const action of CONTEXTUAL) {
      expect(shortcuts[action]?.section, action).toBe('Annotations');
      expect(shortcuts[action]?.keys.length, action).toBeGreaterThan(0);
    }
    expect(shortcuts['onDeleteAnnotation']!.keys).toEqual(['Delete', 'Backspace']);
    expect(shortcuts['onEditTextBox']!.keys).toEqual(['F2', 'Enter']);
  });

  it('take no key another reader action already has', () => {
    const shortcuts = getDefaultShortcuts() as unknown as Record<string, { keys: string[] }>;
    const others = new Set(
      Object.entries(shortcuts)
        .filter(([action]) => !(action in ANNOTATION_KEYS) && !CONTEXTUAL.has(action))
        .flatMap(([, { keys }]) => keys.map(normalizeShortcut)),
    );
    for (const [action, keys] of Object.entries(ANNOTATION_KEYS)) {
      for (const key of keys) {
        expect(others.has(normalizeShortcut(key)), `${action} ${key}`).toBe(false);
      }
    }
  });

  it('show up in the keyboard shortcuts help', () => {
    const sections = getShortcutsForDisplay(false);
    const annotations = sections.find((s) => s.section === 'Annotations');
    expect(annotations?.items.map((i) => i.description)).toContain('Add Text Box');
  });

  it('say when a selection-only key applies, since the reader uses those keys too', () => {
    const shortcuts = getDefaultShortcuts() as unknown as Record<string, { description: string }>;
    expect([...CONTEXTUAL].map((action) => shortcuts[action]!.description)).toEqual([
      'Delete Annotation (When Selected)',
      'Move Annotation (When Selected)',
      'Increase Text Box Font Size (When Selected)',
      'Decrease Text Box Font Size (When Selected)',
      'Edit Text Box (When Selected)',
    ]);
  });
});
