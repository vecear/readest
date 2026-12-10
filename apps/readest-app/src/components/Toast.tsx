import clsx from 'clsx';
import React, { useEffect, useRef, useState } from 'react';
import { useThemeStore } from '@/store/themeStore';
import { eventDispatcher } from '@/utils/event';
import { getHorizontalInsetStyle } from '@/utils/insets';

export type ToastType = 'info' | 'success' | 'warning' | 'error';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

// The `detail` of a `toast` event dispatched through `eventDispatcher`.
export interface ToastDetail {
  message: string;
  type?: ToastType;
  timeout?: number;
  className?: string;
  callback?: (() => void) | null;
  // Renders a button inside the toast; clicking it runs `onClick` and closes
  // the toast right away.
  action?: ToastAction;
}

const DEFAULT_TOAST_TIMEOUT = 5000;
// An actionable toast stays up at least this long unless the caller passes a
// `timeout`, so there is time to reach its button.
const ACTION_TOAST_MIN_TIMEOUT = 5000;

// The top bar a `toast-top` toast has to clear, plus the gap daisyUI 4 drew as
// `.toast` padding. daisyUI 5 moved that padding into the insets, which the
// `top` below overrides, so the toast carries the gap itself.
const TOP_BAR_HEIGHT = 44;
const TOAST_GAP = 16;
// daisyUI's `.toast-end` gap (`inset-inline-end: 1rem`), which the inline
// `right` below re-applies on top of the safe-area inset.
const TOAST_EDGE_GAP = 16;
// `sm:toast-end` is only active from Tailwind's `sm` breakpoint.
const TOAST_SM_BREAKPOINT = 640;

