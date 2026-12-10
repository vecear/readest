'use client';

import { useAutoFileSync } from '@/hooks/useAutoFileSync';

/** Runs the app-wide automatic file sync; renders nothing. */
const AutoFileSync = () => {
  useAutoFileSync();
  return null;
};

export default AutoFileSync;
