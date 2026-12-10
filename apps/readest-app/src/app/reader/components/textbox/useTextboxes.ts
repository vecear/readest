import { useCallback, useMemo, useRef, useState } from 'react';

import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useBookConfig, useBookDataStore } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { useSettingsStore } from '@/store/settingsStore';
import type { BookNote } from '@/types/book';
import { uniqueId } from '@/utils/misc';
import { eventDispatcher } from '@/utils/event';
import { TextboxHistory } from '@/services/textbox/history';
import {
  createTextboxNote,
  deleteTextboxNote,
  isTextboxNote,
  updateTextboxNote,
  upsertBooknote,
  type TextboxNote,
  type TextboxPatch,
} from '@/services/textbox/notes';
import { fontSizeToPt, nearestPt, ptToFontSize } from '@/services/textbox/style';
import { minTextboxWidth } from '@/services/textbox/width';
import { useTextboxSelection } from './useTextboxSelection';

export interface TextboxStyle {
  color: string;
  /** Font size in points; stored per box as a fraction of its page width. */
  pt: number;
  /** Drawn on a backing in the page's color; present only when on. */
  bg?: boolean;
  /** The backing's color; absent or empty: the page's color. */
  bgColor?: string;
  /** The backing's opacity, 0..1; absent: the default. */
  bgOpacity?: number;
}

/**
 * The book's text boxes and the edits made to them here. A new box is held
 * as a draft until its first edit ends, so a tap that types nothing leaves no
 * note behind. Every change is written to the book config and saved at once.
 */
