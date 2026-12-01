// Crossref's recommended DOI pattern, plus the <>[]#+& that older SICI-style and Wiley DOIs use
// (e.g. 10.1207/s15327663jcp1401&2_10). Safe because the DOI only ever lands in data-doi.
// Anchored, so quotes, whitespace and anything else outside the set rejects the value.
const DOI_PATTERN = /^10\.\d{4,9}\/[-._;()/:a-z0-9<>[\]#+&]+$/i
const MAX_DOI_LENGTH = 300

/**
 * normalizeDOI returns the lower-cased, trimmed DOI if it is well formed, otherwise null.
 *
 * Every DOI scraped from a page or returned by the API passes through here before it
 * is used, so a value that isn't a DOI never reaches the page or the scite API.
 *
 * @param {*} doi - candidate DOI
 * @returns {string|null}
 */
export function normalizeDOI (doi) {
  if (typeof doi !== 'string') {
    return null
  }
  const candidate = doi.trim().toLowerCase()
  if (candidate.length > MAX_DOI_LENGTH || !DOI_PATTERN.test(candidate)) {
    return null
  }
  return candidate
}
