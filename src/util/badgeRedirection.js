import { isTrustedEvent } from './events'

const blockedDomains = [
  'reprintsdesk.com'
]

export const allowRedirection = () => {
  const currentHost = window.location.hostname
  return !blockedDomains.some(domain => currentHost.endsWith(domain))
}

/**
 * redirectionHandler opens a scite page in a new tab for a real user click.
 *
 * @param {string} url - page to open
 * @param {Event|import('react').SyntheticEvent} event - the click that asked for it
 */
export const redirectionHandler = (url, event) => {
  if (!isTrustedEvent(event) || !allowRedirection()) {
    return
  }

  window.open(url, '_blank', 'noopener,noreferrer')
}
