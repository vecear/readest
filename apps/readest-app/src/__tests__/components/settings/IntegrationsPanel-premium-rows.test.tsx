// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * #7755: opening a Premium cloud-sync row while signed out went to /user,
 * which showed "Loading profile..." for a second before bouncing to /auth.
 * A signed-out reader now goes straight to sign-in; a signed-in free one
 * still gets the plans page.
 */

const push = vi.fn();
const auth = vi.hoisted(() => ({ user: null as { id: string } | null }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig: {}, appService: { isDesktopApp: true, isMacOSApp: true } }),
}));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (s: string, o?: Record<string, unknown>) =>
    s.replace(/\{\{(\w+)\}\}/g, (_m, k) => String(o?.[k] ?? '')),
}));
vi.mock('@/hooks/useQuotaStats', () => ({
  useQuotaStats: () => ({ userProfilePlan: 'free', customizationPurchased: false }),
}));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({
    settings: {},
    requestedSubPage: null,
    setRequestedSubPage: vi.fn(),
  }),
}));
vi.mock('@/services/sync/dataFlow/connectors', () => ({ getFlowConnectors: () => [] }));
vi.mock('@/services/environment', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/environment')>()),
  isTauriAppPlatform: () => true,
  isWebAppPlatform: () => false,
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
vi.mock('@/app/opds/components/CatalogManager', () => ({ CatalogManager: () => null }));
// Personal fork ships CLOUD_SYNC_REQUIRES_PREMIUM = false; these tests cover the
// paywall-on behavior, so force the gate back to the plan check.
vi.mock('@/utils/access', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/access')>();
  return {
    ...actual,
    isCloudSyncAllowed: (
      plan: Parameters<typeof actual.isCloudSyncInPlan>[0],
      purchased: boolean,
    ) => actual.isCloudSyncInPlan(plan, purchased),
  };
});

import IntegrationsPanel from '@/components/settings/IntegrationsPanel';

const premiumRows = ['Google Drive', 'WebDAV', 'S3 Storage', 'OneDrive', 'iCloud'];

afterEach(() => {
  cleanup();
  push.mockClear();
  auth.user = null;
  fork.hidePurchases = false;
  fork.disableAccount = false;
});

describe('IntegrationsPanel premium cloud-sync rows', () => {
  it.each(premiumRows)('opens sign-in directly for %s when signed out', (title) => {
    render(<IntegrationsPanel />);
    fireEvent.click(screen.getByRole('button', { name: title }));
    expect(push).toHaveBeenCalledTimes(1);
    expect(push.mock.calls[0]![0]).toMatch(/^\/auth\?redirect=/);
  });

  it.each(premiumRows)('opens the plans page for %s on a free plan', (title) => {
    auth.user = { id: 'u1' };
    render(<IntegrationsPanel />);
    fireEvent.click(screen.getByRole('button', { name: title }));
    expect(push).toHaveBeenCalledTimes(1);
    expect(push.mock.calls[0]![0]).toMatch(/^\/user\?redirect=/);
  });
});

// Text boxes skip Readest Cloud (see src/services/textbox/cloudSync.ts), so the
// cloud sync section says where they do sync.
describe('IntegrationsPanel cloud sync text box note', () => {
  it('tells the reader that text boxes sync only through file sync services', () => {
    render(<IntegrationsPanel />);
    expect(
      screen.getByText(
        'Text boxes sync only through file sync services such as Google Drive, not through Readest Cloud.',
      ),
    ).toBeTruthy();
  });
});

describe('IntegrationsPanel premium cloud-sync rows in the personal fork', () => {
  it('shows the Premium badge on the official build', () => {
    auth.user = { id: 'u1' };
    render(<IntegrationsPanel />);
    expect(screen.getAllByText('Premium').length).toBe(premiumRows.length);
  });

  it('shows no Premium badge', () => {
    fork.hidePurchases = true;
    auth.user = { id: 'u1' };
    render(<IntegrationsPanel />);
    expect(screen.queryByText('Premium')).toBeNull();
  });

  it.each(premiumRows)('never routes %s to the plans page', (title) => {
    fork.hidePurchases = true;
    auth.user = { id: 'u1' };
    render(<IntegrationsPanel />);
    fireEvent.click(screen.getByRole('button', { name: title }));
    expect(push).not.toHaveBeenCalled();
  });
});

describe('IntegrationsPanel with the Readest account turned off', () => {
  it('lists no Readest Cloud or Send to Readest row and no text box note', () => {
    fork.disableAccount = true;
    fork.hidePurchases = true;
    render(<IntegrationsPanel />);
    expect(screen.queryByText('Readest Cloud')).toBeNull();
    expect(screen.queryByText('Send to Readest')).toBeNull();
    expect(
      screen.queryByText(
        'Text boxes sync only through file sync services such as Google Drive, not through Readest Cloud.',
      ),
    ).toBeNull();
  });

  it('says where app settings sync instead of the Readest account', () => {
    fork.disableAccount = true;
    fork.hidePurchases = true;
    render(<IntegrationsPanel />);
    expect(
      screen.queryByText(
        'App settings, reading statistics, and dictionaries still sync through your Readest account while signed in.',
      ),
    ).toBeNull();
    expect(
      screen.getByText(
        'App settings and vocabulary sync through your file sync service. Reading statistics and imported dictionaries stay on this device.',
      ),
    ).toBeTruthy();
  });

  it.each(premiumRows)('keeps %s and never sends it to sign-in', (title) => {
    fork.disableAccount = true;
    fork.hidePurchases = true;
    render(<IntegrationsPanel />);
    fireEvent.click(screen.getByRole('button', { name: title }));
    expect(push).not.toHaveBeenCalled();
  });
});
