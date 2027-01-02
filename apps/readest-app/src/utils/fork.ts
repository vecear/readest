/**
 * Behavior switches for this personal fork of Readest (Windows desktop and a
 * side-loaded Android build, maintained independently of the official
 * release and payment channels).
 *
 * Every fork-only change to an upstream file reads one of these constants, so
 * each such change is a one-line condition that is easy to spot when merging
 * upstream. Tests that cover the official behavior mock this module back to
 * `false`.
 */

/**
 * Never talk to the official update channel: no update checks against the
 * official release manifests, no official release-notes popup, no
 * "Check Update" entry, and no links to the official store listings. This
 * fork's builds are installed by hand, and an official update would replace
 * them with the upstream app.
 */
export const FORK_DISABLE_OFFICIAL_UPDATES = true;

/**
 * Hide every entry point that sells the official Readest plans: upgrade menu
 * items, plan cards, subscribe / purchase / restore / manage-subscription
 * buttons, Premium / Plus / Pro badges, and buttons that route a locked
 * feature to the plans page. Premium gates themselves are left untouched; a
 * locked feature stays locked, it just no longer advertises the purchase.
 */
export const FORK_HIDE_PURCHASES = true;

/**
 * Unlock the premium features that never spend official server resources:
 * they run on the device, over the local network, or against services the
 * user runs or pays for themselves. With purchases hidden there is no way to
 * unlock them here, so the fork opens them to every reader, free or signed
 * out:
 *
 * - Offline Audio: pre-downloading Read Aloud audio per chapter
 *   (`isTTSCacheAllowed`).
 * - Audiobookshelf offline downloads from the user's own ABS server
 *   (`isAbsOfflineAllowed`).
 * - Anki: AnkiDroid send / import and the Anki file export (`isAnkiAllowed`).
 * - Nearby pairing: auto-accepting BookDrop / LocalSend drops from trusted
 *   devices on the LAN (`isNearbyPairingAllowed`).
 * - Custom translators: the user's own OpenAI-compatible LLM or DeepL key
 *   (`isCustomTranslatorAllowed`).
 * - Custom TTS services: the user's own OpenAI-compatible speech endpoint
 *   (`isCustomTTSAllowed`).
 *
 * Everything metered by the official servers (Readest Voice Plus / Pro
 * voices, Send to Readest via email, cloud storage and quotas, daily
 * translation / TTS / AI quotas, the device limit) stays behind its plan.
 * The upstream `*_REQUIRES_PREMIUM` switches are left as they are; each gate
 * reads this constant instead, so merging upstream stays a one-line diff.
 */
export const FORK_UNLOCK_LOCAL_FEATURES = true;

/**
 * Turn off the official Readest account and Readest Cloud. The app always
 * behaves as signed out: it never restores a stored session, never sends an
 * auth request to Supabase or the official servers, and drops any session a
 * previous build stored on this device (locally only; nothing is signed out
 * or deleted on the server). Every channel that syncs through the account
 * (book rows, progress, notes, settings replicas, statistics, vocabulary,
 * device sessions, cloud storage transfers) stops with it.
 *
 * Sign-in, account and Readest Cloud entry points are hidden, and the
 * official services that need an account and have no local stand-in (the
 * official DeepL translator, Readest Voice, book sharing, Send to Readest)
 * are hidden too. Library data and app settings sync through the user's own
 * file sync backends (Google Drive, WebDAV, ...) instead; see
 * `services/sync/file/settings.ts`.
 */
export const FORK_DISABLE_READEST_ACCOUNT = true;

/**
 * Remember the page layout (scrolled, animated, spread, column count) per
 * display profile and book kind, on this device only, and switch to the
 * profile's layout when the screen changes: the desktop, a phone or a
 * foldable's cover screen, and a foldable's inner screen held wide or tall
 * each keep their own (see `utils/displayProfile.ts`). Off, the layout is the
 * global and per-book settings, as upstream.
 */
export const FORK_DISPLAY_PROFILES = true;

/**
 * Make switching a reflowable book between vertical and horizontal text
 * reliable, and one tap away. Any writing mode change rebuilds the viewer
 * (upstream rebuilt only around the right-to-left modes, so Default <->
 * Horizontal on a vertical book left the old axis in place: one page, clipped
 * text, skipped chapters). The View menu gains a Vertical Text toggle for
 * reflowable books in the languages the Layout panel offers Writing Mode for;
 * both entry points go through `applyWritingMode`. Off, upstream behavior.
 */
export const FORK_WRITING_MODE_TOGGLE = true;

/**
 * Rebuilding the viewer (writing mode, page order, language, proofreading
 * rules, ...) reopens at the position on screen, not at the last one written
 * to disk, which could be up to a page turn and a debounce behind or already
 * overwritten by the rebuild's own relayout. Off, upstream behavior.
 */
