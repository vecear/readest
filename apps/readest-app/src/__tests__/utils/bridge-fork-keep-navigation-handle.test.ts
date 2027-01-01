// @vitest-environment node
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@tauri-apps/api/core', () => ({ invoke: (...args: unknown[]) => invoke(...args) }));

// Personal fork switch, read through a getter so each test picks the behavior.
// `undefined` leaves the value the fork ships with.
const fork = vi.hoisted(() => ({ keepHandle: undefined as boolean | undefined }));
vi.mock('@/utils/fork', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/fork')>();
  return {
    ...actual,
    get FORK_KEEP_NAVIGATION_HANDLE() {
      return fork.keepHandle ?? actual.FORK_KEEP_NAVIGATION_HANDLE;
    },
  };
});

import { setSystemUIVisibility } from '@/utils/bridge';

const COMMAND = 'plugin:native-bridge|set_system_ui_visibility';
const PLUGIN = 'src-tauri/plugins/tauri-plugin-native-bridge';
const source = (path: string) => readFileSync(resolve(process.cwd(), PLUGIN, path), 'utf-8');

beforeEach(() => {
  invoke.mockReset();
  invoke.mockResolvedValue({ success: true });
  fork.keepHandle = undefined;
});

// Android's gesture handle is part of the navigation bar, and long-pressing it
// is how Circle to Search starts. Upstream hides the navigation bar on every
// page, so the fork asks the native side to leave it on screen.
describe('setSystemUIVisibility: keep the navigation handle (fork)', () => {
  it('asks the native side to keep the navigation bar, as the fork ships', async () => {
    await setSystemUIVisibility({ visible: false, darkMode: true });
    expect(invoke).toHaveBeenCalledWith(COMMAND, {
      payload: { visible: false, darkMode: true, keepNavigationBar: true },
    });
  });

  it('keeps it whether the status bar is shown or hidden', async () => {
    fork.keepHandle = true;
    await setSystemUIVisibility({ visible: true, darkMode: false });
    expect(invoke).toHaveBeenCalledWith(COMMAND, {
      payload: { visible: true, darkMode: false, keepNavigationBar: true },
    });
  });

  it('sends the upstream payload with the switch off', async () => {
    fork.keepHandle = false;
    await setSystemUIVisibility({ visible: true, darkMode: false });
    expect(invoke).toHaveBeenCalledWith(COMMAND, { payload: { visible: true, darkMode: false } });
  });
});

// The flag crosses two native layers, and dropping it in either one silently
// restores the upstream behavior: Rust deserializes the payload before handing
// it to Kotlin, so a field it does not declare never arrives.
describe('keepNavigationBar reaches the Android window', () => {
  it('is declared on the Rust request, optional so other callers still parse', () => {
    const models = source('src/models.rs');
    const start = models.indexOf('pub struct SetSystemUIVisibilityRequest');
    expect(start).toBeGreaterThan(-1);
    const body = models.slice(start, models.indexOf('}', start));
    expect(body).toMatch(/#\[serde\(default\)\]\s+pub keep_navigation_bar: bool/);
  });

  it('shows the navigation bar and moves only the status bar in Kotlin', () => {
    const kotlin = source('android/src/main/java/NativeBridgePlugin.kt');
    const argsStart = kotlin.indexOf('class SetSystemUIVisibilityRequestArgs');
    expect(argsStart).toBeGreaterThan(-1);
    expect(kotlin.slice(argsStart, kotlin.indexOf('}', argsStart))).toContain(
      'var keepNavigationBar: Boolean?',
    );

    const start = kotlin.indexOf('fun set_system_ui_visibility(');
    expect(start).toBeGreaterThan(-1);
    const body = kotlin.slice(start, kotlin.indexOf('\n    @Command', start + 1));
    // Both the platform controller (Android 11+) and the compat one (Android 10).
    const kept = body.match(
      /if \(keepNavigationBar\) \{\s+\w+\.show\(WindowInsets(Compat)?\.Type\.navigationBars\(\)\)/g,
    );
    expect(kept).toHaveLength(2);
    // A kept navigation bar must not get the system's translucent scrim: the
    // gesture handle's insets source suppresses it, but the taskbar on a
    // foldable's inner screen does not, and a dark band then covers the page.
    expect(body).toMatch(
      /if \(keepNavigationBar && Build\.VERSION\.SDK_INT >= Build\.VERSION_CODES\.Q\) \{[^}]*window\.isNavigationBarContrastEnforced = false/,
    );
    // With the flag on, nothing hides the navigation bar or all system bars:
    // those calls stay in the `else` branches only.
    for (const branch of body.split('if (keepNavigationBar) {').slice(1)) {
      const kept_ = branch.slice(0, branch.indexOf('} else if (visible) {'));
      expect(kept_).not.toMatch(
        /hide\(WindowInsets(Compat)?\.Type\.(navigationBars|systemBars)\(\)\)/,
      );
      expect(kept_).toMatch(/hide\(WindowInsets(Compat)?\.Type\.statusBars\(\)\)/);
    }
  });
});
