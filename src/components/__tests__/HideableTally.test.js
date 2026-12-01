/* eslint-env jest */
import React from 'react'
import { render, unmountComponentAtNode } from 'react-dom'
import { act, Simulate } from 'react-dom/test-utils'
import HideableTally from '../HideableTally'
import Tally from '../Tally'

const tally = { doi: '10.1/x', total: 3, citingPublications: 3, supporting: 1, mentioning: 2, contradicting: 0 }

let container
let clickFn
beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
  clickFn = jest.fn()
  window.open = jest.fn()
  act(() => {
    render(<HideableTally clickFn={clickFn}><Tally tally={tally} /></HideableTally>, container)
  })
})
afterEach(() => {
  unmountComponentAtNode(container)
  container.remove()
})

const hideControl = () => [...container.querySelectorAll('div')].find(el => el.textContent === 'hide')
const syntheticClick = el => act(() => { el.dispatchEvent(new window.MouseEvent('click', { bubbles: true })) })
const userClick = el => act(() => { Simulate.click(el, { nativeEvent: { isTrusted: true } }) })

it('ignores a click dispatched by page script on any element of the popup', () => {
  for (const el of container.querySelectorAll('*')) {
    syntheticClick(el)
  }
  expect(clickFn).not.toHaveBeenCalled()
  expect(window.open).not.toHaveBeenCalled()
  expect(hideControl()).toBeDefined()
})

it('a real click toggles the preference', () => {
  userClick(hideControl())
  expect(clickFn).toHaveBeenLastCalledWith(true)
  expect(hideControl()).toBeUndefined()

  userClick(container.querySelector('img').parentNode)
  expect(clickFn).toHaveBeenLastCalledWith(false)
  expect(hideControl()).toBeDefined()
})

it('a real click on the tally opens the report', () => {
  userClick(container.querySelector('#scite-tally-container'))
  expect(window.open).toHaveBeenCalledWith(expect.stringContaining('/reports/10.1/x'), '_blank', 'noopener,noreferrer')
})