export const FORK_KEEP_POSITION_ON_RECREATE = true;

/**
 * Vertical text in scrolled mode scrolls sideways, so an ordinary mouse wheel
 * did nothing. Turn a mostly-vertical wheel into the sideways scroll: down
 * reads forward, as it does in a horizontal book. Off, upstream behavior.
 */
export const FORK_VERTICAL_SCROLL_WHEEL = true;

/**
 * Animate page turns of vertical text. With the default Push style the
 * paginator swaps a long vertical chapter's pages instantly (it avoids
 * compositing one huge layer, which froze Android for about a second), so
 * vertical reflowable pages in paginated mode slide through the View
 * Transition snapshot instead, which never composites the chapter. Measured on
 * a 4x CPU-throttled phone emulation (Edge, web build): a ~410ms slide, worst
 * frame 283ms against the 1016ms freeze measured before, swipes 5/5, 20 turns
 * in a row on the same pages; each turn costs a 50-100ms long task that the
 * instant swap did not. Not yet measured on a device. A layered style the reader
 * picked, horizontal text, scrolled mode and fixed layouts are untouched; so
 * are engines without full View Transitions support. Off, upstream behavior.
 */
export const FORK_VERTICAL_LAYERED_TURN = true;

/**
 * Merge before a file sync writes a book's config or library row, so one
 * device's push (or a library sync finishing late) cannot overwrite notes or
 * progress it has not seen.
 * This fork syncs notes, PDF text boxes included, only through the user's own
 * file sync backends, where every config write replaces the whole file:
 *
 * - The open book reads the remote config before each push and folds in the
 *   notes this device lacks, notes only. A backend it cannot read is not pushed
 *   to until it can (`app/reader/hooks/pushMergeNotes.ts`).
 * - A library sync loads the local config after the remote read, not before,
 *   so a note saved during the request survives the merged write
 *   (`services/sync/file/freshPull.ts`).
 * - A library sync applies its row updates to the row the library holds now,
 *   not to the copy it took when it started (`services/sync/file/liveRow.ts`).
 *   Progress, a rename or a delete made meanwhile survives, but only one made
 *   in the window running the sync (on Android, the only one): a desktop reader
 *   window keeps a library store of its own, which this does not see.
 *
 * Off, the reader pushes blind between pulls, and the library sync merges into
 * the config it loaded before the request and writes back whole rows from its
 * starting copy, as upstream.
 */
export const FORK_FILE_SYNC_MERGE_BEFORE_WRITE = true;

/**
 * Settings changed while a book is open apply to that book by default, not to
 * all books. The settings dialog menu ("Apply to All Books" / "Apply to This
 * Book") only ever changes the open book's `isGlobal`, never the global value,
 * so the global value is purely the default for books that did not pick one.
 * Existing installs get the new default once, through fork defaults version 2
 * (`migrateForkDefaults` in `services/settingsService.ts`). The global value is
 * not synced, so a device on an older version cannot turn it back. Settings
 * opened without a book still apply to all books. Off, upstream behavior.
 */
export const FORK_SETTINGS_PER_BOOK_DEFAULT = true;

/**
 * Reader header: Go to Library sits first (top-left), before the sidebar
 * toggle. Upstream keeps the toggle first so that it lines up with the toggle
 * in the sidebar's own header and does not move when the sidebar opens; with
 * this on, the closed-sidebar toggle sits one slot further in. Off, upstream
 * order.
 */
export const FORK_HEADER_LIBRARY_FIRST = true;

/**
 * Selection toolbar: a Web Search tool that searches Google for the selected
 * text in the system's default browser (`utils/webSearch.ts`). The default
 * toolbar has it, right after Search. Existing installs get it added to their
 * saved toolbar once, through fork defaults version 3 (`migrateForkDefaults` in
 * `services/settingsService.ts`), so removing it afterwards sticks. Off, the
 * tool does not exist, as upstream: a saved toolbar that lists it drops it as
 * an unknown entry.
 */
export const FORK_WEB_SEARCH_TOOL = true;

/**
 * Android: keep the navigation bar on screen, so the gesture handle stays and a
 * long press on it starts Circle to Search. Upstream hides the navigation bar
 * on every page and only toggles the status bar; with this on,
 * `setSystemUIVisibility` sends `keepNavigationBar` and the native side moves
 * the status bar alone, and turns off the system's contrast scrim so no
 * translucent band is drawn behind the bar (the taskbar on a foldable's inner
 * screen would get one). The handle floats over the page's bottom edge: the
 * reader's insets come from the display cutout and do not make room for it.
 * Off, upstream behavior.
 */