export const Toast = () => {
  const { safeAreaInsets, isIPhoneDuo } = useThemeStore();
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<ToastType>('info');
  const [toastTimeout, setToastTimeout] = useState(5000);
  const [messageClass, setMessageClass] = useState('');
  const [toastAction, setToastAction] = useState<ToastAction | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const toastDismissTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toastClassMap = {
    // Not `toast-middle`: a centered toast covers the text being read or
    // annotated. Share the top slot the other types use, below the top bar.
    info: 'toast-info toast-top toast-center',
    success: 'toast-success toast-top sm:toast-end toast-center',
    warning: 'toast-warning toast-top sm:toast-end toast-center',
    error: 'toast-error toast-top sm:toast-end toast-center',
  };

  const alertClassMap = {
    info: 'alert-primary border-base-300',
    success: 'alert-success not-eink:from-green-500 not-eink:to-emerald-500',
    warning: 'alert-warning not-eink:from-amber-500 not-eink:to-orange-500',
    error: 'alert-error not-eink:from-red-500 not-eink:to-rose-500',
  };

  const iconMap = {
    info: (
      <svg className='h-5 w-5' fill='currentColor' viewBox='0 0 20 20'>
        <path
          fillRule='evenodd'
          d='M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z'
          clipRule='evenodd'
        />
      </svg>
    ),
    success: (
      <svg className='h-5 w-5' fill='currentColor' viewBox='0 0 20 20'>
        <path
          fillRule='evenodd'
          d='M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z'
          clipRule='evenodd'
        />
      </svg>
    ),
    warning: (
      <svg className='h-5 w-5' fill='currentColor' viewBox='0 0 20 20'>
        <path
          fillRule='evenodd'
          d='M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z'
          clipRule='evenodd'
        />
      </svg>
    ),
    error: (
      <svg className='h-5 w-5' fill='currentColor' viewBox='0 0 20 20'>
        <path
          fillRule='evenodd'
          d='M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z'
          clipRule='evenodd'
        />
      </svg>
    ),
  };

  useEffect(() => {
    if (toastMessage) {
      setTimeout(() => {
        setIsVisible(true);
      }, 0);
    }
  }, [toastMessage]);

  useEffect(() => {
    if (toastDismissTimeout.current) clearTimeout(toastDismissTimeout.current);
    if (toastMessage) {
      const timeout = setTimeout(() => {
        setIsVisible(false);
        setTimeout(() => setToastMessage(''), 300);
      }, toastTimeout);
      toastDismissTimeout.current = timeout;
      return () => {
        if (timeout) clearTimeout(timeout);
      };
    }
    return;
    // A new action restarts the timer even when the message repeats (e.g. a
    // second delete with the same "deleted" text and a fresh undo).
  }, [toastMessage, toastTimeout, toastAction]);

  const handleShowToast = async (event: CustomEvent) => {
    const {
      message,
      type = 'info',
      timeout,
      className = '',
      callback = null,
      action,
    } = event.detail as ToastDetail;
    setToastMessage(message);
    setToastType(type);
    if (timeout) setToastTimeout(timeout);
    else if (action) setToastTimeout(ACTION_TOAST_MIN_TIMEOUT);
    if (callback && typeof callback === 'function') {
      setTimeout(() => callback(), timeout || DEFAULT_TOAST_TIMEOUT);
    }
    setMessageClass(className);
    setToastAction(action ?? null);
  };

  useEffect(() => {
    eventDispatcher.on('toast', handleShowToast);
    return () => {
      eventDispatcher.off('toast', handleShowToast);
    };
  }, []);

  const handleDismiss = () => {
    setIsVisible(false);
    setTimeout(() => setToastMessage(''), 300);
    if (toastDismissTimeout.current) clearTimeout(toastDismissTimeout.current);
  };

  const handleAction = () => {
    const action = toastAction;
    if (!action) return;
    // Drop the button first so a second click during the fade-out can't run
    // the action twice.
    setToastAction(null);
    handleDismiss();
    action.onClick();
  };

  return (
    toastMessage && (
      <div
        data-capture-invalidating-overlay='true'
        role='status'
        aria-live='polite'
        // Keep daisyUI's content-sized width, but retain the desktop cap
        // without allowing it to override the mobile viewport gutters.
        // `pointer-events-none`: the toast must never swallow taps, pen
        // strokes or drags on the page under it; only its buttons opt back in.
        className={clsx(
          'toast pointer-events-none z-[130] max-w-[min(var(--breakpoint-sm),calc(100vw-2rem))] transition-all duration-300',
          toastClassMap[toastType],
          isVisible ? 'scale-100 opacity-100' : 'scale-95 opacity-0',
        )}
        style={{
          top: toastClassMap[toastType].includes('toast-top')
            ? `${(safeAreaInsets?.top || 0) + TOP_BAR_HEIGHT + TOAST_GAP}px`
            : undefined,
          // Keep a trailing toast clear of a right-side status strip (iPhone
          // Duo, #6307). Below `sm` the toast is centered, so leave `right`
          // unset there or it fights `toast-center`.
          right:
            toastClassMap[toastType].includes('toast-end') &&
            window.innerWidth >= TOAST_SM_BREAKPOINT
              ? getHorizontalInsetStyle(safeAreaInsets, isIPhoneDuo, TOAST_EDGE_GAP).paddingRight
              : undefined,
        }}
      >
        <div
          className={clsx(
            'alert flex items-center gap-3 shadow-2xl backdrop-blur-xs',
            'min-h-0 rounded-2xl px-5 py-4',
            'not-eink:bg-linear-to-r border-0',
            alertClassMap[toastType],
            'eink:bg-base-100 eink:border eink:border-base-content',
            toastType !== 'info' && 'text-white',
          )}
        >
          {/* Icon */}
          <div className='shrink-0'>{iconMap[toastType]}</div>

          {/* Message */}
          <span
            className={clsx(
              'max-h-[50vh] flex-1 overflow-y-auto',
              'font-sans text-base font-medium leading-snug sm:text-sm',
              toastType === 'info'
                ? 'max-w-[60vw] truncate sm:max-w-[80vw]'
                : 'min-w-[60vw] max-w-[80vw] whitespace-normal break-words sm:min-w-40 sm:max-w-80',
              messageClass,
            )}
          >
            {toastMessage.split('\n').map((line, idx) => (
              <React.Fragment key={idx}>
                {line || <>&nbsp;</>}
                {idx < toastMessage.split('\n').length - 1 && <br />}
              </React.Fragment>
            ))}
          </span>

          {/* Action button */}
          {toastAction && (
            <button
              type='button'
              onClick={handleAction}
              className={clsx(
                'pointer-events-auto shrink-0 rounded-lg border border-current px-3 py-1',
                'font-sans text-sm font-semibold transition-colors',
                toastType === 'info'
                  ? 'hover:bg-base-300 active:bg-base-300'
                  : 'hover:bg-white/20 active:bg-white/30',
              )}
            >
              {toastAction.label}
            </button>
          )}

          {/* Close button */}
          <button
            onClick={handleDismiss}
            className={clsx(
              'pointer-events-auto shrink-0 rounded-lg p-1 transition-colors',
              toastType === 'info'
                ? 'hover:bg-base-300 hidden'
                : 'hover:bg-white/20 active:bg-white/30',
            )}
            aria-label='Dismiss'
          >
            <svg className='h-4 w-4' fill='currentColor' viewBox='0 0 20 20'>
              <path
                fillRule='evenodd'
                d='M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z'
                clipRule='evenodd'
              />
            </svg>
          </button>
        </div>
      </div>
    )
  );
};
