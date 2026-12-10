import clsx from 'clsx';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FaCheck } from 'react-icons/fa';
import { RiAddLine, RiFileTextLine, RiSubtractLine } from 'react-icons/ri';

import {
  TEXTBOX_BG_COLORS,
  TEXTBOX_BG_COLOR_NAMES,
  TEXTBOX_BG_OPACITY,
} from '@/services/textbox/background';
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
  /** The backing's color; empty or absent: the page's color. */
  bgColor?: string;
  /** A backing color picked; empty for the page's color. */
  onSelectBgColor?: (color: string) => void;
  /** The backing's opacity, 0..1; absent: the default. */
  bgOpacity?: number;
  onSelectBgOpacity?: (opacity: number) => void;
}

// Opacity offered for the backing, in percent.
const MIN_OPACITY_PCT = 10;
const OPACITY_STEP_PCT = 5;

const toPct = (opacity: number) =>
  Math.min(
    100,
    Math.max(MIN_OPACITY_PCT, Math.round((opacity * 100) / OPACITY_STEP_PCT) * OPACITY_STEP_PCT),
  );

interface OpacitySliderProps {
  opacity: number;
  onSelect: (opacity: number) => void;
}

/**
 * The backing's opacity: the figure follows the thumb, the box changes once
 * it is let go (the native `change`), so a drag is one restyle and one undo
 * step rather than one per pixel.
 */
const OpacitySlider: React.FC<OpacitySliderProps> = ({ opacity, onSelect }) => {
  const _ = useTranslation();
  const pct = toPct(opacity);
  const [shown, setShown] = useState(pct);
  useEffect(() => setShown(pct), [pct]);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const attach = useCallback((input: HTMLInputElement | null) => {
    const onChange = (event: Event) =>
      selectRef.current(Number((event.target as HTMLInputElement).value) / 100);
    if (input) input.addEventListener('change', onChange);
    return () => input?.removeEventListener('change', onChange);
  }, []);
  return (
    <div className='flex items-center gap-2'>
      <span className='shrink-0 text-sm'>{_('Opacity')}</span>
      <input
        ref={attach}
        type='range'
        aria-label={_('Opacity')}
        min={MIN_OPACITY_PCT}
        max={100}
        step={OPACITY_STEP_PCT}
        value={shown}
        onChange={(event) => setShown(Number(event.target.value))}
        className='range range-xs h-5 min-w-0 flex-1 pointer-coarse:h-8'
      />
      <span className='w-10 shrink-0 text-end text-sm tabular-nums'>{`${shown}%`}</span>
    </div>
  );
};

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
  bgColor,
  onSelectBgColor,
  bgOpacity,
  onSelectBgOpacity,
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
  const backing = (bgColor ?? '').toLowerCase();
  const customBacking = !!backing && !(TEXTBOX_BG_COLORS as readonly string[]).includes(backing);

  return (
    // Bounded and scrolling, so a short phone screen holds every option; the
    // padding keeps the swatch rings from being clipped.
    <div
      data-textbox-options
      className='flex max-h-[min(70vh,28rem)] flex-col gap-3 overflow-y-auto overscroll-contain p-0.5'
    >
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
      {bg && showColors && (
        <>
          <div className='grid grid-cols-7 gap-1.5'>
            <button
              type='button'
              aria-label={_('Background Color: {{name}}', { name: _('Page Color') })}
              title={_('Page Color')}
              aria-pressed={!backing}
              onClick={() => onSelectBgColor?.('')}
              style={{ width: swatchSize, height: swatchSize }}
              className='ring-base-content/30 bg-base-100 text-base-content flex shrink-0 items-center justify-center rounded-full p-0 ring-1'
            >
              {!backing ? <FaCheck size={checkSize} /> : <RiFileTextLine size={checkSize + 2} />}
            </button>
            {TEXTBOX_BG_COLORS.map((hex) => (
              <button
                key={hex}
                type='button'
                aria-label={_('Background Color: {{name}}', {
                  name: _(TEXTBOX_BG_COLOR_NAMES[hex] ?? hex),
                })}
                title={_(TEXTBOX_BG_COLOR_NAMES[hex] ?? hex)}
                aria-pressed={backing === hex}
                onClick={() => onSelectBgColor?.(hex)}
                style={{ width: swatchSize, height: swatchSize, backgroundColor: hex }}
                // Light colors: the ring shows them on a light panel, the
                // check is dark.
                className='ring-base-content/30 flex shrink-0 items-center justify-center rounded-full p-0 ring-1'
              >
                {backing === hex && <FaCheck size={checkSize} className='text-neutral-800' />}
              </button>
            ))}
            <CustomColorSwatch
              color={backing || '#ffffff'}
              selected={customBacking}
              size={swatchSize}
              checkSize={checkSize}
              onPick={(picked) => onSelectBgColor?.(picked)}
              label={_('Custom Background Color')}
            />
          </div>
          <OpacitySlider
            opacity={bgOpacity ?? TEXTBOX_BG_OPACITY}
            onSelect={(opacity) => onSelectBgOpacity?.(opacity)}
          />
        </>
      )}
    </div>
  );
};

export default TextboxOptions;
