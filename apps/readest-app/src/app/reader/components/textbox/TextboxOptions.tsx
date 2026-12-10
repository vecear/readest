import clsx from 'clsx';
import React from 'react';
import { FaCheck } from 'react-icons/fa';
import { RiAddLine, RiSubtractLine } from 'react-icons/ri';

import {
  TEXTBOX_COLORS,
  TEXTBOX_COLOR_NAMES,
  TEXTBOX_FONT_PTS,
  nearestPt,
  stepPt,
} from '@/services/textbox/style';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';
import CustomColorSwatch from './CustomColorSwatch';

interface TextboxOptionsProps {
  color: string;
  /** Font size in points. */
  pt: number;
  onSelectColor: (color: string) => void;
  /** A color from the system picker; the panel stays open for it. */
  onPickCustomColor: (color: string) => void;
  onSelectPt: (pt: number) => void;
  /** Boxes are drawn on a backing in the page's color. */
  bg?: boolean;
  onSelectBg?: (bg: boolean) => void;
}

const STEP_BUTTON =
  'flex h-8 min-h-8 w-8 shrink-0 items-center justify-center rounded-md p-0 not-eink:hover:bg-base-200 disabled:opacity-40';

/** The text tool's colors, a custom color, font sizes in points, and the backing switch. */
const TextboxOptions: React.FC<TextboxOptionsProps> = ({
  color,
  pt,
  onSelectColor,
  onPickCustomColor,
  onSelectPt,
  bg = false,
  onSelectBg,
}) => {
  const _ = useTranslation();
  const { settings } = useSettingsStore();
  const { isEink, isColorEink } = settings.globalViewSettings;
  const showColors = !isEink || isColorEink;
  const swatchSize = useResponsiveSize(24);
  const checkSize = useResponsiveSize(10);
  const current = color.toLowerCase();
  const custom = !(TEXTBOX_COLORS as readonly string[]).includes(current);
  const size = nearestPt(pt);
  const smallest = size === TEXTBOX_FONT_PTS[0];
  const largest = size === TEXTBOX_FONT_PTS[TEXTBOX_FONT_PTS.length - 1];

  return (
    <div className='flex flex-col gap-3'>
      {showColors && (
        <div className='grid grid-cols-7 gap-1.5'>
          {TEXTBOX_COLORS.map((hex) => (
            <button
              key={hex}
              type='button'
              aria-label={_('Text Color: {{name}}', { name: _(TEXTBOX_COLOR_NAMES[hex] ?? hex) })}
              title={_(TEXTBOX_COLOR_NAMES[hex] ?? hex)}
              aria-pressed={current === hex}
              onClick={() => onSelectColor(hex)}
              style={{ width: swatchSize, height: swatchSize, backgroundColor: hex }}
              // The ring keeps black and dark blue visible on a dark panel.
              className='ring-base-content/30 flex shrink-0 items-center justify-center rounded-full p-0 ring-1'
            >
              {current === hex && <FaCheck size={checkSize} className='text-white' />}
            </button>
          ))}
          <CustomColorSwatch
            color={color}
            selected={custom}
            size={swatchSize}
            checkSize={checkSize}
            onPick={onPickCustomColor}
          />
        </div>
      )}
      <div className='flex items-center gap-1.5'>
        <button
          type='button'
          aria-label={_('Decrease Font Size')}
          disabled={smallest}
          onClick={() => onSelectPt(stepPt(size, -1))}
          className={STEP_BUTTON}
        >
          <RiSubtractLine />
        </button>
        <select
          aria-label={_('Font Size')}
          value={size}
          onChange={(event) => onSelectPt(Number(event.target.value))}
          className={clsx(
            'select select-bordered select-sm min-h-8 min-w-0 flex-1 text-sm',
            'eink:border-base-content',
          )}
        >
          {TEXTBOX_FONT_PTS.map((value) => (
            <option key={value} value={value}>
              {`${value} pt`}
            </option>
          ))}
        </select>
        <button
          type='button'
          aria-label={_('Increase Font Size')}
          disabled={largest}
          onClick={() => onSelectPt(stepPt(size, 1))}
          className={STEP_BUTTON}
        >
          <RiAddLine />
        </button>
      </div>
      <label className='flex cursor-pointer items-center justify-between gap-2'>
        <span className='text-sm'>{_('Text Background')}</span>
        <input
          type='checkbox'
          aria-label={_('Text Background')}
          checked={bg}
          onChange={(event) => onSelectBg?.(event.target.checked)}
          className='toggle toggle-sm shrink-0'
        />
      </label>
    </div>
  );
};

export default TextboxOptions;
