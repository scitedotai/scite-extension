/* eslint-env jest */
import '../../config/jest/extensionGlobals'
import React from 'react'
import { render, unmountComponentAtNode } from 'react-dom'
import { act } from 'react-dom/test-utils'
import HideableTally from '../components/HideableTally'
import Tally from '../components/Tally'
import Tooltip from '../components/Tooltip'
import { injectFontFaces } from '../util/fonts'

const tally = { doi: '10.1/x', total: 3, citingPublications: 3, supporting: 1, mentioning: 2, contradicting: 0 }

let addedFonts
beforeAll(() => {
  addedFonts = []
  window.FontFace = function (family, source, descriptors) {
    Object.assign(this, { family, source, descriptors })
  }
  Object.defineProperty(document, 'fonts', { configurable: true, value: { add: face => addedFonts.push(face) } })
})
afterAll(() => {
  delete window.FontFace
  delete document.fonts
})

it('fonts, popup and badge put no extension URL in the page', () => {
  const popup = document.createElement('div')
  const badge = document.createElement('div')
  document.body.append(popup, badge)

  injectFontFaces()
  injectFontFaces()
  act(() => {
    render(<HideableTally><Tally tally={tally} /></HideableTally>, popup)
    render(<Tooltip doi='10.1/x' tally={tally} forceShow><Tally tally={tally} isBadge horizontal small /></Tooltip>, badge)
  })

  expect(addedFonts.map(f => f.family)).toEqual(['scite-icons', 'IBM Plex Sans', 'IBM Plex Sans', 'IBM Plex Sans'])
  expect(addedFonts.every(f => f.source instanceof ArrayBuffer)).toBe(true)
  expect(document.querySelectorAll('svg[role="img"]').length).toBeGreaterThan(0)
  expect(document.querySelectorAll('img')).toHaveLength(0)
  expect(document.documentElement.outerHTML).not.toContain('moz-extension:')

  unmountComponentAtNode(popup)
  unmountComponentAtNode(badge)
})
