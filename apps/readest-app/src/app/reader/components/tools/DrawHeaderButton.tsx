import clsx from 'clsx';
import React from 'react';
import { PiScribbleLoop } from 'react-icons/pi';

import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';
import { useReaderStore } from '@/store/readerStore';
import { eventDispatcher } from '@/utils/event';
import { useTextModeStore } from '../textbox/textModeStore';
import { useShortcutHint } from './shortcutHint';

/**
 * The header's Instant Draw button: lit while the drawing tools are the tool
 * in use (text mode is the T button's), pressed again to close them.
 */
const DrawHeaderButton: React.FC<{ bookKey: string }> = ({ bookKey }) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const iconSize18 = useResponsiveSize(18);
  const shortcut = useShortcutHint('onToggleDrawingTools');
  const drawing = useReaderStore((state) => !!state.viewStates?.[bookKey]?.drawingEnabled);
  const textMode = useTextModeStore((state) => !!state.modes[bookKey]);
  const active = drawing && !textMode;
  const label = _('Instant {{action}}', { action: _('Draw') });
  return (
    // The shared Button, with the on state told to assistive tech as T does.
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
      onClick={() => eventDispatcher.dispatch('handwriting', { action: 'toggle', bookKey })}
    >
      <PiScribbleLoop size={iconSize18} />
    </button>
  );
};

export default DrawHeaderButton;
