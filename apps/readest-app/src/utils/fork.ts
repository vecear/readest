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
