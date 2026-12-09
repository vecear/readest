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
  /** Leaves drawing mode; every stroke is already saved as it is drawn. */
  onClose: () => void;
  tool: InkTool;
  onSelectTool: (tool: InkTool) => void;
  /** False where the pen backend can't draw straight lines (BOOX). */
  lineAvailable?: boolean;
  /** Bottom safe-area inset, filled with the dock's own background. */
  bottomInset?: number;
  /** Offers the text box tool (fixed-layout books only). */
  textAvailable?: boolean;
  /** The text box tool is the active tool. */
  textActive?: boolean;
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
  ];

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
            <button
              key={key}
              type='button'
              aria-label={_(label)}
              aria-pressed={active}
              aria-expanded={active ? optionsOpen : undefined}
              onClick={() => {
                if (active) {
                  setOptionsOpen((open) => !open);
                } else {
                  setOptionsOpen(false);
                  select();
                }
              }}
              className={clsx(
                'relative flex h-8 min-h-8 w-8 shrink-0 items-center justify-center rounded-md p-0',
                active ? 'bg-base-300 eink:border' : 'not-eink:hover:bg-base-200',
              )}
            >
              <Icon />
              {/* The active tool's ink color, like the band on a Notes tool. */}
              {active && (
                <span
                  className='absolute bottom-1 h-0.5 w-3.5 rounded-full'
                  style={{ backgroundColor: key === 'text' ? textColor : penColor }}
                />
              )}
            </button>
          );
        })}
        <div className={clsx('rounded-md', erasing && 'bg-base-300 eink:border')}>
          <AnnotationToolButton
            showTooltip
            tooltipText={_('Eraser')}
            Icon={RiEraserLine}
            onClick={onToggleErase}
          />
        </div>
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
