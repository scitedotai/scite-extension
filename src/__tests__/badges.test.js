/* eslint-env jest */
import insertBadges, { createBadge } from '../badges'
import { normalizeDOI } from '../util/doi'
import { GOOGLE_HOST, GOOGLE_SCHOLAR_HOST, hostMatches, siteMatches } from '../util/hosts'

afterEach(() => {
  document.body.innerHTML = ''
  window.history.pushState({}, '', '/')
})

describe('createBadge', () => {
  const hostile = '10.1234/a"><img src=x onerror=alert(1)> \' \n<b>'

  it.each(['afterend', 'beforeend'])('keeps a hostile DOI verbatim in one div (%s)', position => {
    const parent = document.createElement('div')
    const cite = document.createElement('cite')
    parent.appendChild(cite)
    document.body.appendChild(parent)

    cite.insertAdjacentElement(position, createBadge(hostile))

    const root = position === 'afterend' ? parent : cite
    const inserted = root.querySelectorAll('.scite-extension-badge')
    expect(inserted).toHaveLength(1)
    expect(inserted[0].tagName).toBe('DIV')
    expect(inserted[0].dataset.doi).toBe(hostile)
    expect(inserted[0].children).toHaveLength(0)
    expect(document.querySelectorAll('img, b')).toHaveLength(0)
  })
})

describe('normalizeDOI', () => {
  it.each([
    ['10.1038/nature12373', '10.1038/nature12373'],
    ['  10.1016/J.CELL.2009.01.042 ', '10.1016/j.cell.2009.01.042'],
    ['10.1002/(SICI)1097-4636(199603)31:3<321::AID-JBM4>3.0.CO;2-N', '10.1002/(sici)1097-4636(199603)31:3<321::aid-jbm4>3.0.co;2-n'],
    ['10.48550/arXiv.2301.00001', '10.48550/arxiv.2301.00001'],
    ['10.1207/s15327663jcp1401&2_10', '10.1207/s15327663jcp1401&2_10']
  ])('accepts %s', (doi, expected) => {
    expect(normalizeDOI(doi)).toBe(expected)
  })

  it.each([
    '10.1234/a"onmouseover="x',
    "10.1234/a'b",
    '10.1234/a b',
    '10.1234/a\nb',
    'x10.1234/abc',
    '10.12/abc',
    '10.1234/',
    `10.1234/${'a'.repeat(400)}`,
    undefined,
    null,
    ['10.1234/abc']
  ])('rejects %p', doi => {
    expect(normalizeDOI(doi)).toBeNull()
  })
})

describe('hostMatches', () => {
  it('matches the domain and its subdomains only', () => {
    expect(hostMatches('wikipedia.org', 'wikipedia.org')).toBe(true)
    expect(hostMatches('en.wikipedia.org', 'wikipedia.org')).toBe(true)
    expect(hostMatches('notwikipedia.org', 'wikipedia.org')).toBe(false)
    expect(hostMatches('wikipedia.orgevil.com', 'wikipedia.org')).toBe(false)
    // <site>.<anything> is deliberately treated as a library proxy of the site (see hostMatches).
    expect(hostMatches('wikipedia.org.evil.com', 'wikipedia.org')).toBe(true)
  })

  it('matches Google and Scholar on country domains', () => {
    expect(hostMatches('www.google.com', GOOGLE_HOST)).toBe(true)
    expect(hostMatches('www.google.co.uk', GOOGLE_HOST)).toBe(true)
    expect(hostMatches('scholar.google.com.au', GOOGLE_SCHOLAR_HOST)).toBe(true)
    expect(hostMatches('google.evil.com', GOOGLE_HOST)).toBe(false)
    expect(hostMatches('www.google.com', GOOGLE_SCHOLAR_HOST)).toBe(false)
  })

  it.each([
    ['www.sciencedirect.com.ezproxy.lib.edu', 'sciencedirect.com'],
    ['sciencedirect.com.proxy.lib.edu', 'sciencedirect.com'],
    ['www-sciencedirect-com.proxy.lib.edu', 'sciencedirect.com'],
    ['www-scopus-com.proxy.lib.edu', 'scopus.com'],
    ['www-webofknowledge-com.ezproxy.lib.edu', 'webofknowledge.com'],
    ['scholar.google.com.ezproxy.x.edu', GOOGLE_SCHOLAR_HOST],
    ['scholar-google-com.ezproxy.x.edu', GOOGLE_SCHOLAR_HOST],
    ['www.google.co.uk.ezproxy.x.edu', GOOGLE_HOST]
  ])('matches the library-proxy host %s', (hostname, host) => {
    expect(hostMatches(hostname, host)).toBe(true)
  })

  it.each([
    ['notsciencedirect.com.proxy.lib.edu', 'sciencedirect.com'],
    ['sciencedirect.community.org', 'sciencedirect.com'],
    ['sciencedirect.com', 'scopus.com'],
    ['evil-sciencedirect-com.proxy.lib.edu', 'sciencedirect.com'],
    ['proxy.lib.edu', 'scopus.com'],
    ['scholar.google.evil.com', GOOGLE_SCHOLAR_HOST]
  ])('does not match the lookalike %s', (hostname, host) => {
    expect(hostMatches(hostname, host)).toBe(false)
  })

  it('checks the path prefix when a rule has one', () => {
    const pmc = { host: 'ncbi.nlm.nih.gov', pathPrefix: '/pmc' }
    expect(siteMatches(pmc, { hostname: 'www.ncbi.nlm.nih.gov', pathname: '/pmc/articles/1' })).toBe(true)
    expect(siteMatches(pmc, { hostname: 'www.ncbi.nlm.nih.gov', pathname: '/gene' })).toBe(false)
  })
})

describe('insertBadges', () => {
  it('ignores a site name in the query or fragment', async () => {
    window.history.pushState({}, '', '/page?site=wikipedia.org#nature.com')
    document.body.innerHTML = '<cite><a href="https://doi.org/10.1234/abc">ref</a></cite>'

    await insertBadges()

    expect(document.querySelectorAll('.scite-extension-badge')).toHaveLength(0)
  })
})
