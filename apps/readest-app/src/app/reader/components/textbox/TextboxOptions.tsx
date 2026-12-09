import clsx from 'clsx';
import React, { useCallback, useEffect, useRef } from 'react';
import { FaCheck } from 'react-icons/fa';
import { RiAddLine, RiSubtractLine } from 'react-icons/ri';

import { TEXTBOX_COLORS, TEXTBOX_FONT_PTS, nearestPt, stepPt } from '@/services/textbox/style';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';

interface TextboxOptionsProps {
  color: string;
  /** Font size in points. */
  pt: number;
  onSelectColor: (color: string) => void;
  /** A color from the system picker; the panel stays open for it. */
  onPickCustomColor: (color: string) => void;
  onSelectPt: (pt: number) => void;
}

const STEP_BUTTON =
  'flex h-8 min-h-8 w-8 shrink-0 items-center justify-center rounded-md p-0 not-eink:hover:bg-base-200 disabled:opacity-40';

const RAINBOW = 'conic-gradient(#e11d48, #ca8a04, #16a34a, #0891b2, #2563eb, #7c3aed, #e11d48)';

/** The text tool's colors, a custom color, and font sizes in points. */
const TextboxOptions: React.FC<TextboxOptionsProps> = ({
  color,
  pt,
  onSelectColor,
  onPickCustomColor,
  onSelectPt,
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

  // The picker's native `change` fires once a color is chosen; React's
  // onChange fires on every move through the picker, a restyle (and an undo
  // step) each.
  const pickRef = useRef(onPickCustomColor);
  pickRef.current = onPickCustomColor;
  const customRef = useRef<HTMLInputElement | null>(null);
  const attachCustom = useCallback((input: HTMLInputElement | null) => {
    const onChange = (event: Event) => pickRef.current((event.target as HTMLInputElement).value);
    if (input) input.addEventListener('change', onChange);
    customRef.current = input;
    // React 19 calls the cleanup a ref callback returns when the input goes.
    return () => input?.removeEventListener('change', onChange);
  }, []);
  const customValue = custom ? current : '#000000';
  useEffect(() => {
    if (customRef.current) customRef.current.value = customValue;
  }, [customValue]);

  return (
    <div className='flex flex-col gap-3'>
      {showColors && (
        <div className='grid grid-cols-7 gap-1.5'>
          {TEXTBOX_COLORS.map((hex) => (
            <button
              key={hex}
              type='button'
              aria-label={_('Text Color')}
              title={hex}
              aria-pressed={current === hex}
              onClick={() => onSelectColor(hex)}
              style={{ width: swatchSize, height: swatchSize, backgroundColor: hex }}
              className='flex shrink-0 items-center justify-center rounded-full p-0'
            >
              {current === hex && <FaCheck size={checkSize} className='text-white' />}
            </button>
          ))}
          <label
            data-selected={custom}
            title={_('Custom Color')}
            style={{
              width: swatchSize,
              height: swatchSize,
              background: custom ? color : RAINBOW,
            }}
            className='relative flex shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full'
          >
            <input
              ref={attachCustom}
              type='color'
              aria-label={_('Custom Color')}
              defaultValue={customValue}
              className='absolute inset-0 h-full w-full cursor-pointer opacity-0'
            />
            {custom && <FaCheck size={checkSize} className='pointer-events-none text-white' />}
          </label>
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
    </div>
  );
};

export default TextboxOptions;
