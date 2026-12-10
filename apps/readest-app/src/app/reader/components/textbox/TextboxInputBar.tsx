import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { useTranslation } from '@/hooks/useTranslation';

/** The drawing dock's height (`h-13`), and that over the bottom safe area. */
const DOCK_PX = 52;
const DOCK_CLEARANCE = `calc(${DOCK_PX}px + env(safe-area-inset-bottom, 0px))`;
/** Below 16 px a focused field makes Android and iOS zoom the page. */
export const INPUT_BAR_FONT_PX = 16;

/** How much of the window an on-screen keyboard covers (CSS px), 0 with none. */
const keyboardInset = (): number => {
  if (typeof window === 'undefined') return 0;
  const viewport = window.visualViewport;
  if (!viewport) return 0;
  return Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
};

const useKeyboardInset = (): number => {
  const [inset, setInset] = useState(keyboardInset);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => setInset(keyboardInset());
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);
  return inset;
};

interface TextboxInputBarProps {
  text: string;
  onChange: (text: string) => void;
  /** Ends the edit, saving it. */
  onCommit: () => void;
  /** Drops the selection too (Escape). */
  onDeselect: () => void;
}

/**
 * On a touch screen a box's text is typed here, at a readable size, above
 * the dock or the on-screen keyboard; the box on the page shows the text as
 * it will be set.
 */
const TextboxInputBar: React.FC<TextboxInputBarProps> = ({
  text,
  onChange,
  onCommit,
  onDeselect,
}) => {
  const _ = useTranslation();
  const inset = useKeyboardInset();
  const fieldRef = useRef<HTMLTextAreaElement | null>(null);

  // A box opened again continues after its text: Chrome otherwise puts the
  // caret first in a field focused on mount.
  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    field.setSelectionRange(field.value.length, field.value.length);
  }, []);

  // The field grows with its text, up to its max height.
  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }, [text]);

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      data-testid='textbox-input-bar'
      className='eink-bordered bg-base-100 border-base-300/50 not-eink:shadow-md fixed inset-x-0 z-50 flex items-end gap-2 border-t px-3 py-2'
      // Above the keyboard when one covers the window; above the dock when
      // the window shrank for it instead (or there is none).
      style={{ bottom: inset > 0 ? `${Math.max(inset, DOCK_PX)}px` : DOCK_CLEARANCE }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <textarea
        ref={fieldRef}
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        rows={1}
        value={text}
        aria-label={_('Text Box')}
        placeholder={_('Type here')}
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onCommit}
        onKeyDown={(event) => {
          event.stopPropagation();
          const finish =
            event.key === 'Escape' || (event.key === 'Enter' && (event.ctrlKey || event.metaKey));
          if (finish && !event.nativeEvent.isComposing) {
            event.preventDefault();
            onCommit();
            if (event.key === 'Escape') onDeselect();
          }
        }}
        className='textarea textarea-bordered eink:border-base-content min-h-0 flex-1 resize-none overflow-y-auto px-2 py-1.5'
        style={{ fontSize: INPUT_BAR_FONT_PX, lineHeight: 1.4, maxHeight: '30vh' }}
      />
      <button
        type='button'
        className='btn btn-primary btn-sm h-9 min-h-9 shrink-0'
        // Keeps the field focused, so the tap ends the edit once, here.
        onPointerDown={(event) => event.preventDefault()}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onCommit}
      >
        {_('Done')}
      </button>
    </div>,
    document.body,
  );
};

export default TextboxInputBar;
