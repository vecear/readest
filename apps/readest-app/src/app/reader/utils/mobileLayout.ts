import { FORK_MOBILE_BARS_EVERY_POSE } from '@/utils/fork';

/**
 * True for a mobile app on a tablet or foldable held portrait: wide enough to
 * clear the `sm:` (640px) breakpoint, so CSS sees a desktop-width viewport,
 * while the reader still needs its mobile header and footer bars.
 *
 * Phones (innerWidth < 640) are excluded on purpose — they are already below
 * the breakpoint, and their styling plus the panel slide-down animation must
 * stay exactly as before (#3742 / #3746).
 *
 * Every bar must answer this the same way. While only the footer computed it,
 * the header kept showing its own copies of the footer's TOC and font controls
 * on tablet portrait (#5634, #5652). The header's sidebar toggle was later
 * brought back on tablets, outside iPhone Duo, to match desktop (#7292).
 *
 * iPhone Duo is the exception: viewport size cannot identify it, so with
 * `isIPhoneDuo` every pose at least 640 wide (the inner display in landscape,
 * 951x669, and the cover display in landscape) keeps the same mobile bars,
 * matching Apple's guidance to keep a device's controls consistent across
 * poses (#6307). Nothing else, Android tablets and foldables included, changes.
 *
 * Fork: with `FORK_MOBILE_BARS_EVERY_POSE` every mobile app follows the Duo rule,
 * so the two paragraphs on portrait and on the Duo exception above describe the
 * flag off.
 *
 * Reads the viewport at call time and does not subscribe to resize, matching
 * every call site: orientation changes already re-render these components
 * through the inset updates in `useSafeAreaInsets`.
 */
export const isForcedMobileLayout = (isMobileApp?: boolean, isIPhoneDuo = false) =>
  !!isMobileApp &&
  window.innerWidth >= 640 &&
  (isIPhoneDuo || FORK_MOBILE_BARS_EVERY_POSE || window.innerWidth <= window.innerHeight);

/**
 * True while the reader shows the mobile footer bar rather than the desktop one.
 *
 * `FooterBar` mounts both and lets CSS pick: the mobile bar shows when the
 * layout is forced or the window is under the `sm:` (640px) breakpoint. This must
 * give the same answer, because the view menu drops the controls the mobile
 * footer's Page View panel holds; if the two disagreed, those controls would be
 * in neither place. Window height only changes the bars' padding, so it is not
 * part of the answer.
 */
export const usesMobileFooter = (isMobileApp?: boolean, isIPhoneDuo = false): boolean =>
  isForcedMobileLayout(isMobileApp, isIPhoneDuo) || window.innerWidth < 640;
