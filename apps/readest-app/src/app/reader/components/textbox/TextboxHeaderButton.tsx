import clsx from 'clsx';
import React from 'react';
import { PiTextT } from 'react-icons/pi';

import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';
import { useBookData } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { eventDispatcher } from '@/utils/event';
import { useShortcutHint } from '../tools/shortcutHint';
import { useTextModeStore } from './textModeStore';

/**
 * The header's Text button: goes straight into text mode (the drawing tools
 * with the text box tool on) and out again. Text boxes sit on fixed pages, so
 * only fixed-layout books offer it.
 */
const TextboxHeaderButton: React.FC<{ bookKey: string }> = ({ bookKey }) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const iconSize18 = useResponsiveSize(18);
  const shortcut = useShortcutHint('onToggleTextMode');
  const fixedLayout = !!useBookData(bookKey)?.isFixedLayout;
  const drawing = useReaderStore((state) => !!state.viewStates?.[bookKey]?.drawingEnabled);
  const textMode = useTextModeStore((state) => !!state.modes[bookKey]);
  if (!fixedLayout) return null;
  const active = drawing && textMode;
  const label = _('Text Box');
  return (
    <button
      type='button'
      className={clsx(
        'touch-target btn btn-ghost h-8 min-h-8 w-8 p-0',
        appService?.isMobileApp && 'hover:bg-transparent',
        active && 'bg-base-300/50',
      )}
      title={shortcut ? _('{{label}} ({{shortcut}})', { label, shortcut }) : label}
      aria-label={label}
      aria-pressed={active}
      onClick={() => eventDispatcher.dispatch('handwriting', { action: 'text', bookKey })}
    >
      <PiTextT size={iconSize18} />
    </button>
  );
};

export default TextboxHeaderButton;
