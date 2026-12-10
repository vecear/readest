import React from 'react';
import { FaCheck } from 'react-icons/fa';

import {
  HANDWRITING_COLORS,
  HANDWRITING_WIDTHS,
  MARKER_COLORS,
  MARKER_WIDTHS,
  type InkTool,
} from '@/services/handwriting/model';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';
import CustomColorSwatch from '../textbox/CustomColorSwatch';

/** Each offered ink's name (an English translation key), for its button label. */
const INK_COLOR_NAMES: Record<string, string> = {
  '#1a1a1a': 'Black',
  '#1f6feb': 'Blue',
  '#c2410c': 'Orange',
  '#15803d': 'Green',
  '#9333ea': 'Violet',
  '#facc15': 'Yellow',
  '#4ade80': 'Green',
  '#f472b6': 'Pink',
  '#60a5fa': 'Blue',
  '#fb923c': 'Orange',
};

/** The preview line is drawn as on a page this wide (CSS px), held to a readable band. */
const PREVIEW_PAGE_PX = 400;
const PREVIEW_MIN_PX = 1;
const PREVIEW_MAX_PX = 24;
/** The renderer's marker opacity, so the preview reads like the ink. */
const MARKER_PREVIEW_OPACITY = 0.45;

/** How thick (CSS px) the preview line draws a pen width (a page fraction). */
export const previewThickness = (width: number): number =>
  Math.min(PREVIEW_MAX_PX, Math.max(PREVIEW_MIN_PX, width * PREVIEW_PAGE_PX));

interface HandwritingOptionsProps {
  tool: InkTool;
  color: string;
  width: number;
  onSelectColor: (color: string) => void;
  onSelectWidth: (width: number) => void;
}

/** The active tool's colors and widths. B&W e-ink has no colors to offer. */
const HandwritingOptions: React.FC<HandwritingOptionsProps> = ({
  tool,
  color,
  width,
  onSelectColor,
  onSelectWidth,
}) => {
  const _ = useTranslation();
  const { settings } = useSettingsStore();
  const { isEink, isColorEink } = settings.globalViewSettings;
  const showColors = !isEink || isColorEink;
  const swatchSize = useResponsiveSize(20);
  const checkSize = useResponsiveSize(10);
  const marker = tool === 'marker';
  const colors: readonly string[] = marker ? MARKER_COLORS : HANDWRITING_COLORS;
  const widths = marker ? MARKER_WIDTHS : HANDWRITING_WIDTHS;
  const custom = !colors.includes(color.toLowerCase());

  return (
    <div className='flex flex-col gap-3'>
      {showColors && (
        <div className='flex items-center gap-1.5'>
          {colors.map((hex) => (
            <button
              key={hex}
              type='button'
              aria-label={_('Ink Color: {{name}}', { name: _(INK_COLOR_NAMES[hex] ?? hex) })}
              title={_(INK_COLOR_NAMES[hex] ?? hex)}
              aria-pressed={color === hex}
              onClick={() => onSelectColor(hex)}
              style={{ width: swatchSize, height: swatchSize, backgroundColor: hex }}
              // The ring keeps black visible on a dark panel.
              className='ring-base-content/30 flex shrink-0 items-center justify-center rounded-full p-0 ring-1'
            >
              {color === hex && <FaCheck size={checkSize} className='text-white' />}
            </button>
          ))}
          <CustomColorSwatch
            color={color}
            selected={custom}
            size={swatchSize}
            checkSize={checkSize}
            onPick={onSelectColor}
          />
        </div>
      )}
      <div className='flex items-center gap-3'>
        <input
          type='range'
          aria-label={_('Pen Size')}
          min={widths[0]}
          max={widths[widths.length - 1]}
          step={0.0005}
          value={width}
          onChange={(event) => onSelectWidth(Number(event.target.value))}
          // A finger gets a 32 px thumb to hold.
          className='range range-xs eink-bordered pointer-coarse:[--range-thumb-size:2rem] w-40'
        />
        <span
          data-testid='pen-width-preview'
          aria-hidden='true'
          className='block w-8 shrink-0 rounded-full'
          style={{
            height: previewThickness(width),
            backgroundColor: color,
            opacity: marker ? MARKER_PREVIEW_OPACITY : 1,
          }}
        />
      </div>
    </div>
  );
};

export default HandwritingOptions;