export function useTextboxes(
  bookKey: string,
  style: TextboxStyle,
  /** A page's width in points, to turn a size in points into a page fraction. */
  pageWidthPt: (page: number) => number,
) {
  const getConfig = useBookDataStore((s) => s.getConfig);
  const setConfig = useBookDataStore((s) => s.setConfig);
  const saveConfig = useBookDataStore((s) => s.saveConfig);
  const { getView } = useReaderStore();
  const { envConfig } = useEnv();
  const _ = useTranslation();
  const booknotes = useBookConfig(bookKey)?.booknotes;

  const historyRef = useRef(new TextboxHistory());
  const [draft, setDraft] = useState<TextboxNote | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');

  const boxes = useMemo(() => {
    const live = (booknotes ?? []).filter(
      (note): note is TextboxNote => isTextboxNote(note) && !note.deletedAt,
    );
    return draft ? [...live, draft] : live;
  }, [booknotes, draft]);

  const currentNotes = useCallback(() => getConfig(bookKey)?.booknotes ?? [], [getConfig, bookKey]);

  const liveBox = useCallback(
    (id: string): TextboxNote | null => {
      const note = currentNotes().find((n) => n.id === id);
      return note && isTextboxNote(note) && !note.deletedAt ? note : null;
    },
    [currentNotes],
  );

  const write = useCallback(
    (note: BookNote) => {
      if (!getConfig(bookKey)) return;
      setConfig(bookKey, { booknotes: upsertBooknote(currentNotes(), note) });
      const config = getConfig(bookKey);
      if (config) {
        void saveConfig(envConfig, bookKey, config, useSettingsStore.getState().settings);
      }
    },
    [bookKey, envConfig, getConfig, setConfig, saveConfig, currentNotes],
  );

  const change = useCallback(
    (before: BookNote | null, after: BookNote) => {
      write(after);
      historyRef.current.record(before, after);
    },
    [write],
  );

  /** Starts a new box at a page point and opens it for typing. */
  const create = useCallback(
    (page: number, x: number, y: number) => {
      const cfi = getView(bookKey)?.getCFI(page);
      if (!cfi) return;
      const note = createTextboxNote({
        id: `textbox-${uniqueId()}${Date.now().toString(36)}`,
        page,
        x,
        y,
        fontSize: ptToFontSize(style.pt, pageWidthPt(page)),
        color: style.color,
        text: '',
        bg: style.bg,
        // The backing's color and opacity go with a backing only.
        ...(style.bg && style.bgColor && { bgColor: style.bgColor }),
        ...(style.bg && style.bgOpacity !== undefined && { bgOpacity: style.bgOpacity }),
        cfi,
      });
      setDraft(note);
      setEditText('');
      setEditingId(note.id);
      setSelectedId(note.id);
    },
    [
      getView,
      bookKey,
      style.pt,
      style.color,
      style.bg,
      style.bgColor,
      style.bgOpacity,
      pageWidthPt,
    ],
  );

  const startEdit = useCallback(
    (id: string) => {
      const note = liveBox(id);
      if (!note) return;
      // A box saved too narrow (one character a line) opens at a usable width.
      if (note.box.w < minTextboxWidth(note.box.fontSize)) {
        change(note, updateTextboxNote(note, {}));
      }
      setEditText(note.note);
      setEditingId(id);
      setSelectedId(id);
    },
    [liveBox, change],
  );

  /** Ends the edit: saves the text, or drops a box left blank. */
  const commit = useCallback(() => {
    const id = editingId;
    if (!id) return;
    setEditingId(null);
    const text = editText;
    const blank = !text.trim();
    if (draft?.id === id) {
      setDraft(null);
      if (blank) {
        setSelectedId(null);
        return;
      }
      const now = Date.now();
      change(null, { ...draft, note: text, createdAt: now, updatedAt: now });
      return;
    }
    const note = liveBox(id);
    if (!note) return;
    if (blank) {
      setSelectedId(null);
      change(note, deleteTextboxNote(note));
    } else if (text !== note.note) {
      change(note, updateTextboxNote(note, { text }));
    }
  }, [editingId, editText, draft, liveBox, change]);

  const patch = useCallback(
    (id: string, update: TextboxPatch) => {
      if (draft?.id === id) {
        setDraft(updateTextboxNote(draft, update, draft.updatedAt));
        return;
      }
      const note = liveBox(id);
      if (note) change(note, updateTextboxNote(note, update));
    },
    [draft, liveBox, change],
  );

  /** Moves a box, onto another page when `page` is given (a spread's facing page). */
  const move = useCallback(
    (id: string, x: number, y: number, page?: number) => {
      if (page === undefined) return patch(id, { x, y });
      const cfi = getView(bookKey)?.getCFI(page);
      patch(id, { x, y, page, ...(cfi && { cfi }) });
    },
    [patch, getView, bookKey],
  );

  /** Applies a color, size or backing picked in the toolbar to the selected box. */
  const restyle = useCallback(
    (update: Partial<TextboxStyle>) => {
      const selected = selectedId && boxes.find((b) => b.id === selectedId);
      if (!selected) return;
      const { color, pt, bg, bgColor, bgOpacity } = update;
      patch(selected.id, {
        ...(color !== undefined && { color }),
        ...(bg !== undefined && { bg }),
        ...(bgColor !== undefined && { bgColor }),
        ...(bgOpacity !== undefined && { bgOpacity }),
        ...(pt !== undefined && { fontSize: ptToFontSize(pt, pageWidthPt(selected.box.page)) }),
      });
    },
    [selectedId, boxes, patch, pageWidthPt],
  );

  /** The selected box's color and size, as the toolbar offers them. */
  const selectedStyle = useMemo((): TextboxStyle | null => {
    const selected = selectedId ? boxes.find((b) => b.id === selectedId) : null;
    if (!selected) return null;
    const pt = nearestPt(fontSizeToPt(selected.box.fontSize, pageWidthPt(selected.box.page)));
    const { bg, bgColor, bgOpacity } = selected.box;
    return {
      color: selected.color ?? style.color,
      pt,
      ...(bg && { bg: true }),
      ...(bgColor && { bgColor }),
      ...(bgOpacity !== undefined && { bgOpacity }),
    };
  }, [selectedId, boxes, pageWidthPt, style.color]);

  const undo = useCallback(() => {
    const note = historyRef.current.undo(currentNotes());
    if (note) write(note);
  }, [currentNotes, write]);

  const redo = useCallback(() => {
    const note = historyRef.current.redo(currentNotes());
    if (note) write(note);
  }, [currentNotes, write]);

  const remove = useCallback(
    (id: string) => {
      if (editingId === id) setEditingId(null);
      if (selectedId === id) setSelectedId(null);
      if (draft?.id === id) {
        setDraft(null);
        return;
      }
      const note = liveBox(id);
      if (!note) return;
      change(note, deleteTextboxNote(note));
      // Undo here, on the toolbar or with Ctrl+Z brings it back.
      eventDispatcher.dispatch('toast', {
        type: 'info',
        message: _('Text box deleted'),
        action: { label: _('Undo'), onClick: undo },
      });
    },
    [editingId, selectedId, draft, liveBox, change, undo, _],
  );

  const deselect = useCallback(() => setSelectedId(null), []);

  const selection = useTextboxSelection({
    boxes,
    selectedId,
    setSelectedId,
    patch,
    remove,
    pageWidthPt,
  });

  return {
    boxes,
    editingId,
    selectedId,
    selectedStyle,
    editText,
    setEditText,
    create,
    startEdit,
    commit,
    move,
    restyle,
    remove,
    deselect,
    undo,
    redo,
    ...selection,
  };
}
