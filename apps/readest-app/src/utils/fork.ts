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
