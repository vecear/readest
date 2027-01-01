// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import SettingsMenu from '@/app/library/components/SettingsMenu';

const mocks = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn(), back: vi.fn() },
  navigateToProfile: vi.fn(),
  handleLogout: vi.fn(),
  quotas: [
    { name: 'Storage', tooltip: '10% used', used: 10, total: 100, unit: 'MB' },
    { name: 'Translation', tooltip: '5% used', used: 5, total: 100, unit: 'K' },
  ],
  setIsDropdownOpen: vi.fn(),
  aiCredits: null as {
    name: string;
    tooltip: string;
    used: number;
    total: number;
    unit: string;
  } | null,
  syncProviders: [] as Array<{ kind: string; name: string }>,
}));

// Personal fork switch, read through a getter so each test picks the behavior.
const fork = vi.hoisted(() => ({
  hidePurchases: false,
  unlockLocal: false,
  disableAccount: false,
}));
vi.mock('@/utils/fork', () => ({
  get FORK_DISABLE_READEST_ACCOUNT() {
    return fork.disableAccount;
  },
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

vi.mock('@/hooks/useAppRouter', () => ({ useAppRouter: () => mocks.router }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/hooks/useResponsiveSize', () => ({ useResponsiveSize: (size: number) => size }));
vi.mock('@/hooks/useUserActions', () => ({
  useUserActions: () => ({ handleLogout: mocks.handleLogout }),
}));
vi.mock('@/hooks/useQuotaStats', () => ({
  useQuotaStats: () => ({ userProfilePlan: 'free', quotas: mocks.quotas }),
}));
vi.mock('@/hooks/useAICredits', () => ({ useAICredits: () => mocks.aiCredits }));
vi.mock('@/hooks/useCloudSyncStatus', () => ({
  useCloudSyncStatus: () => ({
    label: 'Sync Now',
    providers: mocks.syncProviders,
    syncing: false,
    failed: false,
    needsSignIn: false,
  }),
}));
vi.mock('@/hooks/useTransferQueue', () => ({
  useTransferQueue: () => ({
    stats: { active: 0, pending: 0, failed: 0 },
    hasActiveTransfers: false,
    setIsTransferQueueOpen: vi.fn(),
  }),
}));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { email: 'reader@example.test', user_metadata: {} },
  }),
}));
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig: {}, appService: { hasWindow: false } }),
}));
vi.mock('@/store/themeStore', () => ({
  useThemeStore: () => ({ themeMode: 'light', setThemeMode: vi.fn() }),
}));
vi.mock('@/store/libraryStore', () => ({
  useLibraryStore: () => ({ isSyncing: false, setLibrary: vi.fn() }),
}));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({
    settings: { cloudSyncProvider: 'google-drive', pinCodeEnabled: false },
    setSettingsDialogOpen: vi.fn(),
  }),
}));
vi.mock('@/store/appLockStore', () => ({
  useAppLockStore: () => ({ openDialog: vi.fn() }),
}));
vi.mock('@/utils/nav', () => ({
  navigateToLogin: vi.fn(),
  navigateToProfile: mocks.navigateToProfile,
}));
vi.mock('@/services/environment', () => ({
  isTauriAppPlatform: () => false,
  isWebAppPlatform: () => true,
}));
vi.mock('@/services/biometric', () => ({
  getBiometricStatus: vi.fn(),
  getBiometryLabelKey: vi.fn(),
  isBiometricSupported: () => false,
}));
vi.mock('@/utils/window', () => ({
  canToggleFullScreen: () => false,
  tauriHandleSetAlwaysOnTop: vi.fn(),
  toggleFullScreen: vi.fn(),
}));
vi.mock('@/utils/permission', () => ({ requestStoragePermission: vi.fn() }));
vi.mock('@/utils/bridge', () => ({ selectDirectory: vi.fn() }));
vi.mock('@/utils/ambientLight', () => ({ nextThemeMode: () => 'dark' }));
vi.mock('@/helpers/settings', () => ({ saveSysSettings: vi.fn() }));
vi.mock('@/components/stats/ReadingStatsDialog', () => ({
  setReadingStatsDialogVisible: vi.fn(),
}));
vi.mock('@/components/vocabulary/VocabularyDialog', () => ({
  setVocabularyDialogVisible: vi.fn(),
}));
vi.mock('@/app/library/components/BackupWindow', () => ({ setBackupDialogVisible: vi.fn() }));
vi.mock('@/app/library/components/CacheManagerWindow', () => ({
  setCacheManagerDialogVisible: vi.fn(),
}));
vi.mock('@/app/library/components/MigrateDataWindow', () => ({
  setMigrateDataDirDialogVisible: vi.fn(),
}));
vi.mock('@/components/AboutWindow', () => ({ setAboutDialogVisible: vi.fn() }));
vi.mock('@/components/UserAvatar', () => ({ default: () => null }));
vi.mock('@/components/Quota', () => ({
  default: ({ quotas }: { quotas: Array<{ name: string }> }) => (
    <span>{quotas.map((q) => q.name).join(',')}</span>
  ),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.aiCredits = null;
  fork.hidePurchases = false;
  fork.disableAccount = false;
  mocks.syncProviders = [];
});

it('opens each Account menu entry on the account page', () => {
  render(<SettingsMenu onPullLibrary={vi.fn()} setIsDropdownOpen={mocks.setIsDropdownOpen} />);

  expect(screen.getByText('Logged in')).toBeTruthy();
  expect(screen.getByText('Account')).toBeTruthy();
  expect(screen.getByText('Sync Settings')).toBeTruthy();
  expect(screen.queryByText('Shared Links')).toBeNull();
  expect(
    screen.getAllByText(/^(Account|Sign Out|Sync Settings)$/).map((el) => el.textContent),
  ).toEqual(['Account', 'Sign Out', 'Sync Settings']);

  // The Storage and Translation quota rows open the account page.
  fireEvent.click(screen.getByText('Storage,Translation'));
  expect(mocks.navigateToProfile).toHaveBeenLastCalledWith(mocks.router);
  mocks.navigateToProfile.mockClear();

  fireEvent.click(screen.getByText('Account'));
  expect(mocks.navigateToProfile).toHaveBeenLastCalledWith(mocks.router);

  fireEvent.click(screen.getByText('Sync Settings'));
  expect(mocks.navigateToProfile).toHaveBeenLastCalledWith(mocks.router, 'sync');

  fireEvent.click(screen.getByText('Sign Out'));
  expect(mocks.handleLogout).toHaveBeenCalledTimes(1);
});

it("adds this week's AI credits after Storage and Translation, opening the account page", () => {
  mocks.aiCredits = { name: 'AI Credits', tooltip: '', used: 3.3, total: 10, unit: '' };
  render(<SettingsMenu onPullLibrary={vi.fn()} setIsDropdownOpen={mocks.setIsDropdownOpen} />);

  fireEvent.click(screen.getByText('Storage,Translation,AI Credits'));
  expect(mocks.navigateToProfile).toHaveBeenLastCalledWith(mocks.router);
});

it('drops Data Sync from Advanced Settings, now Sync Settings under Account', () => {
  render(<SettingsMenu onPullLibrary={vi.fn()} setIsDropdownOpen={mocks.setIsDropdownOpen} />);

  expect(screen.getByText('Advanced Settings')).toBeTruthy();
  expect(screen.queryByText('Data Sync')).toBeNull();
});

it('offers the Premium upgrade to a free account (official behavior)', () => {
  render(<SettingsMenu onPullLibrary={vi.fn()} setIsDropdownOpen={mocks.setIsDropdownOpen} />);

  expect(screen.getByText('Upgrade to Readest Premium')).toBeTruthy();
});

it('drops the Premium upgrade item in the personal fork', () => {
  fork.hidePurchases = true;
  render(<SettingsMenu onPullLibrary={vi.fn()} setIsDropdownOpen={mocks.setIsDropdownOpen} />);

  expect(screen.queryByText('Upgrade to Readest Premium')).toBeNull();
  expect(screen.getByText('About Readest')).toBeTruthy();
});

it('shows no account row and no sign-in entry with the Readest account turned off', () => {
  fork.disableAccount = true;
  render(<SettingsMenu onPullLibrary={vi.fn()} setIsDropdownOpen={mocks.setIsDropdownOpen} />);

  for (const label of ['Logged in', 'Sign In', 'Sign Out', 'Account', 'Sync Settings']) {
    expect(screen.queryByText(label)).toBeNull();
  }
  expect(screen.queryByText('Storage,Translation')).toBeNull();
  // Without a file sync backend there is nothing to sync, so no sync row either.
  expect(screen.queryByText('Sync Now')).toBeNull();
  // The transfer queue also serves file sync downloads and stays.
  expect(screen.getByText('Cloud File Transfers')).toBeTruthy();
});

it('keeps the library sync row for the file sync backends with the account turned off', () => {
  fork.disableAccount = true;
  mocks.syncProviders = [{ kind: 'gdrive', name: 'Google Drive' }];
  const onPullLibrary = vi.fn();
  render(
    <SettingsMenu onPullLibrary={onPullLibrary} setIsDropdownOpen={mocks.setIsDropdownOpen} />,
  );

  expect(screen.getByText('Library sync via {{provider}}')).toBeTruthy();
  fireEvent.click(screen.getByText('Sync Now'));
  expect(onPullLibrary).toHaveBeenCalledWith(true, true);
  expect(screen.queryByText('Sign In')).toBeNull();
});
