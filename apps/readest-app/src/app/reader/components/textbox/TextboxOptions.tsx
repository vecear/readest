import clsx from 'clsx';
import React from 'react';
import { FaCheck } from 'react-icons/fa';

import { HANDWRITING_COLORS } from '@/services/handwriting/model';
import { TEXTBOX_SIZES, type TextboxSize } from '@/services/textbox/model';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';

interface TextboxOptionsProps {
  color: string;
  size: TextboxSize;
  onSelectColor: (color: string) => void;
  onSelectSize: (size: TextboxSize) => void;
}

/** The text tool's colors (the pen palette) and sizes. */
const TextboxOptions: React.FC<TextboxOptionsProps> = ({
  color,
  size,
  onSelectColor,
  onSelectSize,
}) => {
  const _ = useTranslation();
  const { settings } = useSettingsStore();
  const { isEink, isColorEink } = settings.globalViewSettings;
  const showColors = !isEink || isColorEink;
  const swatchSize = useResponsiveSize(20);
  const checkSize = useResponsiveSize(10);
  // Literal keys, so the string scanner keeps them.
  const sizeLabels: Record<TextboxSize, string> = {
    small: _('Small'),
    medium: _('Medium'),
    large: _('Large'),
  };

  return (
    <div className='flex flex-col gap-3'>
      {showColors && (
        <div className='flex items-center gap-1.5'>
          {HANDWRITING_COLORS.map((hex) => (
            <button
              key={hex}
              type='button'
              aria-label={_('Text Color')}
              aria-pressed={color === hex}
              onClick={() => onSelectColor(hex)}
              style={{ width: swatchSize, height: swatchSize, backgroundColor: hex }}
              className='flex shrink-0 items-center justify-center rounded-full p-0'
            >
              {color === hex && <FaCheck size={checkSize} className='text-white' />}
            </button>
          ))}
        </div>
      )}
      <div className='flex items-center gap-1.5'>
        {TEXTBOX_SIZES.map((value) => (
          <button
            key={value}
            type='button'
            aria-pressed={size === value}
            onClick={() => onSelectSize(value)}
            className={clsx(
              'rounded-md px-2 py-1 text-sm',
              size === value ? 'bg-base-300 eink:border' : 'not-eink:hover:bg-base-200',
            )}
          >
            {sizeLabels[value]}
          </button>
        ))}
      </div>
    </div>
  );
};

export default TextboxOptions;
