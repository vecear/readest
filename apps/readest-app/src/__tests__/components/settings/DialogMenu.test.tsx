// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ViewSettings } from '@/types/book';

vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig: {}, appService: null }),
}));
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (s: string) => s,
}));
const reader = vi.hoisted(() => ({
  viewSettings: {} as Record<string, unknown>,
}));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({
    getViewSettings: (bookKey: string) => reader.viewSettings[bookKey],
  }),
}));

import DialogMenu from '@/components/settings/DialogMenu';
import { getDefaultViewSettings } from '@/services/settingsService';
import type { FileSystem } from '@/types/system';

const defaults: ViewSettings = getDefaultViewSettings({
  fs: {} as FileSystem,
  isMobile: false,
  isDesktopApp: true,
  isEink: false,
  isAppDataSandbox: false,
});

const renderMenu = (bookKey: string) =>
  render(<DialogMenu bookKey={bookKey} activePanel='Layout' onReset={() => {}} />);
const row = (label: string) => screen.getByLabelText(new RegExp(`^${label} - `));

afterEach(cleanup);

describe('DialogMenu scope rows', () => {
  it('an open book on the default settings applies changes to this book', () => {
    reader.viewSettings = { 'book-1': defaults };
    renderMenu('book-1');
    expect(row('Apply to This Book').getAttribute('aria-label')).toBe('Apply to This Book - ON');
    expect(row('Apply to All Books').getAttribute('aria-label')).toBe('Apply to All Books - OFF');
  });

  it('without an open book both rows are disabled and show all books', () => {
    reader.viewSettings = {};
    renderMenu('');
    expect(row('Apply to All Books').getAttribute('aria-label')).toBe('Apply to All Books - ON');
    expect(row('Apply to This Book').getAttribute('aria-label')).toBe('Apply to This Book - OFF');
    expect((row('Apply to All Books') as HTMLButtonElement).disabled).toBe(true);
    expect((row('Apply to This Book') as HTMLButtonElement).disabled).toBe(true);
  });
});
