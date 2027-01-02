import clsx from 'clsx';
import React from 'react';
import { IoMdExpand } from 'react-icons/io';
import { MdAdd, MdContrast, MdRemove, MdZoomIn, MdZoomOut } from 'react-icons/md';
import { PiGear } from 'react-icons/pi';
import {
  TbArrowAutofitWidth,
  TbCarouselHorizontal,
  TbCarouselVertical,
  TbColumns1,
  TbColumns2,
} from 'react-icons/tb';
import {
  CONTRAST_STEP,
  MAX_CONTRAST,
  MAX_ZOOM_LEVEL,
  MIN_CONTRAST,
  MIN_ZOOM_LEVEL,
  ZOOM_STEP,
} from '@/services/constants';
import { useEnv } from '@/context/EnvContext';
import { useReaderStore } from '@/store/readerStore';
import { useBookDataStore } from '@/store/bookDataStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useDuoPose } from '@/hooks/useDuoPose';
import { useTranslation } from '@/hooks/useTranslation';
import { saveViewSettings } from '@/helpers/settings';
import {
  applyContrast,
  applyLockHorizontalPan,
  applyScrolledDirection,
  applyScrolledMode,
  applySpreadMode,
  applyZoomLevel,
  applyZoomMode,
  type FixedLayoutViewContext,
} from '@/app/reader/utils/fixedLayoutView';

const STEP_BUTTON =
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-md p-0 disabled:opacity-40';
const VALUE_BUTTON =
  'flex h-11 min-w-14 items-center justify-center gap-1 rounded-md px-1 text-sm tabular-nums';

interface ChoiceButtonProps {
  label: string;
  icon: React.ReactNode;
  selected: boolean;
  className?: string;
  onClick: () => void;
}

/** An icon over its name, filled (outlined on e-ink) while it is the choice in effect. */
const ChoiceButton: React.FC<ChoiceButtonProps> = ({
  label,
  icon,
  selected,
  className,
  onClick,
}) => (
  <button
    type='button'
    aria-pressed={selected}
    onClick={onClick}
    className={clsx(
      'flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-md border border-transparent px-1',
      selected && 'bg-base-300 eink-bordered',
      className,
    )}
  >
    {icon}
    <span className='max-w-full truncate text-xs'>{label}</span>
  </button>
);

interface PageViewPanelProps {
  bookKey: string;
  actionTab: string;
  bottomOffset: string;
  forceMobileLayout: boolean;
  // Keeps the panel clear of iPhone Duo's side status strip (#6307).
  insetStyle?: React.CSSProperties;
}

