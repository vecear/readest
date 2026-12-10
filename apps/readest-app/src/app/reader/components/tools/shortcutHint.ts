import { useEffect, useState } from 'react';

import { getVisibleShortcutKeys, loadShortcuts, type ShortcutAction } from '@/helpers/shortcuts';
import { isMacPlatform } from '@/services/environment';
import { formatKeyForDisplay } from '@/utils/shortcutKeys';

/** The first key bound to an action, as the shortcuts help shows it; null with none. */
export const shortcutHint = (action: ShortcutAction, isMac: boolean): string | null => {
  const [key] = getVisibleShortcutKeys(loadShortcuts(), action, isMac);
  return key ? formatKeyForDisplay(key, isMac) : null;
};

/** shortcutHint, following the user's rebinding of the key. */
export function useShortcutHint(action: ShortcutAction): string | null {
  const [hint, setHint] = useState(() => shortcutHint(action, isMacPlatform()));

  useEffect(() => {
    const refresh = () => setHint(shortcutHint(action, isMacPlatform()));
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === 'customShortcuts') refresh();
    };
    refresh();
    window.addEventListener('shortcutUpdate', refresh);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('shortcutUpdate', refresh);
      window.removeEventListener('storage', handleStorage);
    };
  }, [action]);

  return hint;
}
