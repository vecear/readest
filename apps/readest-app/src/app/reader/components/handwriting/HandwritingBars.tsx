import clsx from 'clsx';
import React, { useEffect, useState } from 'react';
import {
  RiEraserLine,
  RiArrowGoBackLine,
  RiArrowGoForwardLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiSave3Line,
  RiCloseLine,
  RiPencilLine,
  RiMarkPenLine,
} from 'react-icons/ri';
import { PiLineSegment, PiTextT } from 'react-icons/pi';

import type { IconType } from 'react-icons';

import type { InkTool } from '@/services/handwriting/model';
import { DEFAULT_TEXTBOX_PT } from '@/services/textbox/style';
import { useTranslation } from '@/hooks/useTranslation';
import AnnotationToolButton from '../annotator/AnnotationToolButton';
import HandwritingOptions from './HandwritingOptions';
import TextboxOptions from '../textbox/TextboxOptions';

const TOOLS: { tool: InkTool; label: string; Icon: IconType }[] = [
  { tool: 'pen', label: 'Pen', Icon: RiPencilLine },
  { tool: 'marker', label: 'Marker', Icon: RiMarkPenLine },
  { tool: 'line', label: 'Line', Icon: PiLineSegment },
];

const BAR =
  'eink-bordered bg-base-100 border-base-300/50 absolute inset-x-0 z-30 flex items-center';

interface HandwritingDockProps {
  erasing: boolean;
  onToggleErase: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onTurnLeft: () => void;
  onTurnRight: () => void;
  penColor: string;
  penWidth: number;
  onSelectColor: (color: string) => void;
  onSelectWidth: (width: number) => void;
  /** Finishes the drawing as one annotation and keeps drawing. */
  onSave: () => void;
  /** Saves the drawing and leaves drawing mode. */
  onClose: () => void;
  tool: InkTool;
  /** Pressed on any ink tool; the reader closes the tools when it is the one in use. */
  onSelectTool: (tool: InkTool) => void;
  /** False where the pen backend can't draw straight lines (BOOX). */
  lineAvailable?: boolean;
  /** Bottom safe-area inset, filled with the dock's own background. */
  bottomInset?: number;
  /** Offers the text box tool (fixed-layout books only). */
  textAvailable?: boolean;
  /** The text box tool is the active tool. */
  textActive?: boolean;
  /** Pressed on the text tool, in use or not (see onSelectTool). */
  onSelectText?: () => void;
  textColor?: string;
  /** Text font size in points. */
  textPt?: number;
  onSelectTextColor?: (color: string) => void;
  onSelectTextPt?: (pt: number) => void;
  /** Asks for the options popover open (text mode entered from the header). */
  openOptions?: boolean;
  /** The request above was met. */
  onOptionsOpened?: () => void;
}

