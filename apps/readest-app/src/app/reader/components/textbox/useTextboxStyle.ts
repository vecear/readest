import { useCallback, useMemo } from 'react';

import { useEnv } from '@/context/EnvContext';
import { saveSysSettings } from '@/helpers/settings';
import { useSettingsStore } from '@/store/settingsStore';
import { DEFAULT_TEXTBOX_COLOR, DEFAULT_TEXTBOX_PT, nearestPt } from '@/services/textbox/style';
import type { ReadSettings } from '@/types/settings';
import type { TextboxStyle } from './useTextboxes';

/**
 * The text tool's color and size for new boxes, kept in the read settings
 * like the pen's, so the next session starts with the last choice.
 */
export function useTextboxStyle() {
  const { settings } = useSettingsStore();
  const { envConfig } = useEnv();
  const readSettings = settings.globalReadSettings;
  const color = readSettings.textboxColor || DEFAULT_TEXTBOX_COLOR;
  const pt = nearestPt(readSettings.textboxFontPt ?? DEFAULT_TEXTBOX_PT);
  const style = useMemo((): TextboxStyle => ({ color, pt }), [color, pt]);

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

  return { style, setColor, setPt };
}
