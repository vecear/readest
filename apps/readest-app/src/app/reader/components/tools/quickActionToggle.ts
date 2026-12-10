import { useEffect, useRef, type RefObject } from 'react';

/** The header's quick action button: the one dropdown among its start tools. */
export const QUICK_ACTION_TOGGLE = '.header-tools-start .dropdown-toggle';

/**
 * A click on the quick action button that should turn the quick action off
 * rather than open its menu: one is on, and the click is on that button.
 */
export const isQuickActionOffClick = (active: boolean, target: EventTarget | null): boolean =>
  active && !!(target as Element | null)?.closest?.(QUICK_ACTION_TOGGLE);

/**
 * The header's quick action button pressed while a quick action is on turns
 * it off, as its "Disable Quick Action" label says, instead of opening the
 * menu: the same button again closes the tool. Caught in the capture phase on
 * the header, so the menu never opens.
 */
export function useQuickActionToggleOff(
  headerRef: RefObject<HTMLElement | null>,
  active: boolean,
  disable: () => void,
) {
  const ref = useRef({ active, disable });
  ref.current = { active, disable };
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const onClick = (event: MouseEvent) => {
      if (!isQuickActionOffClick(ref.current.active, event.target)) return;
      event.stopPropagation();
      event.preventDefault();
      ref.current.disable();
    };
    header.addEventListener('click', onClick, true);
    return () => header.removeEventListener('click', onClick, true);
  }, [headerRef]);
}
