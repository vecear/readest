import clsx from 'clsx';
import React from 'react';
import { PiScribbleLoop } from 'react-icons/pi';

import { useTranslation } from '@/hooks/useTranslation';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';
import { useReaderStore } from '@/store/readerStore';
import { eventDispatcher } from '@/utils/event';
import Button from '@/components/Button';
import { useTextModeStore } from '../textbox/textModeStore';

/**
 * The header's Instant Draw button: lit while the drawing tools are the tool
 * in use (text mode is the T button's), pressed again to close them.
 */
const DrawHeaderButton: React.FC<{ bookKey: string }> = ({ bookKey }) => {
  const _ = useTranslation();
  const iconSize18 = useResponsiveSize(18);
  const drawing = useReaderStore((state) => !!state.viewStates?.[bookKey]?.drawingEnabled);
  const textMode = useTextModeStore((state) => !!state.modes[bookKey]);
  const active = drawing && !textMode;
  return (
    <Button
      icon={<PiScribbleLoop size={iconSize18} />}
      label={_('Instant {{action}}', { action: _('Draw') })}
      className={clsx(active && 'bg-base-300/50')}
      onClick={() => eventDispatcher.dispatch('handwriting', { action: 'toggle', bookKey })}
    />
  );
};

export default DrawHeaderButton;
