/* eslint-env jest */

import fetchMock from 'jest-fetch-mock'
import { matchReference } from '../reference-matching'

const reference = { title: 'Mushrooms are the best', firstAuthor: 'Mario' }
const match = { matched: true, doi: '10.1038/s41598-018-06657-0' }

describe('matchReference', () => {
  beforeEach(() => fetchMock.resetMocks())

  it('should return the match', async () => {
    fetchMock.mockResponseOnce(JSON.stringify(match))

    expect(await matchReference(reference)).toEqual(match)
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'https://api.scite.ai/search/match_reference?title=Mushrooms+are+the+best&first_author=Mario'
    )
  })

  it('should send a title and author at the API limits, counting characters', async () => {
    fetchMock.mockResponseOnce(JSON.stringify(match))

    expect(await matchReference({ title: '\u{1D465}'.repeat(128), firstAuthor: 'a'.repeat(30) })).toEqual(match)
  })

  it.each([
    ['a title over 128 characters', { ...reference, title: 'a'.repeat(129) }],
    ['an author over 30 characters', { ...reference, firstAuthor: 'a'.repeat(31) }],
    ['a missing title', { firstAuthor: 'Mario' }],
    ['a missing author', { title: 'Mushrooms are the best' }],
    ['an empty author', { ...reference, firstAuthor: '' }],
    ['no reference', undefined]
  ])('should not call the API with %s', async (_, input) => {
    expect(await matchReference(input)).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([403, 422, 500])('should return null on a %i response', async status => {
    fetchMock.mockResponseOnce(JSON.stringify({ detail: 'nope' }), { status })

    expect(await matchReference(reference)).toBeNull()
  })
})
