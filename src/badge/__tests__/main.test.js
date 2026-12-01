/* eslint-env jest */

import * as main from '../main'

describe('getConfig', () => {
  it('blank config', () => {
    const el = document.createElement('div')
    const config = main.getConfig(el)
    const keys = Object.keys(config)

    expect(keys.length).toBe(1)
  })

  it('loads values', () => {
    const el = document.createElement('div')
    el.dataset.doi = '10.bingbong'
    el.dataset.showZero = 'false'
    el.dataset.layout = 'horizontal'
    el.dataset.tooltipPlacement = 'bottom'
    el.dataset.showLabels = 'true'
    el.dataset.targetEl = '.my-container'
    el.dataset.insertBefore = 'false'
    el.dataset.small = 'true'
    el.dataset.showTotal = 'false'

    const config = main.getConfig(el)
    expect(config.doi).toBe('10.bingbong')
    expect(config.showZero).toBe(false)
    expect(config.horizontal).toBe(true)
    expect(config.placement).toBe('bottom')
    expect(config.showLabels).toBe(true)
    expect(config.targetEl).toBe('.my-container')
    expect(config.insertBefore).toBe(false)
    expect(config.small).toBe(true)
    expect(config.showTotal).toBe(false)
  })

  it('can load DOI from meta tag', () => {
    const metaTag = document.createElement('meta')
    metaTag.name = 'article_doi'
    metaTag.content = '10.dingaling'
    document.head.appendChild(metaTag)

    const el = document.createElement('el')
    el.dataset.doi = 'meta:article_doi'

    const config = main.getConfig(el)
    expect(config.doi).toBe('10.dingaling')
  })
})

describe('insertBadgeWrapper', () => {
  it('inserts badge into specified element', () => {
    const myContainer = document.createElement('div')
    myContainer.className = 'my-container'
    document.body.appendChild(myContainer)

    const myConfig = document.createElement('div')
    myConfig.dataset.targetEl = '.my-container'
    myConfig.dataset.doi = '10.bingbong'

    main.insertBadgeWrapper(myConfig)

    expect(myContainer.children.length).toBe(1)
    expect(myContainer.children[0].className).toBe('scite-badge')
    expect(myContainer.children[0].dataset.doi).toBe('10.bingbong')

    document.body.removeChild(myContainer)
  })

  it('inserts badge before specified element if we want', () => {
    const myContainer = document.createElement('div')
    myContainer.className = 'my-container'

    const node1 = document.createElement('div')
    node1.className = 'node-1'

    const node2 = document.createElement('div')
    node2.className = 'node-2'

    myContainer.appendChild(node1)
    myContainer.appendChild(node2)
    document.body.appendChild(myContainer)

    const myConfig = document.createElement('div')
    myConfig.dataset.targetEl = '.my-container > .node-2'
    myConfig.dataset.insertBefore = 'true'
    myConfig.dataset.doi = '10.bingbong'

    main.insertBadgeWrapper(myConfig)

    expect(myContainer.children.length).toBe(3)
    expect(myContainer.children[0].className).toBe('node-1')
    expect(myContainer.children[1].className).toBe('scite-badge')
    expect(myContainer.children[1].dataset.doi).toBe('10.bingbong')
    expect(myContainer.children[2].className).toBe('node-2')

    document.body.removeChild(myContainer)
  })
})

describe('main', () => {
  it('runs on load if there are no badges', () => {
    const addEventListener = jest.spyOn(window, 'addEventListener')

    main.main()
    setTimeout(() => {
      expect(addEventListener).toBeCalledTimes(1)
      expect(addEventListener).toBeCalledWith('load', main.insertBadges)
    }, 1000)
  })
})

describe('insertBadges isolates malformed elements', () => {
  const okTally = { doi: '10.1234/ok', total: 4, citingPublications: 4, supporting: 1, mentioning: 2, contradicting: 1 }

  beforeEach(() => {
    fetch.resetMocks()
    fetch.mockResponse(async req => {
      if (req.url.endsWith('/tallies')) {
        return JSON.stringify({ tallies: { '10.1234/ok': okTally } })
      }
      return { status: 404, body: '' }
    })
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('renders the valid badges after a bad config and bad badges', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    document.body.innerHTML = `
      <div class="scite-badge-config" data-doi="10.1234/ok"></div>
      <div class="scite-badge-config" data-target-el="][" data-doi="10.1234/ok"></div>
      <div class="scite-badge-config" data-target-el=".nowhere" data-doi="10.1234/ok"></div>
      <div class="scite-badge" data-doi="meta:a'] , x[y"></div>
      <div class="scite-badge" data-doi="constructor"></div>
      <div class="scite-badge" data-doi="__proto__"></div>
      <div class="scite-badge" id="valid-1" data-doi="10.1234/ok"></div>
      <div class="scite-badge" id="valid-2" data-doi="10.1234/OK"></div>
    `

    await expect(main.insertBadges()).resolves.toBeDefined()

    for (const id of ['valid-1', 'valid-2']) {
      const badge = document.getElementById(id)
      expect(badge.dataset.fetched).toBe('true')
      expect(badge.querySelector('.scite-tally')).not.toBeNull()
    }
    expect(document.querySelectorAll('.scite-badge-config[data-injected="true"]')).toHaveLength(0)
    console.warn.mockRestore()
  })

  it('matches a meta: DOI by literal name', () => {
    const meta = document.createElement('meta')
    meta.name = "odd'name]"
    meta.content = '10.1234/meta'
    document.head.appendChild(meta)

    const el = document.createElement('div')
    el.dataset.doi = "meta:odd'name]"
    expect(main.getConfig(el).doi).toBe('10.1234/meta')
    meta.remove()
  })
})