/** The fixed-layout counterpart of FontLayoutPanel: zoom, page arrangement and contrast. */
export const PageViewPanel: React.FC<PageViewPanelProps> = ({
  bookKey,
  actionTab,
  bottomOffset,
  forceMobileLayout,
  insetStyle,
}) => {
  const _ = useTranslation();
  const { envConfig, appService } = useEnv();
  const getView = useReaderStore((s) => s.getView);
  const getViewSettings = useReaderStore((s) => s.getViewSettings);
  const setViewSettings = useReaderStore((s) => s.setViewSettings);
  const setHoveredBookKey = useReaderStore((s) => s.setHoveredBookKey);
  const getBookData = useBookDataStore((s) => s.getBookData);
  const { setSettingsDialogBookKey, setSettingsDialogOpen } = useSettingsStore();

  // One primitive per selector: the store keeps the same, mutated settings
  // object, so a selector returning the object would never re-render, and the
  // panel stays mounted while closed, so a local copy would go stale.
  const hasSettings = useReaderStore((s) => !!s.viewStates[bookKey]?.viewSettings);
  const zoomLevel = useReaderStore((s) => s.viewStates[bookKey]?.viewSettings?.zoomLevel ?? 100);
  const contrast = useReaderStore((s) => s.viewStates[bookKey]?.viewSettings?.contrast ?? 100);
  const zoomMode = useReaderStore((s) => s.viewStates[bookKey]?.viewSettings?.zoomMode);
  const spreadMode = useReaderStore((s) => s.viewStates[bookKey]?.viewSettings?.spreadMode);
  const scrolled = useReaderStore((s) => !!s.viewStates[bookKey]?.viewSettings?.scrolled);
  const scrolledDirection = useReaderStore(
    (s) => s.viewStates[bookKey]?.viewSettings?.scrolledDirection ?? 'vertical',
  );
  const lockHorizontalPan = useReaderStore(
    (s) => !!s.viewStates[bookKey]?.viewSettings?.lockHorizontalPan,
  );
  // On iPhone Duo's inner display in landscape, book mode decides the spread.
  const duoOwnsSpread = useDuoPose() === 'inner-landscape';
  const duoBookMode = useReaderStore(
    (s) => s.viewStates[bookKey]?.viewSettings?.duoBookMode ?? true,
  );
  // Horizontal scrolling reads along the x axis, so locking it there would
  // strand the reader on one page.
  const lockUnavailable = scrolled && scrolledDirection === 'horizontal';
  const shownSpreadMode = duoOwnsSpread ? (duoBookMode ? 'auto' : 'none') : spreadMode;

  if (!hasSettings) return null;

  /** Runs `apply` on the view and settings as they are at the time of the tap. */
  const withContext = (apply: (ctx: FixedLayoutViewContext) => void) => {
    const viewSettings = getViewSettings(bookKey);
    if (!viewSettings) return;
    const bookData = getBookData(bookKey);
    apply({
      envConfig,
      bookKey,
      view: getView(bookKey),
      viewSettings,
      isFixedLayout: !!bookData?.isFixedLayout,
      isPrePaginated: bookData?.bookDoc?.rendition?.layout === 'pre-paginated',
      setViewSettings,
    });
  };
  const setZoomLevel = (value: number) => withContext((ctx) => applyZoomLevel(ctx, value));
  const setContrast = (value: number) => withContext((ctx) => applyContrast(ctx, value));
  const chooseSpread = (mode: 'auto' | 'none') =>
    withContext((ctx) => {
      if (duoOwnsSpread) {
        saveViewSettings(envConfig, bookKey, 'duoBookMode', mode === 'auto', false, false);
        applyScrolledMode(ctx, false);
        return;
      }
      // The spread is only written in paginated flow (see utils/rendererFlow),
      // so scrolled flow is left first, in the order ViewMenu applies them.
      applyScrolledMode(ctx, false);
      applySpreadMode(ctx, mode);
    });
  const chooseScrolling = (direction: 'vertical' | 'horizontal') =>
    withContext((ctx) => {
      applyScrolledDirection(ctx, direction);
      applyScrolledMode(ctx, true);
    });

  const handleOpenSettings = () => {
    setHoveredBookKey('');
    setSettingsDialogBookKey(bookKey);
    setSettingsDialogOpen(true);
  };

  const classes = clsx(
    'footerbar-pageview-mobile not-eink:bg-base-200 eink:bg-base-100 text-base-content absolute flex w-full flex-col gap-y-2 px-4 transition-all',
    'eink:border-base-content eink:border-t',
    !forceMobileLayout && 'sm:hidden',
    // Paddings stay constant in both states, as in FontLayoutPanel: the TTS
    // mini player measures the panel's settled height. They and the gaps are
    // tighter than there, so that the panel fits a foldable's outer screen in
    // landscape (475 px high).
    'pb-2 pt-3',
    actionTab === 'pageview'
      ? 'pointer-events-auto translate-y-0 ease-out'
      : 'pointer-events-none invisible translate-y-full overflow-hidden ease-in',
  );

  return (
    <div
      className={classes}
      style={{
        bottom: appService?.isAndroidApp
          ? `calc(env(safe-area-inset-bottom) + 64px)`
          : bottomOffset,
        ...insetStyle,
      }}
    >
      <div className='flex items-center justify-between gap-x-2'>
        <div className='flex shrink-0 items-center'>
          <button
            type='button'
            aria-label={_('Zoom Out')}
            disabled={zoomLevel <= MIN_ZOOM_LEVEL}
            onClick={() => setZoomLevel(Math.max(zoomLevel - ZOOM_STEP, MIN_ZOOM_LEVEL))}
            className={STEP_BUTTON}
          >
            <MdZoomOut size={20} />
          </button>
          <button
            type='button'
            aria-label={_('Reset Zoom')}
            onClick={() => setZoomLevel(100)}
            className={VALUE_BUTTON}
          >
            {Math.round(zoomLevel)}%
          </button>
          <button
            type='button'
            aria-label={_('Zoom In')}
            disabled={zoomLevel >= MAX_ZOOM_LEVEL}
            onClick={() => setZoomLevel(Math.min(zoomLevel + ZOOM_STEP, MAX_ZOOM_LEVEL))}
            className={STEP_BUTTON}
          >
            <MdZoomIn size={20} />
          </button>
        </div>
        <div className='flex min-w-0 items-center gap-x-1'>
          <ChoiceButton
            label={_('Fit Page')}
            icon={<IoMdExpand size={18} />}
            selected={zoomMode === 'fit-page'}
            className='h-11 min-w-16'
            onClick={() => withContext((ctx) => applyZoomMode(ctx, 'fit-page'))}
          />
          <ChoiceButton
            label={_('Fit Width')}
            icon={<TbArrowAutofitWidth size={18} />}
            selected={zoomMode === 'fit-width'}
            className='h-11 min-w-16'
            onClick={() => withContext((ctx) => applyZoomMode(ctx, 'fit-width'))}
          />
        </div>
      </div>

      <div className='grid grid-cols-4 gap-x-1'>
        <ChoiceButton
          label={_('Single Page')}
          icon={<TbColumns1 size={20} />}
          selected={!scrolled && shownSpreadMode === 'none'}
          className='h-12'
          onClick={() => chooseSpread('none')}
        />
        <ChoiceButton
          label={_('Auto Spread')}
          icon={<TbColumns2 size={20} />}
          selected={!scrolled && shownSpreadMode === 'auto'}
          className='h-12'
          onClick={() => chooseSpread('auto')}
        />
        <ChoiceButton
          label={_('Vertical Scrolling')}
          icon={<TbCarouselVertical size={20} />}
          selected={scrolled && scrolledDirection === 'vertical'}
          className='h-12'
          onClick={() => chooseScrolling('vertical')}
        />
        <ChoiceButton
          label={_('Horizontal Scrolling')}
          icon={<TbCarouselHorizontal size={20} />}
          selected={scrolled && scrolledDirection === 'horizontal'}
          className='h-12'
          onClick={() => chooseScrolling('horizontal')}
        />
      </div>

      <div className='flex items-center justify-between gap-x-2'>
        <div className='flex shrink-0 items-center'>
          <button
            type='button'
            aria-label={_('Decrease Contrast')}
            disabled={contrast <= MIN_CONTRAST}
            onClick={() => setContrast(Math.max(contrast - CONTRAST_STEP, MIN_CONTRAST))}
            className={STEP_BUTTON}
          >
            <MdRemove size={20} />
          </button>
          <button
            type='button'
            aria-label={_('Reset Contrast')}
            onClick={() => setContrast(100)}
            className={VALUE_BUTTON}
          >
            <MdContrast size={16} />
            {Math.round(contrast)}%
          </button>
          <button
            type='button'
            aria-label={_('Increase Contrast')}
            disabled={contrast >= MAX_CONTRAST}
            onClick={() => setContrast(Math.min(contrast + CONTRAST_STEP, MAX_CONTRAST))}
            className={STEP_BUTTON}
          >
            <MdAdd size={20} />
          </button>
        </div>
        <label
          className={clsx(
            'flex min-h-11 min-w-0 items-center gap-2',
            lockUnavailable ? 'opacity-40' : 'cursor-pointer',
          )}
        >
          <span className='line-clamp-2 min-w-0 text-sm'>{_('Lock Horizontal Panning')}</span>
          <input
            type='checkbox'
            className='toggle toggle-sm shrink-0'
            checked={lockHorizontalPan}
            disabled={lockUnavailable}
            onChange={(event) => {
              const locked = event.target.checked;
              withContext((ctx) => applyLockHorizontalPan(ctx, locked));
            }}
          />
        </label>
      </div>

      <button
        type='button'
        className='touch-target btn btn-ghost btn-sm text-base-content/70 h-8 min-h-8 gap-1.5 self-end px-2 font-normal'
        onClick={handleOpenSettings}
      >
        <PiGear size={16} />
        {_('More Settings')}
      </button>
    </div>
  );
};
