// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ flag: true }));
vi.mock('@/utils/fork', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/fork')>()),
  get FORK_MARGIN_SLIDER_KEEPS_BOTTOM() {
    return h.flag;
  },
}));

import { FontLayoutPanel } from '@/app/reader/components/footerbar/FontLayoutPanel';

const initialViewSettings = {
  marginTopPx: 44,
  marginBottomPx: 44,
  marginLeftPx: 16,
  marginRightPx: 16,
  gapPercent: 5,
  defaultFontSize: 16,
  lineHeight: 1.6,
};
const vs = { ...initialViewSettings };

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string) => key,
}));
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig: {}, appService: { isAndroidApp: false } }),
}));
vi.mock('@/helpers/settings', () => ({ saveViewSettings: vi.fn() }));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({
    getView: () => null,
    getViewSettings: () => vs,
    setHoveredBookKey: vi.fn(),
  }),
}));

const movePageMarginSlider = () => {
  render(
    <FontLayoutPanel
      bookKey='book-1'
      actionTab='font'
      bottomOffset='64px'
      marginIconSize={20}
      forceMobileLayout={false}
    />,
  );
  fireEvent.change(screen.getByRole('slider', { name: 'Page Margin' }), {
    target: { value: '60' },
  });
};

beforeEach(() => {
  h.flag = true;
  Object.assign(vs, initialViewSettings);
});

afterEach(cleanup);

describe('FontLayoutPanel Page Margin slider', () => {
  it('leaves the bottom margin alone when the Page Margin slider moves', () => {
    movePageMarginSlider();
    expect(vs.marginTopPx).toBe(53); // Math.round(0.6 * 88)
    expect(vs.marginLeftPx).toBe(26.5);
    expect(vs.marginRightPx).toBe(26.5);
    expect(vs.marginBottomPx).toBe(44);
  });

  it('halves the bottom margin too with the flag off, as upstream', () => {
    h.flag = false;
    movePageMarginSlider();
    expect(vs.marginBottomPx).toBe(26.5);
  });
});
