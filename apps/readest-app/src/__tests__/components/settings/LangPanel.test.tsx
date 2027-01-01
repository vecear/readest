// @vitest-environment happy-dom
/**
 * LangPanel — "Enable Translation" availability gate (issue #5600).
 *
 * Translation is not available for PDFs, and the reader's toolbar toggler has
 * always refused to turn it on for them. Settings → Language offered the same
 * switch with no gate, so turning it on there translated the PDF text layer
 * paragraph by paragraph and burned the daily AI translation quota — after
 * which every selection popped a "Daily translation quota reached" toast.
 *
 * The switch must follow the toolbar's rule: off + unavailable => locked, but
 * an already-on book stays toggleable so the user can turn it back off.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, screen, fireEvent } from '@testing-library/react';

import LangPanel from '@/components/settings/LangPanel';
import { saveViewSettings } from '@/helpers/settings';
import type { Book, BookFormat, ViewSettings } from '@/types/book';

// These tests cover the official behavior; the personal fork hides purchase
// entry points (see src/utils/fork.ts). Read through a getter so a test can
// switch the fork behavior on.
const fork = vi.hoisted(() => ({ hidePurchases: false, unlockLocal: false }));
vi.mock('@/utils/fork', () => ({
  FORK_DISABLE_READEST_ACCOUNT: false,
  FORK_DISABLE_OFFICIAL_UPDATES: true,
  FORK_SETTINGS_PER_BOOK_DEFAULT: false,
  FORK_WEB_SEARCH_TOOL: false,
  get FORK_HIDE_PURCHASES() {
    return fork.hidePurchases;
  },
  get FORK_UNLOCK_LOCAL_FEATURES() {
    return fork.unlockLocal;
  },
}));

const state = vi.hoisted(() => ({
  format: 'EPUB' as BookFormat,
  primaryLanguage: 'fr',
  translationEnabled: false,
  targetLang: 'en',
  bookUILanguage: '',
  token: null as string | null,
  user: null as { id: string } | null,
  push: vi.fn(),
  setViewSettings: vi.fn(),
}));

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (s: string) => s,
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ token: state.token, user: state.user }),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: state.push }),
}));

vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig: {} }),
}));

vi.mock('@/helpers/settings', () => ({
  saveViewSettings: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/hooks/useResetSettings', () => ({
  useResetViewSettings: () => vi.fn(),
}));

vi.mock('@/hooks/useKeyDownActions', () => ({
  useKeyDownActions: () => {},
}));

const viewSettings = () =>
  ({
    uiLanguage: '',
    translationEnabled: state.translationEnabled,
    translationProvider: 'deepl',
    translateTargetLang: state.targetLang,
    showTranslateSource: true,
    ttsReadAloudText: 'both',
    replaceQuotationMarks: false,
    convertChineseVariant: 'none',
  }) as unknown as ViewSettings;

vi.mock('@/store/settingsStore', () => {
  const store = () => ({
    settings: { globalViewSettings: viewSettings() },
    applyUILanguage: vi.fn(),
    activeSettingsItemId: null,
    setActiveSettingsItemId: vi.fn(),
  });
  return { useSettingsStore: Object.assign(store, { getState: store }) };
});

vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({
    getView: () => null,
    getViewSettings: () => ({ ...viewSettings(), uiLanguage: state.bookUILanguage }),
    setViewSettings: state.setViewSettings,
    recreateViewer: vi.fn(),
  }),
}));

vi.mock('@/store/bookDataStore', () => ({
  useBookDataStore: () => ({
    getBookData: () => ({
      book: {
        format: state.format,
        primaryLanguage: state.primaryLanguage,
        metadata: { language: state.primaryLanguage },
      } as Book,
    }),
  }),
}));

const getEnableTranslationToggle = () => {
  const row = screen.getByText('Enable Translation').closest('label')!;
  return row.querySelector('input[type="checkbox"]') as HTMLInputElement;
};

describe('LangPanel — Enable Translation availability', () => {
  beforeEach(() => {
    state.format = 'EPUB';
    state.primaryLanguage = 'fr';
    state.translationEnabled = false;
  });

  afterEach(() => {
    cleanup();
  });

  it('allows enabling translation for a translatable book', () => {
    render(<LangPanel bookKey='book-1' onRegisterReset={vi.fn()} />);

    expect(getEnableTranslationToggle().disabled).toBe(false);
    expect(screen.queryByText('Not available for this book.')).toBeNull();
  });

  // The reader's translation hook reacts to a new viewSettings object; an
  // in-place save left it untranslated until the book was reopened.
  it('publishes a new viewSettings object when translation is switched on', () => {
    state.setViewSettings.mockClear();
    render(<LangPanel bookKey='book-1' onRegisterReset={vi.fn()} />);

    fireEvent.click(getEnableTranslationToggle());

    expect(state.setViewSettings).toHaveBeenCalledWith(
      'book-1',
      expect.objectContaining({ translationEnabled: true }),
    );
  });

  it('locks the switch for a PDF, where translation is not available', () => {
    state.format = 'PDF';

    render(<LangPanel bookKey='book-1' onRegisterReset={vi.fn()} />);

    expect(getEnableTranslationToggle().disabled).toBe(true);
    expect(screen.getByText('Not available for this book.')).toBeTruthy();
  });

  it('locks the switch when the book is already in the target language', () => {
    state.primaryLanguage = 'en';

    render(<LangPanel bookKey='book-1' onRegisterReset={vi.fn()} />);

    expect(getEnableTranslationToggle().disabled).toBe(true);
  });

  it('keeps the switch usable on a PDF that already has translation on', () => {
    state.format = 'PDF';
    state.translationEnabled = true;

    render(<LangPanel bookKey='book-1' onRegisterReset={vi.fn()} />);

    expect(getEnableTranslationToggle().disabled).toBe(false);
  });
});

const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url');
const sessionToken = (claims: object) => `${encode({ alg: 'none' })}.${encode(claims)}.sig`;

const getCustomTranslatorsRow = () =>
  screen.getByText('Custom Translators').closest('button') as HTMLButtonElement;

// Custom translators are a premium feature: free and signed-out readers see the
// row with a Premium badge that routes to the upgrade page or sign-in.
describe('LangPanel — Custom Translators premium gate', () => {
  beforeEach(() => {
    state.token = null;
    state.user = null;
    state.push.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('sends a signed-out reader to sign in', () => {
    render(<LangPanel bookKey='book-1' onRegisterReset={vi.fn()} />);

    expect(getCustomTranslatorsRow().textContent).toContain('Premium');
    fireEvent.click(getCustomTranslatorsRow());
    expect(state.push).toHaveBeenCalledWith(expect.stringMatching(/^\/auth\?redirect=/));
  });

  it('sends a free user to the plans page', () => {
    state.token = sessionToken({ plan: 'free' });
    state.user = { id: 'u' };

    render(<LangPanel bookKey='book-1' onRegisterReset={vi.fn()} />);

    fireEvent.click(getCustomTranslatorsRow());
    expect(state.push).toHaveBeenCalledWith(expect.stringMatching(/^\/user\?redirect=/));
    expect(screen.queryByText('Add Translator')).toBeNull();
  });

  // The fork used to show a disabled row that did nothing when clicked; it now
  // hides the row for readers who are not entitled to it.
  it('personal fork: a free user does not see the row at all', () => {
    fork.hidePurchases = true;
    try {
      state.token = sessionToken({ plan: 'free' });
      state.user = { id: 'u' };

      render(<LangPanel bookKey='book-1' onRegisterReset={vi.fn()} />);

      expect(screen.queryByText('Custom Translators')).toBeNull();
      expect(state.push).not.toHaveBeenCalled();
    } finally {
      fork.hidePurchases = false;
    }
  });

  it('personal fork: a subscriber still sees and opens the row', () => {
    fork.hidePurchases = true;
    try {
      state.token = sessionToken({ plan: 'plus' });
      state.user = { id: 'u' };

      render(<LangPanel bookKey='book-1' onRegisterReset={vi.fn()} />);

      expect(getCustomTranslatorsRow().disabled).toBe(false);
      fireEvent.click(getCustomTranslatorsRow());
      expect(screen.getByText('Add Translator')).toBeTruthy();
    } finally {
      fork.hidePurchases = false;
    }
  });

  // The fork unlocks custom translators for everyone (FORK_UNLOCK_LOCAL_FEATURES):
  // requests go straight from the device to the user's own LLM or DeepL key.
  it.each([
    ['a free user', 'free'],
    ['a signed-out reader', null],
  ])('personal fork, local features unlocked: %s sees and opens the row', (_label, plan) => {
    fork.hidePurchases = true;
    fork.unlockLocal = true;
    try {
      state.token = plan ? sessionToken({ plan }) : null;
      state.user = plan ? { id: 'u' } : null;

      render(<LangPanel bookKey='book-1' onRegisterReset={vi.fn()} />);

      expect(getCustomTranslatorsRow().disabled).toBe(false);
      expect(getCustomTranslatorsRow().textContent).not.toContain('Premium');
      fireEvent.click(getCustomTranslatorsRow());
      expect(state.push).not.toHaveBeenCalled();
      expect(screen.getByText('Add Translator')).toBeTruthy();
    } finally {
      fork.hidePurchases = false;
      fork.unlockLocal = false;
    }
  });

  it('opens the sub-page for a subscriber', () => {
    state.token = sessionToken({ plan: 'plus' });
    state.user = { id: 'u' };

    render(<LangPanel bookKey='book-1' onRegisterReset={vi.fn()} />);

    expect(getCustomTranslatorsRow().textContent).not.toContain('Premium');
    fireEvent.click(getCustomTranslatorsRow());
    expect(state.push).not.toHaveBeenCalled();
    expect(screen.getByText('Add Translator')).toBeTruthy();
  });
});

describe('LangPanel — Translated Text style', () => {
  beforeEach(() => {
    vi.mocked(saveViewSettings).mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it('saves the chosen font, style and size for translated text', () => {
    render(<LangPanel bookKey='book-1' onRegisterReset={vi.fn()} />);
    // Settings saved before these keys existed must not be rewritten on open.
    expect(vi.mocked(saveViewSettings)).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Font'), { target: { value: 'serif' } });
    fireEvent.change(screen.getByLabelText('Font Style'), { target: { value: 'italic' } });
    fireEvent.change(screen.getByLabelText('Font Size'), { target: { value: '1.15' } });

    const saved = vi.mocked(saveViewSettings).mock.calls.map(([, , key, value]) => [key, value]);
    expect(saved).toContainEqual(['translationFont', 'serif']);
    expect(saved).toContainEqual(['translationFontStyle', 'italic']);
    expect(saved).toContainEqual(['translationFontSize', 1.15]);
  });

  // #8535: opacity dims every translation; the switch hides the ones a
  // bilingual EPUB carries.
  it('saves the opacity and the embedded translation switch', () => {
    render(<LangPanel bookKey='book-1' onRegisterReset={vi.fn()} />);
    expect(vi.mocked(saveViewSettings)).not.toHaveBeenCalled();

    const opacity = screen.getByLabelText('Opacity') as HTMLInputElement;
    expect(opacity.value).toBe('1');
    expect(opacity.min).toBe('0.1');
    fireEvent.change(opacity, { target: { value: '0.6' } });
    const hide = screen.getByText('Hide Embedded Translation').closest('label')!;
    fireEvent.click(hide.querySelector('input[type="checkbox"]')!);

    const saved = vi.mocked(saveViewSettings).mock.calls.map(([, , key, value]) => [key, value]);
    expect(saved).toContainEqual(['translationOpacity', 0.6]);
    expect(saved).toContainEqual(['hideEmbeddedTranslation', true]);
    expect(screen.getByText('60%')).toBeTruthy();
  });
});

describe('LangPanel — UI language', () => {
  beforeEach(() => {
    vi.mocked(saveViewSettings).mockClear();
  });

  afterEach(() => {
    state.bookUILanguage = '';
    cleanup();
  });

  // A book with its own settings kept the UI language picked in it, though the
  // app always loads the global one. The picker must show and change the app's
  // language, or picking that language again in the book does nothing.
  it('shows and changes the app language, not one a book kept', () => {
    state.bookUILanguage = 'fr';

    render(<LangPanel bookKey='book-1' onRegisterReset={vi.fn()} />);

    const select = screen.getByRole('combobox', { name: 'Language' }) as HTMLSelectElement;
    expect(select.value).toBe('');
    fireEvent.change(select, { target: { value: 'fr' } });
    expect(vi.mocked(saveViewSettings)).toHaveBeenCalledWith(
      {},
      'book-1',
      'uiLanguage',
      'fr',
      false,
      false,
      true,
    );
  });
});

describe('LangPanel — Translate To Book Language (#8262)', () => {
  beforeEach(() => {
    state.format = 'EPUB';
    state.primaryLanguage = 'fr';
    state.translationEnabled = false;
    vi.mocked(saveViewSettings).mockClear();
  });

  afterEach(() => {
    state.targetLang = 'en';
    cleanup();
  });

  const getTargetLangSelect = () =>
    screen.getByRole('combobox', { name: 'Translate To' }) as HTMLSelectElement;

  it('offers Book Language after System Language, and saves it', () => {
    render(<LangPanel bookKey='book-1' onRegisterReset={vi.fn()} />);

    const options = [...getTargetLangSelect().options].slice(0, 2);
    expect(options.map(({ value, text }) => [value, text])).toEqual([
      ['', 'System Language'],
      ['book', 'Book Language'],
    ]);
    fireEvent.change(getTargetLangSelect(), { target: { value: 'book' } });
    expect(vi.mocked(saveViewSettings)).toHaveBeenCalledWith(
      {},
      'book-1',
      'translateTargetLang',
      'book',
      false,
      false,
    );
  });

  // Translating a French book into French has nothing to do.
  it('shows Book Language as chosen and locks Enable Translation', () => {
    state.targetLang = 'book';

    render(<LangPanel bookKey='book-1' onRegisterReset={vi.fn()} />);

    expect(getTargetLangSelect().value).toBe('book');
    expect(getEnableTranslationToggle().disabled).toBe(true);
  });
});
