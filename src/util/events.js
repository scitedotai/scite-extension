/**
 * isTrustedEvent reports whether an event came from real user input.
 *
 * The extension's UI lives in the host page's DOM, so page script can dispatch clicks on it.
 * Those synthetic events have isTrusted false and must not trigger storage writes or open tabs.
 *
 * @param {Event|import('react').SyntheticEvent} event - DOM event or React synthetic event
 * @returns {boolean}
 */
export function isTrustedEvent (event) {
  const nativeEvent = event?.nativeEvent || event
  return nativeEvent?.isTrusted === true
}
