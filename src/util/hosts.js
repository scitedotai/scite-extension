// Google search and Scholar live on many country domains (google.com, google.co.uk, google.com.au, google.de).
const GOOGLE_SUFFIX = 'google\\.(?:[a-z]{2,3}|co\\.[a-z]{2}|com\\.[a-z]{2})'

export const GOOGLE_HOST = new RegExp(`^(?:[a-z0-9-]+\\.)*${GOOGLE_SUFFIX}$`)
export const GOOGLE_SCHOLAR_HOST = new RegExp(`^scholar\\.${GOOGLE_SUFFIX}$`)
export const GMAIL_HOST = new RegExp(`^mail\\.${GOOGLE_SUFFIX}$`)

/**
 * proxiedHostPrefixes returns the leading label sequences of a hostname that a library proxy
 * may have rewritten a site's host into, so `www.sciencedirect.com.ezproxy.lib.edu` and
 * `www-scopus-com.proxy.lib.edu` both yield `www.sciencedirect.com` / `www.scopus.com`.
 *
 * Only proper prefixes (at least one label follows) are returned, from the hostname as is
 * and from its hyphen-to-dot form.
 *
 * @param {string} hostname - lower-cased hostname
 * @returns {string[]}
 */
function proxiedHostPrefixes (hostname) {
  const prefixes = []
  for (const form of new Set([hostname, hostname.replace(/-/g, '.')])) {
    const labels = form.split('.')
    for (let i = 1; i < labels.length; i++) {
      prefixes.push(labels.slice(0, i).join('.'))
    }
  }
  return prefixes
}

/**
 * hostMatches reports whether a hostname belongs to a site.
 *
 * Only the hostname is considered, never the query or fragment, so a link can't switch a
 * site rule on for an unrelated origin by mentioning the site's name.
 *
 * A hostname matches when it is the site's host, a subdomain of it, or a library-proxy form
 * of it: the host (or `www.` + host) followed by further labels, either as is (EZProxy,
 * `www.sciencedirect.com.ezproxy.lib.edu`) or with dots written as hyphens
 * (`www-scopus-com.proxy.lib.edu`). Any `<site>.<anything>` hostname is therefore treated
 * as a proxy of the site; that's deliberate, since institutions reach Scopus, Web of Science
 * and others mostly through such proxies.
 *
 * @param {string} hostname - e.g. window.location.hostname
 * @param {string|RegExp} host - a domain or a hostname pattern
 * @returns {boolean}
 */
export function hostMatches (hostname, host) {
  const name = (hostname || '').toLowerCase()
  const isHost = host instanceof RegExp
    ? candidate => host.test(candidate)
    : candidate => candidate === host || candidate === `www.${host}`

  if (host instanceof RegExp ? host.test(name) : (name === host || name.endsWith(`.${host}`))) {
    return true
  }
  return proxiedHostPrefixes(name).some(isHost)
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
