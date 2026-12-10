import { useCallback, useMemo } from 'react';

import { useEnv } from '@/context/EnvContext';
import { saveSysSettings } from '@/helpers/settings';
import { useSettingsStore } from '@/store/settingsStore';
import { DEFAULT_TEXTBOX_PT, nearestPt, textboxColorFor } from '@/services/textbox/style';
import type { ReadSettings } from '@/types/settings';
import type { TextboxStyle } from './useTextboxes';

/**
 * The text tool's color, size and backing for new boxes, kept in the read settings
 * like the pen's, so the next session starts with the last choice.
 */
export function useTextboxStyle() {
  const { settings } = useSettingsStore();
  const { envConfig } = useEnv();
  const readSettings = settings.globalReadSettings;
  // Monochrome E-Ink hides the palette, so new boxes there are always black.
  const color = textboxColorFor(readSettings.textboxColor, settings.globalViewSettings ?? {});
  const pt = nearestPt(readSettings.textboxFontPt ?? DEFAULT_TEXTBOX_PT);
  const bg = readSettings.textboxBackground === true;
  const style = useMemo((): TextboxStyle => ({ color, pt, ...(bg && { bg }) }), [color, pt, bg]);

  const save = useCallback(
    (changes: Partial<ReadSettings>) =>
      saveSysSettings(envConfig, 'globalReadSettings', {
        ...settings.globalReadSettings,
        ...changes,
      }),
    [envConfig, settings.globalReadSettings],
  );

  const setColor = useCallback((next: string) => void save({ textboxColor: next }), [save]);
  const setPt = useCallback((next: number) => void save({ textboxFontPt: next }), [save]);
  const setBg = useCallback((next: boolean) => void save({ textboxBackground: next }), [save]);

  return { style, setColor, setPt, setBg };
}
