// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useTextboxStyle } from '@/app/reader/components/textbox/useTextboxStyle';
import { DEFAULT_TEXTBOX_COLOR, DEFAULT_TEXTBOX_PT } from '@/services/textbox/style';

const m = vi.hoisted(() => ({
  settings: { globalReadSettings: {} } as {
    globalReadSettings: Record<string, unknown>;
    globalViewSettings?: Record<string, unknown>;
  },
  saveSysSettings: vi.fn(),
}));

vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({ settings: m.settings }),
}));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ envConfig: { env: 'test' } }) }));
vi.mock('@/helpers/settings', () => ({ saveSysSettings: m.saveSysSettings }));

beforeEach(() => {
  m.settings = { globalReadSettings: { handwritingColor: '#1a1a1a' } };
  m.saveSysSettings.mockClear();
});

describe('useTextboxStyle', () => {
  it('starts with red 10 pt when nothing was saved', () => {
    const { result } = renderHook(() => useTextboxStyle());
    expect(result.current.style).toEqual({ color: DEFAULT_TEXTBOX_COLOR, pt: DEFAULT_TEXTBOX_PT });
    expect(DEFAULT_TEXTBOX_COLOR).toBe('#e11d48');
    expect(DEFAULT_TEXTBOX_PT).toBe(10);
  });

  it('uses the color and size saved last time', () => {
    m.settings.globalReadSettings = { textboxColor: '#2563eb', textboxFontPt: 8 };
    const { result } = renderHook(() => useTextboxStyle());
    expect(result.current.style).toEqual({ color: '#2563eb', pt: 8 });
  });

  it('saves a picked color and size into the read settings, keeping the rest', () => {
    const { result } = renderHook(() => useTextboxStyle());
    act(() => result.current.setColor('#16a34a'));
    expect(m.saveSysSettings).toHaveBeenLastCalledWith({ env: 'test' }, 'globalReadSettings', {
      handwritingColor: '#1a1a1a',
      textboxColor: '#16a34a',
    });
    act(() => result.current.setPt(14));
    expect(m.saveSysSettings).toHaveBeenLastCalledWith({ env: 'test' }, 'globalReadSettings', {
      handwritingColor: '#1a1a1a',
      textboxFontPt: 14,
    });
  });

  it('keeps a saved size off the list as its nearest offered size', () => {
    m.settings.globalReadSettings = { textboxFontPt: 13.4 };
    const { result } = renderHook(() => useTextboxStyle());
    expect(result.current.style.pt).toBe(14);
  });

  it('starts with no background and keeps a saved one', () => {
    const { result } = renderHook(() => useTextboxStyle());
    expect(result.current.style.bg).toBeUndefined();
    m.settings.globalReadSettings = { textboxBackground: true };
    const { result: saved } = renderHook(() => useTextboxStyle());
    expect(saved.current.style.bg).toBe(true);
  });

  it('saves the background choice into the read settings', () => {
    const { result } = renderHook(() => useTextboxStyle());
    act(() => result.current.setBg(true));
    expect(m.saveSysSettings).toHaveBeenLastCalledWith({ env: 'test' }, 'globalReadSettings', {
      handwritingColor: '#1a1a1a',
      textboxBackground: true,
    });
  });

  it('writes new boxes near black on black-and-white e-ink only', () => {
    m.settings = {
      globalReadSettings: { textboxColor: '#2563eb' },
      globalViewSettings: { isEink: true, isColorEink: false },
    };
    expect(renderHook(() => useTextboxStyle()).result.current.style.color).toBe('#1a1a1a');
    m.settings = {
      globalReadSettings: { textboxColor: '#2563eb' },
      globalViewSettings: { isEink: true, isColorEink: true },
    };
    expect(renderHook(() => useTextboxStyle()).result.current.style.color).toBe('#2563eb');
    m.settings = {
      globalReadSettings: { textboxColor: '#2563eb' },
      globalViewSettings: { isEink: false },
    };
    expect(renderHook(() => useTextboxStyle()).result.current.style.color).toBe('#2563eb');
  });

  it('starts with the page color and the default opacity, and keeps saved ones', () => {
    const { result } = renderHook(() => useTextboxStyle());
    expect(result.current.style.bgColor).toBeUndefined();
    expect(result.current.style.bgOpacity).toBeUndefined();
    m.settings.globalReadSettings = {
      textboxBackground: true,
      textboxBackgroundColor: '#fef9c3',
      textboxBackgroundOpacity: 0.55,
    };
    const { result: saved } = renderHook(() => useTextboxStyle());
    expect(saved.current.style).toMatchObject({ bg: true, bgColor: '#fef9c3', bgOpacity: 0.55 });
  });

  it('ignores a malformed saved backing color or opacity', () => {
    m.settings.globalReadSettings = {
      textboxBackgroundColor: 'yellow',
      textboxBackgroundOpacity: 4,
    };
    const { result } = renderHook(() => useTextboxStyle());
    expect(result.current.style.bgColor).toBeUndefined();
    expect(result.current.style.bgOpacity).toBeUndefined();
  });

  it('saves the backing color and opacity into the read settings', () => {
    const { result } = renderHook(() => useTextboxStyle());
    act(() => result.current.setBgColor('#dbeafe'));
    expect(m.saveSysSettings).toHaveBeenLastCalledWith({ env: 'test' }, 'globalReadSettings', {
      handwritingColor: '#1a1a1a',
      textboxBackgroundColor: '#dbeafe',
    });
    act(() => result.current.setBgColor(''));
    expect(m.saveSysSettings).toHaveBeenLastCalledWith({ env: 'test' }, 'globalReadSettings', {
      handwritingColor: '#1a1a1a',
      textboxBackgroundColor: '',
    });
    act(() => result.current.setBgOpacity(0.35));
    expect(m.saveSysSettings).toHaveBeenLastCalledWith({ env: 'test' }, 'globalReadSettings', {
      handwritingColor: '#1a1a1a',
      textboxBackgroundOpacity: 0.35,
    });
  });
});
