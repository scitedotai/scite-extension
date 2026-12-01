/* global __IS_EXTENSION__ */

const CDN_BASE = 'https://cdn.scite.ai/assets'

// __IS_EXTENSION__ is injected at build time (true for the extension bundle,
// false for the standalone badge bundle). It is undefined under Jest, which is
// handled by the typeof guard.
export const IS_EXTENSION = typeof __IS_EXTENSION__ !== 'undefined' && __IS_EXTENSION__

export const logoUrl = () => `${CDN_BASE}/images/logo.svg`

export const singleLetterLogoUrl = () => `${CDN_BASE}/images/scite_single_letter.svg`