/** Replaces the reader footer while drawing: tools, history, paging, save and close. */
export const HandwritingDock: React.FC<HandwritingDockProps> = ({
  erasing,
  onToggleErase,
  onUndo,
  onRedo,
  onTurnLeft,
  onTurnRight,
  penColor,
  penWidth,
  onSelectColor,
  onSelectWidth,
  onSave,
  onClose,
  tool,
  onSelectTool,
  lineAvailable = true,
  bottomInset = 0,
  textAvailable = false,
  textActive = false,
  onSelectText,
  textColor = penColor,
  textPt = DEFAULT_TEXTBOX_PT,
  onSelectTextColor,
  onSelectTextPt,
  openOptions = false,
  onOptionsOpened,
}) => {
  const _ = useTranslation();
  const [optionsOpen, setOptionsOpen] = useState(false);
  useEffect(() => {
    if (!openOptions) return;
    setOptionsOpen(true);
    onOptionsOpened?.();
  }, [openOptions, onOptionsOpened]);
  const choose =
    <T,>(select: (value: T) => void) =>
    (value: T) => {
      select(value);
      setOptionsOpen(false);
    };
  const inkTools = lineAvailable ? TOOLS : TOOLS.filter(({ tool: value }) => value !== 'line');
  const tools = [
    ...inkTools.map(({ tool: value, label, Icon }) => ({
      key: value as string,
      label,
      Icon,
      active: !erasing && !textActive && tool === value,
      select: () => onSelectTool(value),
    })),
    ...(textAvailable
      ? [
          {
            key: 'text',
            label: 'Text',
            Icon: PiTextT as IconType,
            active: !erasing && textActive,
            select: () => onSelectText?.(),
          },
        ]
      : []),
    {
      key: 'eraser',
      label: 'Eraser',
      Icon: RiEraserLine as IconType,
      active: erasing,
      select: onToggleErase,
    },
  ];
  // The color band of the tool in use; the eraser has no options.
  const optionsColor = erasing ? null : textActive ? textColor : penColor;
  // The tool in use's options, after the pens and Text so a phone shows
  // those before the row scrolls.
  const styleButton = (
    <button
      type='button'
      aria-label={_('Style')}
      title={_('Style')}
      aria-expanded={optionsOpen}
      disabled={!optionsColor}
      onClick={() => setOptionsOpen((open) => !open)}
      className={clsx(
        'flex h-8 min-h-8 w-8 shrink-0 items-center justify-center rounded-md p-0',
        optionsOpen ? 'bg-base-300 eink:border' : 'not-eink:hover:bg-base-200',
        !optionsColor && 'opacity-40',
      )}
    >
      <span
        className='border-base-content/30 h-4 w-4 rounded-full border'
        style={{ backgroundColor: optionsColor ?? 'transparent' }}
      />
    </button>
  );

  return (
    <div
      className={clsx(BAR, 'bottom-0 box-content h-13 justify-between gap-2 border-t px-3')}
      style={{ paddingBottom: bottomInset }}
    >
      {optionsOpen && (
        <div
          data-testid='handwriting-options'
          className='eink-bordered bg-base-100 border-base-300/50 not-eink:shadow-md absolute bottom-full start-3 mb-2 max-w-[calc(100vw-1.5rem)] rounded-2xl border px-3 py-2'
        >
          {textActive ? (
            <TextboxOptions
              color={textColor}
              pt={textPt}
              onSelectColor={choose((color: string) => onSelectTextColor?.(color))}
              onPickCustomColor={(color) => onSelectTextColor?.(color)}
              onSelectPt={(pt) => onSelectTextPt?.(pt)}
            />
          ) : (
            <HandwritingOptions
              tool={tool}
              color={penColor}
              width={penWidth}
              onSelectColor={choose(onSelectColor)}
              onSelectWidth={onSelectWidth}
            />
          )}
        </div>
      )}
      {/* Eleven buttons outgrow a phone: the tools scroll, so paging, save and
          close stay on screen. */}
      <div className='no-scrollbar flex min-w-0 items-center gap-2 overflow-x-auto'>
        {tools.map(({ key, label, Icon, active, select }) => {
          return (
            <React.Fragment key={key}>
              {key === 'eraser' && styleButton}
              <button
                type='button'
                aria-label={_(label)}
                aria-pressed={active}
                // The tool in use pressed again closes the tools (the reader
                // decides); its options open from the Style button.
                onClick={() => {
                  setOptionsOpen(false);
                  select();
                }}
                className={clsx(
                  'relative flex h-8 min-h-8 w-8 shrink-0 items-center justify-center rounded-md p-0',
                  active ? 'bg-base-300 eink:border' : 'not-eink:hover:bg-base-200',
                )}
              >
                <Icon />
                {/* The active tool's ink color, like the band on a Notes tool. */}
                {active && optionsColor && (
                  <span
                    className='absolute bottom-1 h-0.5 w-3.5 rounded-full'
                    style={{ backgroundColor: optionsColor }}
                  />
                )}
              </button>
            </React.Fragment>
          );
        })}
        <AnnotationToolButton
          showTooltip
          tooltipText={_('Undo')}
          Icon={RiArrowGoBackLine}
          onClick={onUndo}
        />
        <AnnotationToolButton
          showTooltip
          tooltipText={_('Redo')}
          Icon={RiArrowGoForwardLine}
          onClick={onRedo}
        />
      </div>
      {/* Pages turn by their on-screen side, like the reader's own buttons. */}
      <div className='flex shrink-0 items-center gap-2' dir='ltr'>
        <AnnotationToolButton
          showTooltip
          tooltipText={_('Previous Page')}
          Icon={RiArrowLeftSLine}
          onClick={onTurnLeft}
        />
        <AnnotationToolButton
          showTooltip
          tooltipText={_('Next Page')}
          Icon={RiArrowRightSLine}
          onClick={onTurnRight}
        />
        <AnnotationToolButton
          showTooltip
          tooltipText={_('Save')}
          Icon={RiSave3Line}
          onClick={onSave}
        />
        <AnnotationToolButton
          showTooltip
          tooltipText={_('Close')}
          Icon={RiCloseLine}
          onClick={onClose}
        />
      </div>
    </div>
  );
};