export const FORK_KEEP_NAVIGATION_HANDLE = true;

/**
 * Selection toolbar: no Proofread tool in a fixed-layout book (PDF, CBZ).
 * Proofread rewrites rendered text, which those books do not have, so its
 * button could never be used there and only took up room. Only what the toolbar
 * shows changes: the saved toolbar keeps the tool for reflowable books. Off,
 * upstream behavior: the button is shown disabled.
 */
export const FORK_HIDE_UNAVAILABLE_PROOFREAD = true;

/**
 * Footer bar font panel: the Page Margin slider sets the top, left and right
 * margins and leaves the bottom one as it is. The bottom margin is the strip
 * the footer (progress and page number) sits in, so a slider meant for the
 * page's white space would also squeeze or stretch the footer. The bottom
 * margin is still set on its own in Settings > Layout. Off, upstream behavior:
 * the slider also sets the bottom margin, to half of the top one.
 */
export const FORK_MARGIN_SLIDER_KEEPS_BOTTOM = true;

/**
 * Drawing dock with the Text tool (fixed-layout books): the paging buttons go
 * when the dock itself is under 520 px wide. Six tools and six buttons on the
 * right take 496 px, and in a split view or beside a pinned sidebar the dock is
 * much narrower than the window, so the window's width does not tell. Off,
 * upstream behavior: the buttons go only when the window is under 400 px wide,
 * and the tools scroll before that.
 */
export const FORK_DOCK_PAGING_BREAKPOINT = true;

/**
 * Reader header without window buttons (Android, web, macOS with its traffic
 * lights): the book title takes the room left between the two tool groups and
 * is cut off there with an ellipsis, even a title with no place to break. Laid
 * over the whole bar, it could run under the buttons, which cover it, when the
 * header is narrow or the groups are wide, as in a split view. The title is
 * then centered between the groups, not on the bar. Headers with window buttons
 * already lay it out this way. Off, upstream behavior: the title is laid over
 * the bar, centered on it, at most half its width.
 */
export const FORK_HEADER_TITLE_IN_FLOW = true;

/**
 * Reader bars in the mobile apps: a window at least 640 px wide always gets the
 * mobile footer, whichever way the device is held, and the sidebar tabs and the
 * read-aloud card follow it. By the window's shape, a foldable or tablet changed
 * to the desktop footer when turned to landscape, and the same controls moved to
 * other places. Narrower windows are already mobile through the CSS breakpoint.
 * The web app in a mobile browser follows the same rule; the desktop app and
 * desktop browsers are left alone. Off, upstream behavior: only a window no
 * wider than it is tall, or any pose of an iPhone Duo, gets the mobile bars.
 */
export const FORK_MOBILE_BARS_EVERY_POSE = true;

/**
 * Mobile footer on a fixed-layout (pre-paginated) book such as a PDF: the fourth
 * button is Page View, and its panel holds zoom, fit, page arrangement,
 * contrast and the horizontal pan lock. Font & Layout, which it replaces there,
 * changes nothing in those books. While the mobile footer is in use, the view
 * menu leaves out the rows the panel took over: zoom, contrast, page arrangement
 * and fit, and Lock Horizontal Panning. Off, upstream behavior: Font & Layout on
 * every book, and every row in the menu.
 */
export const FORK_PAGE_VIEW_PANEL = true;

/**
 * Drawing dock on a fixed-layout (pre-paginated) book in paginated mode: while
 * the dock is up, the page area ends above it, as it already does in scrolled
 * mode. A page that fills the height otherwise has its bottom strip under the
 * dock, where nothing can be written. Only fixed-layout books get this, since
 * reflowable text already clears the dock with its margins. One exception, only
 * while the renderer picks one page or two by the area's ratio: when the shorter
 * area would change that pick, no room is made and the dock covers the strip as
 * before. Set to a single page, room is always made. Zoomed to other than 100%,
 * or fitted to the width, the page does not shrink: the visible area gets
 * shorter and its bottom strip can be scrolled to. The ink layer also watches
 * the view's size for this, since the page may move without resizing. Off,
 * upstream behavior: the dock lies over the bottom of the page.
 */
export const FORK_PAGINATED_DOCK_CLEARANCE = true;

/**
 * Annotation list in the sidebar, Android app: a long press (300 ms) on an item
 * also reveals its copy, delete and edit buttons, without going to the
 * annotation; a tap still goes there. On a narrow screen the sidebar is a drawer
 * that a tap closes, so the buttons could not be reached by hover alone. Hover
 * still reveals them as before, for a pinned sidebar, a mouse or a stylus. Off,
 * upstream behavior: only the iOS app has the long press.
 */
export const FORK_ANDROID_NOTE_LONG_PRESS = true;
