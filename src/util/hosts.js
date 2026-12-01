// Google search and Scholar live on many country domains (google.com, google.co.uk, google.com.au, google.de).
const GOOGLE_SUFFIX = 'google\\.(?:[a-z]{2,3}|co\\.[a-z]{2}|com\\.[a-z]{2})'

export const GOOGLE_HOST = new RegExp(`^(?:[a-z0-9-]+\\.)*${GOOGLE_SUFFIX}$`)
export const GOOGLE_SCHOLAR_HOST = new RegExp(`^scholar\\.${GOOGLE_SUFFIX}$`)
export const GMAIL_HOST = new RegExp(`^mail\\.${GOOGLE_SUFFIX}$`)

/**
 * hostMatches reports whether a hostname belongs to a site.
 *
 * Only the hostname is considered, never the query or fragment, so a link can't switch a
 * site rule on for an unrelated origin by mentioning the site's name.
 *
 * @param {string} hostname - e.g. window.location.hostname
 * @param {string|RegExp} host - a domain (matches itself and any subdomain) or a hostname pattern
 * @returns {boolean}
 */
export function hostMatches (hostname, host) {
  const name = (hostname || '').toLowerCase()
  if (host instanceof RegExp) {
    return host.test(name)
  }
  return name === host || name.endsWith(`.${host}`)
}

/**
 * siteMatches reports whether a location matches a site rule of the form
 * `{ host, pathPrefix? }`.
 *
 * @param {{ host: string|RegExp, pathPrefix?: string }} site
 * @param {{ hostname: string, pathname: string }} location
 * @returns {boolean}
 */
export function siteMatches (site, location = window.location) {
  if (!hostMatches(location.hostname, site.host)) {
    return false
  }
  return !site.pathPrefix || location.pathname.startsWith(site.pathPrefix)
}
