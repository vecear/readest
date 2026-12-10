import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { useTranslation } from '@/hooks/useTranslation';
import { placeStylePanel, type PanelPlacement } from '@/services/textbox/placement';
import TextboxOptions from './TextboxOptions';
import { TEXTBOX_PANEL_ATTR } from './panelTarget';
import type { TextboxStyle } from './useTextboxes';

// Above the box the panel clears the delete button over its top right grip
// (centered 40 px above the top, a 24 px target); below, the grips (24 px
// targets centered 6 px out).
const GAPS = { above: 56, below: 22 };

// Presses on these need their default (opening a menu, dragging a thumb,
// opening the color picker); every other press keeps the focus where it is.
const NEEDS_PRESS = 'select, input:not([type="checkbox"])';

const boxElement = (id: string): HTMLElement | null => {
  for (const el of document.querySelectorAll<HTMLElement>('[data-textbox-id]')) {
    if (el.getAttribute('data-textbox-id') === id) return el;
  }
  return null;
};

const inBox = (node: EventTarget | null, id: string) =>
  (node as Element | null)?.closest?.('[data-textbox-id]')?.getAttribute('data-textbox-id') === id;

interface TextboxStylePanelProps {
  /** The selected (or open) box. */
  boxId: string;
  /** Its color, size and backing. */
  style: TextboxStyle;
  /** The box is open for typing. */
  editing: boolean;
  /** Changes whenever the box may have moved (pages, boxes, text): the panel is placed again. */
  layoutKey: unknown;
  /** One pick: a restyle, one undo step. */
  onRestyle: (update: Partial<TextboxStyle>) => void;
  /** Ends the edit, as a blur of the box's field would. */
  onEndEdit: () => void;
  onDeselect: () => void;
}

/**
 * Desktop: the text options of the selected box, floating by it, with no
 * tool on. Pressing in it keeps the box selected and its field focused, so
 * an edit goes on with the caret where it was.
 */
const TextboxStylePanel: React.FC<TextboxStylePanelProps> = ({
  boxId,
  style,
  editing,
  layoutKey,
  onRestyle,
  onEndEdit,
  onDeselect,
}) => {
  const _ = useTranslation();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [placed, setPlaced] = useState<PanelPlacement | null>(null);

  const place = useCallback(() => {
    const panel = panelRef.current;
    const box = boxElement(boxId);
    const next =
      panel && box
        ? placeStylePanel(
            box.getBoundingClientRect(),
            { width: panel.offsetWidth, height: panel.offsetHeight },
            { width: window.innerWidth, height: window.innerHeight },
            GAPS,
          )
        : null;
    setPlaced((prev) =>
      prev && next && prev.left === next.left && prev.top === next.top && prev.side === next.side
        ? prev
        : next,
    );
  }, [boxId]);

  useLayoutEffect(place, [place, layoutKey, style]);

  // A drag or a grip moves the box by its inline style, ahead of any save;
  // the window can change under it too.
  useEffect(() => {
    const box = boxElement(boxId);
    const mo = new MutationObserver(place);
    if (box) mo.observe(box, { attributes: true, attributeFilter: ['style'] });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    if (box) ro?.observe(box);
    if (panelRef.current) ro?.observe(panelRef.current);
    window.addEventListener('resize', place);
    return () => {
      mo.disconnect();
      ro?.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [boxId, place, layoutKey]);

  /** Applies a pick; while editing, the field takes the focus back, caret and all. */
  const pick = (update: Partial<TextboxStyle>) => {
    onRestyle(update);
    if (editing) boxElement(boxId)?.querySelector('textarea')?.focus();
  };

  const panel = (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      ref={panelRef}
      {...{ [TEXTBOX_PANEL_ATTR]: '' }}
      role='group'
      aria-label={_('Text Style')}
      className='eink-bordered bg-base-100 border-base-300/50 not-eink:shadow-md z-40 w-max max-w-[calc(100vw-1rem)] rounded-2xl border px-3 py-2'
      style={{
        position: 'fixed',
        left: placed?.left ?? 0,
        top: placed?.top ?? 0,
        visibility: placed ? 'visible' : 'hidden',
      }}
      onMouseDown={(event) => {
        if ((event.target as Element).closest?.(NEEDS_PRESS)) return;
        event.preventDefault();
      }}
      onBlur={(event) => {
        if (!editing) return;
        const next = event.relatedTarget;
        if (panelRef.current?.contains(next as Node | null) || inBox(next, boxId)) return;
        onEndEdit();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
        event.preventDefault();
        event.stopPropagation();
        // As in the box's field: the edit and the selection end together.
        if (editing) onEndEdit();
        onDeselect();
      }}
    >
      <TextboxOptions
        color={style.color}
        pt={style.pt}
        onSelectColor={(color) => pick({ color })}
        onPickCustomColor={(color) => pick({ color })}
        onSelectPt={(pt) => pick({ pt })}
        bg={!!style.bg}
        onSelectBg={(bg) => pick({ bg })}
        bgColor={style.bgColor}
        onSelectBgColor={(bgColor) => pick({ bgColor })}
        bgOpacity={style.bgOpacity}
        onSelectBgOpacity={(bgOpacity) => pick({ bgOpacity })}
      />
    </div>
  );

  return typeof document === 'undefined' ? null : createPortal(panel, document.body);
};

export default TextboxStylePanel;
