import { useEffect, useState } from 'react';

/** The query behind Tailwind's `pointer-coarse:` variant: a finger is the main pointer. */
const COARSE_POINTER = '(pointer: coarse)';

const query = () =>
  typeof window === 'undefined' ? undefined : window.matchMedia?.(COARSE_POINTER);

/** Whether the main pointer is a finger (phones, tablets), kept current. */
export function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(() => query()?.matches ?? false);
  useEffect(() => {
    const list = query();
    if (!list) return;
    const update = () => setCoarse(list.matches);
    update();
    list.addEventListener?.('change', update);
    return () => list.removeEventListener?.('change', update);
  }, []);
  return coarse;
}
